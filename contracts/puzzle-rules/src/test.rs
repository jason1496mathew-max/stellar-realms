extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, Vec};

fn mask_solution(seed: &[u8; 32]) -> std::vec::Vec<u32> {
    let mask = target_mask(seed);
    (0..RUNES as u32)
        .filter(|i| mask & (1 << i) != 0)
        .collect()
}

#[test]
fn every_seed_is_solvable_by_the_mask() {
    let env = Env::default();
    for counter in 0u32..200 {
        let seed = compute_seed(&env, &Address::generate(&env), counter + 1);
        let moves = mask_solution(&seed);
        assert!(!moves.is_empty());
        assert!(moves.len() <= RUNES);
        assert!(puzzle_win(&seed, &moves));
        // Bit 0 and bit 7 are always in the mask.
        assert!(moves.contains(&0));
        assert!(moves.contains(&7));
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
fn rejects_bad_inputs() {
    let env = Env::default();
    let contract_id = env.register(PuzzleRules, ());
    let client = PuzzleRulesClient::new(&env, &contract_id);
    let player = Address::generate(&env);
    let quest_id = 2u32;

    assert!(!client.verify(&player, &quest_id, &Vec::new(&env)));

    // More than 8 moves.
    let mut big = Vec::new(&env);
    for i in 0..9u32 {
        big.push_back(i % 8);
    }
    assert!(!client.verify(&player, &quest_id, &big));

    // Unknown rune index.
    let mut unknown = Vec::new(&env);
    unknown.push_back(8);
    assert!(!client.verify(&player, &quest_id, &unknown));

    // Duplicate rune index.
    let seed = compute_seed(&env, &player, quest_id);
    let solution = mask_solution(&seed);
    let dup = solution[0];
    let mut with_dup = Vec::new(&env);
    for &m in &solution {
        with_dup.push_back(m);
    }
    with_dup.push_back(dup);
    assert!(!client.verify(&player, &quest_id, &with_dup));

    // Wrong sum.
    let mut wrong = Vec::new(&env);
    wrong.push_back(0);
    assert!(!client.verify(&player, &quest_id, &wrong));
}

#[test]
fn vectors_from_shared_json_match_contract() {
    let raw = include_str!("../../../shared/vectors.json");
    let json: serde_json::Value = serde_json::from_str(raw).expect("valid vectors json");
    let env = Env::default();
    let contract_id = env.register(PuzzleRules, ());
    let client = PuzzleRulesClient::new(&env, &contract_id);

    let seeds = json["seedVectors"].as_array().expect("seedVectors");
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
