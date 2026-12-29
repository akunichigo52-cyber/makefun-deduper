# Last-Line Deduper

[![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/akunichigo52-cyber/makefun-deduper/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/akunichigo52-cyber/makefun-deduper/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)

Entry for the make.fun bounty
[Last-Line Deduper: fastest Node 22 dedup](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133):
keep one copy of every distinct line of a UTF-8 text file — the copy at
its last occurrence, in the order of those last places — byte-exact,
with as little CPU time as possible.

`main.ts` (Node 22, built-in modules only) reads the single `.in` file
from the input directory and writes the matching `.out` file. It walks
the input buffer backwards line by line over raw bytes (lines end at LF
only; no decoding, so byte-order marks and Unicode line separators stay
ordinary bytes), tracks seen lines in a custom open-addressing hash
table over byte ranges where equality is always decided by comparing
every byte, and compacts kept lines into the tail of the same buffer in
place. Long lines take a native search for their start and a sampled
hash, with the same full-byte equality check on a bucket hit.
