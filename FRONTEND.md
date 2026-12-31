# Frontend

Stellar Realms is a static React single-page app. There is no backend and no
server-side session. The browser computes game state with the same rules as
the contracts, and the contracts decide whether a claim mints.

## Stack

Versions are pinned in `web/package.json`:

- React 19, React Router 7, Vite 8, TypeScript 7
- Tailwind CSS 4 with the Vite plugin
- Plain Canvas for the battle scene and galaxy explorer
- `@stellar/stellar-sdk` 17.5.0 for RPC, transactions and XDR
- `@stellar-wallets-kit/kit` 3.0.0-beta.1 for browser wallets
- Vitest 5 for tests

Styling is a black, white and paper-gray 1-bit space theme. The visual theme
and page copy are described in [ABOUT.md](ABOUT.md).

## Routes and navigation

Routes are defined in `web/src/App.tsx`:

| Route | Page | Purpose |
|---|---|---|
| `/` | `pages/Start.tsx` | Full-screen start screen with a centered Play button |
| `/hub` | `pages/Home.tsx` | Command hub with galaxy map, pilot HUD and mission log |
| `/explore` | `pages/Explore.tsx` | Playable 2D galaxy map |
| `/boss` | `pages/Boss.tsx` | Realm Warden real-time boss fight |
| `/puzzle` | `pages/Puzzle.tsx` | Rune Sum puzzle |
| `/item/:id` | `pages/Item.tsx` | Public item record and replay |
| `/market` | `pages/Market.tsx` | XLM marketplace |
| `/collection` | `pages/Collection.tsx` | Owned artifact collection |

Unknown routes redirect to `/`.

`components/Layout.tsx` hides the top bar and footer on `/`, `/hub` and
`/explore` (full-screen screens). Other pages get a header with the logo,
navigation links (Command, Explorer, Collection, Market) and `AccountBar`,
plus a footer that states the testnet and audit limits. The start screen is
not linked from inside the game.

## Pages

### Start screen (`/`)

The tunnel art fills the viewport. The title, tagline and a centered Play
button sit over it. A small line at the bottom says "Stellar testnet". Play
navigates to `/hub`.

### Command hub (`/hub`)

- `PlayerHud` shows the pilot identity, XLM balance from Horizon, and a level
  and XP bar derived only from the number of items the account owns on chain
  (2 items per level). It also has Play now and Connect wallet buttons when no
  account is active.
- `GalaxyMap` shows six worlds for information: The Realm Warden, Rune Sum,
  Aurora-9, Vespera, Vault of Relics and Trade Station. Aurora-9 and Vespera
  are marked under preparation. Travel happens on the Explore page.
- `MissionPanel` lists four missions: boss fight, puzzle, collection and
  marketplace. When an account is active it reads the account's items and
  shows counts such as items claimed or owned. Without an account it asks the
  player to connect.
- If contracts are not configured, `SetupNotice` says so and the games still
  run in practice mode.

### Explore Galaxy (`/explore`)

A full-screen 2D map with a ship and six destinations. Controls are WASD or
arrow keys and the on-screen touch pad. Fly near a destination to discover it,
then press Enter or E to open it. Open destinations:

| World | Opens |
|---|---|
| Ember Prime | `/boss` |
| Rune-7 | `/puzzle` |
| Nova Station | `/market` |
| Celestial Vault | `/collection` |

Aurora-9 and Vespera have no route and show an "under preparation" notice.
Pause with Esc, P or the pause control. Discovery progress is saved in
`localStorage` under `stellar-realms:explore:v1` and can be reset from the
page. It is not on chain and does not affect XP, items or XLM. The page
supports reduced-motion preferences.

### Boss fight (`/boss`)

- With an account and configured contracts, the fight seed is the on-chain
  boss seed for the account and boss quest. Otherwise the page runs a practice
  fight with a random seed. The badge says whether the win can be minted.
- A Canvas `BattleRenderer` draws the scene. The game loop runs one rules tick
  every 50 ms (20 ticks per second) with `newFight` and `stepFight`.
- Controls: W/S or arrow keys to move, J/K/L or 1/2/3 to fire light, heavy and
  special, and touch buttons for movement and fire. A sound toggle controls
  the browser sound effects.
- HUD boxes show your hull, Warden hull, points (out of 30) and recoil.
- On a win, `ClaimButton` submits the recorded action list. Without an account
  or contracts, the page says it was a practice fight and does not offer a
  claim. On a loss, the page shows the game-over art and a Try again button.
