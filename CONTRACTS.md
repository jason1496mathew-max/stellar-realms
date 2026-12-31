# Contract Architecture

Stellar Realms has three Soroban contracts in one Rust workspace on Stellar
testnet:

| Contract | Directory | Responsibility |
|---|---|---|
| Registry | `contracts/registry/` | Quests, claims, minted items, ownership, history and XLM listings |
| Boss rules | `contracts/boss-rules/` | Replays a Stellar Realms boss fight and returns whether the moves win |
| Puzzle rules | `contracts/puzzle-rules/` | Replays a Rune Sum solution and returns whether the moves win |

## How the contracts interact

1. The admin registers a quest in the registry with a rules contract address.
   Registration starts unverified. The admin can mark a reviewed quest as
   verified.
2. A player calls `claim(player, quest_id, moves)` on the registry. The player
   must authorize the call.
3. The registry calls `verify(player, quest_id, moves)` on the quest's rules
   contract with a cross-contract call. It treats a failed call or a `false`
   result as `InvalidMoves` and mints nothing.
4. If verification returns `true`, the registry creates a new item with the
   next unique item ID. Each successful claim mint is a new item, including
   repeat wins by the same wallet.
5. For a sale, the registry calls `transfer` on the native XLM Stellar Asset
   Contract (`pay_token`). The buyer pays the seller and the registry changes
   the item owner in the same transaction.

The frontend sends transactions only to the registry. It never sends a
transaction to a rules contract directly. The rules contracts are pure
verifiers with one public function.

## Rules interface

    verify(player: Address, quest_id: u32, moves: Vec<u32>) -> bool

- Pure and deterministic. It reads no storage and changes no state.
- Returns `false` for any bad input. It never panics.
- The TypeScript implementations in `web/src/rules/` match the Rust rules.
  Shared cases in `shared/vectors.json` are checked by both the Rust tests and
  the web tests. The contract is the authority.

## Seeds

Both seeds hash the XDR encoding of the player address as an `ScVal`, followed
by the quest ID as 4 bytes big-endian.

**Boss rules:**

    seed = sha256( XDR(player) || quest_id_be32 )

**Round-aware Rune Sum rules:**

    seed = sha256( XDR(player) || quest_id_be32 || round_be32 )

The TypeScript side computes the same bytes with
`Address.toScVal().toXDR()` and hashes it with SHA-256. `shared/vectors.json`
proves the match.

## Boss rules (`contracts/boss-rules/src/lib.rs`)

A real-time fight recorded as one action per tick. Time moves in fixed
50 ms ticks at 20 ticks per second. The contract replays the same integer
rules as the browser game.

### Action format

One action is `direction * 4 + fire`:

| Part | Values |
|---|---|
| direction | `0` stay, `1` up, `2` down |
| fire | `0` none, `1` light, `2` heavy, `3` special |

There are 12 valid action values (`0..11`). A fight has 1 to 2400 actions
(120 seconds).

### Fight state and mechanics

- Player hull: 100. Boss hull: 350.
- Arena bounds: top 40, bottom 500. Player starts at y = 270, speed 7 per
  tick. Boss starts at y = 270, speed 4 per tick and bounces between y = 70
  and y = 470.
- Boss start direction comes from `seed[0]`: odd values start up, even values
  start down.
- Boss light shots fire when `(tick + seed[3] % 36) % 36 == 0`. Light shots
  deal 10 damage and travel at speed 22.
- Boss heavy shots fire when `(tick + seed[4] % 100) % 100 == 0`. Heavy shots
  deal 25 damage and travel at speed 12. A heavy shot takes priority when
  both schedules match on the same tick.
- Boss shots stop firing while the boss hull is 0.
- Player light shot: 5 damage, +2 points, recoil 20 ticks (1 s), bullet speed
  60.
- Player heavy shot: 15 damage, +5 points, recoil 60 ticks (3 s), bullet speed
  40.
- Player special shot: 50 damage, costs 30 points, recoil 40 ticks (2 s),
  bullet speed 60. It cannot fire when points are below 30.
- Recoil decreases by one tick on every tick. A player shot fires only when
  recoil is 0.
- Hit rules use vertical distance at the target's x position. A player bullet
  hits the boss when `|bullet.y - boss.y| <= 58`. A boss light bullet hits the
  player when `|bullet.y - player.y| <= 22`; a heavy bullet uses `<= 30`.
