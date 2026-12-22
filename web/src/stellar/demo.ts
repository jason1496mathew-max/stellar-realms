import { Keypair } from '@stellar/stellar-sdk';
import { FRIENDBOT_URL, HORIZON_URL } from '../config.ts';

/**
 * Testnet demo account.
 *
 * A keypair made in this browser and kept in localStorage. It holds no real
 * value. The secret key never leaves the browser and is never sent anywhere.
 */

const STORAGE_KEY = 'stellar-realms:demo-secret';

export function loadDemoKeypair(): Keypair | null {
  try {
    const secret = localStorage.getItem(STORAGE_KEY);
    if (!secret) return null;
    return Keypair.fromSecret(secret);
  } catch {
    return null;
  }
}

export function createDemoKeypair(): Keypair {
  const keypair = Keypair.random();
  localStorage.setItem(STORAGE_KEY, keypair.secret());
  return keypair;
}

export function forgetDemoKeypair(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/** Asks Friendbot for testnet XLM so the account can pay fees. */
export async function fundWithFriendbot(publicKey: string): Promise<void> {
  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Friendbot failed (${res.status}). ${text}`.trim());
  }
}

export interface AccountInfo {
  exists: boolean;
  sequence: string | null;
}

/** True when the account is funded and can send a transaction. */
export async function accountExists(publicKey: string): Promise<boolean> {
  const res = await fetch(`${HORIZON_URL}/accounts/${encodeURIComponent(publicKey)}`, {
    headers: { Accept: 'application/json' },
  });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Could not read the account (${res.status}).`);
  return true;
}

/** Native XLM balance as a short string, or null when the account is not funded. */
export async function xlmBalance(publicKey: string): Promise<string | null> {
  const res = await fetch(`${HORIZON_URL}/accounts/${encodeURIComponent(publicKey)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Could not read the balance (${res.status}).`);
  const data: { balances?: Array<{ asset_type: string; balance: string }> } = await res.json();
  const native = data.balances?.find((b) => b.asset_type === 'native');
  return native ? Number(native.balance).toFixed(2) : null;
}

/** Waits a short time for Friendbot's transaction to be visible. */
export async function waitForAccount(publicKey: string, timeoutMs = 20_000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await accountExists(publicKey)) return true;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  return false;
}
