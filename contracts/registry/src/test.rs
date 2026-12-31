extern crate std;

use super::*;
use soroban_sdk::testutils::{Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::{contract, contractimpl, Address, Env, Event, IntoVal, String, Val, Vec};

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

fn setup<'a>(env: &'a Env) -> (Address, Address, Address, RegistryClient<'a>) {
    env.mock_all_auths();
    let admin = Address::generate(env);
    let token_admin = Address::generate(env);
    let token_contract = env.register_stellar_asset_contract_v2(token_admin);
    let token = token_contract.address();
    let registry = env.register(Registry, (admin.clone(), token.clone()));
    let client = RegistryClient::new(env, &registry);
    (admin, token, registry, client)
}

fn mint(env: &Env, token: &Address, to: &Address, amount: i128) {
    StellarAssetClient::new(env, token).mint(to, &amount);
}

fn balance(env: &Env, token: &Address, who: &Address) -> i128 {
    TokenClient::new(env, token).balance(who)
}

fn to_vec32(env: &Env, values: &[u32]) -> Vec<u32> {
    let mut out = Vec::new(env);
    for &v in values {
        out.push_back(v);
    }
    out
}

fn vec_to_std(v: &Vec<u32>) -> std::vec::Vec<u32> {
    let mut out = std::vec::Vec::new();
    for i in 0..v.len() {
        out.push(v.get_unchecked(i));
    }
    out
}

/// Winning trace for a seed, built by the solver bot in the boss rules crate.
fn boss_winning_moves(seed: &[u8; 32]) -> std::vec::Vec<u32> {
    let mut buf = [0u32; boss_rules::MAX_TICKS];
    let len = boss_rules::solver_moves(seed, &mut buf);
    assert!(len > 0, "no winning boss trace found");
    buf[..len].to_vec()
}

fn register_boss_quest(env: &Env, client: &RegistryClient, creator: &Address) -> (u32, Address) {
    let rules = env.register(boss_rules::BossRules, ());
    let id = client.register_quest(creator, &rules, &String::from_str(env, "Stellar Realms"));
    (id, rules)
}

fn register_puzzle_quest(env: &Env, client: &RegistryClient, creator: &Address) -> (u32, Address) {
    let rules = env.register(puzzle_rules::PuzzleRules, ());
    let id = client.register_quest(creator, &rules, &String::from_str(env, "Rune Sum"));
    (id, rules)
}

/// Round-aware puzzle moves: [MOVE_MARKER, runes..., round].
fn puzzle_solution(env: &Env, player: &Address, quest_id: u32, round: u32) -> Vec<u32> {
    let seed = puzzle_rules::compute_round_seed(env, player, quest_id, round);
    let mask = puzzle_rules::target_mask(&seed);
    let mut moves = std::vec::Vec::new();
    moves.push(puzzle_rules::MOVE_MARKER);
    for i in 0..8u32 {
        if mask & (1 << i) != 0 {
            moves.push(i);
        }
    }
    moves.push(round);
    to_vec32(env, &moves)
}

/// Claim a winning boss item for `player` on a new quest. Returns (quest_id, item_id).
fn claim_boss_item(env: &Env, client: &RegistryClient) -> (u32, u32) {
    let creator = Address::generate(env);
    let player = Address::generate(env);
    let (quest_id, _rules) = register_boss_quest(env, client, &creator);
    let seed = boss_rules::compute_seed(env, &player, quest_id);
    let moves = to_vec32(env, &boss_winning_moves(&seed));
    let item_id = client.claim(&player, &quest_id, &moves);
    (quest_id, item_id)
}

/// Check that `event` was emitted by `registry`.
/// In soroban-sdk 30, each contract call clears the event buffer, so call this
/// immediately after the call that should emit the event.
fn assert_event<E: Event>(env: &Env, registry: &Address, event: &E) {
    let expected = event.to_xdr(env, registry);
    let actual = env.events().all().filter_by_contract(registry);
    assert!(
        actual.events().iter().any(|e| e == &expected),
        "expected event was not emitted"
    );
}

