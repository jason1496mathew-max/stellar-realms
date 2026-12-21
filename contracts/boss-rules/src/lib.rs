#![no_std]

use soroban_sdk::xdr::ToXdr;
use soroban_sdk::{contract, contractimpl, Address, Bytes, Env, Vec};

pub const PLAYER_HP: i32 = 100;
pub const BOSS_HP: i32 = 140;
pub const ATTACK: u32 = 0;
pub const BLOCK: u32 = 1;
pub const MAX_MOVES: usize = 14;
pub const GROUP_SIZE: usize = 3;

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

/// Position (0, 1 or 2) of the boss's Heavy move inside group `group` (0..=4).
pub fn heavy_position(seed: &[u8; 32], group: usize) -> usize {
    (seed[group % seed.len()] as usize) % 3
}

/// True when turn `turn` (0-based) is a Heavy turn.
pub fn is_heavy(seed: &[u8; 32], turn: usize) -> bool {
    turn % GROUP_SIZE == heavy_position(seed, turn / GROUP_SIZE)
}

/// Pure boss-fight rules. Returns false (never panics) for any bad input.
pub fn boss_win(seed: &[u8; 32], moves: &[u32]) -> bool {
    if moves.is_empty() || moves.len() > MAX_MOVES {
        return false;
    }
    let mut player_hp = PLAYER_HP;
    let mut boss_hp = BOSS_HP;
    let last = moves.len() - 1;

    for (turn, &mv) in moves.iter().enumerate() {
        // No moves after death or victory.
        if player_hp <= 0 || boss_hp <= 0 {
            return false;
        }
        let heavy = is_heavy(seed, turn);
        match mv {
            ATTACK => {
                boss_hp -= 20;
                // The boss only strikes back if it is still alive.
                if boss_hp > 0 {
                    player_hp -= if heavy { 35 } else { 10 };
                }
            }
            BLOCK => {
                player_hp -= if heavy { 5 } else { 2 };
            }
            _ => return false,
        }
        if player_hp <= 0 {
            return false;
        }
        if boss_hp <= 0 {
            // The boss must die on the very last move, with the player alive.
            return turn == last && player_hp > 0;
        }
        if turn == last {
            // Fight not finished.
            return false;
        }
    }
    false
}

#[contract]
pub struct BossRules;

#[contractimpl]
impl BossRules {
    /// Rules interface shared by every game.
    pub fn verify(env: Env, player: Address, quest_id: u32, moves: Vec<u32>) -> bool {
        let len = moves.len() as usize;
        if len == 0 || len > MAX_MOVES {
            return false;
        }
        let seed = compute_seed(&env, &player, quest_id);
        let mut buf = [0u32; MAX_MOVES];
        for (i, slot) in buf.iter_mut().enumerate().take(len) {
            *slot = moves.get_unchecked(i as u32);
        }
        boss_win(&seed, &buf[..len])
    }
}

#[cfg(test)]
mod test;
