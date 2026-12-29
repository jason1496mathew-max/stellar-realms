#![no_std]

use soroban_sdk::xdr::ToXdr;
use soroban_sdk::{contract, contractimpl, Address, Bytes, Env, Vec};

/// Real-time, tick-based boss fight rules.
///
/// Time moves in fixed ticks of 50 ms (20 ticks per second). A fight is a list
/// of actions, one per tick, that the player sends to the contract. The
/// contract replays the same ticks with the same integer math and returns true
/// only when the boss falls on the very last tick and the player is still alive.
///
/// Action code = direction * 4 + fire:
///   direction: 0 stay, 1 up, 2 down
///   fire:      0 none, 1 light, 2 heavy, 3 special

/// 120 seconds at 20 ticks per second.
pub const MAX_TICKS: usize = 2400;

pub const ARENA_TOP: i32 = 40;
pub const ARENA_BOTTOM: i32 = 500;
pub const PLAYER_X: i32 = 140;
pub const BOSS_X: i32 = 820;
pub const PLAYER_START_Y: i32 = 270;
pub const PLAYER_SPEED: i32 = 7;
pub const BOSS_TOP: i32 = 70;
pub const BOSS_BOTTOM: i32 = 470;
pub const BOSS_START_Y: i32 = 270;
pub const BOSS_SPEED: i32 = 4;

pub const PLAYER_HP: i32 = 100;
pub const BOSS_HP: i32 = 350;

pub const DIR_STAY: u32 = 0;
pub const DIR_UP: u32 = 1;
pub const DIR_DOWN: u32 = 2;
pub const FIRE_NONE: u32 = 0;
pub const FIRE_LIGHT: u32 = 1;
pub const FIRE_HEAVY: u32 = 2;
pub const FIRE_SPECIAL: u32 = 3;
pub const ACTION_COUNT: u32 = 12;

// Player weapons.
pub const LIGHT_DAMAGE: i32 = 5;
pub const HEAVY_DAMAGE: i32 = 15;
pub const SPECIAL_DAMAGE: i32 = 50;
pub const LIGHT_POINTS: i32 = 2;
pub const HEAVY_POINTS: i32 = 5;
pub const SPECIAL_COST: i32 = 30;
pub const LIGHT_RECOIL: u32 = 20;
pub const HEAVY_RECOIL: u32 = 60;
pub const SPECIAL_RECOIL: u32 = 40;

pub const PLAYER_BULLET_START_X: i32 = 180;
pub const BOSS_BULLET_START_X: i32 = 760;
pub const LIGHT_BULLET_SPEED: i32 = 60;
pub const HEAVY_BULLET_SPEED: i32 = 40;

// How close a bullet must pass to the target to count as a hit.
pub const BOSS_HIT_Y: i32 = 58;
pub const PLAYER_HIT_Y: i32 = 22;
pub const HEAVY_HIT_Y: i32 = 30;

// Boss weapons.
pub const BOSS_LIGHT_DAMAGE: i32 = 10;
pub const BOSS_HEAVY_DAMAGE: i32 = 25;
pub const BOSS_LIGHT_SPEED: i32 = 22;
pub const BOSS_HEAVY_SPEED: i32 = 12;
pub const BOSS_LIGHT_INTERVAL: u32 = 36;
pub const BOSS_HEAVY_INTERVAL: u32 = 100;

const P_CAP: usize = 4;
const B_CAP: usize = 8;

/// Seed = sha256( XDR of player address as ScVal || quest_id as 4 bytes big-endian ).
///
/// `ToXdr::to_xdr` serializes the value as its `ScVal` XDR form, which is
/// exactly what the TypeScript side produces with `Address.toScVal().toXDR()`.
pub fn compute_seed(env: &Env, player: &Address, quest_id: u32) -> [u8; 32] {
    let mut data = Bytes::new(env);
    data.append(&player.to_xdr(env));
    data.append(&Bytes::from_array(env, &quest_id.to_be_bytes()));
    env.crypto().sha256(&data).to_array()
}

