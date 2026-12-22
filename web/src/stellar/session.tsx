import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Keypair, TransactionBuilder } from '@stellar/stellar-sdk';
import { TESTNET_PASSPHRASE } from '../config.ts';
import {
  createDemoKeypair,
  forgetDemoKeypair,
  fundWithFriendbot,
  loadDemoKeypair,
  waitForAccount,
  xlmBalance,
} from './demo.ts';
import { connectWallet, disconnectWallet, signWithWallet } from './wallet.ts';

export type SessionMode = 'demo' | 'wallet';

export interface Session {
  mode: SessionMode | null;
  address: string | null;
  balance: string | null;
  /** Testnet demo account is funded and ready. */
  ready: boolean;
  busy: boolean;
  error: string | null;
  startDemo(): Promise<void>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  fund(): Promise<void>;
  refreshBalance(): Promise<void>;
  /** Signs an unsigned transaction XDR and returns the signed XDR. */
  sign(xdr: string): Promise<string>;
}

const SessionContext = createContext<Session | null>(null);

const MODE_KEY = 'stellar-realms:mode';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [keypair, setKeypair] = useState<Keypair | null>(null);
  const [mode, setMode] = useState<SessionMode | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [balance, setBalance] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore a demo account from the last visit.
  useEffect(() => {
    const savedMode = localStorage.getItem(MODE_KEY);
    const saved = loadDemoKeypair();
    if (saved && savedMode === 'demo') {
      setKeypair(saved);
      setMode('demo');
      setReady(true);
    }
  }, []);

  const address = mode === 'wallet' ? walletAddress : (keypair?.publicKey() ?? null);

  const refreshBalance = useCallback(async () => {
    if (!address) return;
    try {
      setBalance(await xlmBalance(address));
    } catch {
      setBalance(null);
    }
  }, [address]);

  useEffect(() => {
    void refreshBalance();
  }, [refreshBalance]);

  const startDemo = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      let kp = loadDemoKeypair();
      if (!kp) kp = createDemoKeypair();
      setKeypair(kp);
      setWalletAddress(null);
      setMode('demo');
      localStorage.setItem(MODE_KEY, 'demo');
      const funded = await waitForAccount(kp.publicKey(), 1000).catch(() => false);
      if (!funded) await fundWithFriendbot(kp.publicKey());
      const ok = await waitForAccount(kp.publicKey());
      if (!ok) throw new Error('Friendbot did not fund the account yet. Try the fund button again.');
      setReady(true);
      setBalance(await xlmBalance(kp.publicKey()));
    } catch (e) {
      setReady(false);
      setError(e instanceof Error ? e.message : 'Could not create the demo account.');
      throw e;
    } finally {
      setBusy(false);
    }
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const addr = await connectWallet();
      setWalletAddress(addr);
      setKeypair(null);
      setMode('wallet');
      setReady(true);
      localStorage.setItem(MODE_KEY, 'wallet');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not connect the wallet.');
      throw e;
    } finally {
      setBusy(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    await disconnectWallet().catch(() => undefined);
    setMode(null);
    setWalletAddress(null);
    setBalance(null);
    setReady(false);
    forgetDemoKeypair();
    localStorage.removeItem(MODE_KEY);
  }, []);

  const fund = useCallback(async () => {
    if (!address) return;
    setError(null);
    setBusy(true);
    try {
      await fundWithFriendbot(address);
      const ok = await waitForAccount(address);
      if (!ok) throw new Error('Friendbot did not fund the account yet. Try again in a moment.');
      setReady(true);
      setBalance(await xlmBalance(address));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Funding failed.');
      throw e;
    } finally {
      setBusy(false);
    }
  }, [address]);

  const sign = useCallback(
    async (xdr: string) => {
      if (!address) throw new Error('No account selected.');
      if (mode === 'wallet') return signWithWallet(xdr, address);
      if (!keypair) throw new Error('The demo account is missing. Create it again.');
      const tx = TransactionBuilder.fromXDR(xdr, TESTNET_PASSPHRASE);
      tx.sign(keypair);
      return tx.toXDR();
    },
    [address, mode, keypair],
  );

  const value = useMemo<Session>(
    () => ({
      mode,
      address,
      balance,
      ready,
      busy,
      error,
      startDemo,
      connect,
      disconnect,
      fund,
      refreshBalance,
      sign,
    }),
    [
      mode,
      address,
      balance,
      ready,
      busy,
      error,
      startDemo,
      connect,
      disconnect,
      fund,
      refreshBalance,
      sign,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