/// Type returned by `RegistryClient::try_claim` (soroban-sdk 30 generated client).
type ClaimResult = Result<
    Result<u32, soroban_sdk::ConversionError>,
    Result<RegistryError, soroban_sdk::InvokeError>,
>;

fn assert_invalid(res: ClaimResult) {
    assert!(
        matches!(&res, Err(Ok(RegistryError::InvalidMoves))),
        "expected InvalidMoves, got {:?}",
        res
    );
}

// ---------------------------------------------------------------------------
// rules contracts used to prove the registry is game agnostic
// ---------------------------------------------------------------------------

#[contract]
struct AcceptAllRules;

#[contractimpl]
impl AcceptAllRules {
    pub fn verify(_env: Env, _player: Address, _quest_id: u32, _moves: Vec<u32>) -> bool {
        true
    }
}

#[contract]
struct RejectAllRules;

#[contractimpl]
impl RejectAllRules {
    pub fn verify(_env: Env, _player: Address, _quest_id: u32, _moves: Vec<u32>) -> bool {
        false
    }
}

#[contract]
struct PanicRules;

#[contractimpl]
impl PanicRules {
    pub fn verify(_env: Env, _player: Address, _quest_id: u32, _moves: Vec<u32>) -> bool {
        panic!("rules contract failed")
    }
}

// ---------------------------------------------------------------------------
// registration
// ---------------------------------------------------------------------------

#[test]
fn register_quest_starts_unverified_and_admin_can_verify() {
    let env = Env::default();
    let (admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let rules = env.register(boss_rules::BossRules, ());

    let id = client.register_quest(&creator, &rules, &String::from_str(&env, "Boss"));
    assert_eq!(id, 1);
    let quest = client.get_quest(&id);
    assert_eq!(quest.id, 1);
    assert_eq!(quest.creator, creator);
    assert_eq!(quest.rules, rules);
    assert_eq!(quest.title, String::from_str(&env, "Boss"));
    assert!(!quest.verified);

    client.set_verified(&id, &true);
    assert!(client.get_quest(&id).verified);
    client.set_verified(&id, &false);
    assert!(!client.get_quest(&id).verified);

    // Quest ids increment.
    let id2 = client.register_quest(&creator, &rules, &String::from_str(&env, "Second"));
    assert_eq!(id2, 2);
    let _ = admin;
}

#[test]
fn second_quest_does_not_reuse_first_id() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let (q1, _) = register_boss_quest(&env, &client, &creator);
    let (q2, _) = register_puzzle_quest(&env, &client, &creator);
    assert_eq!(q1, 1);
    assert_eq!(q2, 2);
}

// ---------------------------------------------------------------------------
// claiming
// ---------------------------------------------------------------------------

