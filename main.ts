// Rubik's Cube solver for make.fun's rubiks-cube-solver-01-run-20261206.
// Kociemba two-phase (cubejs 1.3.2 port, twophase6.mjs) with a min2phase-style
// integrated multi-axis search: one shared node budget and one shared d1 loop
// over 6 conjugate cubes (3 phase-1 axes U/R/F x direct/inverse), so the first
// short solution found on any axis shrinks the bound for all of them at once.
// Deterministic: node-counted only, never the wall clock.
//
//   1. first-solution pass (<=22 moves) on the original cube, guaranteed answer;
//   2. improvement pass: solveStates over the 6 conjugates, 50,000,000 shared
//      nodes, stopping early at <=15 moves.
// Best of the two passes is kept. Every solution is verified to solve the cube.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve, solveStates } from './twophase6.mjs';
import { ROTATIONS, transformCube, upFace } from './rot.mjs';

/** Search nodes the improvement pass may spend on one cube (shared by 6 axes). */
const NODES_PER_CUBE = 50_000_000;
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

// One representative whole-cube rotation per U/D axis (UD, RL, FB).
const reps = [];
const seenUp = new Set();
for (const R of ROTATIONS) {
  const u = upFace(R);
  if (!seenUp.has(u)) { seenUp.add(u); reps.push(R); }
}
const rotR = reps.find((R) => upFace(R) === 1);
const rotF = reps.find((R) => upFace(R) === 2);

/** The 6 conjugate states: original, inverse, and both of the other two axes. */
function statesFor(str, cube) {
  const out = [{ cube, back: null }, { cube: inverseCube(cube), back: invertMoves }];
  for (const R of [rotR, rotF]) {
    const { str: tstr, back } = transformCube(str, R);
    const rc = Cube.fromFacelets(tstr);
    out.push({ cube: rc, back });
    out.push({ cube: inverseCube(rc), back: (mv) => back(invertMoves(mv)) });
  }
  return out;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const str = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(str);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  // A guaranteed answer first: the algorithm's first solution of at most 22 moves.
  let best = solve(cube, { maxLength: MAX_LENGTH, first: true }).moves;
  // Then search for a shorter one, on all six conjugates at once.
  const improved = solveStates(statesFor(str, cube), { maxLength: MAX_LENGTH, nodes: NODES_PER_CUBE, stopAt: STOP_AT }).moves;
  if (improved !== null && (best === null || improved.length < best.length)) best = improved;
  if (best === null) throw new Error(`${id}: no solution within ${MAX_LENGTH} moves`);
  if (!cube.clone().apply(best).isSolved()) throw new Error(`${id}: solution does not solve the cube`);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}
