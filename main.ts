// Rubik's Cube solver for make.fun's rubiks-cube-solver-01-run-20261206.
// One program answers all 10 instances of a set: it reads each /input/<id>/cube.txt
// (a 54-letter facelet string in Kociemba order, U R F D L B) and writes the shortest
// solution it can find as /output/<id>/solution.txt (moves separated by white space,
// half-turn metric: U, U2 and U' each count one move).
//
// The solver is Herbert Kociemba's two-phase algorithm (cube.mjs / twophase.mjs, derived
// from cubejs 1.3.2, MIT — see NOTICE). The house baseline takes the algorithm's first
// solution of at most 22 moves; this entry spends a fixed node budget per cube searching
// for shorter ones instead, which is what the score rewards: a solution earns
// 200 + 800 x min(1, par / moves)^2, par being the scramble's length less two moves
// (14 to 16), so every move under ~22 is worth points.
//
// Budget: a first-solution pass guarantees an answer of at most 22 moves, then an
// improvement pass spends 25,000,000 search nodes per cube (about 1.6 s each on one CPU,
// about 18 s for the whole set including the one-off table build, well inside the 60 s
// wall). The budget is counted in search nodes, never in wall-clock time, so two
// executions write the same bytes. A cube solved in 15 moves or fewer stops early:
// at 15 moves it already scores at least ~897 of 1,000 whatever par is, and the nodes
// are better spent nowhere else, since each cube has its own budget.
//
// Local run on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

/** Search nodes the improvement pass may spend on one cube. */
const NODES_PER_CUBE = 25_000_000;
/** The longest answer the fallback pass accepts (the baseline's cap). */
const MAX_LENGTH = 22;
/** Stop improving a cube once it is solved in this many moves or fewer. */
const STOP_AT = 15;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  // A guaranteed answer first: the algorithm's first solution of at most 22 moves.
  let best = solve(cube, { maxLength: MAX_LENGTH, first: true }).moves;
  // Then search for a shorter one within a fixed node budget.
  const improved = solve(cube, { maxLength: MAX_LENGTH, nodes: NODES_PER_CUBE, stopAt: STOP_AT }).moves;
  if (improved !== null && (best === null || improved.length < best.length)) best = improved;
  if (best === null) throw new Error(`${id}: no solution within ${MAX_LENGTH} moves`);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}