#[test]
fn winning_boss_claim_mints_item() {
    let env = Env::default();
    env.ledger().set_timestamp(1_700_000_000);
    let (_admin, _token, registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let (quest_id, rules) = register_boss_quest(&env, &client, &creator);

    let seed = boss_rules::compute_seed(&env, &player, quest_id);
    let moves = boss_winning_moves(&seed);
    assert!(moves.len() <= boss_rules::MAX_TICKS);
    let moves_vec = to_vec32(&env, &moves);

    let item_id = client.claim(&player, &quest_id, &moves_vec);
    assert_eq!(item_id, 1);

    // Check events and auths right after claim: later contract calls replace them.
    assert_event(
        &env,
        &registry,
        &ClaimEvent {
            player: player.clone(),
            quest_id,
            item_id,
        },
    );

    // The player's auth was required by claim.
    let auths = env.auths();
    assert!(
        auths.iter().any(|(addr, _)| addr == &player),
        "player auth was not required"
    );

    let item = client.get_item(&item_id);
    assert_eq!(item.id, 1);
    assert_eq!(item.quest_id, quest_id);
    assert_eq!(item.rules, rules);
    assert_eq!(item.original_earner, player);
    assert_eq!(item.owner, player);
    assert_eq!(item.timestamp, 1_700_000_000);
    assert_eq!(item.moves, moves_vec);
    assert_eq!(item.history.len(), 1);
    assert_eq!(item.history.get(0).unwrap(), player);
}

#[test]
fn losing_empty_oversized_unknown_unfinished_and_after_victory_moves_are_rejected() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let (quest_id, _rules) = register_boss_quest(&env, &client, &creator);
    let seed = boss_rules::compute_seed(&env, &player, quest_id);
    let win = boss_winning_moves(&seed);

    // Losing: idle for the whole time limit.
    let losing = to_vec32(&env, &[0u32; boss_rules::MAX_TICKS]);
    assert_invalid(client.try_claim(&player, &quest_id, &losing));

    // Empty.
    assert_invalid(client.try_claim(&player, &quest_id, &Vec::new(&env)));

    // Oversized: one move more than the limit.
    let mut big = Vec::new(&env);
    for _ in 0..=boss_rules::MAX_TICKS {
        big.push_back(0u32);
    }
    assert_invalid(client.try_claim(&player, &quest_id, &big));

    // Unknown move value.
    let mut unknown = Vec::new(&env);
    unknown.push_back(boss_rules::ACTION_COUNT);
    assert_invalid(client.try_claim(&player, &quest_id, &unknown));

    // Unfinished: winning list without its last move.
    let unfinished = to_vec32(&env, &win[..win.len() - 1]);
    assert_invalid(client.try_claim(&player, &quest_id, &unfinished));

    // Moves after victory.
    let mut after = win.clone();
    after.push(0);
    let after_vec = to_vec32(&env, &after);
    assert_invalid(client.try_claim(&player, &quest_id, &after_vec));

    // No item was created by any rejected attempt.
    assert!(matches!(
        client.try_get_item(&1u32),
        Err(Ok(RegistryError::ItemNotFound))
    ));
    // The next item id is still 1.
    let item_id = client.claim(&player, &quest_id, &to_vec32(&env, &win));
    assert_eq!(item_id, 1);
}

#[test]
fn same_wallet_can_repeat_a_claim_and_other_wallets_can_claim() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let other = Address::generate(&env);
    let (quest_id, _rules) = register_boss_quest(&env, &client, &creator);
    let seed = boss_rules::compute_seed(&env, &player, quest_id);
    let moves = to_vec32(&env, &boss_winning_moves(&seed));

    let first = client.claim(&player, &quest_id, &moves);
    assert_eq!(first, 1);

    // The same wallet can win the same quest again and mint another copy.
    let second = client.claim(&player, &quest_id, &moves);
    assert_eq!(second, 2);
    let repeated = client.get_item(&second);
    assert_eq!(repeated.quest_id, quest_id);
    assert_eq!(repeated.owner, player);
    assert_eq!(repeated.original_earner, player);

    // A losing claim still mints nothing, even after an earlier win.
    let losing = to_vec32(&env, &[0u32; boss_rules::MAX_TICKS]);
    assert_invalid(client.try_claim(&player, &quest_id, &losing));
    assert!(matches!(
        client.try_get_item(&3u32),
        Err(Ok(RegistryError::ItemNotFound))
    ));

    // A different wallet can win its own item on the same quest.
    let other_seed = boss_rules::compute_seed(&env, &other, quest_id);
    let other_moves = to_vec32(&env, &boss_winning_moves(&other_seed));
    let third = client.claim(&other, &quest_id, &other_moves);
    assert_eq!(third, 3);

    // The same wallet can claim on a different quest.
    let (quest2, _rules2) = register_puzzle_quest(&env, &client, &creator);
    let fourth = client.claim(&player, &quest2, &puzzle_solution(&env, &player, quest2, 5));
    assert_eq!(fourth, 4);
}

#[test]
fn claim_without_player_auth_fails() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let (quest_id, _rules) = register_boss_quest(&env, &client, &creator);
    let seed = boss_rules::compute_seed(&env, &player, quest_id);
    let moves = to_vec32(&env, &boss_winning_moves(&seed));

    // Remove all authorizations: the player's auth is now missing.
    env.mock_auths(&[]);
    let res = client.try_claim(&player, &quest_id, &moves);
    assert!(res.is_err(), "claim without player auth must fail");

    // No item was created.
    let item = client.try_get_item(&1u32);
    assert!(matches!(item, Err(Ok(RegistryError::ItemNotFound))));
}

