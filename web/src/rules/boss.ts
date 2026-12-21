export const PLAYER_HP = 100;
export const BOSS_HP = 140;
export const ATTACK = 0;
export const BLOCK = 1;
export const MAX_MOVES = 14;
export const GROUP_SIZE = 3;
export const ATTACK_DAMAGE = 20;
export const STRIKE_DAMAGE = 10;
export const HEAVY_DAMAGE = 35;
export const BLOCK_STRIKE_DAMAGE = 2;
export const BLOCK_HEAVY_DAMAGE = 5;

/** Position (0, 1 or 2) of the boss's Heavy move inside group `group` (0..=4). */
export function heavyPosition(seed: Uint8Array, group: number): number {
  return seed[group % seed.length] % 3;
}

/** True when turn `turn` (0-based) is a Heavy turn. */
export function isHeavy(seed: Uint8Array, turn: number): boolean {
  return turn % GROUP_SIZE === heavyPosition(seed, Math.floor(turn / GROUP_SIZE));
}

export type BossIntent = 'heavy' | 'strike';

export function bossIntent(seed: Uint8Array, turn: number): BossIntent {
  return isHeavy(seed, turn) ? 'heavy' : 'strike';
}

/** Pure boss-fight rules. Returns false for any bad input. The contract is the authority. */
export function bossWin(seed: Uint8Array, moves: number[]): boolean {
  if (moves.length === 0 || moves.length > MAX_MOVES) return false;
  let playerHp = PLAYER_HP;
  let bossHp = BOSS_HP;
  const last = moves.length - 1;

  for (let turn = 0; turn < moves.length; turn++) {
    if (playerHp <= 0 || bossHp <= 0) return false;
    const heavy = isHeavy(seed, turn);
    const mv = moves[turn];
    if (mv === ATTACK) {
      bossHp -= ATTACK_DAMAGE;
      if (bossHp > 0) {
        playerHp -= heavy ? HEAVY_DAMAGE : STRIKE_DAMAGE;
      }
    } else if (mv === BLOCK) {
      playerHp -= heavy ? BLOCK_HEAVY_DAMAGE : BLOCK_STRIKE_DAMAGE;
    } else {
      return false;
    }
    if (playerHp <= 0) return false;
    if (bossHp <= 0) {
      return turn === last && playerHp > 0;
    }
    if (turn === last) return false;
  }
  return false;
}

export interface BossStep {
  turn: number;
  move: number;
  heavy: boolean;
  playerHpBefore: number;
  bossHpBefore: number;
  playerHpAfter: number;
  bossHpAfter: number;
  playerDamage: number;
  bossDamage: number;
  note: string;
}

export interface BossSimulation {
  steps: BossStep[];
  playerHp: number;
  bossHp: number;
  won: boolean;
  lost: boolean;
}

/** Step through the fight for the screen and the replay page. */
export function simulateBoss(seed: Uint8Array, moves: number[]): BossSimulation {
  let playerHp = PLAYER_HP;
  let bossHp = BOSS_HP;
  const steps: BossStep[] = [];
  let won = false;
  let lost = false;

  for (let turn = 0; turn < moves.length; turn++) {
    if (playerHp <= 0 || bossHp <= 0) break;
    const heavy = isHeavy(seed, turn);
    const mv = moves[turn];
    const playerHpBefore = playerHp;
    const bossHpBefore = bossHp;
    let note = '';

    if (mv === ATTACK) {
      bossHp -= ATTACK_DAMAGE;
      if (bossHp <= 0) {
        note = 'The boss is defeated.';
      } else {
        const dmg = heavy ? HEAVY_DAMAGE : STRIKE_DAMAGE;
        playerHp -= dmg;
        note = heavy ? `Heavy hit: you took ${dmg}.` : `Strike hit: you took ${dmg}.`;
      }
    } else if (mv === BLOCK) {
      const dmg = heavy ? BLOCK_HEAVY_DAMAGE : BLOCK_STRIKE_DAMAGE;
      playerHp -= dmg;
      note = heavy ? `Blocked Heavy: you took ${dmg}.` : `Blocked Strike: you took ${dmg}.`;
    } else {
      note = 'Unknown move.';
      break;
    }

    steps.push({
      turn,
      move: mv,
      heavy,
      playerHpBefore,
      bossHpBefore,
      playerHpAfter: Math.max(playerHp, 0),
      bossHpAfter: Math.max(bossHp, 0),
      playerDamage: playerHpBefore - Math.max(playerHp, 0),
      bossDamage: bossHpBefore - Math.max(bossHp, 0),
      note,
    });

    if (playerHp <= 0) {
      lost = true;
      break;
    }
    if (bossHp <= 0) {
      won = true;
      break;
    }
  }

  return { steps, playerHp: Math.max(playerHp, 0), bossHp: Math.max(bossHp, 0), won, lost };
}

/**
 * Fair strategy: block every Heavy, attack otherwise. Stops at victory.
 * Used by tests and by the "how to win" hint.
 */
export function winningMoves(seed: Uint8Array): number[] {
  const moves: number[] = [];
  for (let turn = 0; turn < MAX_MOVES; turn++) {
    moves.push(isHeavy(seed, turn) ? BLOCK : ATTACK);
    if (bossWin(seed, moves)) return moves;
  }
  return moves;
}
