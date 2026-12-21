extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, Vec};

fn seed_for_pattern(pattern: usize) -> [u8; 32] {
    // Pattern in base 3 gives the Heavy position of each group (0..=4).
    let mut seed = [0u8; 32];
    let mut p = pattern;
    for slot in seed.iter_mut().take(5) {
        *slot = (p % 3) as u8;
        p /= 3;
    }
    seed
}

fn all_patterns() -> std::vec::Vec<[u8; 32]> {
    (0..243).map(seed_for_pattern).collect()
}

/// Greedy fair strategy: block every Heavy, attack otherwise. Stops at victory.
fn winning_strategy(seed: &[u8; 32]) -> std::vec::Vec<u32> {
    let mut moves = std::vec::Vec::new();
    for turn in 0..MAX_MOVES {
        moves.push(if is_heavy(seed, turn) { BLOCK } else { ATTACK });
        let len = moves.len();
        if boss_win(seed, &moves[..len]) {
            return moves;
        }
    }
    moves
}

#[test]
fn strategy_wins_within_11_turns_on_all_243_patterns() {
    for seed in all_patterns() {
        let moves = winning_strategy(&seed);
        assert!(
            moves.len() <= 11,
            "strategy took {} turns for seed {:?}",
            moves.len(),
            &seed[..5]
        );
        assert!(boss_win(&seed, &moves));
    }
}

#[test]
fn attacking_every_turn_always_loses() {
    for seed in all_patterns() {
        let all_attack = [ATTACK; MAX_MOVES];
        assert!(!boss_win(&seed, &all_attack), "all-attack won for {:?}", &seed[..5]);
        // Also losing when cut short at every possible length.
        for len in 1..=MAX_MOVES {
            assert!(!boss_win(&seed, &all_attack[..len]));
        }
    }
}

#[test]
fn blocking_every_turn_never_wins() {
    for seed in all_patterns() {
        let all_block = [BLOCK; MAX_MOVES];
        assert!(!boss_win(&seed, &all_block));
    }
}

#[test]
fn no_single_move_list_wins_on_all_243_patterns() {
    let patterns = all_patterns();
    let mut tested = 0usize;
    // A win needs exactly 7 attacks (7 * 20 = 140) and the last move must be an attack.
    for len in 7..=MAX_MOVES {
        // Choose positions of the first 6 attacks among turns 0..len-1; turn len-1 is the 7th.
        let first = len - 1;
        let total_masks = 1u32 << first;
        for mask in 0..total_masks {
            if mask.count_ones() as usize != 6 {
                continue;
            }
            let mut moves = [BLOCK; MAX_MOVES];
            moves[len - 1] = ATTACK;
            for (i, slot) in moves.iter_mut().enumerate().take(first) {
                if mask & (1 << i) != 0 {
                    *slot = ATTACK;
                }
            }
            tested += 1;
            let wins_all = patterns
                .iter()
                .all(|seed| boss_win(seed, &moves[..len]));
            assert!(
                !wins_all,
                "move list {:?} won on all heavy patterns",
                &moves[..len]
            );
        }
    }
    assert!(tested > 0);
}

#[test]
fn rejects_bad_inputs() {
    let env = Env::default();
    let contract_id = env.register(BossRules, ());
    let client = BossRulesClient::new(&env, &contract_id);
    let player = Address::generate(&env);

    // Empty.
    assert!(!client.verify(&player, &1, &Vec::new(&env)));
    // More than 14 moves.
    let mut big = Vec::new(&env);
    for _ in 0..15 {
        big.push_back(ATTACK);
    }
    assert!(!client.verify(&player, &1, &big));
    // Unknown move value.
    let mut unknown = Vec::new(&env);
    unknown.push_back(2);
    assert!(!client.verify(&player, &1, &unknown));
    // Unfinished fight (one attack only).
    let mut one = Vec::new(&env);
    one.push_back(ATTACK);
    assert!(!client.verify(&player, &1, &one));
}

#[test]
fn rejects_moves_after_victory() {
    // Build a real winning list for a generated player, then append a move.
    let env = Env::default();
    let contract_id = env.register(BossRules, ());
    let client = BossRulesClient::new(&env, &contract_id);
    let player = Address::generate(&env);
    let quest_id = 3u32;
    let seed = compute_seed(&env, &player, quest_id);
    let win = winning_strategy(&seed);
    let lint = |v: &std::vec::Vec<u32>| {
        let mut out = Vec::new(&env);
        for &m in v {
            out.push_back(m);
        }
        out
    };
    let good = lint(&win);
    assert!(client.verify(&player, &quest_id, &good));
    let mut extra = win.clone();
    extra.push(ATTACK);
    assert!(!client.verify(&player, &quest_id, &lint(&extra)));
}

#[test]
fn vectors_from_shared_json_match_contract() {
    let raw = include_str!("../../../shared/vectors.json");
    let json: serde_json::Value = serde_json::from_str(raw).expect("valid vectors json");
    let env = Env::default();
    let contract_id = env.register(BossRules, ());
    let client = BossRulesClient::new(&env, &contract_id);

    let seeds = json["seedVectors"].as_array().expect("seedVectors");
    assert!(!seeds.is_empty());
    for v in seeds {
        let player = Address::from_str(&env, v["player"].as_str().unwrap());
        let quest_id = v["questId"].as_u64().unwrap() as u32;
        let seed = compute_seed(&env, &player, quest_id);
        let hex: std::string::String = seed
            .iter()
            .map(|b| std::format!("{:02x}", b))
            .collect();
        assert_eq!(hex, v["seed"].as_str().unwrap(), "seed mismatch");
    }

    let vectors = json["bossVectors"].as_array().expect("bossVectors");
    assert!(!vectors.is_empty());
    for v in vectors {
        let player = Address::from_str(&env, v["player"].as_str().unwrap());
        let quest_id = v["questId"].as_u64().unwrap() as u32;
        let expected = v["expected"].as_bool().unwrap();
        let mut moves = Vec::new(&env);
        for m in v["moves"].as_array().unwrap() {
            moves.push_back(m.as_u64().unwrap() as u32);
        }
        assert_eq!(
            client.verify(&player, &quest_id, &moves),
            expected,
            "boss vector '{}' mismatch",
            v["name"].as_str().unwrap_or("?")
        );
    }
}
