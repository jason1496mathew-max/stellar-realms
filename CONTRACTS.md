# Contract Spec

## Rules interface (both games)
    verify(player: Address, quest_id: u32, moves: Vec<u32>) -> bool
Pure and deterministic. Returns false (never panics) for any bad input.

## Seed (boss)
    seed = sha256( XDR of player address as ScVal || quest_id as 4 bytes big-endian )
TypeScript must produce identical bytes. Prove it with shared/vectors.json.

## Seed (Rune Sum puzzle, round-aware)
    seed = sha256( XDR of player address as ScVal || quest_id as 4 bytes big-endian || round as 4 bytes big-endian )
Round-aware moves: `[MOVE_MARKER (0x52534D31), 1..8 rune indices, round]`.
The contract rebuilds the seed and target from `(player, quest_id, round)`.
Legacy rune-only moves are rejected. The old puzzle quest (quest 2, old rules
contract) keeps the old seed and rune-only moves for existing items.

## Boss rules
- Player HP 100, boss HP 140. Moves: 0 = Attack, 1 = Block. 1 to 14 moves.
- Turns are split into groups of 3. In group g (0 to 4), the boss uses Heavy on turn `seed[g] % 3` of the group and Strike on the other two.
- The UI shows the boss's intent before the player chooses.
- Attack: boss loses 20. Then, if the boss is alive, the player takes Strike 10 or Heavy 35.
- Block: no boss damage. The player takes Strike 2 or Heavy 5.
- Return true only if boss HP reaches 0 on the LAST move while player HP > 0.
- Reject: empty, more than 14 moves, unknown move value, moves after death or victory, fight unfinished.

Why this is fair: blocking every Heavy and attacking otherwise wins within 11 turns on every seed. Attacking every turn always loses. No single move list wins on all heavy patterns. Test all three claims across all 243 patterns.

## Puzzle rules ("Rune Sum")
- Eight runes: value i = 1 + (seed[i] % 20), for i 0 to 7.
- mask = seed[8] | 0x81. Target = sum of the values whose bit is set in mask.
- Moves layout: marker, 1 to 8 chosen rune indices (each 0 to 7, no repeats), then the round nonce.
- Return true if the chosen values sum to the target for that round.
Always solvable, seeded per player, quest and round. A new round gives a new puzzle.

## Registry
Constructor: `admin`, `pay_token` (native XLM asset contract).

| Function | Auth | Notes |
|---|---|---|
| register_quest(creator, rules, title) -> quest_id | creator | Starts unverified |
| set_verified(quest_id, bool) | admin | For reviewed rules |
| claim(player, quest_id, moves) -> item_id | player | Calls rules.verify; a wallet can claim the same quest again |
| get_quest(id), get_item(id), get_item_count() | none | Item ids are 1..=count |
| transfer(from, to, item_id) | from | Cancels any listing |
| list(owner, item_id, price) | owner | price > 0 |
| cancel(owner, item_id) | owner | |
| buy(buyer, item_id, expected_price) | buyer | Pays seller and changes owner in one transaction |

Item: id, quest_id, rules address, original_earner, timestamp, moves, owner, history (last 10 owners).
Quest: id, creator, rules address, title, verified.
Each registered quest is one challenge or puzzle level. A win on it mints an
item tied to that quest_id. There is one currency (XLM, set as pay_token);
claims and failed attempts do not use it. Players can retry as often as they
like. Each valid claim mints a new item, so a wallet can claim the same quest
reward again every time it wins.

Errors (typed): QuestNotFound, ItemNotFound, InvalidMoves, NotOwner, NotListed, PriceMismatch, BadPrice.
Emit events for claim, transfer, list, cancel and sale.
Extend TTL for instance, quest, item and listing entries.
Do not rely on events for history; read it from storage.

## Required tests
- Losing, empty, oversized, unknown and unfinished move lists are rejected; no item is created.
- A second claim by the same wallet on the same quest mints another item.
- A fixed pair of test addresses where A's winning moves fail for B (both games).
- Claim without the player's auth fails.
- Unauthorised transfer, buying a cancelled listing, wrong expected price and insufficient balance fail.
- A new rules contract works without changing the registry.
- Measure CPU and memory cost of a 14-move claim.
