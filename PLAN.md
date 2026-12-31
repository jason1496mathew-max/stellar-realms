# Implementation Status

Last updated: 31 December 2026.

This file replaces the original day-by-day build schedule with the current
state of the project. Completed work is separated from open items and known
limits.

## Completed

### Contracts

- [x] Registry contract: quest registration, verification flag, claims,
  unique item IDs, repeat claims, ownership history, transfer, list, cancel
  and XLM purchase.
- [x] Boss rules contract: tick-based real-time fight at 20 ticks per second,
  seeded per player and quest, with full replay and win checks.
- [x] Puzzle rules contract: Rune Sum with eight runes, seeded target and
  round-aware moves in the current source.
- [x] Shared Rust and TypeScript vectors in `shared/vectors.json`.
- [x] Rust unit tests for all three contracts, including losing claims,
  repeat claims, cross-player rejection, auth failures, market failures and
  claim cost measurement.
- [x] Testnet deployment workflow and local deploy script.
- [x] Current contract IDs recorded in `web/src/deployed.contracts.json` and
  the README table (deployed 29 Dec 2026).

### Web app

- [x] Demo account with Friendbot funding, wallet connection through Stellar
  Wallets Kit and one transaction flow for claim, list, cancel, buy and
  transfer.
- [x] Start screen and command hub with galaxy map, pilot HUD and mission log.
- [x] Explore Galaxy map with four open worlds and two worlds under
  preparation (Aurora-9 and Vespera).
- [x] Realm Warden boss fight with Canvas battle scene, keyboard and touch
  controls, sound toggle and claim flow.
- [x] Rune Sum puzzle with claim flow, repeat claims and legacy puzzle
  compatibility for the current deployed contract.
- [x] Public item page with metadata, explorer links, history and replay.
- [x] Collection with grouped artifact cards, unique serials, independent
  expand/collapse and owned/listed quantity split.
- [x] XLM market with listings, buy, list, cancel and transfer.
- [x] Practice mode when no account or no contract IDs are configured.
- [x] Web tests for artifacts, collection, market, rules, explorer and config.

### Project

- [x] CI workflow for contract tests and web checks.
- [x] Deploy testnet workflow and README contract-table update script.
- [x] README, CONTRACTS, FRONTEND, PLAN, ABOUT and environment notes updated
  to match the implementation.

## Verification status

- Web checks pass locally: `npm run typecheck`, `npm test` and `npm run build`.
  The test suite has 63 tests in 6 files.
- Contract tests are defined in the Rust workspace and run in GitHub Actions
  on pushes. Local `cargo test` and the Stellar CLI are blocked by a Windows
  Application Control policy on the development machine.
- A live testnet check on an earlier deployment (27 Dec 2026) showed a losing
  claim rejected in simulation, a winning claim minted, and a transaction
  hash recorded in the README.
- The currently recorded contracts were deployed on 29 Dec 2026. A fresh
  end-to-end check against these IDs is still open.
- The UI has not been audited in every browser or on every screen size.

## Open items

- [ ] Deploy the frontend publicly (Vercel or Netlify) and record the URL.
  No public URL exists yet.
- [ ] Run a fresh claim, rejection, item and market check against the current
  29 Dec deployment.
- [ ] Deploy the round-aware puzzle rules source as the active puzzle contract
  if the round-aware flow is wanted in the live app. The currently recorded
  puzzle ID uses legacy puzzle mode.
- [ ] Measure total time to mint from a fresh browser on the public site.
- [ ] Collect and record feedback from real developers, including negative
  feedback.
- [ ] Record the demo video.
- [ ] Security audit and production hardening. The contracts are unaudited
  and testnet only.
- [ ] Confirm whether any work predates the submission period and declare it.

## Known limits

- A valid win is proven, not that a human played. Bots can solve both games.
- Extra wallets can claim extra items. The same wallet can claim the same
  quest reward again, and each win mints another item.
- There is no Game Coin. XLM is the only currency.
- The market has no order book, auctions or offers. Only fixed-price listings
  exist.
- The explorer discovery progress is local browser state, not on chain.
- Aurora-9 and Vespera are shown as under preparation and have no routes.
- The start screen cannot be reached again from inside the game; reloading the
  root URL shows it again.
- Contracts are unaudited and run on Stellar testnet only.
- All names and art are original.