- Each tick runs in a fixed order: player movement, boss movement, recoil,
  player fire, player bullets and hits, boss bullets and hits, boss fire,
  end-of-tick checks.
- A tick ends the fight when player hull reaches 0 (loss), boss hull reaches
  0 (win) or tick 2400 is reached (loss).

### Verification rules

`boss_win(seed, moves)` returns `true` only when all of these hold:

- The move list has 1 to 2400 actions.
- Every action is a valid value from 0 to 11.
- The boss hull reaches 0 on the last move.
- The player hull is still above 0.
- No moves follow the winning tick.

It returns `false` for empty, oversized, unknown, unfinished or extra moves.

### Tests

`contracts/boss-rules/src/test.rs` checks the solver, pseudo-random seeds,
bad inputs, recoil and point rules, cross-player rejection and the shared
vectors. The solver bot shows that every tested seed can be beaten.

## Puzzle rules (`contracts/puzzle-rules/src/lib.rs`)

Rune Sum has eight runes. For a seed:

- Rune value `i` is `1 + (seed[i] % 20)` for `i` from 0 to 7.
- Mask is `seed[8] | 0x81`. Bits 0 and 7 are always set, so a solution is
  never empty.
- Target is the sum of the rune values whose bit is set in the mask.

### Move format

Round-aware moves are:

    [MOVE_MARKER, 1..=8 rune indices, round]

- `MOVE_MARKER` is `0x52534D31` (ASCII `RSM1`).
- Rune indices are 0 to 7, with no repeats.
- `round` is a 32-bit unsigned integer. The frontend chooses a fresh random
  round for a new challenge.
- The contract rebuilds the seed and target from `(player, quest_id, round)`.
  It never trusts rune values or the target from the frontend.
- Legacy rune-only moves and wrong round values are rejected.

### Verification rules

`verify` returns `true` only when the move list has the marker, 1 to 8 unique
valid rune indices, and a final round value, and the selected rune values sum
to the target for that seed. It returns `false` for empty, oversized, bad
marker, repeated or out-of-range runes, and wrong sums.

### Legacy compatibility

The currently recorded testnet puzzle rules contract ID is also listed in
`legacyPuzzleRules` in `web/src/deployed.contracts.json`. For that contract
the frontend uses the original seed (player and quest only) and rune-only
moves. Old puzzle items stay readable and replay with the old rule. The
current puzzle source supports the round-aware format for a new deployment.

### Tests

`contracts/puzzle-rules/src/test.rs` checks solvability, rune values and
targets, different rounds, bad inputs, wrong round nonces and shared vectors.

## Registry (`contracts/registry/src/lib.rs`)

### Constructor

`__constructor(admin, pay_token)`

- `admin`: address allowed to call `set_verified`.
- `pay_token`: native XLM Stellar Asset Contract address used by `buy`.

### Functions

| Function | Auth | Notes |
|---|---|---|
| `register_quest(creator, rules, title) -> quest_id` | creator | Starts unverified. IDs start at 1. |
| `set_verified(quest_id, verified)` | admin | Marks a reviewed rules contract as verified or not verified. |
| `claim(player, quest_id, moves) -> item_id` | player | Calls `rules.verify`. A wallet can claim the same quest again and gets a new item. |
| `get_quest(quest_id) -> Quest` | none | Returns `QuestNotFound` for a missing quest. |
| `get_item(item_id) -> Item` | none | Returns `ItemNotFound` for a missing item. |
| `get_item_count() -> u32` | none | Number of items minted so far. Item IDs are `1..=count`. |
| `get_listing(item_id) -> Listing` | none | Returns `NotListed` when the item has no listing. |
| `transfer(from, to, item_id)` | from | Changes owner and cancels any listing. |
| `list(owner, item_id, price)` | owner | Price is in stroops and must be greater than 0. |
| `cancel(owner, item_id)` | owner | Removes an existing listing. |
| `buy(buyer, item_id, expected_price)` | buyer | Checks the expected price, pays the seller and changes owner in one call. |

### Stored types

**Quest:** `id`, `creator`, `rules`, `title`, `verified`.

**Item:** `id`, `quest_id`, `rules`, `original_earner`, `timestamp`, `moves`,
`owner`, `history`.

**Listing:** `seller`, `price` (i128 stroops).

