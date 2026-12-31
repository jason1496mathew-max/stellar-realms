#![no_std]

use soroban_sdk::xdr::ToXdr;
use soroban_sdk::{contract, contractimpl, Address, Bytes, Env, Vec};

pub const RUNES: usize = 8;

/// First value of a round-aware move list: ASCII "RSM1". It cannot be a rune
/// index, so legacy moves (rune indices only) are rejected and easy to spot.
pub const MOVE_MARKER: u32 = 0x5253_4D31;

/// Round-aware seed = sha256( XDR of player address as ScVal || quest_id as 4
/// bytes big-endian || round as 4 bytes big-endian ).
pub fn compute_round_seed(env: &Env, player: &Address, quest_id: u32, round: u32) -> [u8; 32] {
    let mut data = Bytes::new(env);
    data.append(&player.to_xdr(env));
    data.append(&Bytes::from_array(env, &quest_id.to_be_bytes()));
    data.append(&Bytes::from_array(env, &round.to_be_bytes()));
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
    ///
    /// Move layout: [MOVE_MARKER, 1..=8 rune indices, round]. The contract
    /// rebuilds the seed and the target from (player, quest_id, round); it
    /// never trusts values from the frontend.
    pub fn verify(env: Env, player: Address, quest_id: u32, moves: Vec<u32>) -> bool {
        let len = moves.len() as usize;
        if len < 3 || len > RUNES + 2 {
            return false;
        }
        if moves.get_unchecked(0) != MOVE_MARKER {
            return false;
        }
        let round = moves.get_unchecked((len - 1) as u32);
        let seed = compute_round_seed(&env, &player, quest_id, round);
        let rune_count = len - 2;
        let mut buf = [0u32; RUNES];
        for i in 0..rune_count {
            buf[i] = moves.get_unchecked((i + 1) as u32);
        }
        puzzle_win(&seed, &buf[..rune_count])
    }
}

#[cfg(test)]
mod test;
