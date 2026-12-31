import { computePuzzleSeed, computeSeed } from './seed.ts';

export const RUNES = 8;

/** First value of a round-aware move list: ASCII "RSM1". It is not a rune index. */
export const MOVE_MARKER = 0x52534d31;

const MAX_U32 = 0xffffffff;

/** Rune values: value[i] = 1 + (seed[i] % 20) for i in 0..8. */
export function runeValues(seed: Uint8Array): number[] {
  const values: number[] = [];
  for (let i = 0; i < RUNES; i++) values.push(1 + (seed[i] % 20));
  return values;
}

/** mask = seed[8] | 0x81 (bits 0 and 7 are always set, so the set is never empty). */
export function targetMask(seed: Uint8Array): number {
  return seed[8] | 0x81;
}

/** Target = sum of the values whose bit is set in the mask. */
export function puzzleTarget(seed: Uint8Array): number {
  const values = runeValues(seed);
  const mask = targetMask(seed);
  let target = 0;
  for (let i = 0; i < RUNES; i++) {
    if (mask & (1 << i)) target += values[i];
  }
  return target;
}

/** The rune indices whose bits are set in the mask. Always a valid solution. */
export function puzzleSolution(seed: Uint8Array): number[] {
  const mask = targetMask(seed);
  const out: number[] = [];
  for (let i = 0; i < RUNES; i++) if (mask & (1 << i)) out.push(i);
  return out;
}

/** Builds round-aware moves: [MOVE_MARKER, ...rune indices, round]. */
export function encodePuzzleMoves(runes: number[], round: number): number[] {
  if (!Number.isInteger(round) || round < 0 || round > MAX_U32) {
    throw new Error('The puzzle round must be a 32-bit unsigned integer.');
  }
  return [MOVE_MARKER, ...runes, round >>> 0];
}

export interface DecodedPuzzleMoves {
  runes: number[];
  round: number;
}

/** Reads [MOVE_MARKER, ...rune indices, round]. Returns null for legacy or bad moves. */
export function decodePuzzleMoves(moves: number[]): DecodedPuzzleMoves | null {
  if (moves.length < 3 || moves.length > RUNES + 2) return null;
  if (moves[0] !== MOVE_MARKER) return null;
  const round = moves[moves.length - 1];
  if (!Number.isInteger(round) || round < 0 || round > MAX_U32) return null;
  const runes = moves.slice(1, -1);
  if (runes.some((r) => !Number.isInteger(r) || r < 0 || r >= RUNES)) return null;
  return { runes, round };
}

/** Mirrors the old deployed Puzzle Rules contract: original seed, rune indices only. */
export function legacyPuzzleMovesWin(
  playerAddress: string,
  questId: number,
  moves: number[],
): boolean {
  return puzzleWin(computeSeed(playerAddress, questId), moves);
}

/** Mirrors the Puzzle Rules contract check for round-aware moves. */
export function puzzleMovesWin(
  playerAddress: string,
  questId: number,
  moves: number[],
): boolean {
  const decoded = decodePuzzleMoves(moves);
  if (!decoded) return false;
  const seed = computePuzzleSeed(playerAddress, questId, decoded.round);
  return puzzleWin(seed, decoded.runes);
}

export interface PuzzleChallenge {
  round: number;
  seed: Uint8Array;
  target: number;
}

export interface PreviousPuzzle {
  round: number;
  target: number;
}

/** Random 32-bit round nonce from the browser crypto source. */
export function randomRoundU32(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0];
}

/**
 * Makes a fresh challenge for the player. The round is new and random, and
 * the target must differ from the previous target.
 */
export function freshPuzzleChallenge(
  playerAddress: string,
  questId: number,
  previous: PreviousPuzzle | null,
  nextRandom: () => number = randomRoundU32,
): PuzzleChallenge {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const round = nextRandom() >>> 0;
    if (previous && round === previous.round) continue;
    const seed = computePuzzleSeed(playerAddress, questId, round);
    const target = puzzleTarget(seed);
    if (previous && target === previous.target) continue;
    return { round, seed, target };
  }
  throw new Error('Could not make a new puzzle. Try again.');
}

/** Pure puzzle rules. Returns false for any bad input. The contract is the authority. */
export function puzzleWin(seed: Uint8Array, moves: number[]): boolean {
  if (moves.length === 0 || moves.length > RUNES) return false;
  const values = runeValues(seed);
  const target = puzzleTarget(seed);
  let seen = 0;
  let sum = 0;
  for (const mv of moves) {
    if (!Number.isInteger(mv) || mv < 0 || mv >= RUNES) return false;
    const bit = 1 << mv;
    if (seen & bit) return false;
    seen |= bit;
    sum += values[mv];
  }
  return sum === target;
}