/// First light warning comes `seed[3] % 36` ticks into the fight.
pub fn boss_light_phase(seed: &[u8; 32]) -> u32 {
    (seed[3] as u32) % BOSS_LIGHT_INTERVAL
}

/// First heavy warning comes `seed[4] % 100` ticks into the fight.
pub fn boss_heavy_phase(seed: &[u8; 32]) -> u32 {
    (seed[4] as u32) % BOSS_HEAVY_INTERVAL
}

/// The boss starts moving up (+1) or down (-1) from the seed.
pub fn boss_start_dir(seed: &[u8; 32]) -> i32 {
    if seed[0] & 1 == 1 {
        -1
    } else {
        1
    }
}

/// What the boss fires on tick `tick`: 0 none, 1 light, 2 heavy.
pub fn boss_shot(light_phase: u32, heavy_phase: u32, tick: u32) -> u32 {
    if (tick + heavy_phase) % BOSS_HEAVY_INTERVAL == 0 {
        2
    } else if (tick + light_phase) % BOSS_LIGHT_INTERVAL == 0 {
        1
    } else {
        0
    }
}

#[derive(Clone, Copy)]
pub struct PlayerBullet {
    pub x: i32,
    pub y: i32,
    pub kind: u32,
}

#[derive(Clone, Copy)]
pub struct BossBullet {
    pub x: i32,
    pub y: i32,
    pub kind: u32,
}

#[derive(Clone, Copy)]
pub struct State {
    pub tick: u32,
    pub player_y: i32,
    pub player_hp: i32,
    pub boss_y: i32,
    pub boss_dir: i32,
    pub boss_hp: i32,
    pub points: i32,
    pub recoil: u32,
    pub light_phase: u32,
    pub heavy_phase: u32,
    pub player_bullets: [PlayerBullet; P_CAP],
    pub p_len: usize,
    pub boss_bullets: [BossBullet; B_CAP],
    pub b_len: usize,
    pub over: bool,
    pub won: bool,
}

/// What happened on the last tick. Used by the solver and the tests.
#[derive(Clone, Copy, Default)]
pub struct TickEvents {
    pub player_fire: u32,
    pub boss_fire: u32,
    pub boss_hit: u32,
    pub player_hit: u32,
}

pub fn new_fight(seed: &[u8; 32]) -> State {
    State {
        tick: 0,
        player_y: PLAYER_START_Y,
        player_hp: PLAYER_HP,
        boss_y: BOSS_START_Y,
        boss_dir: boss_start_dir(seed),
        boss_hp: BOSS_HP,
        points: 0,
        recoil: 0,
        light_phase: boss_light_phase(seed),
        heavy_phase: boss_heavy_phase(seed),
        player_bullets: [PlayerBullet { x: 0, y: 0, kind: 0 }; P_CAP],
        p_len: 0,
        boss_bullets: [BossBullet { x: 0, y: 0, kind: 0 }; B_CAP],
        b_len: 0,
        over: false,
        won: false,
    }
}

pub fn is_valid_action(action: u32) -> bool {
    action < ACTION_COUNT
}

