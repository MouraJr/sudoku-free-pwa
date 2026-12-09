'use strict';

const SudokuLib = (() => {
  const ALL = 0x1ff;

  const rowOf = (i) => (i / 9) | 0;
  const colOf = (i) => i % 9;
  const boxOf = (i) => ((i / 27) | 0) * 3 + (((i % 9) / 3) | 0);

  function createRng(seed) {
    let s = seed >>> 0 || 0x9e3779b9;
    return () => {
      s ^= s << 13;
      s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5;
      s >>>= 0;
      return s / 0x100000000;
    };
  }

  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = (rng() * (i + 1)) | 0;
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function popcount(x) {
    let n = x;
    n = n - ((n >> 1) & 0x55555555);
    n = (n & 0x33333333) + ((n >> 2) & 0x33333333);
    return (((n + (n >> 4)) & 0x0f0f0f0f) * 0x01010101) >> 24;
  }

  function computeMasks(grid) {
    const rows = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const cols = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const boxes = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 81; i += 1) {
      const v = grid[i];
      if (!v) continue;
      const bit = 1 << (v - 1);
      rows[rowOf(i)] |= bit;
      cols[colOf(i)] |= bit;
      boxes[boxOf(i)] |= bit;
    }
    return { rows, cols, boxes };
  }

  function countSolutions(grid, limit) {
    const masks = computeMasks(grid);

    function search(cap) {
      let best = -1;
      let bestMask = 0;
      let bestCount = 10;
      for (let i = 0; i < 81; i += 1) {
        if (grid[i]) continue;
        const cand = ~(masks.rows[rowOf(i)] | masks.cols[colOf(i)] | masks.boxes[boxOf(i)]) & ALL;
        const count = popcount(cand);
        if (count === 0) return 0;
        if (count < bestCount) {
          bestCount = count;
          best = i;
          bestMask = cand;
          if (count === 1) break;
        }
      }
      if (best === -1) return 1;
      let total = 0;
      let m = bestMask;
      while (m && total < cap) {
        const bit = m & -m;
        m ^= bit;
        grid[best] = 32 - Math.clz32(bit);
        masks.rows[rowOf(best)] |= bit;
        masks.cols[colOf(best)] |= bit;
        masks.boxes[boxOf(best)] |= bit;
        total += search(cap - total);
        masks.rows[rowOf(best)] ^= bit;
        masks.cols[colOf(best)] ^= bit;
        masks.boxes[boxOf(best)] ^= bit;
        grid[best] = 0;
      }
      return total;
    }

    return search(limit);
  }

  function generateSolvedGrid(rng) {
    const grid = new Array(81).fill(0);
    const masks = computeMasks(grid);

    function fill(i) {
      if (i === 81) return true;
      const cand = ~(masks.rows[rowOf(i)] | masks.cols[colOf(i)] | masks.boxes[boxOf(i)]) & ALL;
      const values = [];
      let m = cand;
      while (m) {
        const bit = m & -m;
        m ^= bit;
        values.push(32 - Math.clz32(bit));
      }
      shuffle(values, rng);
      for (const v of values) {
        const bit = 1 << (v - 1);
        grid[i] = v;
        masks.rows[rowOf(i)] |= bit;
        masks.cols[colOf(i)] |= bit;
        masks.boxes[boxOf(i)] |= bit;
        if (fill(i + 1)) return true;
        masks.rows[rowOf(i)] ^= bit;
        masks.cols[colOf(i)] ^= bit;
        masks.boxes[boxOf(i)] ^= bit;
        grid[i] = 0;
      }
      return false;
    }

    fill(0);
    return grid;
  }

  function digSweep(puzzle, solution, removed, rng, stopAt) {
    let clues = puzzle.reduce((n, v) => n + (v ? 1 : 0), 0);
    const order = shuffle(Array.from({ length: 81 }, (_, i) => i), rng);
    for (const idx of order) {
      if (clues <= stopAt) break;
      if (!puzzle[idx]) continue;
      const saved = puzzle[idx];
      puzzle[idx] = 0;
      if (countSolutions(puzzle, 2) === 1) {
        clues -= 1;
        removed.push(idx);
      } else {
        puzzle[idx] = saved;
      }
    }
    return clues;
  }

  function generatePuzzle(targetClues, rng) {
    const solution = generateSolvedGrid(rng);
    let best = null;
    let bestClues = 82;
    const maxRounds = 5;
    for (let round = 0; round < maxRounds && bestClues > targetClues; round += 1) {
      const puzzle = solution.slice();
      const removed = [];
      let clues = digSweep(puzzle, solution, removed, rng, targetClues);
      while (clues > targetClues && removed.length > 12) {
        const k = (rng() * removed.length) | 0;
        const restored = removed.splice(k, 1)[0];
        puzzle[restored] = solution[restored];
        clues = digSweep(puzzle, solution, removed, rng, targetClues);
      }
      if (clues < bestClues) {
        bestClues = clues;
        best = puzzle.slice();
      }
    }
    return { puzzle: best, solution, clues: bestClues };
  }

  return { generatePuzzle, countSolutions, createRng };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SudokuLib;
