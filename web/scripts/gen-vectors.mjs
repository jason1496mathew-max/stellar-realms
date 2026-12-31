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
  MOVE_MARKER,
  bossWin,
  computePuzzleSeed,
  computeSeed,
  encodePuzzleMoves,
  puzzleMovesWin,
  puzzleSolution,
  puzzleTarget,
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

// Pick a puzzle pair where A2's round-aware solution fails for B2 on the same quest.
const roundA2 = 123456789;
let a2 = A2;
let b2 = B2;
while (
  puzzleMovesWin(
    b2,
    2,
    encodePuzzleMoves(puzzleSolution(computePuzzleSeed(a2, 2, roundA2)), roundA2),
  )
) {
  b2 = Keypair.random().publicKey();
}
const seedA2q2 = computePuzzleSeed(a2, 2, roundA2);
const runesA2q2 = puzzleSolution(seedA2q2);
const solutionA2 = encodePuzzleMoves(runesA2q2, roundA2);

const roundB1 = 42;
const seedB1 = computePuzzleSeed(b2, 1, roundB1);
const solutionB2 = encodePuzzleMoves(puzzleSolution(seedB1), roundB1);
if (!puzzleMovesWin(a2, 2, solutionA2)) throw new Error('puzzle A strategy failed');
if (!puzzleMovesWin(b2, 1, solutionB2)) throw new Error('puzzle B strategy failed');
if (puzzleMovesWin(b2, 2, solutionA2)) throw new Error('A2 puzzle moves should fail for B2');

// A round whose target differs from roundA2 for the same player and quest.
let otherRoundA2 = roundA2 + 1;
while (puzzleTarget(computePuzzleSeed(a2, 2, otherRoundA2)) === puzzleTarget(seedA2q2)) {
  otherRoundA2++;
}

// Pair vector for a fresh registry: quest id 1.
let pairRound = 424242;
while (
  puzzleMovesWin(
    b2,
    1,
    encodePuzzleMoves(puzzleSolution(computePuzzleSeed(a2, 1, pairRound)), pairRound),
  )
) {
  pairRound++;
}
const pairPuzzleMovesA = encodePuzzleMoves(
  puzzleSolution(computePuzzleSeed(a2, 1, pairRound)),
  pairRound,
);

const seedFor = (player, questId) => toHex(computeSeed(player, questId));
const puzzleSeedFor = (player, questId, round) => toHex(computePuzzleSeed(player, questId, round));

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
  puzzleSeedVectors: [
    { player: a2, questId: 2, round: 0, seed: puzzleSeedFor(a2, 2, 0) },
    { player: a2, questId: 2, round: roundA2, seed: puzzleSeedFor(a2, 2, roundA2) },
    { player: b2, questId: 1, round: roundB1, seed: puzzleSeedFor(b2, 1, roundB1) },
    {
      player: a2,
      questId: 2,
      round: 4294967295,
      seed: puzzleSeedFor(a2, 2, 4294967295),
    },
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
      name: 'winning_solution_A2_quest_2_round',
      player: a2,
      questId: 2,
      moves: solutionA2,
      values: runeValues(seedA2q2),
      target: puzzleTarget(seedA2q2),
      expected: true,
    },
    {
      name: 'winning_solution_B_quest_1_round',
      player: b2,
      questId: 1,
      moves: solutionB2,
      values: runeValues(seedB1),
      target: puzzleTarget(seedB1),
      expected: true,
    },
    { name: 'A2_moves_fail_for_B2_quest_2', player: b2, questId: 2, moves: solutionA2, expected: false },
    {
      name: 'wrong_sum',
      player: a2,
      questId: 2,
      moves: encodePuzzleMoves(runesA2q2.slice(0, -1), roundA2),
      expected: false,
    },
    { name: 'empty_moves', player: a2, questId: 2, moves: [], expected: false },
    { name: 'legacy_moves_without_marker', player: a2, questId: 2, moves: runesA2q2, expected: false },
    {
      name: 'marker_only',
      player: a2,
      questId: 2,
      moves: [MOVE_MARKER],
      expected: false,
    },
    {
      name: 'missing_runes',
      player: a2,
      questId: 2,
      moves: [MOVE_MARKER, roundA2],
      expected: false,
    },
    {
      name: 'duplicate_rune',
      player: a2,
      questId: 2,
      moves: encodePuzzleMoves([...runesA2q2, runesA2q2[0]], roundA2),
      expected: false,
    },
    {
      name: 'unknown_rune_index',
      player: a2,
      questId: 2,
      moves: encodePuzzleMoves([8], roundA2),
      expected: false,
    },
    {
      name: 'too_many_moves',
      player: a2,
      questId: 2,
      moves: encodePuzzleMoves([0, 1, 2, 3, 4, 5, 6, 7, 0], roundA2),
      expected: false,
    },
    {
      name: 'wrong_round_nonce',
      player: a2,
      questId: 2,
      moves: encodePuzzleMoves(runesA2q2, otherRoundA2),
      expected: false,
    },
  ],
  pairVectors: [
    // Registry tests use a fresh env per pair, so the registry quest id is 1 for both.
    { game: 'boss', playerA: A, playerB: B, questId: 1, movesA: bossMovesA },
    { game: 'puzzle', playerA: a2, playerB: b2, questId: 1, movesA: pairPuzzleMovesA },
  ],
};

// Self-check every vector against the TypeScript rules before writing.
for (const v of vectors.seedVectors) {
  if (seedFor(v.player, v.questId) !== v.seed) throw new Error('seed vector mismatch');
}
for (const v of vectors.puzzleSeedVectors) {
  if (puzzleSeedFor(v.player, v.questId, v.round) !== v.seed) {
    throw new Error('puzzle seed vector mismatch');
  }
}
for (const v of vectors.bossVectors) {
  if (bossWin(computeSeed(v.player, v.questId), v.moves) !== v.expected) {
    throw new Error(`boss vector failed: ${v.name}`);
  }
}
for (const v of vectors.puzzleVectors) {
  if (puzzleMovesWin(v.player, v.questId, v.moves) !== v.expected) {
    throw new Error(`puzzle vector failed: ${v.name}`);
  }
}
for (const p of vectors.pairVectors) {
  const m = p.movesA;
  const winA =
    p.game === 'boss'
      ? bossWin(computeSeed(p.playerA, p.questId), m)
      : puzzleMovesWin(p.playerA, p.questId, m);
  const winB =
    p.game === 'boss'
      ? bossWin(computeSeed(p.playerB, p.questId), m)
      : puzzleMovesWin(p.playerB, p.questId, m);
  if (!winA || winB) throw new Error(`pair vector failed: ${p.game}`);
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(vectors, null, 2) + '\n');
console.log(`Wrote ${outPath} (${vectors.bossVectors.length} boss, ${vectors.puzzleVectors.length} puzzle vectors)`);