#[test]
fn fixed_pair_of_players_a_moves_fail_for_b_both_games() {
    let raw = include_str!("../../../shared/vectors.json");
    let json: serde_json::Value = serde_json::from_str(raw).expect("valid vectors json");
    let pairs = json["pairVectors"].as_array().expect("pairVectors");
    assert_eq!(pairs.len(), 2);

    for pair in pairs.iter() {
        // Fresh env per pair: the registry quest id is always 1, like the vector.
        let env = Env::default();
        let (_admin, _token, _registry, client) = setup(&env);
        let creator = Address::generate(&env);
        let game = pair["game"].as_str().unwrap();
        let a = Address::from_str(&env, pair["playerA"].as_str().unwrap());
        let b = Address::from_str(&env, pair["playerB"].as_str().unwrap());
        let quest_id = pair["questId"].as_u64().unwrap() as u32;
        let moves = to_vec32(
            &env,
            &pair["movesA"]
                .as_array()
                .unwrap()
                .iter()
                .map(|m| m.as_u64().unwrap() as u32)
                .collect::<std::vec::Vec<u32>>(),
        );

        let rules = if game == "boss" {
            env.register(boss_rules::BossRules, ())
        } else {
            env.register(puzzle_rules::PuzzleRules, ())
        };
        let id = client.register_quest(&creator, &rules, &String::from_str(&env, "Pair Quest"));
        assert_eq!(id, quest_id, "registry quest id must match vector");

        // A's moves win for A.
        let item_a = client.claim(&a, &quest_id, &moves);
        assert_eq!(item_a, 1);

        // The same moves fail for B.
        let res_b = client.try_claim(&b, &quest_id, &moves);
        assert!(
            matches!(res_b, Err(Ok(RegistryError::InvalidMoves))),
            "A's moves must fail for B on {}",
            game
        );
        assert!(matches!(
            client.try_get_item(&2u32),
            Err(Ok(RegistryError::ItemNotFound))
        ));
    }
}

#[test]
fn new_rules_contract_works_without_registry_change() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let moves = to_vec32(&env, &[0, 1, 0]);

    // A brand new rules contract that accepts anything.
    let accept = env.register(AcceptAllRules, ());
    let q_accept = client.register_quest(&creator, &accept, &String::from_str(&env, "Accept"));
    let item = client.claim(&player, &q_accept, &moves);
    assert_eq!(item, 1);

    // A rules contract that rejects anything.
    let reject = env.register(RejectAllRules, ());
    let q_reject = client.register_quest(&creator, &reject, &String::from_str(&env, "Reject"));
    assert_invalid(client.try_claim(&player, &q_reject, &moves));

    // A rules contract that panics is treated as a rejection, not a crash.
    let panic_rules = env.register(PanicRules, ());
    let q_panic = client.register_quest(&creator, &panic_rules, &String::from_str(&env, "Panic"));
    assert_invalid(client.try_claim(&player, &q_panic, &moves));

    // Only the accepted quest minted an item.
    assert!(matches!(
        client.try_get_item(&2u32),
        Err(Ok(RegistryError::ItemNotFound))
    ));
}

#[test]
fn puzzle_quest_claims_through_registry() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let (quest_id, _rules) = register_puzzle_quest(&env, &client, &creator);
    let round = 7u32;
    let solution = puzzle_solution(&env, &player, quest_id, round);
    let solution_std = vec_to_std(&solution);
    // Wrong sum is rejected: drop one rune but keep the marker and the round.
    let mut wrong = solution_std.clone();
    wrong.remove(1);
    assert_invalid(client.try_claim(&player, &quest_id, &to_vec32(&env, &wrong)));
    // Legacy moves without the marker are rejected.
    let legacy = to_vec32(&env, &[0u32, 1, 7]);
    assert_invalid(client.try_claim(&player, &quest_id, &legacy));
    // Correct round-aware solution mints and stores the full move list.
    let item_id = client.claim(&player, &quest_id, &solution);
    let item = client.get_item(&item_id);
    assert_eq!(vec_to_std(&item.moves), solution_std);
}

