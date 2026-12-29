/**
 * Stellar Realms boss fight rules (real-time, tick based).
 *
 * Time moves in fixed ticks of 50 ms (20 ticks per second). A fight is a list
 * of actions, one per tick, that the player sends to the contract. The
 * contract replays the same ticks with the same integer math and mints only
 * when the boss falls on the very last tick and the player is still alive.
 *
 * Action code = direction * 4 + fire:
 *   direction: 0 stay, 1 up, 2 down
 *   fire:      0 none, 1 light, 2 heavy, 3 special
 */

export const TICK_MS = 50;
export const TICKS_PER_SECOND = 20;
/** 120 seconds at 20 ticks per second. */
export const MAX_TICKS = 2400;

// Arena geometry in canvas units (960 x 540).
export const ARENA_TOP = 40;
export const ARENA_BOTTOM = 500;
export const PLAYER_X = 140;
export const BOSS_X = 820;
export const PLAYER_START_Y = 270;
export const PLAYER_SPEED = 7;
export const BOSS_TOP = 70;
export const BOSS_BOTTOM = 470;
export const BOSS_START_Y = 270;
export const BOSS_SPEED = 4;

export const PLAYER_HP = 100;
export const BOSS_HP = 350;

export const DIR_STAY = 0;
export const DIR_UP = 1;
export const DIR_DOWN = 2;
export const FIRE_NONE = 0;
export const FIRE_LIGHT = 1;
export const FIRE_HEAVY = 2;
export const FIRE_SPECIAL = 3;
export const ACTION_COUNT = 12;

// Player weapons.
export const LIGHT_DAMAGE = 5;
export const HEAVY_DAMAGE = 15;
export const SPECIAL_DAMAGE = 50;
export const LIGHT_POINTS = 2;
export const HEAVY_POINTS = 5;
export const SPECIAL_COST = 30;
export const LIGHT_RECOIL = 20;
export const HEAVY_RECOIL = 60;
export const SPECIAL_RECOIL = 40;

export const PLAYER_BULLET_START_X = 180;
export const BOSS_BULLET_START_X = 760;
export const LIGHT_BULLET_SPEED = 60;
export const HEAVY_BULLET_SPEED = 40;
export const SPECIAL_BULLET_SPEED = 60;

// How close a bullet must pass to the target to count as a hit.
export const BOSS_HIT_Y = 58;
export const PLAYER_HIT_Y = 22;
export const HEAVY_HIT_Y = 30;

// Boss weapons.
export const BOSS_LIGHT_DAMAGE = 10;
export const BOSS_HEAVY_DAMAGE = 25;
export const BOSS_LIGHT_SPEED = 22;
export const BOSS_HEAVY_SPEED = 12;
export const BOSS_LIGHT_INTERVAL = 36;
export const BOSS_HEAVY_INTERVAL = 100;

/** First light warning comes `seed[3] % 36` ticks into the fight. */
export function bossLightPhase(seed: Uint8Array): number {
  return (seed[3] ?? 0) % BOSS_LIGHT_INTERVAL;
}

/** First heavy warning comes `seed[4] % 100` ticks into the fight. */
export function bossHeavyPhase(seed: Uint8Array): number {
  return (seed[4] ?? 0) % BOSS_HEAVY_INTERVAL;
}

/** The boss starts moving up or down from the seed. */
export function bossStartDir(seed: Uint8Array): number {
  return ((seed[0] ?? 0) & 1) === 1 ? -1 : 1;
}

/** What the boss fires on tick `tick`: 0 none, 1 light, 2 heavy. */
export function bossShot(lightPhase: number, heavyPhase: number, tick: number): number {
  if ((tick + heavyPhase) % BOSS_HEAVY_INTERVAL === 0) return 2;
  if ((tick + lightPhase) % BOSS_LIGHT_INTERVAL === 0) return 1;
  return 0;
}

export type BulletKind = 1 | 2 | 3;

export interface PlayerBullet {
  id: number;
  x: number;
  y: number;
  kind: BulletKind;
}

export interface BossBullet {
  id: number;
  x: number;
  y: number;
  kind: 1 | 2;
}

export type FightEvent =
  | { type: 'playerFire'; kind: BulletKind; y: number }
  | { type: 'bossFire'; kind: 1 | 2; y: number }
  | { type: 'bossHit'; kind: BulletKind; y: number; damage: number; points: number }
  | { type: 'playerHit'; kind: 1 | 2; y: number; damage: number }
  | { type: 'bossDown' }
  | { type: 'playerDown' };

