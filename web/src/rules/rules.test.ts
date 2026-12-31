import { describe, expect, it } from 'vitest';
import vectors from '../../../shared/vectors.json';
import {
  ACTION_COUNT,
  BOSS_HP,
  FIRE_LIGHT,
  FIRE_SPECIAL,
  LIGHT_RECOIL,
  MAX_TICKS,
  MOVE_MARKER,
  PLAYER_HP,
  bossShot,
  bossWin,
  computePuzzleSeed,
  computeSeed,
  decodePuzzleMoves,
  encodePuzzleMoves,
  freshPuzzleChallenge,
  newFight,
  puzzleMovesWin,
  puzzleSolution,
  puzzleTarget,
  puzzleWin,
  runeValues,
  simulateBoss,
  solverMoves,
  stepFight,
  toHex,
  type FightState,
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

function runTick(state: FightState, action: number): void {
  stepFight(state, action);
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

  it('solver wins on all 243 small patterns', () => {
    for (const seed of patterns) {
      const moves = solverMoves(seed);
      expect(moves.length).toBeLessThanOrEqual(MAX_TICKS);
      expect(bossWin(seed, moves)).toBe(true);
      const sim = simulateBoss(seed, moves);
      expect(sim.won).toBe(true);
      expect(sim.bossHp).toBe(0);
      expect(sim.playerHp).toBeGreaterThan(0);
      expect(sim.ticks).toBe(moves.length);
    }
  });

  it('solver wins on pseudo-random seeds', () => {
    for (const seed of pseudoSeeds(60)) {
      const moves = solverMoves(seed);
      expect(bossWin(seed, moves)).toBe(true);
    }
  });

  it('idling and firing light without dodging always lose', () => {
    for (const seed of pseudoSeeds(20)) {
      expect(bossWin(seed, Array(MAX_TICKS).fill(0))).toBe(false);
      expect(bossWin(seed, Array(MAX_TICKS).fill(1))).toBe(false);
    }
  });

  it('a winning trace for one seed fails for another', () => {
    const a = seedForPattern(0);
    const b = new Uint8Array(a);
    b[0] = 1; // The boss starts moving the other way.
    const moves = solverMoves(a);
    expect(bossWin(a, moves)).toBe(true);
    expect(bossWin(b, moves)).toBe(false);
  });

  it('special needs 30 points and recoil blocks fire', () => {
    const seed = new Uint8Array(32);
    const state = newFight(seed);
    runTick(state, FIRE_SPECIAL);
    expect(state.events.some((e) => e.type === 'playerFire')).toBe(false);
    expect(state.points).toBe(0);
    expect(state.recoil).toBe(0);
    expect(state.playerBullets.length).toBe(0);

    const s2 = newFight(seed);
    runTick(s2, FIRE_LIGHT);
    expect(s2.recoil).toBe(LIGHT_RECOIL);
    expect(s2.playerBullets.length).toBe(1);
    for (let i = 0; i < LIGHT_RECOIL - 1; i++) {
      runTick(s2, FIRE_LIGHT);
      expect(s2.events.some((e) => e.type === 'playerFire')).toBe(false);
    }
    runTick(s2, FIRE_LIGHT);
    expect(s2.events.some((e) => e.type === 'playerFire')).toBe(true);
  });

  it('boss shot schedule uses the seed phases and heavy wins on a tie', () => {
    expect(bossShot(0, 0, 0)).toBe(2);
    expect(bossShot(0, 0, 36)).toBe(1);
    expect(bossShot(0, 0, 100)).toBe(2);
    expect(bossShot(10, 20, 26)).toBe(1);
    expect(bossShot(10, 20, 80)).toBe(2);
    expect(bossShot(10, 20, 27)).toBe(0);
  });

  it('rejects bad inputs without throwing', () => {
    const seed = patterns[0];
    const win = solverMoves(seed);
    expect(bossWin(seed, [])).toBe(false);
    expect(bossWin(seed, Array(MAX_TICKS + 1).fill(0))).toBe(false);
    expect(bossWin(seed, [ACTION_COUNT])).toBe(false);
    expect(bossWin(seed, [-1])).toBe(false);
    expect(bossWin(seed, win.slice(0, -1))).toBe(false);
    expect(bossWin(seed, [...win, 0])).toBe(false);
    expect(bossWin(seed, win)).toBe(true);
  });

  it('simulation agrees with the rules and starts at full health', () => {
    const seed = patterns[3];
    expect(newFight(seed).playerHp).toBe(PLAYER_HP);
    expect(newFight(seed).bossHp).toBe(BOSS_HP);
    const moves = solverMoves(seed);
    const sim = simulateBoss(seed, moves);
    expect(sim.won).toBe(true);
    expect(sim.lost).toBe(false);
    expect(sim.bossHp).toBe(0);
    expect(sim.ticks).toBe(moves.length);

    const bad = simulateBoss(seed, Array(MAX_TICKS).fill(0));
    expect(bad.won).toBe(false);
    expect(bad.lost).toBe(true);
  });
});

