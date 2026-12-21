# Stellar Realms: Agent Instructions

Read this file first, then CONTRACTS.md, FRONTEND.md and PLAN.md.

## Product
Game achievements verified by a contract, not trusted from a server. A game plugs in a rules contract; players mint a collectible only by submitting moves that win. Stellar Realms (boss fight) is the first game. A small puzzle is the second, to prove reuse.

Target user: small web game developers who want rewards players can't fake, without running an anti-cheat server.

Hackathon: Stellar Hacks: Full Orbit. Deadline 29 Dec 2026 20:00 UTC (30 Dec 1:30 AM IST). Submit 28 Dec.
Judging: working product 30, innovation 25, market fit 25, code quality 20.

## Stack
- Contracts: Rust, soroban-sdk, Stellar CLI (`stellar`), Stellar testnet
- Web: React, Vite, TypeScript, Tailwind, plain Canvas
- Chain access: `@stellar/stellar-sdk`, Stellar Wallets Kit
- Hosting: Vercel or Netlify. No backend.

Check the current official docs for versions and APIs before using them. Pin what you use.

## Layout
    contracts/registry/  contracts/boss-rules/  contracts/puzzle-rules/
    web/src/{rules,stellar,pages,components}
    shared/vectors.json
    scripts/deploy.sh

## Rules for the agent
- Work through PLAN.md in order. Finish each "done when" check before moving on.
- Write tests with the code. Never weaken or delete a test to make it pass.
- Never fake a transaction, contract ID or success state.
- Never commit secret keys.
- Do not add: Phaser, leveling, equipment, rarity, IPFS, a backend or extra enemies.
- Commit after each working step.
- If something in these files is impossible or wrong, stop and say so.

## Never cut
Easy minting, rejection of losing moves, replay, the second game.
If behind, cut the map first, then the marketplace.

## Limits to state in the README
- A valid win is proven, not that a human played. Bots can solve both games.
- Extra wallets can claim extra items.
- Contracts are unaudited and on testnet.
- Use original names and art.
