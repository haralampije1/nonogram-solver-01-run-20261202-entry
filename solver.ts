// Custom nonogram solver with VSIDS-style branching and restarts
import {
  UNKNOWN, FILLED, EMPTY,
  lineSolve,
  verify
} from './nonogram.mjs';

export interface Puzzle {
  width: number;
  height: number;
  rows: number[][];
  cols: number[][];
}

interface SearchState {
  grid: Int8Array;
  work: number;
}

export function solveWithVSIDS(puzzle: Puzzle, initialGrid: Int8Array, budget: number, timeLimitMs: number): Int8Array | null {
  const { width: W, height: H, rows, cols } = puzzle;
  const totalCells = W * H;
  const startTime = Date.now();

  // Activity scores for VSIDS
  const activity = new Float64Array(totalCells);
  let conflictCount = 0;

  // Pre-compute line constraints for branching heuristic
  const lineConstraints: {cells: number[], clue: number[]}[] = [];
  for (let y = 0; y < H; y++) {
    const cells: number[] = [];
    for (let x = 0; x < W; x++) cells.push(y * W + x);
    lineConstraints.push({cells, clue: rows[y]});
  }
  for (let x = 0; x < W; x++) {
    const cells: number[] = [];
    for (let y = 0; y < H; y++) cells.push(y * W + x);
    lineConstraints.push({cells, clue: cols[x]});
  }

  function pickBranchVar(grid: Int8Array): number {
    // VSIDS: pick unknown variable with highest activity
    let best = -1;
    let bestScore = -1;
    for (let i = 0; i < totalCells; i++) {
      if (grid[i] === UNKNOWN) {
        const score = activity[i];
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
    }
    // Fallback: MRV heuristic (line with fewest unknowns)
    if (best === -1 || bestScore === 0) {
      let minUnknowns = Infinity;
      let bestCell = -1;
      for (const lc of lineConstraints) {
        let unknowns = 0;
        let firstUnknown = -1;
        for (const c of lc.cells) {
          if (grid[c] === UNKNOWN) {
            unknowns++;
            if (firstUnknown === -1) firstUnknown = c;
          }
        }
        if (unknowns > 0 && unknowns < minUnknowns) {
          minUnknowns = unknowns;
          bestCell = firstUnknown;
        }
      }
      return bestCell;
    }
    return best;
  }

  function bumpActivity(indices: number[]): void {
    for (const i of indices) activity[i] += 1;
  }

  function decayActivity(): void {
    for (let i = 0; i < totalCells; i++) activity[i] *= 0.95;
  }

  function checkLine(grid: Int8Array, cells: number[], clue: number[]): 'ok' | 'contradiction' | 'incomplete' {
    // Quick check: count filled and unknown
    let filled = 0;
    let unknown = 0;
    for (const c of cells) {
      if (grid[c] === FILLED) filled++;
      else if (grid[c] === UNKNOWN) unknown++;
    }
    const minBlocks = clue.length;
    const minFilled = clue.reduce((a, b) => a + b, 0);
    if (filled > minFilled) return 'contradiction';
    if (filled + unknown < minFilled) return 'contradiction';
    if (unknown === 0) {
      // Full line - verify exact match
      const lineClue: number[] = [];
      let run = 0;
      for (const c of cells) {
        if (grid[c] === FILLED) run++;
        else if (run > 0) { lineClue.push(run); run = 0; }
      }
      if (run > 0) lineClue.push(run);
      return clue.length === lineClue.length && clue.every((v, i) => v === lineClue[i]) ? 'ok' : 'contradiction';
    }
    return 'incomplete';
  }

  function propagate(grid: Int8Array): {status: 'ok' | 'contradiction', implied: number[]} {
    const implied: number[] = [];
    let changed = true;
    let work = 0;
    const maxWork = 10000;

    while (changed && work < maxWork) {
      changed = false;
      work++;

      for (const lc of lineConstraints) {
        const result = checkLine(grid, lc.cells, lc.clue);
        if (result === 'contradiction') return { status: 'contradiction', implied };

        // Simple propagation: if a cell must be filled/empty in all valid completions
        // This is a simplified version - full line solving would be better
      }
    }
    return { status: 'ok', implied };
  }

  // Use the kit's lineSolve for propagation
  function fullPropagate(grid: Int8Array, workBudget: number): {status: string, work: number} {
    return lineSolve(puzzle, grid, workBudget);
  }

  let bestGrid = initialGrid.slice();
  let restarts = 0;
  const maxRestarts = 10;

  while (restarts < maxRestarts && Date.now() - startTime < timeLimitMs) {
    restarts++;
    if (restarts > 1) decayActivity(); // Decay on restart

    const grid = initialGrid.slice();
    const workBudget = Math.floor(budget / maxRestarts);

    // Initial propagation
    const prop = fullPropagate(grid, Math.min(workBudget / 10, 50000));
    if (prop.status === 'solved') return grid;
    if (prop.status === 'contradiction') continue;

    // DFS with VSIDS
    const stack: SearchState[] = [{grid, work: prop.work}];

    while (stack.length > 0 && Date.now() - startTime < timeLimitMs) {
      const state = stack.pop()!;
      if (state.work >= workBudget) continue;

      // Check if solved
      let allFilled = true;
      for (let i = 0; i < totalCells; i++) if (state.grid[i] === UNKNOWN) { allFilled = false; break; }
      if (allFilled && verify(puzzle, state.grid)) return state.grid;

      // Pick branch variable
      const varIdx = pickBranchVar(state.grid);
      if (varIdx === -1) continue;

      // Try FILLED first, then EMPTY
      for (const value of [FILLED, EMPTY]) {
        const newGrid = state.grid.slice();
        newGrid[varIdx] = value;

        // Propagate
        const prop = fullPropagate(newGrid, workBudget - state.work);
        if (prop.status === 'solved') return newGrid;
        if (prop.status === 'contradiction') {
          bumpActivity([varIdx]);
          continue;
        }

        stack.push({grid: newGrid, work: state.work + prop.work});
      }
    }
  }

  return null;
}