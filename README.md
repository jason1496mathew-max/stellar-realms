# Stellar Realms

Game rewards that players cannot fake. A game plugs in a rules contract. A
player mints a collectible only by sending moves that win, and the Soroban
contract checks those moves on chain.

Stellar Realms is a real-time boss fight. Rune Sum is a small puzzle. Both use
the same registry contract and prove that a new game can be added without
changing the registry. Stellar Realms is intended for players interested in
space-themed games, skill-based challenges, digital collectibles and
blockchain-powered gaming.

## Live demo and network

- **Frontend:** https://stellar-realms.vercel.app/
- **Network:** Stellar testnet only. No real value.
- **Backend:** none. The site is a static build and reads and writes the chain directly.

## How it works

1. The player sends moves to `claim(player, quest_id, moves)` in the registry contract.
2. The registry calls `verify(player, quest_id, moves)` on the rules contract for that quest.
3. If `verify` returns `true`, the registry mints a new item with a unique item ID.
   If it returns `false`, the registry returns `InvalidMoves` and mints nothing.

The site never invents success. It simulates the call first. If the simulation
fails, nothing is sent and the site shows the rejection message. A mint is
shown only after the network confirms the transaction.

Each quest has one rules contract. The boss seed is
`sha256(XDR of player address || quest_id)`. The round-aware puzzle seed adds
a 32-bit round value. A different player or quest gets a different challenge,
so one player's winning moves fail for another player.

## Games

- **Boss fight — The Realm Warden** (`/boss`): a real-time duel at 20 ticks
  per second. Move up and down, dodge the Warden's shots, and fire light
  (5 damage, +2 points, 1 s recoil), heavy (15 damage, +5 points, 3 s recoil)
  or special (50 damage, costs 30 points, 2 s recoil). The Warden has 350 hull
  and several attack patterns; you have 100 hull and 120 seconds. Every tick's
  action is recorded, so the contract can replay the exact fight. Controls:
  W/S or arrow keys to move, J/K/L or 1/2/3 to fire, and touch buttons on a
  phone. The fight has a Canvas scene and a sound toggle.
- **Rune Sum** (`/puzzle`): pick runes whose values add up to the target.
  Each rune can be used once. The puzzle is generated from the player, quest
  and round. The current source supports a new random round after each mint.
- **Start screen** (`/`): the first page when the game opens. The tunnel art
  fills the screen and the Play button sits in the middle. Play enters the
  command hub. No page inside the game links back to the start screen.
- **Command hub** (`/hub`): the galaxy map, pilot HUD and mission log. Six
  worlds are shown for information; travel happens in Explore Galaxy. The
  pilot level and XP bar are derived from the number of items the account
  owns on chain. They are not a separate game system.
- **Explore Galaxy** (`/explore`): a full-screen 2D galaxy map. Fly with WASD,
  arrow keys or the touch pad. Fly near Ember Prime, Rune-7, Nova Station or
  Celestial Vault to discover it, then press Enter or E to open its route. Aurora-9
  and Vespera are shown as under preparation and have no route. Discovery
  progress is local browser state only; it is not on chain.
- **Collection** (`/collection`): items the account earned or bought.
- **Market** (`/market`): browse items for sale and buy one, or list, cancel
  and transfer your own items for XLM.
- **Item** (`/item/:id`): public page, no wallet needed. It shows the artifact
  name, item ID, rules contract, earner, owner, history, explorer links and a
  replay of the winning moves.

Practice mode: without an account or without contract IDs, both games run a
practice round with a random seed. Wins do not mint.

## Economy, rewards and artifacts

- **XLM is the only currency.** There is no game coin.
- A win on a quest mints one collectible item into the player's collection.
  Different quests mint different items.
- Failed attempts mint nothing and cost no currency. Players can retry as
  often as they like.
- A wallet can claim the same quest reward again. Each valid claim mints a new
  item with its own unique item ID.
- Artifact names come from the quest type:
  - **Warden's Crest** for the Stellar Realms boss quest.
  - **Runic Relic** for the Rune Sum puzzle quest.
  - **Artifact** for an unknown quest type.
- The unique on-chain item ID is shown as a serial, for example `SR—4`.
  Individual items are never merged.
- The Collection groups items into one card per artifact type. Each card starts
  collapsed and expands independently to show each item, its serial, earner
  details and actions. The quantity owned counts only items that are owned and
  not listed for sale. Listed items stay in a separate section on the card and
  are not counted in the owned quantity.
