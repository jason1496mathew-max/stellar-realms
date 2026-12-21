extern crate std;

use super::*;
use soroban_sdk::testutils::{Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::{
    contract, contractimpl, Address, Env, Event, IntoVal, String, Symbol, Val, Vec,
};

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

/// Greedy fair strategy: block every Heavy, attack otherwise; stops at victory.
fn boss_winning_moves(seed: &[u8; 32]) -> std::vec::Vec<u32> {
    let mut moves = std::vec::Vec::new();
    for turn in 0..14usize {
        moves.push(if boss_rules::is_heavy(seed, turn) { 1 } else { 0 });
        if boss_rules::boss_win(seed, &moves) {
            return moves;
        }
    }
    panic!("no winning strategy found");
}

/// Find a winning boss list of exactly 14 moves (7 attacks, last move is an attack).
fn find_14_move_win(seed: &[u8; 32]) -> Option<std::vec::Vec<u32>> {
    for mask in 0u32..(1 << 13) {
        if mask.count_ones() != 6 {
            continue;
        }
        let mut moves = [1u32; 14];
        for (i, slot) in moves.iter_mut().enumerate().take(13) {
            if mask & (1 << i) != 0 {
                *slot = 0;
            }
        }
        moves[13] = 0;
        if boss_rules::boss_win(seed, &moves) {
            return Some(moves.to_vec());
        }
    }
    None
}

fn register_boss_quest(
    env: &Env,
    client: &RegistryClient,
    creator: &Address,
) -> (u32, Address) {
    let rules = env.register(boss_rules::BossRules, ());
    let id = client
        .register_quest(creator, &rules, &String::from_str(env, "Stellar Realms"))
        .unwrap();
    (id, rules)
}

fn register_puzzle_quest(
    env: &Env,
    client: &RegistryClient,
    creator: &Address,
) -> (u32, Address) {
    let rules = env.register(puzzle_rules::PuzzleRules, ());
    let id = client
        .register_quest(creator, &rules, &String::from_str(env, "Rune Sum"))
        .unwrap();
    (id, rules)
}

/// Claim a winning boss item for `player` on a new quest. Returns (quest_id, item_id).
fn claim_boss_item(env: &Env, client: &RegistryClient) -> (u32, u32) {
    let creator = Address::generate(env);
    let player = Address::generate(env);
    let (quest_id, _rules) = register_boss_quest(env, client, &creator);
    let seed = boss_rules::compute_seed(env, &player, quest_id);
    let moves = to_vec32(env, &boss_winning_moves(&seed));
    let item_id = client.claim(&player, &quest_id, &moves).unwrap();
    (quest_id, item_id)
}

fn assert_event<E: Event>(env: &Env, registry: &Address, event: &E) {
    let expected = event.to_xdr(env, registry);
    let actual = env.events().all().filter_by_contract(registry);
    assert!(
        actual.events().iter().any(|e| e == &expected),
        "expected event was not emitted"
    );
}

fn assert_invalid(res: Result<Result<u32, RegistryError>, Result<soroban_sdk::InvokeError, soroban_sdk::InvokeError>>) {
    assert!(
        matches!(res, Err(Ok(RegistryError::InvalidMoves))),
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

    let id = client
        .register_quest(&creator, &rules, &String::from_str(&env, "Boss"))
        .unwrap();
    assert_eq!(id, 1);
    let quest = client.get_quest(&id).unwrap();
    assert_eq!(quest.id, 1);
    assert_eq!(quest.creator, creator);
    assert_eq!(quest.rules, rules);
    assert_eq!(quest.title, String::from_str(&env, "Boss"));
    assert!(!quest.verified);

    client.set_verified(&id, &true).unwrap();
    assert!(client.get_quest(&id).unwrap().verified);
    client.set_verified(&id, &false).unwrap();
    assert!(!client.get_quest(&id).unwrap().verified);

    // Quest ids increment.
    let id2 = client
        .register_quest(&creator, &rules, &String::from_str(&env, "Second"))
        .unwrap();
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
    assert!(moves.len() <= 11);
    let moves_vec = to_vec32(&env, &moves);

    let item_id = client.claim(&player, &quest_id, &moves_vec).unwrap();
    assert_eq!(item_id, 1);

    let item = client.get_item(&item_id).unwrap();
    assert_eq!(item.id, 1);
    assert_eq!(item.quest_id, quest_id);
    assert_eq!(item.rules, rules);
    assert_eq!(item.original_earner, player);
    assert_eq!(item.owner, player);
    assert_eq!(item.timestamp, 1_700_000_000);
    assert_eq!(item.moves, moves_vec);
    assert_eq!(item.history.len(), 1);
    assert_eq!(item.history.get(0).unwrap(), player);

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

    // Losing: attack every turn.
    let losing = to_vec32(&env, &[0u32; 14]);
    assert_invalid(client.try_claim(&player, &quest_id, &losing));

    // Empty.
    assert_invalid(client.try_claim(&player, &quest_id, &Vec::new(&env)));

    // Oversized: 15 moves.
    let mut big = Vec::new(&env);
    for _ in 0..15 {
        big.push_back(0u32);
    }
    assert_invalid(client.try_claim(&player, &quest_id, &big));

    // Unknown move value.
    let mut unknown = Vec::new(&env);
    unknown.push_back(7u32);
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
    let item_id = client
        .claim(&player, &quest_id, &to_vec32(&env, &win))
        .unwrap();
    assert_eq!(item_id, 1);
}

#[test]
fn second_claim_by_same_wallet_fails_but_other_wallets_can_claim() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let other = Address::generate(&env);
    let (quest_id, _rules) = register_boss_quest(&env, &client, &creator);
    let seed = boss_rules::compute_seed(&env, &player, quest_id);
    let moves = to_vec32(&env, &boss_winning_moves(&seed));

    let first = client.claim(&player, &quest_id, &moves).unwrap();
    assert_eq!(first, 1);
    assert!(matches!(
        client.try_claim(&player, &quest_id, &moves),
        Err(Ok(RegistryError::AlreadyClaimed))
    ));
    // Nothing new was minted.
    assert!(matches!(
        client.try_get_item(&2u32),
        Err(Ok(RegistryError::ItemNotFound))
    ));

    // A different wallet can win its own item on the same quest.
    let other_seed = boss_rules::compute_seed(&env, &other, quest_id);
    let other_moves = to_vec32(&env, &boss_winning_moves(&other_seed));
    let second = client.claim(&other, &quest_id, &other_moves).unwrap();
    assert_eq!(second, 2);

    // The same wallet can claim on a different quest.
    let (quest2, _rules2) = register_puzzle_quest(&env, &client, &creator);
    let seed2 = puzzle_rules::compute_seed(&env, &player, quest2);
    let mask = puzzle_rules::target_mask(&seed2);
    let mut puzzle_moves = std::vec::Vec::new();
    for i in 0..8u32 {
        if mask & (1 << i) != 0 {
            puzzle_moves.push(i);
        }
    }
    let third = client
        .claim(&player, &quest2, &to_vec32(&env, &puzzle_moves))
        .unwrap();
    assert_eq!(third, 3);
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
        let id = client
            .register_quest(&creator, &rules, &String::from_str(&env, "Pair Quest"))
            .unwrap();
        assert_eq!(id, quest_id, "registry quest id must match vector");

        // A's moves win for A.
        let item_a = client.claim(&a, &quest_id, &moves).unwrap();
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
    let q_accept = client
        .register_quest(&creator, &accept, &String::from_str(&env, "Accept"))
        .unwrap();
    let item = client.claim(&player, &q_accept, &moves).unwrap();
    assert_eq!(item, 1);

    // A rules contract that rejects anything.
    let reject = env.register(RejectAllRules, ());
    let q_reject = client
        .register_quest(&creator, &reject, &String::from_str(&env, "Reject"))
        .unwrap();
    assert_invalid(client.try_claim(&player, &q_reject, &moves));

    // A rules contract that panics is treated as a rejection, not a crash.
    let panic_rules = env.register(PanicRules, ());
    let q_panic = client
        .register_quest(&creator, &panic_rules, &String::from_str(&env, "Panic"))
        .unwrap();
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
    let seed = puzzle_rules::compute_seed(&env, &player, quest_id);
    let mask = puzzle_rules::target_mask(&seed);
    let mut solution = std::vec::Vec::new();
    for i in 0..8u32 {
        if mask & (1 << i) != 0 {
            solution.push(i);
        }
    }
    // Wrong sum is rejected.
    let mut wrong = solution.clone();
    wrong.pop();
    assert_invalid(client.try_claim(&player, &quest_id, &to_vec32(&env, &wrong)));
    // Correct solution mints.
    let item_id = client
        .claim(&player, &quest_id, &to_vec32(&env, &solution))
        .unwrap();
    let item = client.get_item(&item_id).unwrap();
    assert_eq!(vec_to_std(&item.moves), solution);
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
    let item = client.get_item(&item_id).unwrap();
    let owner = item.owner.clone();
    let next = Address::generate(&env);

    client.transfer(&owner, &next, &item_id).unwrap();
    let item = client.get_item(&item_id).unwrap();
    assert_eq!(item.original_earner, owner);
    assert_eq!(item.owner, next);
    assert_eq!(item.history.len(), 2);
    assert_eq!(item.history.get(0).unwrap(), owner);
    assert_eq!(item.history.get(1).unwrap(), next);
    let _ = quest_id;

    assert_event(
        &env,
        &registry,
        &TransferEvent {
            from: owner,
            to: next,
            item_id,
        },
    );
}

#[test]
fn unauthorised_transfer_fails() {
    let env = Env::default();
    let (_admin, _token, registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let owner = client.get_item(&item_id).unwrap().owner;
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
    let item = client.get_item(&item_id).unwrap();
    assert_eq!(item.owner, owner);
    assert_eq!(item.history.len(), 1);
}

#[test]
fn transfer_cancels_listing() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let owner = client.get_item(&item_id).unwrap().owner;
    let buyer = Address::generate(&env);
    let next = Address::generate(&env);
    mint(&env, &_token, &buyer, 1000);

    client.list(&owner, &item_id, &100).unwrap();
    client.transfer(&owner, &next, &item_id).unwrap();

    // The listing is gone: cancel says NotListed, and buy fails.
    assert!(matches!(
        client.try_cancel(&next, &item_id),
        Err(Ok(RegistryError::NotListed))
    ));
    assert!(matches!(
        client.try_buy(&buyer, &item_id, &100),
        Err(Ok(RegistryError::NotListed))
    ));
    assert_eq!(client.get_item(&item_id).unwrap().owner, next);
    assert_eq!(balance(&env, &_token, &buyer), 1000);
}

#[test]
fn history_keeps_only_the_last_10_owners() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);

    let mut owners = std::vec::Vec::new();
    let first = client.get_item(&item_id).unwrap().owner;
    owners.push(first);
    for _ in 0..11 {
        let next = Address::generate(&env);
        let current = client.get_item(&item_id).unwrap().owner;
        client.transfer(&current, &next, &item_id).unwrap();
        owners.push(next);
    }

    let item = client.get_item(&item_id).unwrap();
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
    let seller = client.get_item(&item_id).unwrap().owner;
    let buyer = Address::generate(&env);
    mint(&env, &token, &buyer, 1000);

    client.list(&seller, &item_id, &250).unwrap();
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
    assert_eq!(client.get_item(&item_id).unwrap().owner, seller);

    client.buy(&buyer, &item_id, &250).unwrap();
    assert_eq!(balance(&env, &token, &buyer), 750);
    assert_eq!(balance(&env, &token, &seller), 250);

    let item = client.get_item(&item_id).unwrap();
    assert_eq!(item.owner, buyer);
    assert_eq!(item.original_earner, seller);
    assert_eq!(item.history.len(), 2);
    assert_eq!(item.history.get(1).unwrap(), buyer);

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
    let seller = client.get_item(&item_id).unwrap().owner;
    let buyer = Address::generate(&env);
    mint(&env, &token, &buyer, 1000);

    client.list(&seller, &item_id, &100).unwrap();
    client.cancel(&seller, &item_id).unwrap();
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
    assert_eq!(client.get_item(&item_id).unwrap().owner, seller);
}

