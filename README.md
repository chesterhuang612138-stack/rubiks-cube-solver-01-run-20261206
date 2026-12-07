# Rubik's Cube solver — min2phase-style integrated 6-axis search

Successor to the submitted version of make.fun
`rubiks-cube-solver-01-run-20261206` (clean-repo commit `1a09d8b`: first
solution + direct 25M nodes + inverse 25M nodes, best kept; practice
702,992). This commit replaces that version: same first-solution pass,
then **one integrated search over 6 conjugate cubes — 3 phase-1 axes (UD,
RL, FB) × direct/inverse — sharing a single 50M node budget and a single
phase-1 depth (d1) loop** (`solveStates` in `twophase6.mjs`).

## What changed vs the submitted version

Submitted: first solution (≤22) + direct 25M nodes + inverse 25M nodes, two
separate two-phase searches, best kept.

Candidate: the same first-solution pass, then **one integrated search over 6
conjugate cubes — 3 phase-1 axes (UD, RL, FB) × direct/inverse — sharing a
single 50M node budget and a single phase-1 depth (d1) loop** (`solveStates`
in `twophase6.mjs`). For each d1 every conjugate is tried, so the first short
solution found on any axis shrinks `bestLen` for all of them at once. This is
min2phase's `search()` structure (its 6 `urfIdx` conjugates, one `length1`
loop), ported onto the cubejs tables — no symmetry machinery, no new tables.
Also: the d1 loop starts each state at its own `dist1` lower bound (levels
below it cannot reach the subgroup), which costs nothing and changes no
solution.

Files: `main.ts`, `cube.mjs`, `rot.mjs` (whole-cube rotations, reused from
prior work), `twophase6.mjs` (cubejs two-phase + `solveStates`), `LICENSE`,
`NOTICE`, `README.md`. Size: 38,300 bytes over 7 files, far under the 1 MiB
cap. Deterministic: node-counted only, never the wall clock (no wall-clock
reads anywhere in the candidate files).

## Verified numbers (kit's own scorer, 10/10 solved every set)

| config | practice | fresh rob1 | fresh rob2 | 3-set mean |
|---|---|---|---|---|
| submitted (25M + inv 25M) | 702,992 (mean 19.10) | 723,462 (18.90) | 743,933 (18.80) | 723,462 |
| **candidate (6-axis, 50M shared)** | **716,323 (mean 18.80)** | **728,323 (18.80)** | **738,994 (18.80)** | **727,880** |

Candidate gains vs submitted: practice **+13,331**; rob1 **+4,861**; rob2
**−4,939** (a single cube, rob2-i007: 17 → 19; every other cube is equal or
better — the 3-set mean is +4,418). Four further fresh sets (rob3–rob6,
deltas vs submitted): **+17,954, +15,298, +28,247, +22,200** — fresh-set
mean across rob1–rob6 **+13,937** (5 of 6 sets improve; only rob2 dips,
by a single cube). Per-cube practice lengths, candidate:
[19,20,19,19,19,19,20,18,19,16].

## Things tried that did NOT make the cut

- **60M shared nodes**: identical lengths on all three sets — structure-limited,
  not budget-limited. Dropped (only costs wall time).
- **TwistFlip joint pruning table** (min2phase's `TwistFlipPrun`, full 2048×2187
  coordinates, runtime BFS ~1.4 s): at 10M nodes direct-only it matches the
  base at 25M (mean 19.70 vs 20.10), but on top of the 6-axis search it adds
  nothing (practice lens identical) at +50% CPU. Dropped.
- **Early phase-2 probe** (min2phase's `maxl<5` probe from subgroup states
  reached early): identical lengths at 10M direct-only; it only pays off
  combined with pre-moves. Dropped.
- **axisBreak** (min2phase/Kociemba power-loop break): the pre-compute form
  reaches mean 19.60 at 10M direct-only but costs 5.3× CPU per counted node
  (each counted node does ~19 dist1 evaluations); the return-value form is
  only 19.90 at +16% CPU. Neither beats TwistFlip per CPU, and neither stacks
  with the 6-axis search. Dropped.
- **Tiered search** (orig+inv 40M, then extra axes 10M only-if-better):
  practice 711,462, worse than integrated 716,323. Dropped.
- **Pre-moves** (min2phase's `phase1PreMoves`: solve C·Q for short Q, keep
  Q+T): 92.8M nodes on practice, zero gain; a diagnostic with 5M nodes per Q
  on the best Q's of i002 also found nothing. The 6-axis search already covers
  this space. Dropped (the fully interleaved form would need restructuring
  phase-1 itself, with no evidence of headroom).
- **Inverse-only rescue 10M after the 6-axis search**: zero gain on all three
  sets. (25M does recover rob2-i007's 17, but only that one cube in 30, at
  ~40% more CPU — rejected on wall-time risk.)

## How to verify (from this repo)

```
# practice set:
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=/tmp/out-6 node main.ts
node <work>/verify-test.mjs <kit>/practice/input /tmp/out-6   # expect 716323
# fresh sets (in <work>/opt-min2phase/, rob1/rob2 with keys-rob1.json/keys-rob2.json):
MAKEFUN_INPUT_DIR=<work>/opt-min2phase/rob1 MAKEFUN_OUTPUT_DIR=/tmp/out-6r1 node main.ts
node <work>/verify-test.mjs <work>/opt-min2phase/rob1 /tmp/out-6r1  # expect 728323
MAKEFUN_INPUT_DIR=<work>/opt-min2phase/rob2 MAKEFUN_OUTPUT_DIR=/tmp/out-6r2 node main.ts
node <work>/verify-test.mjs <work>/opt-min2phase/rob2 /tmp/out-6r2  # expect 738994
# determinism: run the practice set twice, diff -r must be clean.
# grade-local: node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot <this dir> --driver process
```