#[test]
fn puzzle_repeat_claims_with_new_rounds_mint_new_items() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let (quest_id, _rules) = register_puzzle_quest(&env, &client, &creator);

    let round_a = 101u32;
    let seed_a = puzzle_rules::compute_round_seed(&env, &player, quest_id, round_a);
    let target_a = puzzle_rules::puzzle_target(&seed_a);
    let mut round_b = 202u32;
    while puzzle_rules::puzzle_target(&puzzle_rules::compute_round_seed(
        &env, &player, quest_id, round_b,
    )) == target_a
    {
        round_b += 1;
    }

    let items_before = client.get_item_count();
    let first_moves = puzzle_solution(&env, &player, quest_id, round_a);
    let second_moves = puzzle_solution(&env, &player, quest_id, round_b);

    // The same wallet claims twice with two different rounds and gets two items.
    let first = client.claim(&player, &quest_id, &first_moves);
    let second = client.claim(&player, &quest_id, &second_moves);
    assert_eq!(client.get_item_count(), items_before + 2);
    assert_ne!(first, second);
    assert_ne!(vec_to_std(&first_moves), vec_to_std(&second_moves));

    // Old moves re-labelled with the new round are rejected.
    let mut stale = vec_to_std(&first_moves);
    let last = stale.len() - 1;
    stale[last] = round_b;
    assert_invalid(client.try_claim(&player, &quest_id, &to_vec32(&env, &stale)));

    // An incorrect nonce fails: keep the runes but change the round.
    let seed_b = puzzle_rules::compute_round_seed(&env, &player, quest_id, round_b);
    let target_b = puzzle_rules::puzzle_target(&seed_b);
    let mut wrong_round = round_b + 1;
    while puzzle_rules::puzzle_target(&puzzle_rules::compute_round_seed(
        &env, &player, quest_id, wrong_round,
    )) == target_b
    {
        wrong_round += 1;
    }
    let mut wrong = vec_to_std(&second_moves);
    let second_last = wrong.len() - 1;
    wrong[second_last] = wrong_round;
    assert_invalid(client.try_claim(&player, &quest_id, &to_vec32(&env, &wrong)));
}

#[test]
fn failed_attempts_are_unlimited_and_spend_no_xlm() {
    let env = Env::default();
    let (_admin, token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let (quest_id, _rules) = register_boss_quest(&env, &client, &creator);

    // The player has no XLM and can still try as many times as they like.
    assert_eq!(balance(&env, &token, &player), 0);
    let losing = to_vec32(&env, &[0u32; boss_rules::MAX_TICKS]);
    for _ in 0..20 {
        assert_invalid(client.try_claim(&player, &quest_id, &losing));
    }
    assert_eq!(balance(&env, &token, &player), 0);
    assert_eq!(client.get_item_count(), 0);

    // A free retry with the winning moves mints the item; no XLM is spent.
    let seed = boss_rules::compute_seed(&env, &player, quest_id);
    let winning = to_vec32(&env, &boss_winning_moves(&seed));
    let item_id = client.claim(&player, &quest_id, &winning);
    assert_eq!(item_id, 1);
    assert_eq!(client.get_item_count(), 1);
    assert_eq!(balance(&env, &token, &player), 0);

    let item = client.get_item(&item_id);
    assert_eq!(item.owner, player);
    assert_eq!(item.original_earner, player);
}

#[test]
fn each_puzzle_level_and_boss_awards_a_different_item() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);

    // Two puzzle levels are two quests on the same rules contract.
    let (puzzle1, rules1) = register_puzzle_quest(&env, &client, &creator);
    let (puzzle2, rules2) = register_puzzle_quest(&env, &client, &creator);
    let (boss, rules_boss) = register_boss_quest(&env, &client, &creator);

    let item1 = client.claim(&player, &puzzle1, &puzzle_solution(&env, &player, puzzle1, 11));
    let item2 = client.claim(&player, &puzzle2, &puzzle_solution(&env, &player, puzzle2, 12));
    let seed = boss_rules::compute_seed(&env, &player, boss);
    let item3 = client.claim(&player, &boss, &to_vec32(&env, &boss_winning_moves(&seed)));

    assert_eq!((item1, item2, item3), (1, 2, 3));
    assert_eq!(client.get_item_count(), 3);

    let i1 = client.get_item(&item1);
    let i2 = client.get_item(&item2);
    let i3 = client.get_item(&item3);
    assert_eq!(i1.quest_id, puzzle1);
    assert_eq!(i2.quest_id, puzzle2);
    assert_eq!(i3.quest_id, boss);
    assert_eq!(i1.rules, rules1);
    assert_eq!(i2.rules, rules2);
    assert_eq!(i3.rules, rules_boss);
    assert_eq!(i1.owner, player);
    assert_eq!(i2.owner, player);
    assert_eq!(i3.owner, player);
    assert_eq!(i1.original_earner, player);
    assert_eq!(i2.original_earner, player);
    assert_eq!(i3.original_earner, player);

    // A failed puzzle attempt mints nothing and does not change the count.
    let newcomer = Address::generate(&env);
    let mut wrong = std::vec::Vec::new();
    wrong.push(0u32);
    assert_invalid(client.try_claim(&newcomer, &puzzle1, &to_vec32(&env, &wrong)));
    assert!(matches!(
        client.try_get_item(&4u32),
        Err(Ok(RegistryError::ItemNotFound))
    ));
    assert_eq!(client.get_item_count(), 3);
}

