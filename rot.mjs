// Whole-cube rotations on the 54-letter facelet string (Kociemba order, U R F D L B).
// A facelet is identified by its outward normal n and its position p (both in {-1,0,1}^3,
// p's coordinate along n is +/-1). A rotation is a 3x3 signed-permutation matrix (det +1):
// a facelet (n, p) moves to (R n, R p); a move on the face with normal n becomes the same-power
// move on the face with normal R n (rotations preserve clockwise-ness as seen from outside).
import { FACES } from './cube.mjs';

// (r, c) -> (x, y, z) per face, derived from the net in cube.mjs:
// U: F at bottom of picture; D: F at top; F/B/R/L: U at top; columns as seen from outside.
function faceletCoords(face, r, c) {
  switch (face) {
    case 0: return [c - 1, 1, r - 1];      // U
    case 1: return [1, 1 - r, 1 - c];      // R
    case 2: return [c - 1, 1 - r, 1];      // F
    case 3: return [c - 1, -1, 1 - r];     // D
    case 4: return [-1, 1 - r, c - 1];     // L
    case 5: return [1 - c, 1 - r, -1];     // B
  }
}
const NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

// index -> {n, p}; and lookup key (n|p) -> index
const BY_INDEX = [];
const BY_KEY = new Map();
for (let f = 0; f < 6; f++) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const idx = 9 * f + 3 * r + c;
      const n = NORMALS[f];
      const p = faceletCoords(f, r, c);
      BY_INDEX[idx] = { n, p };
      BY_KEY.set(`${n}|${p}`, idx);
    }
  }
}

const matVec = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
const matMul = (A, B) => {
  const C = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    let s = 0;
    for (let k = 0; k < 3; k++) s += A[3 * i + k] * B[3 * k + j];
    C[3 * i + j] = s;
  }
  return C;
};
const matKey = (M) => M.join(',');
const matInv = (M) => { // rotation matrices: inverse = transpose
  return [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]];
};

// All 24 rotations, generated from 90-degree turns about the x and y axes.
function allRotations() {
  const rx = [1, 0, 0, 0, 0, -1, 0, 1, 0]; // (x,y,z) -> (x,-z,y): +90 deg about x
  const ry = [0, 0, 1, 0, 1, 0, -1, 0, 0]; // (x,y,z) -> (z,y,-x): +90 deg about y
  const seen = new Map();
  const queue = [[1, 0, 0, 0, 1, 0, 0, 0, 1]];
  seen.set(matKey(queue[0]), queue[0]);
  while (queue.length) {
    const M = queue.shift();
    for (const G of [rx, ry]) {
      const N = matMul(G, M);
      const k = matKey(N);
      if (!seen.has(k)) { seen.set(k, N); queue.push(N); }
    }
  }
  return [...seen.values()];
}
export const ROTATIONS = allRotations();

// Rotate a facelet string by rotation matrix R.
export function rotateFacelets(str, R) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) {
    const { n, p } = BY_INDEX[i];
    const n2 = matVec(R, n);
    const p2 = matVec(R, p);
    out[BY_KEY.get(`${n2}|${p2}`)] = str[i];
  }
  return out.join('');
}

// Map a move number (face*3+power) through rotation R: face normal rotates, power unchanged.
export function rotateMove(m, R) {
  const face = (m / 3) | 0;
  const n2 = matVec(R, NORMALS[face]);
  const f2 = NORMALS.findIndex((n) => n[0] === n2[0] && n[1] === n2[1] && n[2] === n2[2]);
  return f2 * 3 + (m % 3);
}
export function unrotateMove(m, R) { return rotateMove(m, matInv(R)); }

// The face a rotation sends U to (0..5), i.e. which original face becomes the new U/D axis.
export function upFace(R) {
  const n2 = matVec(R, [0, 1, 0]);
  return NORMALS.findIndex((n) => n[0] === n2[0] && n[1] === n2[1] && n[2] === n2[2]);
}

// ---------------------------------------------------------------- relabelling
// A rotated cube's centres are permuted, so its facelet string is not a valid cube state
// (Cube.fromFacelets requires the centres to be U,R,F,D,L,B). Relabel the colours so the
// centres are standard again: pi maps the letter on the centre of face f to FACES[f].
// A move named by a face letter acts on the face at that letter's standard position, so
// relabelling does not change move names; only the rotation maps moves (by R^-1 on the way back).
export function relabelPermutation(rotatedStr) {
  const pi = {};
  for (let f = 0; f < 6; f++) pi[rotatedStr[9 * f + 4]] = FACES[f];
  return pi;
}
export function applyLabel(str, pi) {
  return [...str].map((ch) => pi[ch]).join('');
}
export function invertLabel(pi) {
  const inv = {};
  for (const k of Object.keys(pi)) inv[pi[k]] = k;
  return inv;
}

// Full transform: rotate the cube by R, then relabel so it is a valid cube state.
// Returns { str, back } where back maps solution moves (numbers) back to original moves.
export function transformCube(str, R) {
  const rotated = rotateFacelets(str, R);
  const pi = relabelPermutation(rotated);
  const Rinv = matInv(R);
  return {
    str: applyLabel(rotated, pi),
    back: (moves) => moves.map((m) => rotateMove(m, Rinv)),
  };
}
