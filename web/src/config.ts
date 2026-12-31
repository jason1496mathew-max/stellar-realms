/**
 * Network and contract configuration.
 *
 * Each contract ID comes from an environment variable first. When the variable
 * is missing, the ID comes from `deployed.contracts.json`, which the testnet
 * deploy workflow writes and commits. No ID is ever typed in by hand.
 */

import deployed from './deployed.contracts.json';

export const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015';
export const RPC_URL: string = import.meta.env.VITE_RPC_URL ?? 'https://soroban-testnet.stellar.org';
export const HORIZON_URL: string =
  import.meta.env.VITE_HORIZON_URL ?? 'https://horizon-testnet.stellar.org';
export const FRIENDBOT_URL: string =
  import.meta.env.VITE_FRIENDBOT_URL ?? 'https://friendbot.stellar.org';

function optional(value: string | undefined): string | null {
  if (!value || value.trim() === '') return null;
  return value.trim();
}

function fromFile(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function pick(envValue: string | undefined, fileValue: unknown): string | null {
  return optional(envValue) ?? fromFile(fileValue);
}

export const REGISTRY_ID = pick(import.meta.env.VITE_REGISTRY_ID, deployed.registry);
export const BOSS_RULES_ID = pick(import.meta.env.VITE_BOSS_RULES_ID, deployed.bossRules);
export const PUZZLE_RULES_ID = pick(import.meta.env.VITE_PUZZLE_RULES_ID, deployed.puzzleRules);

function idOrNull(value: string | undefined): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    .map((item) => item.trim());
}

/**
 * Earlier puzzle rules contract IDs. Old puzzle items stay readable and their
 * replay keeps the old seed rule. The deploy step records previous IDs here.
 */
export const LEGACY_PUZZLE_RULES_IDS: string[] = stringList(
  (deployed as unknown as Record<string, unknown>).legacyPuzzleRules,
);

/** True when the configured Puzzle Rules contract uses the old seed and move format. */
export function usesLegacyPuzzleRules(rulesId: string | null = PUZZLE_RULES_ID): boolean {
  return rulesId !== null && LEGACY_PUZZLE_RULES_IDS.includes(rulesId);
}

export const BOSS_QUEST_ID = idOrNull(import.meta.env.VITE_BOSS_QUEST_ID) ?? idOrNull(String(deployed.bossQuestId));
export const PUZZLE_QUEST_ID =
  idOrNull(import.meta.env.VITE_PUZZLE_QUEST_ID) ?? idOrNull(String(deployed.puzzleQuestId));

export const QUEST_TITLES = {
  boss: 'Stellar Realms',
  puzzle: 'Rune Sum',
} as const;

export function contractsReady(): boolean {
  return REGISTRY_ID !== null && BOSS_RULES_ID !== null && PUZZLE_RULES_ID !== null;
}

export function explorerAccountUrl(address: string): string {
  return `https://stellar.expert/explorer/testnet/account/${address}`;
}

export function explorerTxUrl(hash: string): string {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}

export function explorerContractUrl(id: string): string {
  return `https://stellar.expert/explorer/testnet/contract/${id}`;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 4)}...${address.slice(-4)}`;
}