// ---------------------------------------------------------------------------
// errors for missing ids
// ---------------------------------------------------------------------------

#[test]
fn missing_quest_and_item_return_typed_errors() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let player = Address::generate(&env);

    assert!(matches!(
        client.try_get_quest(&99u32),
        Err(Ok(RegistryError::QuestNotFound))
    ));
    assert!(matches!(
        client.try_get_item(&99u32),
        Err(Ok(RegistryError::ItemNotFound))
    ));
    assert!(matches!(
        client.try_claim(&player, &99u32, &to_vec32(&env, &[0u32])),
        Err(Ok(RegistryError::QuestNotFound))
    ));
    assert!(matches!(
        client.try_set_verified(&99u32, &true),
        Err(Ok(RegistryError::QuestNotFound))
    ));
    assert!(matches!(
        client.try_transfer(&player, &player, &99u32),
        Err(Ok(RegistryError::ItemNotFound))
    ));
    assert!(matches!(
        client.try_list(&player, &99u32, &10),
        Err(Ok(RegistryError::ItemNotFound))
    ));
    assert!(matches!(
        client.try_cancel(&player, &99u32),
        Err(Ok(RegistryError::ItemNotFound))
    ));
    assert!(matches!(
        client.try_buy(&player, &99u32, &10),
        Err(Ok(RegistryError::ItemNotFound))
    ));
}

// ---------------------------------------------------------------------------
// transfer
// ---------------------------------------------------------------------------

#[test]
fn owner_can_transfer_and_history_grows() {
    let env = Env::default();
    let (_admin, _token, registry, client) = setup(&env);
    let (quest_id, item_id) = claim_boss_item(&env, &client);
    let item = client.get_item(&item_id);
    let owner = item.owner.clone();
    let next = Address::generate(&env);

    client.transfer(&owner, &next, &item_id);

    assert_event(
        &env,
        &registry,
        &TransferEvent {
            from: owner.clone(),
            to: next.clone(),
            item_id,
        },
    );

    let item = client.get_item(&item_id);
    assert_eq!(item.original_earner, owner);
    assert_eq!(item.owner, next);
    assert_eq!(item.history.len(), 2);
    assert_eq!(item.history.get(0).unwrap(), owner);
    assert_eq!(item.history.get(1).unwrap(), next);
    let _ = quest_id;
}

