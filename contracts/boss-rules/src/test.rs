extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, Vec};

fn winning_moves(seed: &[u8; 32]) -> std::vec::Vec<u32> {
    let mut buf = [0u32; MAX_TICKS];
    let len = solver_moves(seed, &mut buf);
    assert!(len > 0, "solver found no win for seed {:?}", &seed[..5]);
    buf[..len].to_vec()
}

fn seed_for_pattern(pattern: usize) -> [u8; 32] {
    // Small values in the first five bytes: start dir, light phase and heavy phase.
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

fn pseudo_seeds(count: usize) -> std::vec::Vec<[u8; 32]> {
    let mut out = std::vec::Vec::new();
    let mut x: u32 = 0x1234_5678;
    for _ in 0..count {
        let mut seed = [0u8; 32];
        for byte in seed.iter_mut() {
            x ^= x << 13;
            x ^= x >> 17;
            x ^= x << 5;
            *byte = (x & 0xff) as u8;
        }
        out.push(seed);
    }
    out
}

#[test]
fn solver_wins_on_all_243_small_patterns() {
    for seed in all_patterns() {
        let moves = winning_moves(&seed);
        assert!(moves.len() <= MAX_TICKS);
        assert!(boss_win(&seed, &moves));
        let sim = simulate_boss(&seed, &moves);
        assert!(sim.won);
        assert_eq!(sim.boss_hp, 0);
        assert!(sim.player_hp > 0);
        assert_eq!(sim.ticks as usize, moves.len());
    }
}

#[test]
fn solver_wins_on_pseudo_random_seeds() {
    for seed in pseudo_seeds(60) {
        let moves = winning_moves(&seed);
        assert!(boss_win(&seed, &moves), "solver lost for {:?}", &seed[..8]);
    }
}

#[test]
fn idling_and_firing_without_dodging_always_lose() {
    for seed in pseudo_seeds(20) {
        let idle = [0u32; MAX_TICKS];
        assert!(!boss_win(&seed, &idle));
        // Light fire every tick, never move away.
        let light = [1u32; MAX_TICKS];
        assert!(!boss_win(&seed, &light));
    }
}

#[test]
fn winning_trace_for_one_seed_fails_for_another() {
    let a = seed_for_pattern(0);
    let mut b = a;
    b[0] = 1; // The boss starts moving the other way.
    let moves = winning_moves(&a);
    assert!(boss_win(&a, &moves));
    assert!(!boss_win(&b, &moves));
}

#[test]
fn special_needs_30_points_and_recoil_blocks_fire() {
    let seed = [0u8; 32];
    let mut state = new_fight(&seed);
    let mut events = TickEvents::default();
    // Special with no points: nothing fires, no points spent, no recoil.
    step_fight(&mut state, FIRE_SPECIAL, &mut events);
    assert_eq!(events.player_fire, 0);
    assert_eq!(state.points, 0);
    assert_eq!(state.recoil, 0);
    assert_eq!(state.p_len, 0);

    // Light fire: 20 ticks of recoil. A second trigger inside recoil does nothing.
    let mut s2 = new_fight(&seed);
    step_fight(&mut s2, FIRE_LIGHT, &mut events);
    assert_eq!(events.player_fire, 1);
    assert_eq!(s2.recoil, LIGHT_RECOIL);
    for _ in 0..LIGHT_RECOIL - 1 {
        step_fight(&mut s2, FIRE_LIGHT, &mut events);
        assert_eq!(events.player_fire, 0);
    }
    step_fight(&mut s2, FIRE_LIGHT, &mut events);
    assert_eq!(events.player_fire, 1);
}

#[test]
fn rejects_bad_inputs() {
    let env = Env::default();
    let contract_id = env.register(BossRules, ());
    let client = BossRulesClient::new(&env, &contract_id);
    let player = Address::generate(&env);
    let seed = compute_seed(&env, &player, 1);
    let win = winning_moves(&seed);
    let lint = |v: &[u32]| {
        let mut out = Vec::new(&env);
        for &m in v {
            out.push_back(m);
        }
        out
    };

    // The winning trace is accepted.
    assert!(client.verify(&player, &1, &lint(&win)));

    // Empty.
    assert!(!client.verify(&player, &1, &Vec::new(&env)));
    // More than MAX_TICKS moves.
    let mut big = Vec::new(&env);
    for i in 0..=MAX_TICKS {
        big.push_back(win[i % win.len()]);
    }
    assert!(!client.verify(&player, &1, &big));
    // Unknown action value.
    assert!(!client.verify(&player, &1, &lint(&[ACTION_COUNT])));
    assert!(!client.verify(&player, &1, &lint(&[u32::MAX])));
    // Unfinished fight.
    assert!(!client.verify(&player, &1, &lint(&win[..win.len() - 1])));
    // A move after victory.
    let mut extra = win.clone();
    extra.push(0);
    assert!(!client.verify(&player, &1, &lint(&extra)));
    // Losing list: idle for the whole time limit.
    assert!(!client.verify(&player, &1, &lint(&[0u32; MAX_TICKS])));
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
