export const RUNES = 8;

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
