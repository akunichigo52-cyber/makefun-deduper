// Last-Line Deduper: keep the last copy of every distinct line, in order.
//
// Design (Node 22, built-ins only, no other process):
// - Read the whole input as bytes. Lines end at LF and nowhere else, and
//   two lines are the same only when all their bytes are equal, so the
//   program never decodes text: a byte-order mark, U+2028, accents in
//   either composition, blanks and tabs all stay ordinary bytes.
// - Walk the buffer backwards line by line. The first time a line is met
//   on that walk is its last occurrence, so kept lines are found in
//   reverse output order and duplicates are simply skipped.
// - Membership lives in a custom open-addressing hash table over byte
//   ranges (start, length, hash in typed arrays), not in strings. The
//   hash only picks a bucket: equality is always decided by comparing
//   every byte, so crafted 32-bit hash collisions can slow a probe but
//   can never merge two different lines.
// - Kept lines are copied together into the tail of the same buffer, in
//   place. A stored start is updated to the line's new home when it is
//   copied, and later copies land before the region already compacted,
//   so comparisons always read intact bytes. The answer is the final
//   suffix of the buffer, written in one call.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const inputName = readdirSync(inputDir).find((name) => name.endsWith(".in"));
if (!inputName) throw new Error("no .in file in input directory");
const outputPath = join(outputDir, inputName.slice(0, -3) + ".out");

let buf = readFileSync(join(inputDir, inputName));
if (buf.length === 0) {
  writeFileSync(outputPath, buf);
} else {
  // The brief promises a trailing LF; tolerate its absence anyway so a
  // final unterminated line is still treated as a line.
  if (buf[buf.length - 1] !== 10) buf = Buffer.concat([buf, Buffer.from([10])]);
  const len = buf.length;

  // Capacity starts modest (a long-line file has few lines for its size,
  // and oversized typed arrays cost real time to allocate) and doubles,
  // rehashing from stored hashes, whenever the load passes 70%.
  let cap = 1024;
  while (cap < len / 32) cap <<= 1;
  let mask = cap - 1;
  let starts = new Uint32Array(cap); // start + 1; 0 means empty
  let lens = new Int32Array(cap);
  let hashes = new Uint32Array(cap);
  let count = 0;

  const grow = (): void => {
    const oldStarts = starts;
    const oldLens = lens;
    const oldHashes = hashes;
    cap <<= 1;
    mask = cap - 1;
    starts = new Uint32Array(cap);
    lens = new Int32Array(cap);
    hashes = new Uint32Array(cap);
    for (let i = 0; i < oldStarts.length; i++) {
      const s = oldStarts[i];
      if (s === 0) continue;
      let idx = oldHashes[i] & mask;
      while (starts[idx] !== 0) idx = (idx + 1) & mask;
      starts[idx] = s;
      lens[idx] = oldLens[i];
      hashes[idx] = oldHashes[i];
    }
  };

  let write = len; // kept lines compact into buf[write..len]
  let end = len; // current line is buf[start..end], LF included
  while (end > 0) {
    // Scan back to the previous LF, hashing the line's bytes in reverse
    // order as they are met (FNV-1a style, then the length mixed in).
    // A line longer than the scan window takes a native search for its
    // start and a sampled hash (head, middle, tail, length): hashing
    // tens of thousands of bytes in JS would cost more than the native
    // full-byte comparison a bucket hit already pays. Which path a line
    // takes depends only on its length, so equal lines hash equally,
    // and equality is still decided by comparing every byte.
    let h = 2166136261;
    let i = end - 2;
    const limit = end - 162;
    while (i > limit && i >= 0 && buf[i] !== 10) {
      h = Math.imul(h ^ buf[i], 16777619);
      i--;
    }
    let start: number;
    let lineLen: number;
    if (i >= 0 && i <= limit && buf[i] !== 10) {
      start = buf.lastIndexOf(10, i) + 1;
      lineLen = end - 1 - start;
      h = Math.imul(2166136261 ^ lineLen, 16777619);
      const mid = start + (lineLen >> 1) - 16;
      for (let j = start; j < start + 32; j++)
        h = Math.imul(h ^ buf[j], 16777619);
      for (let j = mid; j < mid + 32; j++)
        h = Math.imul(h ^ buf[j], 16777619);
      for (let j = end - 33; j < end - 1; j++)
        h = Math.imul(h ^ buf[j], 16777619);
    } else {
      start = i + 1;
      lineLen = end - 1 - start;
      h = Math.imul(h ^ lineLen, 16777619);
    }
    h ^= h >>> 16;
    const hash = h >>> 0;

    let idx = hash & mask;
    let duplicate = false;
    for (;;) {
      const storedPlus = starts[idx];
      if (storedPlus === 0) break;
      const stored = storedPlus - 1;
      if (hashes[idx] === hash && lens[idx] === lineLen) {
        let equal = true;
        if (lineLen > 64) {
          equal =
            buf.compare(buf, stored, stored + lineLen, start, start + lineLen) ===
            0;
        } else {
          for (let j = 0; j < lineLen; j++) {
            if (buf[stored + j] !== buf[start + j]) {
              equal = false;
              break;
            }
          }
        }
        if (equal) {
          duplicate = true;
          break;
        }
      }
      idx = (idx + 1) & mask;
    }

    if (!duplicate) {
      if ((count + 1) * 10 > cap * 7) {
        grow();
        idx = hash & mask;
        while (starts[idx] !== 0) idx = (idx + 1) & mask;
      }
      write -= lineLen + 1;
      buf.copy(buf, write, start, end);
      starts[idx] = write + 1;
      lens[idx] = lineLen;
      hashes[idx] = hash;
      count++;
    }
    end = start;
  }

  writeFileSync(outputPath, buf.subarray(write));
}