#[test]
fn buying_with_insufficient_balance_fails() {
    let env = Env::default();
    let (_admin, token, _registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let seller = client.get_item(&item_id).unwrap().owner;
    let buyer = Address::generate(&env);
    // Buyer has no tokens.
    assert_eq!(balance(&env, &token, &buyer), 0);

    client.list(&seller, &item_id, &100).unwrap();
    let res = client.try_buy(&buyer, &item_id, &100);
    assert!(res.is_err(), "buy with no balance must fail");
    // Nothing changed.
    let item = client.get_item(&item_id).unwrap();
    assert_eq!(item.owner, seller);
    assert_eq!(item.history.len(), 1);
    assert_eq!(balance(&env, &token, &buyer), 0);
}

#[test]
fn list_and_cancel_validation() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let (_quest_id, item_id) = claim_boss_item(&env, &client);
    let owner = client.get_item(&item_id).unwrap().owner;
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
    assert!(matches!(
        client.try_cancel(&other, &item_id),
        Err(Ok(RegistryError::NotListed)) // not listed yet -> NotListed checked after owner? see below
    ) || matches!(
        client.try_cancel(&other, &item_id),
        Err(Ok(RegistryError::NotOwner))
    ));

    // Cancel before listing.
    assert!(matches!(
        client.try_cancel(&owner, &item_id),
        Err(Ok(RegistryError::NotListed))
    ));

    // Listed by owner: a different address cannot cancel.
    client.list(&owner, &item_id, &10).unwrap();
    assert!(matches!(
        client.try_cancel(&other, &item_id),
        Err(Ok(RegistryError::NotOwner))
    ));
    // Owner can cancel.
    client.cancel(&owner, &item_id).unwrap();
    // And listing again works.
    client.list(&owner, &item_id, &10).unwrap();
}

// ---------------------------------------------------------------------------
// cost of a 14-move claim
// ---------------------------------------------------------------------------

#[test]
fn measure_cpu_and_memory_of_14_move_claim() {
    let env = Env::default();
    let (_admin, _token, _registry, client) = setup(&env);
    let creator = Address::generate(&env);
    let player = Address::generate(&env);
    let (quest_id, _rules) = register_boss_quest(&env, &client, &creator);
    let seed = boss_rules::compute_seed(&env, &player, quest_id);
    let moves14 = find_14_move_win(&seed).expect("a 14-move win exists");
    assert_eq!(moves14.len(), 14);
    assert!(boss_rules::boss_win(&seed, &moves14));

    let mut budget = env.cost_estimate().budget();
    budget.reset_tracker();
    let item_id = client
        .claim(&player, &quest_id, &to_vec32(&env, &moves14))
        .unwrap();
    let cpu = env.cost_estimate().budget().cpu_instruction_cost();
    let mem = env.cost_estimate().budget().memory_bytes_cost();
    std::println!(
        "14-move claim cost: CPU {} instructions, memory {} bytes (item {})",
        cpu,
        mem,
        item_id
    );
    assert!(cpu > 0);
    assert!(mem > 0);
}
