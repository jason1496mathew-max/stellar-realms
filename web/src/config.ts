/**
 * Network and contract configuration.
 *
 * Every contract ID comes from an environment variable. scripts/deploy.sh
 * writes web/.env after it deploys, so no ID is ever typed in by hand.
 */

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

export const REGISTRY_ID = optional(import.meta.env.VITE_REGISTRY_ID);
export const BOSS_RULES_ID = optional(import.meta.env.VITE_BOSS_RULES_ID);
export const PUZZLE_RULES_ID = optional(import.meta.env.VITE_PUZZLE_RULES_ID);

function idOrNull(value: string | undefined): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export const BOSS_QUEST_ID = idOrNull(import.meta.env.VITE_BOSS_QUEST_ID);
export const PUZZLE_QUEST_ID = idOrNull(import.meta.env.VITE_PUZZLE_QUEST_ID);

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
