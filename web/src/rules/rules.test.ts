import { describe, expect, it } from 'vitest';
import vectors from '../../../shared/vectors.json';
import {
  ATTACK,
  BLOCK,
  MAX_MOVES,
  bossWin,
  computeSeed,
  isHeavy,
  puzzleSolution,
  puzzleTarget,
  puzzleWin,
  runeValues,
  simulateBoss,
  toHex,
  winningMoves,
} from './index.ts';

function seedForPattern(pattern: number): Uint8Array {
  const seed = new Uint8Array(32);
  let p = pattern;
  for (let i = 0; i < 5; i++) {
    seed[i] = p % 3;
    p = Math.floor(p / 3);
  }
  return seed;
}

const patterns = Array.from({ length: 243 }, (_, i) => seedForPattern(i));

function pseudoSeeds(count: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  let x = 0x12345678;
  for (let n = 0; n < count; n++) {
    const seed = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      seed[i] = (x >>> 0) & 0xff;
    }
    out.push(seed);
  }
  return out;
}

describe('seed', () => {
  it('matches shared seed vectors (same bytes as Rust)', () => {
    for (const v of vectors.seedVectors) {
      expect(toHex(computeSeed(v.player, v.questId))).toBe(v.seed);
    }
  });
});

describe('boss rules', () => {
  it('matches shared boss vectors', () => {
    for (const v of vectors.bossVectors) {
      const seed = computeSeed(v.player, v.questId);
      expect(bossWin(seed, v.moves), v.name).toBe(v.expected);
    }
  });

  it('block every Heavy, attack otherwise wins within 11 turns on all 243 patterns', () => {
    for (const seed of patterns) {
      const moves = winningMoves(seed);
      expect(moves.length).toBeLessThanOrEqual(11);
      expect(bossWin(seed, moves)).toBe(true);
    }
  });

  it('attacking every turn always loses', () => {
    const allAttack = Array(MAX_MOVES).fill(ATTACK);
    for (const seed of patterns) {
      expect(bossWin(seed, allAttack)).toBe(false);
      for (let len = 1; len <= MAX_MOVES; len++) {
        expect(bossWin(seed, allAttack.slice(0, len))).toBe(false);
      }
    }
  });

  it('blocking every turn never wins', () => {
    const allBlock = Array(MAX_MOVES).fill(BLOCK);
    for (const seed of patterns) expect(bossWin(seed, allBlock)).toBe(false);
  });

  it('no single move list wins on all 243 patterns', () => {
    for (let len = 7; len <= MAX_MOVES; len++) {
      const first = len - 1;
      for (let mask = 0; mask < 1 << first; mask++) {
        let bits = 0;
        for (let i = 0; i < first; i++) if (mask & (1 << i)) bits++;
        if (bits !== 6) continue;
        const moves = Array(len).fill(BLOCK);
        for (let i = 0; i < first; i++) if (mask & (1 << i)) moves[i] = ATTACK;
        moves[len - 1] = ATTACK;
        expect(patterns.every((seed) => bossWin(seed, moves))).toBe(false);
      }
    }
  });

  it('rejects bad inputs without throwing', () => {
    const seed = patterns[0];
    expect(bossWin(seed, [])).toBe(false);
    expect(bossWin(seed, Array(15).fill(ATTACK))).toBe(false);
    expect(bossWin(seed, [2])).toBe(false);
    expect(bossWin(seed, [ATTACK])).toBe(false);
  });

  it('simulation agrees with the rules and stops at victory', () => {
    for (const seed of patterns.slice(0, 30)) {
      const moves = winningMoves(seed);
      const sim = simulateBoss(seed, moves);
      expect(sim.won).toBe(true);
      expect(sim.bossHp).toBe(0);
      expect(sim.playerHp).toBeGreaterThan(0);
      expect(sim.steps.length).toBe(moves.length);
      const last = sim.steps[sim.steps.length - 1];
      expect(last.bossHpAfter).toBe(0);

      const bad = simulateBoss(seed, Array(14).fill(ATTACK));
      expect(bad.won).toBe(false);
      expect(bad.lost).toBe(true);
      expect(bad.playerHp).toBe(0);
    }
  });

  it('heavy pattern uses seed[group] % 3 in each group of 3', () => {
    const seed = new Uint8Array(32);
    seed[0] = 2; // group 0 heavy on turn 2
    seed[1] = 4; // 4 % 3 = 1 -> group 1 heavy on turn 4
    expect(isHeavy(seed, 0)).toBe(false);
    expect(isHeavy(seed, 1)).toBe(false);
    expect(isHeavy(seed, 2)).toBe(true);
    expect(isHeavy(seed, 3)).toBe(false);
    expect(isHeavy(seed, 4)).toBe(true);
    expect(isHeavy(seed, 5)).toBe(false);
  });
});

describe('puzzle rules', () => {
  it('matches shared puzzle vectors', () => {
    for (const v of vectors.puzzleVectors) {
      const seed = computeSeed(v.player, v.questId);
      expect(puzzleWin(seed, v.moves), v.name).toBe(v.expected);
      if ('values' in v && 'target' in v) {
        expect(runeValues(seed)).toEqual(v.values);
        expect(puzzleTarget(seed)).toEqual(v.target);
      }
    }
  });

  it('is always solvable and cleanly rejects bad input', () => {
    for (const seed of pseudoSeeds(300)) {
      const solution = puzzleSolution(seed);
      expect(solution.length).toBeGreaterThan(0);
      expect(solution).toContain(0);
      expect(solution).toContain(7);
      expect(puzzleWin(seed, solution)).toBe(true);
      expect(puzzleWin(seed, [...solution].reverse())).toBe(true);
      expect(puzzleWin(seed, [])).toBe(false);
      expect(puzzleWin(seed, [...solution, solution[0]])).toBe(false);
      expect(puzzleWin(seed, [8])).toBe(false);
      expect(puzzleWin(seed, [-1])).toBe(false);
    }
  });
});