#[test]
fn unauthorised_transfer_fails() {
    let env = Env::default();
    let (_admin, _token, registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let owner = client.get_item(&item_id).owner;
    let attacker = Address::generate(&env);

    // Only the attacker signs; the contract requires `from` (the owner) to sign.
    let args: Vec<Val> = (owner.clone(), attacker.clone(), item_id).into_val(&env);
    env.mock_auths(&[MockAuth {
        address: &attacker,
        invoke: &MockAuthInvoke {
            contract: &registry,
            fn_name: "transfer",
            args,
            sub_invokes: &[],
        },
    }]);
    let res = client.try_transfer(&owner, &attacker, &item_id);
    assert!(res.is_err(), "transfer without owner auth must fail");

    // Owner is unchanged.
    let item = client.get_item(&item_id);
    assert_eq!(item.owner, owner);
    assert_eq!(item.history.len(), 1);
}

#[test]
fn transfer_cancels_listing() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let owner = client.get_item(&item_id).owner;
    let buyer = Address::generate(&env);
    let next = Address::generate(&env);
    mint(&env, &_token, &buyer, 1000);

    client.list(&owner, &item_id, &100);
    client.transfer(&owner, &next, &item_id);

    // The listing is gone: cancel says NotListed, and buy fails.
    assert!(matches!(
        client.try_cancel(&next, &item_id),
        Err(Ok(RegistryError::NotListed))
    ));
    assert!(matches!(
        client.try_buy(&buyer, &item_id, &100),
        Err(Ok(RegistryError::NotListed))
    ));
    assert_eq!(client.get_item(&item_id).owner, next);
    assert_eq!(balance(&env, &_token, &buyer), 1000);
}

#[test]
fn history_keeps_only_the_last_10_owners() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);

    let mut owners = std::vec::Vec::new();
    let first = client.get_item(&item_id).owner;
    owners.push(first);
    for _ in 0..11 {
        let next = Address::generate(&env);
        let current = client.get_item(&item_id).owner;
        client.transfer(&current, &next, &item_id);
        owners.push(next);
    }

    let item = client.get_item(&item_id);
    assert_eq!(item.history.len(), 10);
    // Keep the last 10: owners[2..=11].
    for (i, expected) in owners.iter().skip(2).enumerate() {
        assert_eq!(item.history.get(i as u32).unwrap(), *expected);
    }
    assert_eq!(item.owner, *owners.last().unwrap());
    assert_eq!(item.original_earner, owners[0]);
}

// ---------------------------------------------------------------------------
// market: list / cancel / buy
// ---------------------------------------------------------------------------