export interface FightState {
  tick: number;
  playerY: number;
  playerHp: number;
  bossY: number;
  bossDir: number;
  bossHp: number;
  points: number;
  recoil: number;
  lightPhase: number;
  heavyPhase: number;
  playerBullets: PlayerBullet[];
  bossBullets: BossBullet[];
  over: boolean;
  won: boolean;
  lost: boolean;
  nextId: number;
  /** Events that happened on the last tick. Used by the screen only. */
  events: FightEvent[];
}

export function newFight(seed: Uint8Array): FightState {
  return {
    tick: 0,
    playerY: PLAYER_START_Y,
    playerHp: PLAYER_HP,
    bossY: BOSS_START_Y,
    bossDir: bossStartDir(seed),
    bossHp: BOSS_HP,
    points: 0,
    recoil: 0,
    lightPhase: bossLightPhase(seed),
    heavyPhase: bossHeavyPhase(seed),
    playerBullets: [],
    bossBullets: [],
    over: false,
    won: false,
    lost: false,
    nextId: 1,
    events: [],
  };
}

export function isValidAction(action: number): boolean {
  return Number.isInteger(action) && action >= 0 && action < ACTION_COUNT;
}

/** Applies one tick of `action` to `state` in place. Same order as the contract. */
export function stepFight(state: FightState, action: number): void {
  state.events = [];
  if (state.over) return;
  if (!isValidAction(action)) {
    state.over = true;
    state.lost = true;
    return;
  }

  const dir = Math.floor(action / 4);
  const fire = action % 4;
  const tick = state.tick;

  // 1. Player movement.
  if (dir === DIR_UP) state.playerY = Math.max(ARENA_TOP, state.playerY - PLAYER_SPEED);
  else if (dir === DIR_DOWN) state.playerY = Math.min(ARENA_BOTTOM, state.playerY + PLAYER_SPEED);

  // 2. Boss movement: bounces between its limits while it fires.
  state.bossY += state.bossDir * BOSS_SPEED;
  if (state.bossY <= BOSS_TOP) {
    state.bossY = BOSS_TOP;
    state.bossDir = 1;
  } else if (state.bossY >= BOSS_BOTTOM) {
    state.bossY = BOSS_BOTTOM;
    state.bossDir = -1;
  }

  // 3. Recoil counts down by one tick.
  if (state.recoil > 0) state.recoil -= 1;

  // 4. Player fire.
  if (fire !== FIRE_NONE && state.recoil === 0) {
    if (fire === FIRE_LIGHT) {
      state.recoil = LIGHT_RECOIL;
      state.playerBullets.push({ id: state.nextId++, x: PLAYER_BULLET_START_X, y: state.playerY, kind: 1 });
      state.events.push({ type: 'playerFire', kind: 1, y: state.playerY });
    } else if (fire === FIRE_HEAVY) {
      state.recoil = HEAVY_RECOIL;
      state.playerBullets.push({ id: state.nextId++, x: PLAYER_BULLET_START_X, y: state.playerY, kind: 2 });
      state.events.push({ type: 'playerFire', kind: 2, y: state.playerY });
    } else if (fire === FIRE_SPECIAL && state.points >= SPECIAL_COST) {
      state.points -= SPECIAL_COST;
      state.recoil = SPECIAL_RECOIL;
      state.playerBullets.push({ id: state.nextId++, x: PLAYER_BULLET_START_X, y: state.playerY, kind: 3 });
      state.events.push({ type: 'playerFire', kind: 3, y: state.playerY });
    }
  }

  // 5. Player bullets move right and hit the boss.
  const keepPlayer: PlayerBullet[] = [];
  for (const b of state.playerBullets) {
    const speed = b.kind === 2 ? HEAVY_BULLET_SPEED : LIGHT_BULLET_SPEED;
    b.x += speed;
    if (b.x >= BOSS_X) {
      if (Math.abs(b.y - state.bossY) <= BOSS_HIT_Y) {
        const damage = b.kind === 1 ? LIGHT_DAMAGE : b.kind === 2 ? HEAVY_DAMAGE : SPECIAL_DAMAGE;
        const points = b.kind === 1 ? LIGHT_POINTS : b.kind === 2 ? HEAVY_POINTS : 0;
        state.bossHp -= damage;
        state.points += points;
        state.events.push({ type: 'bossHit', kind: b.kind, y: b.y, damage, points });
      }
    } else {
      keepPlayer.push(b);
    }
  }
  state.playerBullets = keepPlayer;

  // 6. Boss bullets move left and hit the player.
  const keepBoss: BossBullet[] = [];
  for (const b of state.bossBullets) {
    b.x -= b.kind === 2 ? BOSS_HEAVY_SPEED : BOSS_LIGHT_SPEED;
    if (b.x <= PLAYER_X) {
      const reach = b.kind === 2 ? HEAVY_HIT_Y : PLAYER_HIT_Y;
      if (Math.abs(b.y - state.playerY) <= reach) {
        const damage = b.kind === 2 ? BOSS_HEAVY_DAMAGE : BOSS_LIGHT_DAMAGE;
        state.playerHp -= damage;
        state.events.push({ type: 'playerHit', kind: b.kind, y: b.y, damage });
      }
    } else {
      keepBoss.push(b);
    }
  }
  state.bossBullets = keepBoss;

  // 7. Boss fire (only while the boss is alive).
  if (state.bossHp > 0) {
    const shot = bossShot(state.lightPhase, state.heavyPhase, tick);
    if (shot !== 0) {
      const kind = shot === 2 ? 2 : 1;
      state.bossBullets.push({ id: state.nextId++, x: BOSS_BULLET_START_X, y: state.bossY, kind });
      state.events.push({ type: 'bossFire', kind, y: state.bossY });
    }
  }

  // 8. End of the tick.
  state.tick += 1;
  if (state.playerHp <= 0) {
    state.playerHp = 0;
    state.over = true;
    state.lost = true;
    state.events.push({ type: 'playerDown' });
  } else if (state.bossHp <= 0) {
    state.bossHp = 0;
    state.over = true;
    state.won = true;
    state.events.push({ type: 'bossDown' });
  } else if (state.tick >= MAX_TICKS) {
    state.over = true;
    state.lost = true;
  }
}