describe('puzzle rules', () => {
  it('matches shared round-aware puzzle vectors', () => {
    for (const v of vectors.puzzleSeedVectors) {
      expect(toHex(computePuzzleSeed(v.player, v.questId, v.round))).toBe(v.seed);
    }
    for (const v of vectors.puzzleVectors) {
      expect(puzzleMovesWin(v.player, v.questId, v.moves), v.name).toBe(v.expected);
      if (v.expected && 'values' in v && 'target' in v) {
        const decoded = decodePuzzleMoves(v.moves);
        expect(decoded).not.toBeNull();
        const seed = computePuzzleSeed(v.player, v.questId, decoded!.round);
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

describe('round-aware puzzle rules', () => {
  const player = vectors.seedVectors[0].player;
  const questId = 2;

  it('encodes and decodes round-aware moves', () => {
    const moves = encodePuzzleMoves([0, 7], 123);
    expect(moves[0]).toBe(MOVE_MARKER);
    expect(decodePuzzleMoves(moves)).toEqual({ runes: [0, 7], round: 123 });
    expect(decodePuzzleMoves([0, 7])).toBeNull();
    expect(decodePuzzleMoves([MOVE_MARKER, 7])).toBeNull();
    expect(decodePuzzleMoves([MOVE_MARKER, 0, 7, 4294967296])).toBeNull();
    expect(decodePuzzleMoves([MOVE_MARKER, 8, 0, 1])).toBeNull();
  });

  it('rejects legacy moves, bad runes and wrong rounds', () => {
    const round = 123456789;
    const seed = computePuzzleSeed(player, questId, round);
    const solution = puzzleSolution(seed);
    expect(puzzleMovesWin(player, questId, encodePuzzleMoves(solution, round))).toBe(true);
    // Legacy moves without the marker are rejected.
    expect(puzzleMovesWin(player, questId, solution)).toBe(false);
    expect(puzzleMovesWin(player, questId, encodePuzzleMoves(solution.slice(0, -1), round))).toBe(false);
    expect(
      puzzleMovesWin(player, questId, encodePuzzleMoves([...solution, solution[0]], round)),
    ).toBe(false);
    expect(puzzleMovesWin(player, questId, encodePuzzleMoves([8], round))).toBe(false);
    expect(
      puzzleMovesWin(player, questId, encodePuzzleMoves([0, 1, 2, 3, 4, 5, 6, 7, 0], round)),
    ).toBe(false);
    expect(puzzleMovesWin(player, questId, [])).toBe(false);

    let other = round + 1;
    while (puzzleTarget(computePuzzleSeed(player, questId, other)) === puzzleTarget(seed)) other++;
    expect(puzzleMovesWin(player, questId, encodePuzzleMoves(solution, other))).toBe(false);
  });

  it('makes a new challenge with a different target for every repeat', () => {
    let previous: { round: number; target: number } | null = null;
    for (let i = 0; i < 10; i++) {
      const challenge = freshPuzzleChallenge(player, questId, previous);
      if (previous) {
        expect(challenge.round).not.toBe(previous.round);
        expect(challenge.target).not.toBe(previous.target);
      }
      const solution = puzzleSolution(challenge.seed);
      expect(puzzleMovesWin(player, questId, encodePuzzleMoves(solution, challenge.round))).toBe(true);
      expect(challenge.target).toBe(puzzleTarget(challenge.seed));
      expect(runeValues(challenge.seed)).toHaveLength(8);
      previous = { round: challenge.round, target: challenge.target };
    }
  });

  it('skips a reused round and a repeated target', () => {
    const round = 777;
    const target = puzzleTarget(computePuzzleSeed(player, questId, round));
    // A different round that gives the same target as `round`.
    let sameTarget = round + 1;
    while (puzzleTarget(computePuzzleSeed(player, questId, sameTarget)) !== target) sameTarget++;
    let good = sameTarget + 1;
    while (
      good === round ||
      good === sameTarget ||
      puzzleTarget(computePuzzleSeed(player, questId, good)) === target
    ) {
      good++;
    }
    const sequence = [round, sameTarget, good];
    let i = 0;
    const challenge = freshPuzzleChallenge(
      player,
      questId,
      { round, target },
      () => sequence[Math.min(i++, sequence.length - 1)],
    );
    expect(challenge.round).toBe(good);
    expect(challenge.target).not.toBe(target);
  });
});