/// Applies one tick of `action` to `state` in place. Same order as the
/// TypeScript `stepFight`.
pub fn step_fight(state: &mut State, action: u32, events: &mut TickEvents) -> bool {
    *events = TickEvents::default();
    if state.over {
        return false;
    }
    if !is_valid_action(action) {
        state.over = true;
        return false;
    }

    let dir = action / 4;
    let fire = action % 4;
    let tick = state.tick;

    // 1. Player movement.
    if dir == DIR_UP {
        state.player_y = if state.player_y - PLAYER_SPEED < ARENA_TOP {
            ARENA_TOP
        } else {
            state.player_y - PLAYER_SPEED
        };
    } else if dir == DIR_DOWN {
        state.player_y = if state.player_y + PLAYER_SPEED > ARENA_BOTTOM {
            ARENA_BOTTOM
        } else {
            state.player_y + PLAYER_SPEED
        };
    }

    // 2. Boss movement: bounces between its limits while it fires.
    state.boss_y += state.boss_dir * BOSS_SPEED;
    if state.boss_y <= BOSS_TOP {
        state.boss_y = BOSS_TOP;
        state.boss_dir = 1;
    } else if state.boss_y >= BOSS_BOTTOM {
        state.boss_y = BOSS_BOTTOM;
        state.boss_dir = -1;
    }

    // 3. Recoil counts down by one tick.
    if state.recoil > 0 {
        state.recoil -= 1;
    }

    // 4. Player fire.
    if fire != FIRE_NONE && state.recoil == 0 {
        if fire == FIRE_LIGHT {
            state.recoil = LIGHT_RECOIL;
            if state.p_len < P_CAP {
                state.player_bullets[state.p_len] = PlayerBullet {
                    x: PLAYER_BULLET_START_X,
                    y: state.player_y,
                    kind: 1,
                };
                state.p_len += 1;
            }
            events.player_fire = 1;
        } else if fire == FIRE_HEAVY {
            state.recoil = HEAVY_RECOIL;
            if state.p_len < P_CAP {
                state.player_bullets[state.p_len] = PlayerBullet {
                    x: PLAYER_BULLET_START_X,
                    y: state.player_y,
                    kind: 2,
                };
                state.p_len += 1;
            }
            events.player_fire = 2;
        } else if fire == FIRE_SPECIAL && state.points >= SPECIAL_COST {
            state.points -= SPECIAL_COST;
            state.recoil = SPECIAL_RECOIL;
            if state.p_len < P_CAP {
                state.player_bullets[state.p_len] = PlayerBullet {
                    x: PLAYER_BULLET_START_X,
                    y: state.player_y,
                    kind: 3,
                };
                state.p_len += 1;
            }
            events.player_fire = 3;
        }
    }

    // 5. Player bullets move right and hit the boss.
    let mut keep_p = 0usize;
    for i in 0..state.p_len {
        let mut b = state.player_bullets[i];
        let speed = if b.kind == 2 {
            HEAVY_BULLET_SPEED
        } else {
            LIGHT_BULLET_SPEED
        };
        b.x += speed;
        if b.x >= BOSS_X {
            let dy = b.y - state.boss_y;
            let dy = if dy < 0 { -dy } else { dy };
            if dy <= BOSS_HIT_Y {
                let (damage, points) = if b.kind == 1 {
                    (LIGHT_DAMAGE, LIGHT_POINTS)
                } else if b.kind == 2 {
                    (HEAVY_DAMAGE, HEAVY_POINTS)
                } else {
                    (SPECIAL_DAMAGE, 0)
                };
                state.boss_hp -= damage;
                state.points += points;
                events.boss_hit = b.kind;
            }
        } else {
            state.player_bullets[keep_p] = b;
            keep_p += 1;
        }
    }
    state.p_len = keep_p;

    // 6. Boss bullets move left and hit the player.
    let mut keep_b = 0usize;
    for i in 0..state.b_len {
        let mut b = state.boss_bullets[i];
        b.x -= if b.kind == 2 {
            BOSS_HEAVY_SPEED
        } else {
            BOSS_LIGHT_SPEED
        };
        if b.x <= PLAYER_X {
            let reach = if b.kind == 2 {
                HEAVY_HIT_Y
            } else {
                PLAYER_HIT_Y
            };
            let dy = b.y - state.player_y;
            let dy = if dy < 0 { -dy } else { dy };
            if dy <= reach {
                state.player_hp -= if b.kind == 2 {
                    BOSS_HEAVY_DAMAGE
                } else {
                    BOSS_LIGHT_DAMAGE
                };
                events.player_hit = b.kind;
            }
        } else {
            state.boss_bullets[keep_b] = b;
            keep_b += 1;
        }
    }
    state.b_len = keep_b;

    // 7. Boss fire (only while the boss is alive).
    if state.boss_hp > 0 {
        let shot = boss_shot(state.light_phase, state.heavy_phase, tick);
        if shot != 0 && state.b_len < B_CAP {
            state.boss_bullets[state.b_len] = BossBullet {
                x: BOSS_BULLET_START_X,
                y: state.boss_y,
                kind: shot,
            };
            state.b_len += 1;
            events.boss_fire = shot;
        }
    }

    // 8. End of the tick.
    state.tick += 1;
    if state.player_hp <= 0 {
        state.player_hp = 0;
        state.over = true;
    } else if state.boss_hp <= 0 {
        state.boss_hp = 0;
        state.over = true;
        state.won = true;
    } else if state.tick as usize >= MAX_TICKS {
        state.over = true;
    }
    state.won
}