- The market uses native XLM through the Stellar Asset Contract. A buyer pays
  the seller in the same transaction that moves the item to the buyer.

## Wallet and transaction flow

- **Play now** creates a testnet keypair in the browser, keeps it in
  `localStorage`, funds it with Friendbot and shows the XLM balance. It is
  labelled as a testnet account with no real value. The secret key stays in
  the browser.
- **Connect wallet** uses Stellar Wallets Kit with the Stellar testnet network.
- Both claim and market actions use the same flow: build, simulate, assemble,
  sign, submit, wait for confirmation. The testnet demo key signs in the
  browser; a connected wallet asks the user to sign.
- Reads such as item, quest, listing and collection data use read-only
  simulation calls to the registry contract.

## Layout

    contracts/registry/       quests, claims, items, listings and market
    contracts/boss-rules/     Stellar Realms tick-based boss rules
    contracts/puzzle-rules/   Rune Sum rules
    web/src/pages/            one file per route
    web/src/rules/            the same rules in TypeScript, for the UI and replay
    web/src/game/             Canvas renderers, explorer physics, sound
    web/src/stellar/          session, demo account, wallet, registry client
    web/src/artifacts.ts      artifact names, serials, grouping and listed/owned split
    web/src/config.ts         network, contract IDs, explorer links
    web/src/deployed.contracts.json  contract IDs written by the deploy workflow
    shared/vectors.json       test vectors shared by Rust tests and web tests
    scripts/deploy.sh         build, deploy and register quests on testnet
    scripts/update-readme-ids.mjs  update the contract table below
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

Web checks:

    cd web
    npm run typecheck
    npm test
    npm run build

The same checks, plus `cargo test --workspace` and `stellar contract build`,
run on every push in `.github/workflows/ci.yml`. The web tests run with
Vitest. The Rust tests include shared test vectors from `shared/vectors.json`.

## Environment variables

The frontend reads these at build time. Each one is optional: when it is
missing, the ID or quest number comes from `web/src/deployed.contracts.json`,
which the deploy workflow fills in and commits.

| Name | Meaning |
|---|---|
| `VITE_REGISTRY_ID` | Registry contract ID |
| `VITE_BOSS_RULES_ID` | Boss rules contract ID |
| `VITE_PUZZLE_RULES_ID` | Puzzle rules contract ID |
| `VITE_BOSS_QUEST_ID` | Quest ID of the boss fight (currently 1) |
| `VITE_PUZZLE_QUEST_ID` | Quest ID of the puzzle (currently 2) |
| `VITE_RPC_URL` | Soroban RPC endpoint, default testnet |
| `VITE_HORIZON_URL` | Horizon endpoint, default testnet |
| `VITE_FRIENDBOT_URL` | Friendbot endpoint, default testnet |

`web/.env.example` lists the same names. `scripts/deploy.sh` writes `web/.env`
after a local deploy. Never commit `web/.env`.

`web/src/deployed.contracts.json` also has a `legacyPuzzleRules` list. When
the configured puzzle rules ID is in that list, the frontend uses the older
seed and rune-only move format for that contract. The currently recorded
puzzle contract ID is in that list, so the current deployment uses legacy
puzzle mode. A fresh deploy of the current source writes a round-aware puzzle
contract and does not add it to the legacy list.

## Deploy the contracts (testnet)

The preferred way is GitHub Actions, because it needs no local Rust or
Stellar CLI:

1. Open the **Actions** tab, then **Deploy testnet**, then **Run workflow**.
   It also runs on a push to `main` that changes `contracts/**`,
   `scripts/deploy.sh`, `scripts/update-readme-ids.mjs` or the workflow.
2. The workflow generates a new keypair, funds it with Friendbot, builds the
   three contracts, deploys them, registers both quests, marks them verified,
   and writes the IDs into `web/src/deployed.contracts.json` and the table
   below. It commits and pushes that change.
3. The job summary and the `deployed-contracts` artifact hold the IDs, the
   JSON file and the `web/.env` file.

There is no secret to set. The deployer key exists only inside the run. That
also means a new deploy changes the admin to the new key. If you want a
permanent admin key, run `scripts/deploy.sh` on a machine with the Stellar CLI
and set `STELLAR_IDENTITY` to an identity you keep.

