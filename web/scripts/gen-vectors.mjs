// Generates shared/vectors.json from the TypeScript rules.
// Run from web/: npm run gen:vectors
// The Rust contracts test the same file, so both sides must agree byte for byte.
import { Keypair } from '@stellar/stellar-sdk';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACTION_COUNT,
  MAX_TICKS,
  bossWin,
  computeSeed,
  puzzleSolution,
  puzzleTarget,
  puzzleWin,
  runeValues,
  solverMoves,
  toHex,
} from '../src/rules/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(here, '../../shared/vectors.json');

// Throwaway test keypairs. Only the public addresses are written out.
const A = Keypair.random().publicKey();
let B = Keypair.random().publicKey();
const A2 = Keypair.random().publicKey();
let B2 = Keypair.random().publicKey();

const bossMovesA = solverMoves(computeSeed(A, 1));
if (!bossWin(computeSeed(A, 1), bossMovesA)) throw new Error('boss A strategy failed');
// Pick a B where A's winning trace does not win.
while (bossWin(computeSeed(B, 1), bossMovesA)) {
  B = Keypair.random().publicKey();
}
const bossMovesB = solverMoves(computeSeed(B, 7));
if (!bossWin(computeSeed(B, 7), bossMovesB)) throw new Error('boss B strategy failed');
if (bossWin(computeSeed(B, 1), bossMovesA)) throw new Error('A boss moves should fail for B');

// Pick a puzzle pair where A2's solution fails for B2 on the same quest.
let a2 = A2;
let b2 = B2;
while (puzzleWin(computeSeed(b2, 2), puzzleSolution(computeSeed(a2, 2)))) {
  b2 = Keypair.random().publicKey();
}
const solutionA2 = puzzleSolution(computeSeed(a2, 2));
const solutionB2 = puzzleSolution(computeSeed(b2, 1));
if (!puzzleWin(computeSeed(a2, 2), solutionA2)) throw new Error('puzzle A strategy failed');
if (!puzzleWin(computeSeed(b2, 1), solutionB2)) throw new Error('puzzle B strategy failed');
if (puzzleWin(computeSeed(b2, 2), solutionA2)) throw new Error('A2 puzzle moves should fail for B2');

const seedFor = (player, questId) => toHex(computeSeed(player, questId));
const seedA2q2 = computeSeed(a2, 2);

const vectors = {
  description:
    'Shared test vectors. TypeScript rules (web/src/rules) generate and pass them; Rust contracts (contracts/*) pass the same file.',
  seedVectors: [
    { player: A, questId: 1, seed: seedFor(A, 1) },
    { player: A, questId: 7, seed: seedFor(A, 7) },
    { player: B, questId: 1, seed: seedFor(B, 1) },
    { player: a2, questId: 2, seed: seedFor(a2, 2) },
    { player: b2, questId: 1, seed: seedFor(b2, 1) },
  ],
  bossVectors: [
    { name: 'winning_trace_A_quest_1', player: A, questId: 1, moves: bossMovesA, expected: true },
    { name: 'winning_trace_B_quest_7', player: B, questId: 7, moves: bossMovesB, expected: true },
    { name: 'A_moves_fail_for_B_quest_1', player: B, questId: 1, moves: bossMovesA, expected: false },
    { name: 'idle_whole_fight_loses', player: A, questId: 1, moves: Array(MAX_TICKS).fill(0), expected: false },
    { name: 'light_fire_no_dodge_loses', player: A, questId: 1, moves: Array(MAX_TICKS).fill(1), expected: false },
    { name: 'moves_after_victory', player: A, questId: 1, moves: [...bossMovesA, 0], expected: false },
    { name: 'unfinished_fight', player: A, questId: 1, moves: bossMovesA.slice(0, -1), expected: false },
    { name: 'empty_moves', player: A, questId: 1, moves: [], expected: false },
    { name: 'too_many_moves', player: A, questId: 1, moves: Array(MAX_TICKS + 1).fill(0), expected: false },
    { name: 'unknown_move_value', player: A, questId: 1, moves: [ACTION_COUNT], expected: false },
  ],
  puzzleVectors: [
    {
      name: 'winning_solution_A2_quest_2',
      player: a2,
      questId: 2,
      moves: solutionA2,
      values: runeValues(seedA2q2),
      target: puzzleTarget(seedA2q2),
      expected: true,
    },
    {
      name: 'winning_solution_B_quest_1',
      player: B,
      questId: 1,
      moves: puzzleSolution(computeSeed(B, 1)),
      values: runeValues(computeSeed(B, 1)),
      target: puzzleTarget(computeSeed(B, 1)),
      expected: true,
    },
    { name: 'A2_moves_fail_for_B2_quest_2', player: b2, questId: 2, moves: solutionA2, expected: false },
    { name: 'wrong_sum', player: a2, questId: 2, moves: solutionA2.slice(0, -1), expected: false },
    { name: 'empty_moves', player: a2, questId: 2, moves: [], expected: false },
    { name: 'duplicate_rune', player: a2, questId: 2, moves: [...solutionA2, solutionA2[0]], expected: false },
    { name: 'unknown_rune_index', player: a2, questId: 2, moves: [8], expected: false },
    { name: 'too_many_moves', player: a2, questId: 2, moves: [0, 1, 2, 3, 4, 5, 6, 7, 0], expected: false },
  ],
  pairVectors: [
    // Registry tests use a fresh env per pair, so the registry quest id is 1 for both.
    { game: 'boss', playerA: A, playerB: B, questId: 1, movesA: bossMovesA },
    { game: 'puzzle', playerA: a2, playerB: b2, questId: 1, movesA: puzzleSolution(computeSeed(a2, 1)) },
  ],
};

// Self-check every vector against the TypeScript rules before writing.
for (const v of vectors.seedVectors) {
  if (seedFor(v.player, v.questId) !== v.seed) throw new Error('seed vector mismatch');
}
for (const v of vectors.bossVectors) {
  if (bossWin(computeSeed(v.player, v.questId), v.moves) !== v.expected) {
    throw new Error(`boss vector failed: ${v.name}`);
  }
}
for (const v of vectors.puzzleVectors) {
  if (puzzleWin(computeSeed(v.player, v.questId), v.moves) !== v.expected) {
    throw new Error(`puzzle vector failed: ${v.name}`);
  }
}
for (const p of vectors.pairVectors) {
  const m = p.movesA;
  const winA = p.game === 'boss' ? bossWin(computeSeed(p.playerA, p.questId), m) : puzzleWin(computeSeed(p.playerA, p.questId), m);
  const winB = p.game === 'boss' ? bossWin(computeSeed(p.playerB, p.questId), m) : puzzleWin(computeSeed(p.playerB, p.questId), m);
  if (!winA || winB) throw new Error(`pair vector failed: ${p.game}`);
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(vectors, null, 2) + '\n');
console.log(`Wrote ${outPath} (${vectors.bossVectors.length} boss, ${vectors.puzzleVectors.length} puzzle vectors)`);