/// Pure boss-fight check. Returns false (never panics) for any bad input.
/// The contract is the authority; `bossWin` in web/src/rules must agree.
pub fn boss_win(seed: &[u8; 32], moves: &[u32]) -> bool {
    if moves.is_empty() || moves.len() > MAX_TICKS {
        return false;
    }
    for &mv in moves.iter() {
        if !is_valid_action(mv) {
            return false;
        }
    }
    let mut state = new_fight(seed);
    let mut events = TickEvents::default();
    let last = moves.len() - 1;
    for (i, &mv) in moves.iter().enumerate() {
        step_fight(&mut state, mv, &mut events);
        if state.over {
            return state.won && i == last;
        }
    }
    false
}

pub struct BossSimulation {
    pub won: bool,
    pub lost: bool,
    pub ticks: u32,
    pub player_hp: i32,
    pub boss_hp: i32,
    pub points: i32,
    pub shots: [u32; 3],
    pub hits: [u32; 3],
}

/// Replays a move list. Used by the tests.
pub fn simulate_boss(seed: &[u8; 32], moves: &[u32]) -> BossSimulation {
    let mut state = new_fight(seed);
    let mut events = TickEvents::default();
    let mut shots = [0u32; 3];
    let mut hits = [0u32; 3];
    for &mv in moves.iter() {
        if state.over || !is_valid_action(mv) {
            break;
        }
        step_fight(&mut state, mv, &mut events);
        if events.player_fire > 0 {
            shots[(events.player_fire - 1) as usize] += 1;
        }
        if events.boss_hit > 0 {
            hits[(events.boss_hit - 1) as usize] += 1;
        }
    }
    BossSimulation {
        won: state.won,
        lost: state.over && !state.won,
        ticks: state.tick,
        player_hp: state.player_hp,
        boss_hp: state.boss_hp,
        points: state.points,
        shots,
        hits,
    }
}

// ---------------------------------------------------------------------------
// Solver bot. Used by the tests to prove that a winning trace exists for
// every seed. It can see the boss schedule, so it is not a fair player; it
// only shows the rules can be beaten.
// ---------------------------------------------------------------------------

/// Boss y after `ticks` more moves from (`y`, `dir`).
pub fn predict_boss_y(mut y: i32, mut dir: i32, ticks: u32) -> i32 {
    for _ in 0..ticks {
        y += dir * BOSS_SPEED;
        if y <= BOSS_TOP {
            y = BOSS_TOP;
            dir = 1;
        } else if y >= BOSS_BOTTOM {
            y = BOSS_BOTTOM;
            dir = -1;
        }
    }
    y
}

fn moved_y(player_y: i32, dir: u32) -> i32 {
    if dir == DIR_UP {
        let y = player_y - PLAYER_SPEED;
        if y < ARENA_TOP {
            ARENA_TOP
        } else {
            y
        }
    } else if dir == DIR_DOWN {
        let y = player_y + PLAYER_SPEED;
        if y > ARENA_BOTTOM {
            ARENA_BOTTOM
        } else {
            y
        }
    } else {
        player_y
    }
}

fn abs(x: i32) -> i32 {
    if x < 0 {
        -x
    } else {
        x
    }
}