- There is no separate cheat panel. The games only offer a claim for the
  moves that produced the win, and the contract checks those moves.

### Rune Sum (`/puzzle`)

- With an account and configured contracts, the puzzle seed comes from the
  account, puzzle quest and round. The page generates a random 32-bit round
  for a new challenge. Without an account or contracts, it uses a random
  practice seed and wins do not mint.
- The page shows eight rune values, the target and the running sum. Runes can
  be toggled on and off; each rune can be used once. Clear the runes resets the
  selection.
- The claim button sends round-aware moves `[marker, rune indices, round]`.
- If `usesLegacyPuzzleRules()` is true for the configured puzzle contract, the
  page uses the legacy seed and rune-only moves instead. That is the current
  deployed configuration.
- After a successful claim, "Claim another" starts a fresh round for
  round-aware rules. For legacy rules it keeps the same challenge and format.
- Each valid claim mints another item for the same quest.

### Item (`/item/:id`)

Requires configured contracts but no wallet connection.

- Shows the artifact name (Warden's Crest, Runic Relic or Artifact), serial
  `SR—<id>`, quest title, rules contract, earner, owner, mint time and
  winning moves. Explorer links open the rules contract and accounts on
  Stellar Expert.
- Shows a "Verified rules" or "Community rules" badge from the quest's
  `verified` flag.
- Boss replay: runs `simulateBoss` and `replaySteps` with the TypeScript rules
  and shows fight time, player hull left, shot and hit counts, and event
  steps.
- Puzzle replay: decodes round-aware moves when present, otherwise treats the
  moves as legacy rune indices. Shows chosen runes, sum, target and rune
  values. Old items stay readable because legacy seed rules are kept.
- History shows the last 10 owners, oldest first, with earner and current
  owner labels.
- Links to open the item in the market.

### Collection (`/collection`)

Requires configured contracts. Without an account it shows a prompt to use
Play now or Connect wallet.

- Reads all items owned by the current account through `getCollection`, plus
  quest titles and listings for those items.
- `artifacts.ts` names and groups items:
  - `artifactKind` uses the quest ID first, then falls back to the rules
    contract address. Boss quest -> `boss`, puzzle quest or legacy puzzle
    rules -> `puzzle`, otherwise `unknown`.
  - `groupInventory` groups by `${kind}:${questId}` so item ID and display
    order do not decide the artifact type.
  - Quantity owned counts only items owned by the account and not listed for
    sale. Listed items are kept in a separate list and shown on the card.
- One `ArtifactGroupCard` is rendered per group. Each card owns its own
  `useState(false)` and has a stable key from `group.key`, so one card expands
  or collapses independently.
- Collapsed cards show the art, artifact name, quest title, quantity owned and
  "Show items". Expanded cards show each individual item's serial, "Earned by
  you" or "Bought or received", minter, Open artifact and Open in market
  links, and a "Listed for sale — not counted above" section when needed.
- The grid uses `items-start`, so cards take only their own content height and
  do not stretch to match an expanded neighbour. Cards keep responsive
  columns (`sm:grid-cols-2 xl:grid-cols-3`).

### Market (`/market`)

Requires configured contracts. Prices are in testnet XLM.

- `getListings` scans all items and listings, keeps only listings whose
  seller still owns the item, and shows them newest first.
- Buyers can buy from the list. Sellers see their own listing marked.
- The item loader accepts an item number or the `?item=<id>` query parameter
  used by Collection and Item links.
- Owner actions on the loaded item: list for a price in XLM, cancel a listing,
  buy if the item is listed to someone else, and transfer to another valid
  Stellar public key. Input checks reject bad prices, invalid addresses and
  self-transfers on the page. The contract repeats ownership and price checks.
- `xlmToStroops` and `stroopsToXlm` convert between XLM strings and integer
  stroops (1 XLM = 10,000,000 stroops).
- Status text shows preparing, signing, submitting and confirmed. Results show
  a transaction link. The page refreshes the item, listings and balance after
  a successful action.

## Wallet, demo account and signing

`stellar/session.tsx` provides one session context for the whole app.

- **Demo mode:** `Play now` calls `startDemo`. It loads an existing demo
  keypair from `localStorage` (`stellar-realms:demo-secret`) or creates one
  with `Keypair.random()`. It checks the account on Horizon, funds it with
  Friendbot when missing, waits until the account exists and reads the native
  XLM balance. Disconnect forgets the demo secret. This is the "Testnet
  wallet · play XLM" account used for easy minting.
- **Wallet mode:** `Connect wallet` calls `StellarWalletsKit.authModal()` with
  the default modules on testnet. Disconnect calls the kit disconnect method.
- **Signing:** `sign(xdr)` signs with the local demo keypair for demo mode, or
  calls `StellarWalletsKit.signTransaction` for wallet mode.
- Mode and account balance are refreshed on address change.

`stellar/demo.ts` holds the localStorage, Friendbot and Horizon helpers.

## Blockchain integration

`stellar/registry.ts` is the only client for the registry contract.

- Network settings come from `config.ts`: `TESTNET_PASSPHRASE`, `RPC_URL`,
  `HORIZON_URL`, `FRIENDBOT_URL`, contract IDs and quest IDs.
- Contract ID precedence: `VITE_*` environment variable first, then
  `web/src/deployed.contracts.json`. Quest IDs use environment then JSON.
- Read calls build a transaction from a placeholder source account, simulate
  it on Soroban RPC and decode the result. Used for `get_item_count`,
  `get_item`, `get_quest` and `get_listing`.
- Write calls use `submitCall`:
  1. Build a transaction for the registry method.
  2. Simulate it. If simulation fails, throw `ClaimRejected` with a plain
     message. Nothing is signed or sent.
  3. Assemble the transaction from the simulation.
  4. Ask the session to sign.
  5. Submit with `sendTransaction`.
  6. Poll `getTransaction` until `SUCCESS` or `FAILED` (up to 30 tries,
     1.5 s apart).
  7. Report `confirmed` only after success.
- Contract error codes 1 to 7 map to plain sentences. Batch reads handle 10
  item IDs at a time.
- `claimItem`, `listItem`, `cancelListing`, `buyItem` and `transferItem` use
  this same flow.

## Rules in TypeScript

`web/src/rules/` contains pure functions that mirror the Rust contracts:

- `seed.ts`: `computeSeed` and `computePuzzleSeed`.
- `boss.ts`: arena constants, `newFight`, `stepFight`, `bossWin`,
  `simulateBoss`, `replaySteps` and a test solver bot.
- `puzzle.ts`: `runeValues`, `targetMask`, `puzzleTarget`, `puzzleSolution`,
  `encodePuzzleMoves`, `decodePuzzleMoves`, `puzzleWin`,
  `legacyPuzzleMovesWin`, `puzzleMovesWin`, `freshPuzzleChallenge`.
- `index.ts`: re-exports the rules.

`shared/vectors.json` holds seed, round-seed, boss and puzzle vectors. Both the
Rust tests and `web/src/rules/rules.test.ts` check them. The contract remains
the authority; the TypeScript rules drive the UI, replay and tests.

## Practice mode and contract setup

`contractsReady()` is true only when the registry, boss rules and puzzle
rules IDs are all configured. Without IDs, or without an active account, the
games run practice rounds and wins do not mint. Collection, Market and Item
pages show a setup notice instead of on-chain data. The deployed contract IDs
are already in `web/src/deployed.contracts.json`, so a normal build has
minting enabled once an account is active.

## Tests and checks

Web tests use Vitest:

- `artifacts.test.ts`: artifact names and serials, grouping, quantities,
  listed/owned split, repeat ownership changes, independent toggle helper and
  item record preservation.
- `stellar/collection.test.ts`: owned-item filtering for earned and bought
  items.
- `stellar/market.test.ts`: XLM/stroop conversion, listing filtering and
  submission error details.
- `rules/rules.test.ts`: seed vectors, boss and puzzle rules, legacy puzzle
  compatibility, round-aware moves and solver checks.
- `game/explore.test.ts`: destinations, routes, upcoming worlds, ship and
  discovery state.
- `config.test.ts`: legacy puzzle contract detection.

Commands:

    cd web
    npm run typecheck
    npm test
    npm run build

## Not included

- No public frontend URL is recorded yet; the site has not been publicly
  deployed.
- No backend, user accounts, database or server anti-cheat.
- No Game Coin. Only native XLM is used in the market.
- No separate "Try to cheat" panel in the current UI.
- No gameplay leveling or equipment system. The hub's level and XP display is
  only derived from owned on-chain items.
- Contracts are unaudited and run on Stellar testnet only.
