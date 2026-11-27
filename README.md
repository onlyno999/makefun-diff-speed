[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/onlyno999/makefun-diff-speed/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/onlyno999/makefun-diff-speed/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

# Diff Speed — a faster drop-in for makefun-diff 1.0.0

A fast implementation of make.fun's `diff-speed-01-run-20261126` bounty.
`solve.js` is a dependency-free ES module whose `run({ old, new })`
returns exactly makefun-diff 1.0.0's patch of the two texts; `main.ts`
(the program the harness runs, Node 22) reads `/input/cases.json`,
answers each case on its own with `run`, and writes
`/output/answers.json`.

This entry was built for the [diff-speed-01-run-20261126 bounty on make.fun](https://make.fun/bounty/diff-speed-01-run-20261126).

Referral code: `q3x6s4nv`

## How it works

- **Line interning.** Every line is mapped once to an integer id, so the
  whole search compares ints instead of strings.
- **The same script, faster.** Common prefix, then common suffix of what
  is left, then Myers's greedy search — furthest-reaching on each
  diagonal, deletion winning a tie, every run of equal lines followed as
  far as it goes, the first path to both ends being the script. The search
  state lives in `Int32Array` V arrays with no object allocated per step,
  and the trace kept for backtracking is flat integer windows, not linked
  path objects. Each middle array carries one fresh sentinel id past its
  end, so a snake stops on the compare alone.
- **Nothing cached from one case to the next.** `run` builds fresh maps
  and arrays per call; the patch is formatted from the runs with 3 kept
  lines of context, runs at most 6 kept lines apart sharing a hunk.

## Verification

- Practice set: 4/4 cases byte-identical to makefun-diff 1.0.0's
  expected answers (kit scorer, `passed: 1`).
- Speed on this machine, practice set, 3 runs each: this entry
  ~1.6–2.0s, the house baseline (vendor `diffPatch` behind the same
  driver) ~3.9–4.1s — about 2.4x faster.
- Two executions write byte-identical `answers.json`.