/**
 * Pure boss-fight check. Returns false for any bad input. The contract is the
 * authority; this must agree with `boss_win` in contracts/boss-rules.
 */
export function bossWin(seed: Uint8Array, moves: number[]): boolean {
  if (moves.length === 0 || moves.length > MAX_TICKS) return false;
  for (const move of moves) {
    if (!isValidAction(move)) return false;
  }
  const state = newFight(seed);
  const last = moves.length - 1;
  for (let i = 0; i < moves.length; i++) {
    stepFight(state, moves[i]!);
    if (state.over) {
      return state.won && !state.lost && i === last;
    }
  }
  return false;
}

export interface BossSimulation {
  won: boolean;
  lost: boolean;
  /** Ticks played. */
  ticks: number;
  playerHp: number;
  bossHp: number;
  points: number;
  shots: { light: number; heavy: number; special: number };
  hits: { light: number; heavy: number; special: number };
}

/** Replays a move list for the item page and the tests. */
export function simulateBoss(seed: Uint8Array, moves: number[]): BossSimulation {
  const state = newFight(seed);
  const shots = { light: 0, heavy: 0, special: 0 };
  const hits = { light: 0, heavy: 0, special: 0 };
  let ticks = 0;
  for (const move of moves) {
    if (state.over) break;
    if (!isValidAction(move)) break;
    stepFight(state, move);
    ticks = state.tick;
    for (const event of state.events) {
      if (event.type === 'playerFire') {
        if (event.kind === 1) shots.light += 1;
        else if (event.kind === 2) shots.heavy += 1;
        else shots.special += 1;
      } else if (event.type === 'bossHit') {
        if (event.kind === 1) hits.light += 1;
        else if (event.kind === 2) hits.heavy += 1;
        else hits.special += 1;
      }
    }
  }
  return {
    won: state.won,
    lost: state.lost,
    ticks,
    playerHp: state.playerHp,
    bossHp: state.bossHp,
    points: state.points,
    shots,
    hits,
  };
}

/** One tick with at least one event, for the item page replay list. */
export interface ReplayStep {
  tick: number;
  action: number;
  text: string;
}

function describeEvents(events: FightEvent[]): string {
  const parts: string[] = [];
  for (const e of events) {
    if (e.type === 'playerFire') {
      parts.push(e.kind === 1 ? 'Fire light' : e.kind === 2 ? 'Fire heavy' : 'Fire special');
    } else if (e.type === 'bossFire') {
      parts.push(e.kind === 2 ? 'Boss fires heavy' : 'Boss fires light');
    } else if (e.type === 'bossHit') {
      parts.push(`Hit boss for ${e.damage}${e.points > 0 ? ` (+${e.points} points)` : ''}`);
    } else if (e.type === 'playerHit') {
      parts.push(`Took ${e.damage} damage`);
    } else if (e.type === 'bossDown') {
      parts.push('Boss falls');
    } else if (e.type === 'playerDown') {
      parts.push('Player falls');
    }
  }
  return parts.join('. ');
}

