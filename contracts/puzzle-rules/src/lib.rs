#![no_std]

use soroban_sdk::xdr::ToXdr;
use soroban_sdk::{contract, contractimpl, Address, Bytes, Env, Vec};

pub const RUNES: usize = 8;

/// Seed = sha256( XDR of player address as ScVal || quest_id as 4 bytes big-endian ).
pub fn compute_seed(env: &Env, player: &Address, quest_id: u32) -> [u8; 32] {
    let mut data = Bytes::new(env);
    data.append(&player.to_xdr(env));
    data.append(&Bytes::from_array(env, &quest_id.to_be_bytes()));
    env.crypto().sha256(&data).to_array()
}

/// Rune values: value[i] = 1 + (seed[i] % 20) for i in 0..8.
pub fn rune_values(seed: &[u8; 32]) -> [u32; RUNES] {
    let mut values = [0u32; RUNES];
    for (i, slot) in values.iter_mut().enumerate() {
        *slot = 1 + (seed[i] as u32) % 20;
    }
    values
}

/// mask = seed[8] | 0x81 (bits 0 and 7 are always set, so the set is never empty).
pub fn target_mask(seed: &[u8; 32]) -> u8 {
    seed[8] | 0x81
}

/// Target = sum of the values whose bit is set in the mask.
pub fn puzzle_target(seed: &[u8; 32]) -> u32 {
    let values = rune_values(seed);
    let mask = target_mask(seed);
    let mut target = 0u32;
    for (i, value) in values.iter().enumerate() {
        if mask & (1 << i) != 0 {
            target += value;
        }
    }
    target
}

/// Pure puzzle rules. Returns false (never panics) for any bad input.
pub fn puzzle_win(seed: &[u8; 32], moves: &[u32]) -> bool {
    if moves.is_empty() || moves.len() > RUNES {
        return false;
    }
    let values = rune_values(seed);
    let target = puzzle_target(seed);
    let mut seen = 0u16;
    let mut sum = 0u32;
    for &mv in moves {
        if mv >= RUNES as u32 {
            return false;
        }
        let bit = 1u16 << mv;
        if seen & bit != 0 {
            return false;
        }
        seen |= bit;
        sum += values[mv as usize];
    }
    sum == target
}

#[contract]
pub struct PuzzleRules;

#[contractimpl]
impl PuzzleRules {
    /// Rules interface shared by every game.
    pub fn verify(env: Env, player: Address, quest_id: u32, moves: Vec<u32>) -> bool {
        let len = moves.len() as usize;
        if len == 0 || len > RUNES {
            return false;
        }
        let seed = compute_seed(&env, &player, quest_id);
        let mut buf = [0u32; RUNES];
        for (i, slot) in buf.iter_mut().enumerate().take(len) {
            *slot = moves.get_unchecked(i as u32);
        }
        puzzle_win(&seed, &buf[..len])
    }
}

#[cfg(test)]
mod test;
