# Execution Plan

## 22 Dec: Contracts
- Set up the repo, Rust and Stellar CLI.
- Boss rules, then registry `register_quest`, `claim`, `get_item`, with tests.
- Deploy to testnet and record IDs in README.

Done when: a winning claim mints on testnet and a losing one is rejected.

## 23 Dec: Web claim loop
- TypeScript rules and shared vectors.
- Demo account, wallet connect, bare boss screen, claim, item page. Deploy the site.

Done when: a fresh browser mints in under 2 minutes on the live link.

## 24 Dec: Game screen
- Boss visuals, replay, "Try to cheat" panel.
- Message 5 game developers.

Done when: someone who has never seen it mints without help.

## 25 Dec: Reuse and market
- Puzzle contract and screen.
- Registry transfer, list, cancel, buy and their screens.

Done when: the puzzle works with no registry code change, and a second account can buy an item.

## 26 Dec: Quality
- Remaining tests, CI, README, integration guide (interface, short example, deploy command).

Done when: a fresh clone runs by following the README.

## 27 Dec: Users
- 5 people try it. Record time to mint and every problem. Fix the worst.

## 28 Dec: Submit
Video (2 to 3 minutes):
1. The problem of faked achievements (15 s)
2. Win and mint (45 s)
3. Rejected cheat attempt (25 s)
4. Replay (20 s)
5. Puzzle plugged in (25 s)
6. Transfer or sale, then limits (20 s)

## 29 Dec: Buffer only

## Checklist
- [x] Public repo and README
- [x] Contract IDs and transaction hashes (README: contract table, claim tx)
- [ ] Live link (needs a Vercel import by the owner)
- [ ] Video
- [ ] Time to mint measured, under 2 minutes (live claim took about 14 s of network time)
- [ ] Rejection visible on the live site (rejection is proven on testnet; the site is not live yet)
- [ ] Real developer feedback reported, including negative
- [ ] Only work from the submission period, or older work declared
