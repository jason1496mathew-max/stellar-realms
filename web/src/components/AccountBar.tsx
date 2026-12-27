import { useState } from 'react';
import { explorerAccountUrl, shortAddress } from '../config.ts';
import { useSession } from '../stellar/session.tsx';

/** Shows the account, its XLM balance and the way out. */
export function AccountBar() {
  const { mode, address, balance, busy, error, startDemo, connect, disconnect, fund } = useSession();
  const [localError, setLocalError] = useState<string | null>(null);

  if (!address) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className="btn-secondary min-h-9 px-3 py-1.5 text-xs"
          disabled={busy}
          onClick={() => {
            setLocalError(null);
            void startDemo().catch((e) => setLocalError(e instanceof Error ? e.message : 'Failed'));
          }}
        >
          Play now
        </button>
        <button
          type="button"
          className="btn-primary min-h-9 px-3 py-1.5 text-xs"
          disabled={busy}
          onClick={() => {
            setLocalError(null);
            void connect().catch((e) => setLocalError(e instanceof Error ? e.message : 'Failed'));
          }}
        >
          Connect wallet
        </button>
        {(localError ?? error) && (
          <span className="max-w-48 text-xs text-rose-300">{localError ?? error}</span>
        )}
      </div>
    );
  }

  if (mode === 'demo' && balance === null) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <button
          type="button"
          className="btn-primary min-h-9 px-3 py-1.5 text-xs"
          disabled={busy}
          onClick={() => void fund().catch(() => undefined)}
        >
          {busy ? 'Funding...' : 'Fund demo account'}
        </button>
        {error && <span className="text-xs text-rose-300">{error}</span>}
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:text-white"
          onClick={() => void disconnect()}
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      <a
        href={explorerAccountUrl(address)}
        target="_blank"
        rel="noreferrer"
        className="rounded-lg border border-slate-700 px-2 py-1 font-mono text-xs hover:bg-slate-900"
        title={address}
      >
        {shortAddress(address)}
      </a>
      <span className="text-xs text-slate-400">{balance ? `${balance} XLM` : '...'}</span>
      <span
        className={`hidden rounded-lg px-2 py-1 text-xs sm:inline ${
          mode === 'demo' ? 'bg-amber-500/15 text-amber-200' : 'bg-emerald-500/15 text-emerald-200'
        }`}
      >
        {mode === 'demo' ? 'Testnet demo account, no real value' : 'Wallet'}
      </span>
      <button
        type="button"
        className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:text-white"
        onClick={() => void disconnect()}
      >
        Disconnect
      </button>
    </div>
  );
}
