// Fastest top-10 word frequency: one byte scan into a custom open-addressing
// hash table over the raw input bytes. No word strings are allocated while
// counting; a slot stores the first occurrence offset, length, count and the
// word hash, and probes always compare the whole word byte by byte, so hash
// collisions (including the word "constructor") can never merge two words.
const { readFileSync, readdirSync, writeFileSync } = require('node:fs');

const name = readdirSync('/input')[0];
const buf = readFileSync('/input/' + name);
const n = buf.length;

// Table sized from the input: distinct words stay well under half the slots
// on every profile in the brief, so probing stays near one step per word.
let cap = 1 << 15;
while (cap < n / 8 && cap < 1 << 19) cap <<= 1;
const mask = cap - 1;
const counts = new Int32Array(cap);
const offsets = new Int32Array(cap);
const lengths = new Int32Array(cap);
const hashes = new Int32Array(cap);
const used = [];

let i = 0;
while (i < n) {
  // Skip whitespace (anything that is not a lowercase letter).
  let c = buf[i];
  while (c < 97 || c > 122) {
    i++;
    if (i >= n) break;
    c = buf[i];
  }
  if (i >= n) break;
  const start = i;
  let h = 0;
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    h = (Math.imul(h, 31) + c) | 0;
    i++;
  }
  const len = i - start;
  // Avalanche the polynomial hash so similar words scatter across the table.
  let x = h ^ (h >>> 16);
  x = Math.imul(x, 2246822519);
  x ^= x >>> 13;
  let idx = x & mask;
  for (;;) {
    if (counts[idx] === 0) {
      counts[idx] = 1;
      offsets[idx] = start;
      lengths[idx] = len;
      hashes[idx] = h;
      used.push(idx);
      break;
    }
    if (hashes[idx] === h && lengths[idx] === len) {
      const o = offsets[idx];
      let eq = true;
      for (let j = 0; j < len; j++) {
        if (buf[o + j] !== buf[start + j]) { eq = false; break; }
      }
      if (eq) { counts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Byte-order comparison of two stored words: letter by letter, and a word
// that begins another comes first.
function wordLess(a, b) {
  const oa = offsets[a], ob = offsets[b];
  const la = lengths[a], lb = lengths[b];
  const m = la < lb ? la : lb;
  for (let j = 0; j < m; j++) {
    const d = buf[oa + j] - buf[ob + j];
    if (d !== 0) return d < 0;
  }
  return la < lb;
}

// Keep the best ten sorted by count descending, then word ascending. A
// candidate tied with the tenth place only enters if its word comes first.
const top = [];
for (let u = 0; u < used.length; u++) {
  const idx = used[u];
  const cnt = counts[idx];
  if (top.length === 10) {
    const last = top[9];
    if (cnt < counts[last]) continue;
    if (cnt === counts[last] && !wordLess(idx, last)) continue;
  }
  let pos = top.length;
  while (pos > 0) {
    const prev = top[pos - 1];
    if (counts[prev] > cnt) break;
    if (counts[prev] === cnt && wordLess(prev, idx)) break;
    pos--;
  }
  const end = top.length < 10 ? top.length : 9;
  for (let s = end; s > pos; s--) top[s] = top[s - 1];
  top[pos] = idx;
}

let out = '';
for (let t = 0; t < top.length; t++) {
  const idx = top[t];
  out += buf.toString('latin1', offsets[idx], offsets[idx] + lengths[idx]);
  out += ' ' + counts[idx] + '\n';
}
writeFileSync('/output/' + name.slice(0, -3) + '.out', out, { mode: 0o644 });
