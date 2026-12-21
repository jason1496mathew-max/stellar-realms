# Frontend Spec

## Main goal
A first-time visitor mints an item in under 2 minutes with no help.

## Pages
1. Home: one-line pitch, "Play now" (demo account) and "Connect wallet".
2. Boss: simple room, boss intent, both HP bars, Attack and Block, restart. Ends with "Claim item".
3. Puzzle: eight runes, target, running total, "Claim item".
4. Item (public, no wallet needed): quest, rules contract, verified badge, earner, owner, history, explorer links, replay.
5. Market: list, cancel, buy, transfer.

## Demo account
Generate a keypair in the browser, fund it with Friendbot, keep it in localStorage. Label it "Testnet demo account, no real value". If funding fails, show the error and a retry button.

## Claiming
- One button. Show: preparing, signing, submitting, confirmed.
- Simulate the transaction first and turn contract errors into plain sentences.
- On success, show the item and a transaction link.
- Never show success before the network confirms it.

## Showing rejection
A "Try to cheat" panel submits a losing or edited move list to the real contract and shows "Rejected: no item minted". A failed simulation is enough; say on screen that it was a simulation and nothing was minted.

## Replay
Read the stored moves and seed, run the TypeScript rules and step through each turn.

## Rules in TypeScript
Keep them in web/src/rules as pure functions. They must pass the same shared/vectors.json cases as the Rust contracts. The contract is the authority.

## Quality
Big buttons, clear next step, loading and error states everywhere, works on a phone.
