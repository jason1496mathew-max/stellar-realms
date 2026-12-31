extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, Vec};

fn mask_solution(seed: &[u8; 32]) -> std::vec::Vec<u32> {
    let mask = target_mask(seed);
    (0..RUNES as u32)
        .filter(|i| mask & (1 << i) != 0)
        .collect()
}

/// Builds a round-aware move list: [MOVE_MARKER, runes..., round].
fn encode_moves(env: &Env, runes: &[u32], round: u32) -> Vec<u32> {
    let mut out = Vec::new(env);
    out.push_back(MOVE_MARKER);
    for &r in runes {
        out.push_back(r);
    }
    out.push_back(round);
    out
}

/// Returns a round with a target that differs from `target`.
fn round_with_other_target(
    env: &Env,
    player: &Address,
    quest_id: u32,
    start: u32,
    target: u32,
) -> u32 {
    let mut round = start;
    while puzzle_target(&compute_round_seed(env, player, quest_id, round)) == target {
        round += 1;
    }
    round
}

#[test]
fn every_round_seed_is_solvable_by_the_mask() {
    let env = Env::default();
    let contract_id = env.register(PuzzleRules, ());
    let client = PuzzleRulesClient::new(&env, &contract_id);
    for counter in 0u32..200 {
        let player = Address::generate(&env);
        let quest_id = counter + 1;
        let round = counter.wrapping_mul(2654435761);
        let seed = compute_round_seed(&env, &player, quest_id, round);
        let moves = mask_solution(&seed);
        assert!(!moves.is_empty());
        assert!(moves.len() <= RUNES);
        assert!(puzzle_win(&seed, &moves));
        // Bit 0 and bit 7 are always in the mask.
        assert!(moves.contains(&0));
        assert!(moves.contains(&7));
        assert!(client.verify(&player, &quest_id, &encode_moves(&env, &moves, round)));
    }
}

#[test]
fn rune_values_and_target_follow_the_spec() {
    let mut seed = [0u8; 32];
    for (i, slot) in seed.iter_mut().enumerate() {
        *slot = i as u8;
    }
    let values = rune_values(&seed);
    for (i, v) in values.iter().enumerate() {
        assert_eq!(*v, 1 + (i as u32) % 20);
    }
    // seed[8] = 8 -> mask = 8 | 0x81 = 0x89 -> bits 0, 3, 7.
    assert_eq!(target_mask(&seed), 0x89);
    let expected = values[0] + values[3] + values[7];
    assert_eq!(puzzle_target(&seed), expected);
    assert!(puzzle_win(&seed, &[0, 3, 7]));
    assert!(puzzle_win(&seed, &[7, 3, 0]));
    assert!(!puzzle_win(&seed, &[0, 3]));
    assert!(!puzzle_win(&seed, &[0, 3, 7, 1]));
}

#[test]
fn different_rounds_give_different_targets() {
    let env = Env::default();
    let player = Address::generate(&env);
    let quest_id = 2u32;
    let seed_a = compute_round_seed(&env, &player, quest_id, 100);
    let target_a = puzzle_target(&seed_a);
    let round_b = round_with_other_target(&env, &player, quest_id, 101, target_a);
    let seed_b = compute_round_seed(&env, &player, quest_id, round_b);
    assert_ne!(seed_a, seed_b);
    assert_ne!(puzzle_target(&seed_b), target_a);

    // The old solution fails when it is submitted with the new round.
    let solution_a = mask_solution(&seed_a);
    let contract_id = env.register(PuzzleRules, ());
    let client = PuzzleRulesClient::new(&env, &contract_id);
    assert!(client.verify(&player, &quest_id, &encode_moves(&env, &solution_a, 100)));
    assert!(!client.verify(&player, &quest_id, &encode_moves(&env, &solution_a, round_b)));

    // The contract ignores a fake target: only the moves and the round count.
    let solution_b = mask_solution(&seed_b);
    assert!(client.verify(&player, &quest_id, &encode_moves(&env, &solution_b, round_b)));
}

