import { StellarWalletsKit } from '@stellar-wallets-kit/kit';
import { defaultModules } from '@stellar-wallets-kit/kit/modules/utils';
import { Networks } from '@stellar-wallets-kit/kit/types';
import { TESTNET_PASSPHRASE } from '../config.ts';

/** Thin wrapper over Stellar Wallets Kit so the pages do not import it. */

let initialised = false;

function ensureKit(): void {
  if (initialised) return;
  StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET });
  initialised = true;
}

/** Opens the wallet picker and returns the chosen public key. */
export async function connectWallet(): Promise<string> {
  ensureKit();
  const { address } = await StellarWalletsKit.authModal();
  if (!address) throw new Error('The wallet did not return an address.');
  return address;
}

export async function disconnectWallet(): Promise<void> {
  if (!initialised) return;
  await StellarWalletsKit.disconnect();
}

/** Signs an unsigned transaction XDR with the connected wallet. */
export async function signWithWallet(xdr: string, address: string): Promise<string> {
  ensureKit();
  const { signedTxXdr } = await StellarWalletsKit.signTransaction(xdr, {
    networkPassphrase: TESTNET_PASSPHRASE,
    address,
  });
  return signedTxXdr;
}