**History:** the last 10 owners, oldest first. It starts with the original
earner and grows on transfer and purchase.

### Market and ownership behaviour

- Only the current owner can list, cancel or transfer an item.
- `list` stores a listing with the owner as seller and the price in stroops.
  It does not move the item.
- `transfer` moves the item directly, appends the new owner to history and
  removes any listing for the item.
- `buy` requires a listing and requires `expected_price == listing.price`.
  It also requires the listing seller to still be the item owner.
- `buy` calls the native XLM token contract to transfer the price from the
  buyer to the seller, then updates the item owner, appends history and
  removes the listing. If payment fails, the whole call fails.
- There is no game coin or other currency in the registry.

### Errors

| Code | Name | Meaning |
|---|---|---|
| 1 | `QuestNotFound` | Quest ID does not exist |
| 2 | `ItemNotFound` | Item ID does not exist |
| 3 | `InvalidMoves` | Rules verification failed or the rules call failed |
| 4 | `NotOwner` | Caller does not own the item |
| 5 | `NotListed` | Item has no valid listing |
| 6 | `PriceMismatch` | Expected price does not match the listing |
| 7 | `BadPrice` | Price is zero or negative |

### Events and storage lifetime

Events are published for `claim`, `transfer`, `list`, `cancel` and `sale`.
The registry stores owner history in the item itself; do not depend on events
for history.

The registry extends TTL for instance storage, quests, items and listings.
`TTL_THRESHOLD` is 17,280 ledgers (about 1 day at 5 s per ledger) and
`TTL_EXTEND` is 518,400 ledgers (about 30 days).

### Tests

`contracts/registry/src/test.rs` covers quest registration, verification,
winning and losing claims, repeat claims, cross-player rejection, claim auth,
new rules contracts without registry changes, puzzle claims and rounds,
different rewards per quest, unlimited free failed attempts, typed errors,
transfer and history, listing, cancellation, purchase, insufficient balance,
unauthorised actions and CPU/memory cost of a winning claim.

## Current deployment configuration

From `web/src/deployed.contracts.json`:

- Network: Stellar testnet (`Test SDF Network ; September 2015`).
- Registry: `CC5VJFQJ7J4I4P4PII42DE4JBKV4L5DWUUXJG6W26DNNHQKABHTJBG3A`
- Boss rules: `CDO525V3X54BMQRHWZHQQV53TXF2AFLFFS45DFDX3PUZK3TRHVQCUT3I`
- Puzzle rules: `CAYXL5X7RHDGPTFRES76NXBHLPPBUFXDAO42ID2JSAICIIYIP645DZWB`
  (also listed in `legacyPuzzleRules`)
- Native XLM pay token:
  `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`
- Boss quest ID: `1`
- Puzzle quest ID: `2`
- Admin: `GCOC4C3RPIHDCYH5XQXLXCAP4DNONTWQSDM3IGDK7MFSVASCBBW6MKDG`

The network endpoints are in `web/src/config.ts`: Soroban testnet RPC,
Horizon testnet and Friendbot. `VITE_*` variables can override them.

`scripts/deploy.sh` builds the contracts, generates or reuses a Stellar
identity, funds a new identity with Friendbot, deploys the three contracts,
registers and verifies both quests, writes `web/.env`,
`web/src/deployed.contracts.json` and updates the contract table in
`README.md`. The GitHub Actions workflow `Deploy testnet` runs the same script
with a temporary key.

## Soroban integration, in plain words

Soroban contracts are small programs on Stellar. The web page does not keep a
server that decides who won. It builds a transaction that calls the registry,
and the Stellar testnet runs the contract. The contract calls the rules
contract, which replays the moves with the same arithmetic as the browser.
Only a winning replay creates a new item. For a sale, the registry calls the
XLM token contract to move payment and then records the new owner. The
frontend shows a result only after the testnet confirms the transaction.

## Limits

- Contracts are unaudited and run on Stellar testnet only.
- The rules prove that the moves win. They do not prove that a human played.
  Bots can solve both games; the boss test suite includes a solver bot.
- Extra wallets can claim extra items. The same wallet can claim the same
  quest reward again.
- There is no Game Coin. XLM is the only currency.
- The current recorded puzzle deployment uses the legacy puzzle format.
- The contract source supports repeat claims. Current testnet limits are the
  network's resource and account limits.
