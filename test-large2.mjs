// Test large puzzles with search without probing
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  UNKNOWN, FILLED, EMPTY,
  lineSolve,
  probe,
  search
} from './nonogram.mjs';
import { readPuzzle } from './puzzle.mjs';

const I = 'nonogram-solver-01-run-20261202-kit/practice/input';

for (let i = 7; i <= 10; i++) {
  const id = i < 10 ? `i00${i}` : `i010`;
  const puzzleText = readFileSync(join(I, id, 'puzzle.txt'), 'utf8');
  const puzzle = readPuzzle(puzzleText);
  const cells = puzzle.width * puzzle.height;

  console.log(`\n=== ${id}: ${puzzle.width}x${puzzle.height} = ${cells} cells ===`);

  const grid = new Int8Array(puzzle.width * puzzle.height);

  // Line solve
  const r1 = lineSolve(puzzle, grid, 100000);
  console.log(`Line solve: ${r1.status}, work: ${r1.work}`);
  if (r1.status === 'solved') {
    console.log('SOLVED by line solve!');
    continue;
  }

  // Probe
  const probeResult = probe(puzzle, grid, 100000);
  console.log(`Probe: ${probeResult.status}, work: ${probeResult.work}`);
  if (probeResult.status === 'solved') {
    console.log('SOLVED by probe!');
    continue;
  }

  // Count unknowns after probe
  let unknowns = 0;
  for (let j = 0; j < grid.length; j++) if (grid[j] === UNKNOWN) unknowns++;
  console.log(`Unknowns after probe: ${unknowns}`);

  // Search WITHOUT probing - much faster per node
  console.log('Starting search WITHOUT probing, budget 1000000...');
  const searchResult = search(puzzle, {
    limit: 1,
    budget: 1000000,
    probing: false,
    start: grid
  });
  console.log(`Search: ${searchResult.solutions.length} solutions, work: ${searchResult.work}, complete: ${searchResult.complete}`);

  if (searchResult.solutions.length > 0) {
    console.log('SOLVED by search!');
  }
}