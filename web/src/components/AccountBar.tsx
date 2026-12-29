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
          <span className="max-w-48 border border-ink px-2 py-1 text-xs font-bold">
            {localError ?? error}
          </span>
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
        {error && <span className="border border-ink px-2 py-1 text-xs font-bold">{error}</span>}
        <button
          type="button"
          className="px-2 py-1 text-xs font-bold uppercase underline underline-offset-2 hover:no-underline"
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
        className="border border-ink px-2 py-1 font-mono text-xs hover:bg-ink hover:text-paper"
        title={address}
      >
        {shortAddress(address)}
      </a>
      <span className="text-xs font-bold">{balance ? `${balance} XLM` : '...'}</span>
      <span
        className={`hidden border border-ink px-2 py-1 text-[10px] font-bold uppercase tracking-wide sm:inline ${
          mode === 'demo' ? 'bg-ink text-paper' : 'bg-paper text-ink'
        }`}
      >
        {mode === 'demo' ? 'Testnet demo account, no real value' : 'Wallet'}
      </span>
      <button
        type="button"
        className="px-2 py-1 text-xs font-bold uppercase underline underline-offset-2 hover:no-underline"
        onClick={() => void disconnect()}
      >
        Disconnect
      </button>
    </div>
  );
}