#[test]
fn rejects_bad_inputs() {
    let env = Env::default();
    let contract_id = env.register(PuzzleRules, ());
    let client = PuzzleRulesClient::new(&env, &contract_id);
    let player = Address::generate(&env);
    let quest_id = 2u32;
    let round = 7u32;

    // Empty moves.
    assert!(!client.verify(&player, &quest_id, &Vec::new(&env)));

    let seed = compute_round_seed(&env, &player, quest_id, round);
    let solution = mask_solution(&seed);

    // Legacy moves without the marker are rejected.
    let mut legacy = Vec::new(&env);
    for &m in &solution {
        legacy.push_back(m);
    }
    assert!(!client.verify(&player, &quest_id, &legacy));

    // Marker only.
    let marker_only = encode_moves(&env, &[], round);
    assert!(!client.verify(&player, &quest_id, &marker_only));

    // Marker without enough elements.
    let mut short = Vec::new(&env);
    short.push_back(MOVE_MARKER);
    short.push_back(round);
    assert!(!client.verify(&player, &quest_id, &short));

    // More than 8 runes.
    let too_many = encode_moves(&env, &[0, 1, 2, 3, 4, 5, 6, 7, 0], round);
    assert!(!client.verify(&player, &quest_id, &too_many));

    // Unknown rune index.
    let unknown = encode_moves(&env, &[8], round);
    assert!(!client.verify(&player, &quest_id, &unknown));

    // Duplicate rune index.
    let dup = solution[0];
    let mut with_dup = solution.clone();
    with_dup.push(dup);
    assert!(!client.verify(&player, &quest_id, &encode_moves(&env, &with_dup, round)));

    // Wrong sum.
    let mut wrong = solution.clone();
    wrong.pop();
    assert!(!client.verify(&player, &quest_id, &encode_moves(&env, &wrong, round)));
}

#[test]
fn wrong_round_nonce_is_rejected() {
    let env = Env::default();
    let contract_id = env.register(PuzzleRules, ());
    let client = PuzzleRulesClient::new(&env, &contract_id);
    let player = Address::generate(&env);
    let quest_id = 2u32;
    let round = 555u32;
    let seed = compute_round_seed(&env, &player, quest_id, round);
    let solution = mask_solution(&seed);
    let target = puzzle_target(&seed);
    let other_round = round_with_other_target(&env, &player, quest_id, round + 1, target);

    assert!(client.verify(&player, &quest_id, &encode_moves(&env, &solution, round)));
    assert!(!client.verify(&player, &quest_id, &encode_moves(&env, &solution, other_round)));
}

#[test]
fn vectors_from_shared_json_match_contract() {
    let raw = include_str!("../../../shared/vectors.json");
    let json: serde_json::Value = serde_json::from_str(raw).expect("valid vectors json");
    let env = Env::default();
    let contract_id = env.register(PuzzleRules, ());
    let client = PuzzleRulesClient::new(&env, &contract_id);

    let seeds = json["puzzleSeedVectors"].as_array().expect("puzzleSeedVectors");
    assert!(!seeds.is_empty());
    for v in seeds {
        let player = Address::from_str(&env, v["player"].as_str().unwrap());
        let quest_id = v["questId"].as_u64().unwrap() as u32;
        let round = v["round"].as_u64().unwrap() as u32;
        let seed = compute_round_seed(&env, &player, quest_id, round);
        let hex: std::string::String = seed
            .iter()
            .map(|b| std::format!("{:02x}", b))
            .collect();
        assert_eq!(hex, v["seed"].as_str().unwrap(), "round seed mismatch");
    }

    let vectors = json["puzzleVectors"].as_array().expect("puzzleVectors");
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
            "puzzle vector '{}' mismatch",
            v["name"].as_str().unwrap_or("?")
        );
    }
}
