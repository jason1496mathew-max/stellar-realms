# Stellar Realms

Game rewards that players cannot fake. A game plugs in a rules contract. A
player mints a collectible only by sending moves that win, and the contract
checks those moves on chain.

Stellar Realms (a boss fight) is the first game. Rune Sum (a small puzzle) is
the second, to show the same registry works with a different rules contract.

## How it works

1. The player sends moves to `claim(player, quest_id, moves)` in the registry.
2. The registry calls `verify(player, quest_id, moves)` on the quest's rules contract.
3. If it returns `true`, the registry mints an item. If `false`, nothing is minted.

The seed for each player is `sha256(address XDR || quest_id)` so the game cannot
be pre-solved by another player: one player's winning moves fail for everyone else.

## Layout

    contracts/registry/       quests, claims, items, market
    contracts/boss-rules/     Stellar Realms boss fight rules
    contracts/puzzle-rules/   Rune Sum rules
    web/                      React site (Vite, TypeScript, Tailwind, Canvas-free)
    web/src/rules/            the same rules in TypeScript, for the UI and replay
    shared/vectors.json       test vectors that the Rust tests and the web tests both read
    scripts/deploy.sh         build, deploy and register quests on testnet

## Run it

Contracts (needs Rust with the wasm target and the Stellar CLI):

    cargo test
    scripts/deploy.sh

The script deploys all three contracts to testnet, registers both quests, marks
them verified and writes `web/.env`.

Web:

    cd web
    npm install
    npm run dev

Checks:

    cd web
    npm run typecheck
    npm test
    npm run build

## Deployed contracts (testnet)

Filled by `scripts/deploy.sh` into `web/.env`.

| Contract | ID |
|---|---|
| Registry | not deployed yet |
| Boss rules | not deployed yet |
| Puzzle rules | not deployed yet |

## Claims in your own game

A rules contract only needs one function that returns a bool and never panics:

    verify(player: Address, quest_id: u32, moves: Vec<u32>) -> bool

Then register it:

    stellar contract invoke --id $REGISTRY_ID --network testnet --source $IDENTITY -- \
      register_quest --creator $CREATOR --rules $RULES_ID --title "My game"

A short example contract is in `contracts/puzzle-rules/src/lib.rs` (about 70
lines of rules code, no registry changes needed).

## Limits

- A valid win is proven, not that a human played. Bots can solve both games.
- Extra wallets can claim extra items, one per wallet per quest.
- The contracts are unaudited and run on Stellar testnet only.
- All names and art are original.