/// True if moving with `dir` keeps clear of every boss bullet.
fn is_safe(state: &State, dir: u32) -> bool {
    for i in 0..state.b_len {
        let b = state.boss_bullets[i];
        let speed = if b.kind == 2 {
            BOSS_HEAVY_SPEED
        } else {
            BOSS_LIGHT_SPEED
        };
        let reach = if b.kind == 2 {
            HEAVY_HIT_Y
        } else {
            PLAYER_HIT_Y
        };
        let dx = b.x - PLAYER_X;
        let mut k = if dx <= 0 { 0 } else { (dx + speed - 1) / speed };
        if k < 1 {
            k = 1;
        }
        if k > 12 {
            continue;
        }
        let mut y = state.player_y;
        for _ in 0..k {
            y = moved_y(y, dir);
        }
        if abs(y - b.y) <= reach {
            return false;
        }
    }
    true
}

fn solver_action(state: &State) -> u32 {
    let aim_y = predict_boss_y(state.boss_y, state.boss_dir, 11);
    let mut want_dir = DIR_STAY;
    if state.player_y < aim_y - 2 {
        want_dir = DIR_DOWN;
    } else if state.player_y > aim_y + 2 {
        want_dir = DIR_UP;
    }

    let candidates = [want_dir, DIR_STAY, DIR_UP, DIR_DOWN];
    let mut dir = 999u32;
    for &candidate in candidates.iter() {
        if is_safe(state, candidate) {
            dir = candidate;
            break;
        }
    }
    if dir > DIR_DOWN {
        // Step away from the nearest bullet.
        let mut nearest_found = false;
        let mut nearest_y = 0i32;
        let mut best = i32::MAX;
        for i in 0..state.b_len {
            let b = state.boss_bullets[i];
            let speed = if b.kind == 2 {
                BOSS_HEAVY_SPEED
            } else {
                BOSS_LIGHT_SPEED
            };
            let dx = b.x - PLAYER_X;
            let k = if dx <= 0 {
                0
            } else {
                (dx + speed - 1) / speed
            };
            if k >= 0 && k < best {
                best = k;
                nearest_y = b.y;
                nearest_found = true;
            }
        }
        dir = if nearest_found && nearest_y > state.player_y {
            DIR_UP
        } else {
            DIR_DOWN
        };
    }

    let mut fire = FIRE_NONE;
    if state.recoil == 0 {
        let next_y = moved_y(state.player_y, dir);
        let y_light = predict_boss_y(state.boss_y, state.boss_dir, 11);
        let y_heavy = predict_boss_y(state.boss_y, state.boss_dir, 16);
        let margin = 12;
        if state.points >= SPECIAL_COST && abs(next_y - y_light) <= BOSS_HIT_Y - margin {
            fire = FIRE_SPECIAL;
        } else if abs(next_y - y_heavy) <= BOSS_HIT_Y - margin {
            fire = FIRE_HEAVY;
        } else if abs(next_y - y_light) <= BOSS_HIT_Y - margin {
            fire = FIRE_LIGHT;
        }
    }

    dir * 4 + fire
}

/// Builds a full winning trace for `seed` into `out` and returns its length.
/// Stops on the tick the boss falls. Returns 0 if no win was found.
pub fn solver_moves(seed: &[u8; 32], out: &mut [u32; MAX_TICKS]) -> usize {
    let mut state = new_fight(seed);
    let mut events = TickEvents::default();
    let mut len = 0usize;
    while !state.over && len < MAX_TICKS {
        let action = solver_action(&state);
        out[len] = action;
        len += 1;
        step_fight(&mut state, action, &mut events);
    }
    if state.won {
        len
    } else {
        0
    }
}

#[contract]
pub struct BossRules;

#[contractimpl]
impl BossRules {
    /// Rules interface shared by every game.
    pub fn verify(env: Env, player: Address, quest_id: u32, moves: Vec<u32>) -> bool {
        let len = moves.len() as usize;
        if len == 0 || len > MAX_TICKS {
            return false;
        }
        let seed = compute_seed(&env, &player, quest_id);
        let mut buf = [0u32; MAX_TICKS];
        for (i, slot) in buf.iter_mut().enumerate().take(len) {
            *slot = moves.get_unchecked(i as u32);
        }
        boss_win(&seed, &buf[..len])
    }
}

#[cfg(test)]
mod test;