/** Replays a move list and returns the ticks that had an event. */
export function replaySteps(seed: Uint8Array, moves: number[]): ReplayStep[] {
  const state = newFight(seed);
  const out: ReplayStep[] = [];
  for (const move of moves) {
    if (state.over || !isValidAction(move)) break;
    stepFight(state, move);
    if (state.events.length > 0) {
      out.push({ tick: state.tick, action: move, text: describeEvents(state.events) });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Solver bot. Used by the tests and the shared vectors to prove that a winning
// trace exists for every seed. It can see the boss's schedule, so it is not a
// fair player; it only shows the rules can be beaten.
// ---------------------------------------------------------------------------

/** Boss y after `ticks` more moves from (`y`, `dir`). */
export function predictBossY(y: number, dir: number, ticks: number): number {
  for (let i = 0; i < ticks; i++) {
    y += dir * BOSS_SPEED;
    if (y <= BOSS_TOP) {
      y = BOSS_TOP;
      dir = 1;
    } else if (y >= BOSS_BOTTOM) {
      y = BOSS_BOTTOM;
      dir = -1;
    }
  }
  return y;
}

function movedY(playerY: number, dir: number): number {
  if (dir === DIR_UP) return Math.max(ARENA_TOP, playerY - PLAYER_SPEED);
  if (dir === DIR_DOWN) return Math.min(ARENA_BOTTOM, playerY + PLAYER_SPEED);
  return playerY;
}

/** True if staying at `playerY` for `ticks` keeps clear of every boss bullet. */
function isSafe(state: FightState, dir: number): boolean {
  for (const b of state.bossBullets) {
    const speed = b.kind === 2 ? BOSS_HEAVY_SPEED : BOSS_LIGHT_SPEED;
    const reach = b.kind === 2 ? HEAVY_HIT_Y : PLAYER_HIT_Y;
    let k = Math.ceil((b.x - PLAYER_X) / speed);
    if (k < 1) k = 1;
    if (k > 12) continue;
    let y = state.playerY;
    let d = dir;
    let by = state.bossY;
    let bdir = state.bossDir;
    for (let i = 0; i < k; i++) {
      y = movedY(y, d);
      // Boss keeps moving, so a bullet fired during the look ahead is watched too.
      by += bdir * BOSS_SPEED;
      if (by <= BOSS_TOP) {
        by = BOSS_TOP;
        bdir = 1;
      } else if (by >= BOSS_BOTTOM) {
        by = BOSS_BOTTOM;
        bdir = -1;
      }
      const newX = b.x - speed * (i + 1);
      if (newX <= PLAYER_X) break;
    }
    if (Math.abs(y - b.y) <= reach) return false;
  }
  return true;
}

function solverAction(state: FightState): number {
  const aimY = predictBossY(state.bossY, state.bossDir, 11);
  let wantDir = DIR_STAY;
  if (state.playerY < aimY - 2) wantDir = DIR_DOWN;
  else if (state.playerY > aimY + 2) wantDir = DIR_UP;

  let dir = -1;
  for (const candidate of [wantDir, DIR_STAY, DIR_UP, DIR_DOWN]) {
    if (isSafe(state, candidate)) {
      dir = candidate;
      break;
    }
  }
  if (dir < 0) {
    // Step away from the nearest bullet.
    let nearest: BossBullet | null = null;
    let best = Infinity;
    for (const b of state.bossBullets) {
      const speed = b.kind === 2 ? BOSS_HEAVY_SPEED : BOSS_LIGHT_SPEED;
      const k = Math.ceil((b.x - PLAYER_X) / speed);
      if (k >= 0 && k < best) {
        best = k;
        nearest = b;
      }
    }
    dir = nearest && nearest.y > state.playerY ? DIR_UP : DIR_DOWN;
  }

  let fire = FIRE_NONE;
  if (state.recoil === 0) {
    const nextY = movedY(state.playerY, dir);
    const yLight = predictBossY(state.bossY, state.bossDir, 11);
    const yHeavy = predictBossY(state.bossY, state.bossDir, 16);
    const margin = 12;
    if (state.points >= SPECIAL_COST && Math.abs(nextY - yLight) <= BOSS_HIT_Y - margin) {
      fire = FIRE_SPECIAL;
    } else if (Math.abs(nextY - yHeavy) <= BOSS_HIT_Y - margin) {
      fire = FIRE_HEAVY;
    } else if (Math.abs(nextY - yLight) <= BOSS_HIT_Y - margin) {
      fire = FIRE_LIGHT;
    }
  }

  return dir * 4 + fire;
}

/** Builds a full winning trace for `seed` (stops on the tick the boss falls). */
export function solverMoves(seed: Uint8Array): number[] {
  const state = newFight(seed);
  const moves: number[] = [];
  while (!state.over && moves.length < MAX_TICKS) {
    const action = solverAction(state);
    moves.push(action);
    stepFight(state, action);
  }
  return moves;
}