#[test]
fn list_and_buy_pays_seller_and_changes_owner_in_one_call() {
    let env = Env::default();
    let (_admin, token, registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let seller = client.get_item(&item_id).owner;
    let buyer = Address::generate(&env);
    mint(&env, &token, &buyer, 1000);

    client.list(&seller, &item_id, &250);
    assert_event(
        &env,
        &registry,
        &ListEvent {
            owner: seller.clone(),
            item_id,
            price: 250,
        },
    );

    // Wrong expected price fails and changes nothing.
    assert!(matches!(
        client.try_buy(&buyer, &item_id, &200),
        Err(Ok(RegistryError::PriceMismatch))
    ));
    assert_eq!(balance(&env, &token, &buyer), 1000);
    assert_eq!(client.get_item(&item_id).owner, seller);

    client.buy(&buyer, &item_id, &250);

    // Check the event right after buy: later contract calls replace it.
    assert_event(
        &env,
        &registry,
        &SaleEvent {
            buyer: buyer.clone(),
            seller: seller.clone(),
            item_id,
            price: 250,
        },
    );

    assert_eq!(balance(&env, &token, &buyer), 750);
    assert_eq!(balance(&env, &token, &seller), 250);

    let item = client.get_item(&item_id);
    assert_eq!(item.owner, buyer);
    assert_eq!(item.original_earner, seller);
    assert_eq!(item.history.len(), 2);
    assert_eq!(item.history.get(1).unwrap(), buyer);

    // The listing is consumed.
    assert!(matches!(
        client.try_buy(&buyer, &item_id, &250),
        Err(Ok(RegistryError::NotListed))
    ));
    assert!(matches!(
        client.try_cancel(&buyer, &item_id),
        Err(Ok(RegistryError::NotListed))
    ));
}

#[test]
fn buying_a_cancelled_listing_fails() {
    let env = Env::default();
    let (_admin, token, registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let seller = client.get_item(&item_id).owner;
    let buyer = Address::generate(&env);
    mint(&env, &token, &buyer, 1000);

    client.list(&seller, &item_id, &100);
    client.cancel(&seller, &item_id);
    assert_event(
        &env,
        &registry,
        &CancelEvent {
            owner: seller.clone(),
            item_id,
        },
    );

    assert!(matches!(
        client.try_buy(&buyer, &item_id, &100),
        Err(Ok(RegistryError::NotListed))
    ));
    assert_eq!(balance(&env, &token, &buyer), 1000);
    assert_eq!(balance(&env, &token, &seller), 0);
    assert_eq!(client.get_item(&item_id).owner, seller);
}

#[test]
fn buying_with_insufficient_balance_fails() {
    let env = Env::default();
    let (_admin, token, _registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let seller = client.get_item(&item_id).owner;
    let buyer = Address::generate(&env);
    // Buyer has no tokens.
    assert_eq!(balance(&env, &token, &buyer), 0);

    client.list(&seller, &item_id, &100);
    let res = client.try_buy(&buyer, &item_id, &100);
    assert!(res.is_err(), "buy with no balance must fail");
    // Nothing changed.
    let item = client.get_item(&item_id);
    assert_eq!(item.owner, seller);
    assert_eq!(item.history.len(), 1);
    assert_eq!(balance(&env, &token, &buyer), 0);
}

#[test]
fn list_and_cancel_validation() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let owner = client.get_item(&item_id).owner;
    let other = Address::generate(&env);

    // Bad prices.
    assert!(matches!(
        client.try_list(&owner, &item_id, &0),
        Err(Ok(RegistryError::BadPrice))
    ));
    assert!(matches!(
        client.try_list(&owner, &item_id, &-5),
        Err(Ok(RegistryError::BadPrice))
    ));
    // Not the owner.
    assert!(matches!(
        client.try_list(&other, &item_id, &10),
        Err(Ok(RegistryError::NotOwner))
    ));
    assert!(
        matches!(
            client.try_cancel(&other, &item_id),
            Err(Ok(RegistryError::NotListed)) // not listed yet -> NotListed checked after owner? see below
        ) || matches!(
            client.try_cancel(&other, &item_id),
            Err(Ok(RegistryError::NotOwner))
        )
    );

    // Cancel before listing.
    assert!(matches!(
        client.try_cancel(&owner, &item_id),
        Err(Ok(RegistryError::NotListed))
    ));

    // Listed by owner: a different address cannot cancel.
    client.list(&owner, &item_id, &10);
    assert!(matches!(
        client.try_cancel(&other, &item_id),
        Err(Ok(RegistryError::NotOwner))
    ));
    // Owner can cancel.
    client.cancel(&owner, &item_id);
    // And listing again works.
    client.list(&owner, &item_id, &10);
}

// ---------------------------------------------------------------------------
// cost of a full boss claim
// ---------------------------------------------------------------------------

#[test]
fn measure_cpu_and_memory_of_winning_claim() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let (quest_id, _rules) = register_boss_quest(&env, &client, &creator);
    let seed = boss_rules::compute_seed(&env, &player, quest_id);
    let moves = boss_winning_moves(&seed);
    assert!(moves.len() <= boss_rules::MAX_TICKS);
    assert!(boss_rules::boss_win(&seed, &moves));

    let mut budget = env.cost_estimate().budget();
    budget.reset_tracker();
    let item_id = client.claim(&player, &quest_id, &to_vec32(&env, &moves));
    let cpu = env.cost_estimate().budget().cpu_instruction_cost();
    let mem = env.cost_estimate().budget().memory_bytes_cost();
    std::println!(
        "{}-tick boss claim cost: CPU {} instructions, memory {} bytes (item {})",
        moves.len(),
        cpu,
        mem,
        item_id
    );
    assert!(cpu > 0);
    assert!(mem > 0);
}
