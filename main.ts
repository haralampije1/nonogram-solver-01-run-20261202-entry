// High-performance nonogram solver - aggressive search for large puzzles
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  UNKNOWN, FILLED, EMPTY,
  makePuzzle,
  lineSolve,
  probe,
  search
} from './nonogram.mjs';
import { readPuzzle, gridText } from './puzzle.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const WALL_BUDGET_MS = 60000;
const LINE_SOLVE_BUDGET = 50000;
const PROBE_BUDGET = 50000;

function solvePuzzle(puzzle: ReturnType<typeof makePuzzle>, cells: number, timeBudgetMs: number): Int8Array {
  const startTime = Date.now();
  const grid = new Int8Array(puzzle.width * puzzle.height);

  // Phase 1: Line solving to fixed point
  const r1 = lineSolve(puzzle, grid, LINE_SOLVE_BUDGET);
  if (r1.status === 'solved') return grid;
  if (r1.status === 'contradiction') return grid;

  // Phase 2: Probing
  const probeResult = probe(puzzle, grid, PROBE_BUDGET);
  if (probeResult.status === 'solved') return grid;
  if (probeResult.status === 'contradiction') return grid;

  // Count unknowns
  let unknowns = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) unknowns++;

  // Phase 3: Aggressive search for large puzzles
  const elapsed = Date.now() - startTime;
  const remainingTime = timeBudgetMs - elapsed;

  if (remainingTime > 2000) {
    // For large puzzles with many unknowns, give search most of the remaining time
    const isLarge = cells > 2500;
    const workBudget = isLarge
      ? Math.min(remainingTime * 50000, 500000)  // Large puzzles: up to 500k work
      : Math.min(remainingTime * 20000, 100000); // Small puzzles: up to 100k work

    const searchResult = search(puzzle, {
      limit: 1,
      budget: workBudget,
      probing: !isLarge,  // No probing in search for large puzzles (too slow)
      start: grid
    });
    if (searchResult.solutions.length > 0) {
      return searchResult.solutions[0];
    }
  }

  // Phase 4: Return best effort
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === UNKNOWN) grid[i] = EMPTY;
  }
  return grid;
}

const ids = readdirSync(I).sort();
const totalStart = Date.now();

// Process puzzles in order, but allocate more time to large ones
for (let idx = 0; idx < ids.length; idx++) {
  const id = ids[idx];
  const puzzleText = readFileSync(join(I, id, 'puzzle.txt'), 'utf8');
  const puzzle = readPuzzle(puzzleText);
  const cells = puzzle.width * puzzle.height;

  const elapsed = Date.now() - totalStart;
  const remaining = WALL_BUDGET_MS - elapsed - 1000;
  const puzzlesLeft = ids.length - idx;

  // Give large puzzles more time
  const isLarge = cells > 2500;
  const baseBudget = Math.floor(remaining / puzzlesLeft);
  const timeBudget = isLarge
    ? Math.min(30000, baseBudget * 2)  // Large puzzles get 2x budget, capped at 30s
    : Math.min(10000, baseBudget);      // Small puzzles get base budget, capped at 10s

  const grid = solvePuzzle(puzzle, cells, timeBudget);

  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(puzzle, grid));
}