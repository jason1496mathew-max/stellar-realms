#![no_std]

use soroban_sdk::token::TokenClient;
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Env, IntoVal,
    MuxedAddress, String, Symbol, Vec,
};

/// ~1 day of ledgers (5 s per ledger).
pub const TTL_THRESHOLD: u32 = 17_280;
/// ~30 days of ledgers.
pub const TTL_EXTEND: u32 = 518_400;
/// Keep the last 10 owners in an item's history.
pub const HISTORY_LIMIT: u32 = 10;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RegistryError {
    QuestNotFound = 1,
    ItemNotFound = 2,
    InvalidMoves = 3,
    AlreadyClaimed = 4,
    NotOwner = 5,
    NotListed = 6,
    PriceMismatch = 7,
    BadPrice = 8,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Admin,
    PayToken,
    NextQuestId,
    NextItemId,
    Quest(u32),
    Item(u32),
    Listing(u32),
    Claimed(u32, Address),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Quest {
    pub id: u32,
    pub creator: Address,
    pub rules: Address,
    pub title: String,
    pub verified: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Item {
    pub id: u32,
    pub quest_id: u32,
    pub rules: Address,
    pub original_earner: Address,
    pub timestamp: u64,
    pub moves: Vec<u32>,
    pub owner: Address,
    /// Last 10 owners, oldest first.
    pub history: Vec<Address>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Listing {
    pub seller: Address,
    pub price: i128,
}

#[contractevent(topics = ["claim"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ClaimEvent {
    #[topic]
    pub player: Address,
    #[topic]
    pub quest_id: u32,
    pub item_id: u32,
}

#[contractevent(topics = ["transfer"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TransferEvent {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub item_id: u32,
}

#[contractevent(topics = ["list"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ListEvent {
    #[topic]
    pub owner: Address,
    #[topic]
    pub item_id: u32,
    pub price: i128,
}

#[contractevent(topics = ["cancel"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CancelEvent {
    #[topic]
    pub owner: Address,
    #[topic]
    pub item_id: u32,
}

#[contractevent(topics = ["sale"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SaleEvent {
    #[topic]
    pub buyer: Address,
    #[topic]
    pub seller: Address,
    pub item_id: u32,
    pub price: i128,
}

#[contract]
pub struct Registry;

