// The house's strategy, ported from nonogram-solver 2.0.0's src/Strategy.js (Apache-2.0, Thomas Rosenau; NOTICE):
// line solving to a fixed point, then its trial and error (guessAndConquer) at recursion depth 0, with its own limit of
// 100 guesses and in order (randomize off, so two runs agree): each guess sets the next unknown cell filled and line
// solves a copy; a copy that ends solved is the answer, one that contradicts (or ends full but wrong) proves the cell
// empty for the guesses after it, and one that only stalls is set back. No guess within a guess: shallow backtracking.
import { EMPTY, FILLED, lineSolve, UNKNOWN } from './nonogram.mjs';

export const MAX_GUESSES = 100;

/** The house's grid for `puzzle`: {grid, solved}. An unsolved grid keeps its unknown cells (written as empty). */
export function solveHouse(puzzle) {
  const grid = new Int8Array(puzzle.width * puzzle.height);
  const first = lineSolve(puzzle, grid);
  if (first.status !== 'stuck') return { grid, solved: first.status === 'solved' };
  const snapshot = grid.slice();
  const zeros = [];
  for (let i = 0; i < snapshot.length; i++) if (snapshot[i] === UNKNOWN) zeros.push(i);
  for (let n = 0; n < MAX_GUESSES && zeros.length > 0; n++) {
    const index = zeros.shift();
    snapshot[index] = FILLED;
    const trial = snapshot.slice();
    const r = lineSolve(puzzle, trial);
    if (r.status === 'solved') return { grid: trial, solved: true };
    snapshot[index] = r.status === 'contradiction' ? EMPTY : UNKNOWN;
  }
  return { grid, solved: false };
}
