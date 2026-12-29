# Stellar Realms

Game rewards that players cannot fake. A game plugs in a rules contract. A
player mints a collectible only by sending moves that win, and the Soroban
contract checks those moves on chain.

Stellar Realms (a boss fight) is the first game. Rune Sum (a small puzzle) is
the second, to show the same registry works with a different rules contract.

## Live demo

- Site: not deployed yet. See [Deploy the frontend](#deploy-the-frontend).
- Network: Stellar testnet only. No real value.

## How it works

1. The player sends moves to `claim(player, quest_id, moves)` in the registry.
2. The registry calls `verify(player, quest_id, moves)` on the quest's rules contract.
3. If it returns `true`, the registry mints an item. If `false`, nothing is minted.

The site never invents success. It shows a mint only after the network confirms
the transaction. A failed simulation of a losing claim is enough to show
"Rejected: no item minted", and nothing is sent.

The seed for each player is `sha256(address XDR || quest_id)`, so the game
cannot be pre-solved by another player: one player's winning moves fail for
everyone else.

## Games

- **Boss fight** (`/boss`): a real-time duel. Move up and down, dodge the
  Warden's shots, and fire light (5 damage, 2 points, 1 s recoil), heavy
  (15 damage, 5 points, 3 s recoil) or special (50 damage, costs 30 points).
  Both ships shoot at the same time. The Warden has 350 hull and you have
  120 seconds to break it. The fight runs at 20 ticks per second and
  every action is recorded, so the contract can replay the exact fight.
  Keyboard: W/S or arrows to move, J/K/L (or 1/2/3) to fire. Touch buttons on
  a phone. Animated Canvas scene and a sound toggle.
- **Rune Sum** (`/puzzle`): pick runes that add up to the target.
- **Start screen** (`/`): the first page when the game opens. The tunnel art
  fills the screen and a Play button sits in the exact middle. Play enters the
  command hub; the start screen is not linked from inside the game.
- **Command hub** (`/hub`): the galaxy map. Six worlds are shown for
  information; travel happens in Explore Galaxy.
- **Collection** (`/collection`): items the account earned or bought.
- **Market** (`/market`): browse the items for sale and buy one, or list, cancel
  and transfer your own items for XLM.
- **Item** (`/item/:id`): public page, no wallet needed. Shows the rules
  contract, earner, owner, history, explorer links and a replay of the moves.

Practice mode: without an account or without contract IDs, both games run a
practice round with a random seed. Wins do not mint.

## Economy and rewards

- XLM is the only currency. There is no game coin.
- A win on a quest mints one collectible item into the player's collection.
  Different quests mint different items.
- Failed attempts mint nothing and cost no currency. Players can retry as often
  as they like. Each valid claim mints another item, so a wallet can win the same
  quest again and get the same reward again.
- The market uses native XLM. A buyer pays the seller in the same transaction
  that moves the item to the buyer.
- The explorer's discovery progress is local demo state in the browser. It does
  not mint items, award XP or change XLM balances.

## Layout

    contracts/registry/       quests, claims, items, market
    contracts/boss-rules/     Stellar Realms boss fight rules
    contracts/puzzle-rules/   Rune Sum rules
    web/src/pages/            one file per route
    web/src/rules/            the same rules in TypeScript, for the UI and replay
    web/src/game/             Canvas renderers, explorer physics, sound
    web/src/stellar/          session, demo account, registry client
    web/src/config.ts         network and contract IDs
    web/src/deployed.contracts.json  contract IDs, written by the deploy workflow
    shared/vectors.json       test vectors that the Rust tests and the web tests both read
    scripts/deploy.sh         build, deploy and register quests on testnet
    .github/workflows/        CI and testnet deploy

## Run it

Web (Node 22 or newer):

    cd web
    npm install
    npm run dev

The dev server prints the link, usually <http://localhost:5173/>.

Contract checks need Rust with the `wasm32v1-none` target and the Stellar CLI:

    cargo test --workspace
    stellar contract build

## Environment variables

The frontend reads these at build time. Each one is optional: when it is
missing, the ID comes from `web/src/deployed.contracts.json`, which the deploy
workflow fills in and commits.

| Name | Meaning |
|---|---|
| `VITE_REGISTRY_ID` | Registry contract ID |
| `VITE_BOSS_RULES_ID` | Boss rules contract ID |
| `VITE_PUZZLE_RULES_ID` | Puzzle rules contract ID |
| `VITE_BOSS_QUEST_ID` | Quest id of the boss fight (starts at 1) |
| `VITE_PUZZLE_QUEST_ID` | Quest id of the puzzle (starts at 1) |
| `VITE_RPC_URL` | Soroban RPC endpoint, default testnet |
| `VITE_HORIZON_URL` | Horizon endpoint, default testnet |
| `VITE_FRIENDBOT_URL` | Friendbot endpoint, default testnet |

`web/.env.example` lists the same names. `scripts/deploy.sh` writes `web/.env`
after a local deploy. Never commit `web/.env`.

## Deploy the contracts (testnet)

The preferred way is GitHub Actions, because it needs no local Rust or Stellar
CLI:

1. Open the **Actions** tab, then **Deploy testnet**, then **Run workflow**.
   It also runs on a push to `main` that changes `contracts/**` or
   `scripts/deploy.sh`.
2. The workflow generates a new keypair, funds it with Friendbot, builds the
   three contracts, deploys them, registers both quests, marks them verified,
   and writes the IDs into `web/src/deployed.contracts.json` and the table
   below. It commits and pushes that change.
3. The job summary and the `deployed-contracts` artifact hold the IDs and the
   `web/.env` file.

There is no secret to set. The deployer key exists only inside the run. If you
want a permanent admin key, run `scripts/deploy.sh` on a machine with the
Stellar CLI and set `STELLAR_IDENTITY` to an identity you keep.

Local deploy:

    STELLAR_IDENTITY=my-key scripts/deploy.sh

## Deployed contracts (testnet)

<!-- CONTRACT_IDS_START -->
Network: testnet · deployed 2026-12-29T07:30:43Z

| Contract | ID |
|---|---|
| Registry | [CCZFUA...HDUF](https://stellar.expert/explorer/testnet/contract/CCZFUANOZRZZ6MWYGBDRCCHIG4TKI332YVYCZKFMF5BQHEGYQHSSHDUF) |
| Boss rules | [CCWFL4...5NYU](https://stellar.expert/explorer/testnet/contract/CCWFL4HMHSS5BKKFJQMDD56NMZAM6RALJFNPBS7D2PPVJU2ARAA45NYU) |
| Puzzle rules | [CDLHMO...FESL](https://stellar.expert/explorer/testnet/contract/CDLHMO6QGREZRKJ7OYHFMSXCY6UEB4S7Y6QAGRA5FBR26OHJ34K7FESL) |
| Native XLM token (pay token) | [CDLZFC...CYSC](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) |

Boss quest id: 1 · Puzzle quest id: 2 · Admin: GC5ARGMT52ZOZJPTRU5BXUP6AXIYQ2YNCWJSOQYKFHW3ZHY7RHLX4VYB
<!-- CONTRACT_IDS_END -->

## Proof on testnet

A live check ran against these contracts on 27 Dec 2026:

- A losing claim (`[0]` on the boss quest) was rejected in simulation and
  minted nothing.
- A winning claim minted item #1 for the player. The registry reported the
  status steps `preparing, signing, submitting, confirmed`.
- The item page data showed the same account as earner and owner.
- Claim transaction:
  <https://stellar.expert/explorer/testnet/tx/24a07fdab8be5036fdb928cd22c6223f160ce24e02968ba16dd0f23fa0109e12>

A losing claim never sends a transaction, so there is no hash for it.

## Deploy the frontend

The build is a static site. The repository has a root `vercel.json` that
builds `web/` and rewrites deep links to `index.html`:

1. Import the repository in Vercel. Keep the root directory as the repository
   root; `vercel.json` sets the install, build and output paths.
2. Deploy. No environment variables are needed, because the contract IDs are
   already in `web/src/deployed.contracts.json`. You can override any of them
   with the `VITE_*` variables above.
3. Netlify also works: set the base directory to `web`, the build command to
   `npm run build` and the publish directory to `dist`. `web/public/_redirects`
   sends deep links to `index.html`.

## Claims in your own game

A rules contract only needs one function that returns a bool and never panics:

    verify(player: Address, quest_id: u32, moves: Vec<u32>) -> bool

Then register it:

    stellar contract invoke --id $REGISTRY_ID --network testnet --source $IDENTITY -- \
      register_quest --creator $CREATOR --rules $RULES_ID --title "My game"

The full interface is in [CONTRACTS.md](CONTRACTS.md). A short example contract
is in `contracts/puzzle-rules/src/lib.rs` (about 70 lines of rules code, no
registry changes needed).

## Checks

    cd web
    npm run typecheck
    npm test
    npm run build

The same checks, plus `cargo test --workspace` and `stellar contract build`,
run on every push in `.github/workflows/ci.yml`.

## Demo walkthrough

1. Open the site. Press **Play now** in the header. The site makes a browser
   keypair, funds it with Friendbot and shows the XLM balance.
2. Pick the boss planet and win the real-time fight: dodge the Warden's shots
   and hit it with light, heavy and special shots. Press **Claim item**, sign
   nothing (the demo key signs), wait for "Confirmed on testnet", then open
   item #1.
3. Open the item page. It replays the winning moves and shows the explorer
   links. It needs no wallet.
4. Claims are verified by the contract. A losing or edited move list is rejected
   by the contract and no item is minted.
5. Open the puzzle, solve it, claim item #2. Same registry, different rules
   contract, no registry change.
6. Open the market, list item #1 for 5 XLM, then buy it from a second account
   (another browser profile or a second demo account).
7. Show the collection page and the explorer map.

## Limits

- A valid win is proven, not that a human played. Bots can solve both games.
- Extra wallets can claim extra items, and the same wallet can claim the same quest reward again.
- The contracts are unaudited and run on Stellar testnet only.
- The explorer map's progress is local demo state, not on chain. Aurora-9 and
  Vespera are under preparation and show a notice when scanned.
- All names and art are original.

## Docs

- [CONTRACTS.md](CONTRACTS.md): contract interface, errors, events.
- [FRONTEND.md](FRONTEND.md): screens, states, demo account.
- [PLAN.md](PLAN.md): schedule and checklist.
- [difficulties.txt](difficulties.txt): known environment problems.