#[contractimpl]
impl Registry {
    pub fn __constructor(env: Env, admin: Address, pay_token: Address) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::PayToken, &pay_token);
        env.storage().instance().set(&DataKey::NextQuestId, &1u32);
        env.storage().instance().set(&DataKey::NextItemId, &1u32);
        bump_instance(&env);
    }

    pub fn register_quest(
        env: Env,
        creator: Address,
        rules: Address,
        title: String,
    ) -> Result<u32, RegistryError> {
        creator.require_auth();
        let quest_id: u32 = env
            .storage()
            .instance()
            .get(&DataKey::NextQuestId)
            .unwrap_or(1);
        env.storage()
            .instance()
            .set(&DataKey::NextQuestId, &(quest_id + 1));
        let quest = Quest {
            id: quest_id,
            creator,
            rules,
            title,
            verified: false,
        };
        let key = DataKey::Quest(quest_id);
        env.storage().persistent().set(&key, &quest);
        bump_persistent(&env, &key);
        bump_instance(&env);
        Ok(quest_id)
    }

    pub fn set_verified(env: Env, quest_id: u32, verified: bool) -> Result<(), RegistryError> {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
        let mut quest = load_quest(&env, quest_id)?;
        quest.verified = verified;
        let key = DataKey::Quest(quest_id);
        env.storage().persistent().set(&key, &quest);
        bump_persistent(&env, &key);
        bump_instance(&env);
        Ok(())
    }

    pub fn claim(
        env: Env,
        player: Address,
        quest_id: u32,
        moves: Vec<u32>,
    ) -> Result<u32, RegistryError> {
        player.require_auth();
        let quest = load_quest(&env, quest_id)?;
        let claimed_key = DataKey::Claimed(quest_id, player.clone());
        if env.storage().persistent().has(&claimed_key) {
            return Err(RegistryError::AlreadyClaimed);
        }

        // Call the rules contract: verify(player, quest_id, moves) -> bool.
        let args = Vec::from_array(
            &env,
            [
                player.to_val(),
                quest_id.into_val(&env),
                moves.to_val(),
            ],
        );
        let verified: bool = match env.try_invoke_contract::<bool, soroban_sdk::Error>(
            &quest.rules,
            &Symbol::new(&env, "verify"),
            args,
        ) {
            Ok(Ok(v)) => v,
            _ => false,
        };
        if !verified {
            return Err(RegistryError::InvalidMoves);
        }

        let item_id: u32 = env
            .storage()
            .instance()
            .get(&DataKey::NextItemId)
            .unwrap_or(1);
        env.storage()
            .instance()
            .set(&DataKey::NextItemId, &(item_id + 1));

        let mut history = Vec::new(&env);
        history.push_back(player.clone());
        let item = Item {
            id: item_id,
            quest_id,
            rules: quest.rules.clone(),
            original_earner: player.clone(),
            timestamp: env.ledger().timestamp(),
            moves,
            owner: player.clone(),
            history,
        };

        let item_key = DataKey::Item(item_id);
        env.storage().persistent().set(&item_key, &item);
        bump_persistent(&env, &item_key);

        env.storage().persistent().set(&claimed_key, &true);
        bump_persistent(&env, &claimed_key);

        ClaimEvent {
            player,
            quest_id,
            item_id,
        }
        .publish(&env);
        bump_instance(&env);
        Ok(item_id)
    }

    pub fn get_quest(env: Env, quest_id: u32) -> Result<Quest, RegistryError> {
        load_quest(&env, quest_id)
    }

    pub fn get_item(env: Env, item_id: u32) -> Result<Item, RegistryError> {
        load_item(&env, item_id)
    }

    /// Number of items minted so far. Item ids are 1..=count.
    pub fn get_item_count(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&DataKey::NextItemId)
            .unwrap_or(1)
            - 1
    }

    /// Returns the listing for an item, or `NotListed` if it is not for sale.
    pub fn get_listing(env: Env, item_id: u32) -> Result<Listing, RegistryError> {
        load_listing(&env, item_id)
    }

    pub fn transfer(
        env: Env,
        from: Address,
        to: Address,
        item_id: u32,
    ) -> Result<(), RegistryError> {
        from.require_auth();
        let mut item = load_item(&env, item_id)?;
        if item.owner != from {
            return Err(RegistryError::NotOwner);
        }
        // A transfer cancels any listing.
        let listing_key = DataKey::Listing(item_id);
        if env.storage().persistent().has(&listing_key) {
            env.storage().persistent().remove(&listing_key);
        }
        item.owner = to.clone();
        push_history(&mut item.history, to.clone());
        let item_key = DataKey::Item(item_id);
        env.storage().persistent().set(&item_key, &item);
        bump_persistent(&env, &item_key);

        TransferEvent { from, to, item_id }.publish(&env);
        bump_instance(&env);
        Ok(())
    }

    pub fn list(env: Env, owner: Address, item_id: u32, price: i128) -> Result<(), RegistryError> {
        owner.require_auth();
        if price <= 0 {
            return Err(RegistryError::BadPrice);
        }
        let item = load_item(&env, item_id)?;
        if item.owner != owner {
            return Err(RegistryError::NotOwner);
        }
        let listing = Listing {
            seller: owner.clone(),
            price,
        };
        let key = DataKey::Listing(item_id);
        env.storage().persistent().set(&key, &listing);
        bump_persistent(&env, &key);

        ListEvent {
            owner,
            item_id,
            price,
        }
        .publish(&env);
        bump_instance(&env);
        Ok(())
    }

    pub fn cancel(env: Env, owner: Address, item_id: u32) -> Result<(), RegistryError> {
        owner.require_auth();
        let item = load_item(&env, item_id)?;
        if item.owner != owner {
            return Err(RegistryError::NotOwner);
        }
        let key = DataKey::Listing(item_id);
        if !env.storage().persistent().has(&key) {
            return Err(RegistryError::NotListed);
        }
        env.storage().persistent().remove(&key);

        CancelEvent { owner, item_id }.publish(&env);
        bump_instance(&env);
        Ok(())
    }

    pub fn buy(
        env: Env,
        buyer: Address,
        item_id: u32,
        expected_price: i128,
    ) -> Result<(), RegistryError> {
        buyer.require_auth();
        let mut item = load_item(&env, item_id)?;
        let listing: Listing = env
            .storage()
            .persistent()
            .get(&DataKey::Listing(item_id))
            .ok_or(RegistryError::NotListed)?;
        if listing.price != expected_price {
            return Err(RegistryError::PriceMismatch);
        }
        let seller = item.owner.clone();
        if listing.seller != seller {
            return Err(RegistryError::NotListed);
        }

        // Pay the seller and change the owner in the same transaction.
        let pay_token: Address = env.storage().instance().get(&DataKey::PayToken).unwrap();
        let token = TokenClient::new(&env, &pay_token);
        let to = MuxedAddress::from(&seller);
        token.transfer(&buyer, &to, &listing.price);

        item.owner = buyer.clone();
        push_history(&mut item.history, buyer.clone());
        let item_key = DataKey::Item(item_id);
        env.storage().persistent().set(&item_key, &item);
        bump_persistent(&env, &item_key);
        env.storage()
            .persistent()
            .remove(&DataKey::Listing(item_id));

        SaleEvent {
            buyer,
            seller,
            item_id,
            price: listing.price,
        }
        .publish(&env);
        bump_instance(&env);
        Ok(())
    }
}

fn load_quest(env: &Env, quest_id: u32) -> Result<Quest, RegistryError> {
    env.storage()
        .persistent()
        .get(&DataKey::Quest(quest_id))
        .ok_or(RegistryError::QuestNotFound)
}

fn load_item(env: &Env, item_id: u32) -> Result<Item, RegistryError> {
    env.storage()
        .persistent()
        .get(&DataKey::Item(item_id))
        .ok_or(RegistryError::ItemNotFound)
}

fn load_listing(env: &Env, item_id: u32) -> Result<Listing, RegistryError> {
    env.storage()
        .persistent()
        .get(&DataKey::Listing(item_id))
        .ok_or(RegistryError::NotListed)
}

fn push_history(history: &mut Vec<Address>, who: Address) {
    history.push_back(who);
    while history.len() > HISTORY_LIMIT {
        history.remove(0);
    }
}

fn bump_instance(env: &Env) {
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
}

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND);
}

#[cfg(test)]
mod test;
