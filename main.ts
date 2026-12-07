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
// Two searches per cube, both node-counted and deterministic (never the clock):
//   1. the cube itself, 25,000,000 nodes;
//   2. the inverse cube, 25,000,000 nodes: if T solves C^-1 then T^-1 (reversed, each
//      quarter turn flipped) solves C, and the two-phase search explores a genuinely
//      different tree on the inverse, so it often finds shorter solutions the first
//      search misses (on the practice set it finds a 16-move solution where the
//      direct search finds 20). The best of the two is kept.
// A first-solution pass guarantees an answer of at most 22 moves before either
// improvement pass runs. A cube solved in 15 moves or fewer stops early: at 15 moves
// it already scores at least ~897 of 1,000 whatever par is.
//
// Local runs on the practice set and two fresh scramble sets, scored with the kit's
// own scorer (see README.md for the exact numbers):
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

/** Search nodes each improvement pass may spend on one cube. */
const NODES_PER_CUBE = 25_000_000;
/** The longest answer the fallback pass accepts (the baseline's cap). */
const MAX_LENGTH = 22;
/** Stop improving a cube once it is solved in this many moves or fewer. */
const STOP_AT = 15;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The inverse cube: inv_cp[cp[i]] = i, inv_co[cp[i]] = -co[i] (mod 3), same for edges. */
function inverseCube(cube) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    inv.cp[cube.cp[i]] = i;
    inv.co[cube.cp[i]] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[cube.ep[i]] = i;
    inv.eo[cube.ep[i]] = cube.eo[i];
  }
  return inv;
}

/** The inverse of a move list: reversed, each quarter turn flipped, half turns kept. */
const invertMoves = (moves) =>
  moves
    .slice()
    .reverse()
    .map((m) => ((m / 3) | 0) * 3 + (m % 3 === 1 ? 1 : 2 - (m % 3)));

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  // A guaranteed answer first: the algorithm's first solution of at most 22 moves.
  let best = solve(cube, { maxLength: MAX_LENGTH, first: true }).moves;
  // Then search for a shorter one, on the cube itself and on its inverse.
  const improved = solve(cube, { maxLength: MAX_LENGTH, nodes: NODES_PER_CUBE, stopAt: STOP_AT }).moves;
  if (improved !== null && (best === null || improved.length < best.length)) best = improved;
  const invSolved = solve(inverseCube(cube), { maxLength: MAX_LENGTH, nodes: NODES_PER_CUBE, stopAt: STOP_AT }).moves;
  if (invSolved !== null) {
    const back = invertMoves(invSolved);
    if (!cube.clone().apply(back).isSolved()) throw new Error(`${id}: inverse solution does not solve the cube`);
    if (best === null || back.length < best.length) best = back;
  }
  if (best === null) throw new Error(`${id}: no solution within ${MAX_LENGTH} moves`);
  if (!cube.clone().apply(best).isSolved()) throw new Error(`${id}: solution does not solve the cube`);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}