Local deploy:

    STELLAR_IDENTITY=my-key scripts/deploy.sh

## Deployed contracts (testnet)

<!-- CONTRACT_IDS_START -->
Network: testnet · deployed 2026-12-29T12:24:13Z

| Contract | ID |
|---|---|
| Registry | [CC5VJF...BG3A](https://stellar.expert/explorer/testnet/contract/CC5VJFQJ7J4I4P4PII42DE4JBKV4L5DWUUXJG6W26DNNHQKABHTJBG3A) |
| Boss rules | [CDO525...UT3I](https://stellar.expert/explorer/testnet/contract/CDO525V3X54BMQRHWZHQQV53TXF2AFLFFS45DFDX3PUZK3TRHVQCUT3I) |
| Puzzle rules | [CAYXL5...DZWB](https://stellar.expert/explorer/testnet/contract/CAYXL5X7RHDGPTFRES76NXBHLPPBUFXDAO42ID2JSAICIIYIP645DZWB) |
| Native XLM token (pay token) | [CDLZFC...CYSC](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) |

Boss quest id: 1 · Puzzle quest id: 2 · Admin: GCOC4C3RPIHDCYH5XQXLXCAP4DNONTWQSDM3IGDK7MFSVASCBBW6MKDG
<!-- CONTRACT_IDS_END -->

## Proof on testnet

A live check against an earlier testnet deployment ran on 27 Dec 2026:

- A losing claim (`[0]` on the boss quest) was rejected in simulation and
  minted nothing.
- A winning claim minted item #1 for the player. The registry reported the
  status steps `preparing, signing, submitting, confirmed`.
- The item page data showed the same account as earner and owner.
- Claim transaction:
  <https://stellar.expert/explorer/testnet/tx/24a07fdab8be5036fdb928cd22c6223f160ce24e02968ba16dd0f23fa0109e12>

A losing claim never sends a transaction, so there is no hash for it. The
contract IDs in the table above were recorded by a later deploy on 29 Dec
2026. The deployed Vercel frontend at https://stellar-realms.vercel.app/ and
its Stellar testnet functionality have now been tested, including wallet
connection, claims, repeat claims, Realm Warden achievement claims, marketplace
listings, purchases and ownership transfers.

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
is in `contracts/puzzle-rules/src/lib.rs`.

## Demo walkthrough

1. Open the site. The start screen has a centered **Play** button. Inside the
   game, press **Play now** in the header. The site makes a browser keypair,
   funds it with Friendbot and shows the XLM balance.
2. Open Explore Galaxy, fly to Ember Prime and enter it. Win the real-time
   boss fight, press **Claim item**, wait for "Confirmed on testnet", then
   open the minted artifact.
3. Open the item page. It replays the winning moves and shows the explorer
   links. It needs no wallet.
4. A losing or edited move list is rejected by the contract and no item is
   minted. The game only sends a claim after simulation accepts the moves.
5. Open Explore Galaxy, fly to Rune-7 and solve Rune Sum. Claim a Runic Relic.
   The same registry works with a different rules contract and no registry
   change.
6. Open Collection to see the grouped artifact cards. Expand one card to see
   each item ID and its actions.
7. Open Market, list an item for XLM, then buy it from a second account
   (another browser profile or a second demo account).
8. Open Explore Galaxy and the command hub to see the map and mission log.

## Limits

- A valid win is proven, not that a human played. Bots can solve both games.
  The boss rules include a solver bot used in tests to show that the tested
  seeds can be beaten.
- Extra wallets can claim extra items, and the same wallet can claim the same
  quest reward again.
- The contracts are unaudited and run on Stellar testnet only.
- The explorer map's progress is local demo state, not on chain. Aurora-9 and
  Vespera are under preparation and show a notice when scanned.
- The current deployed puzzle contract uses the legacy seed and rune-only move
  format. The round-aware puzzle source is ready, but it is not the currently
  recorded deployment.
- All names and art are original.

## Docs

- [CONTRACTS.md](CONTRACTS.md): contract interface, rules, storage, errors and events.
- [FRONTEND.md](FRONTEND.md): pages, wallet, transaction flow and frontend layout.
- [PLAN.md](PLAN.md): implementation status, completed work and open items.
- [ABOUT.md](ABOUT.md): visual design and page guide.
- [difficulties.txt](difficulties.txt): local environment notes and open checks.
