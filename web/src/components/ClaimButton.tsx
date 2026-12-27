import { useState } from 'react';
import { Link } from 'react-router-dom';
import { explorerTxUrl } from '../config.ts';
import { useSession } from '../stellar/session.tsx';
import { ClaimRejected, claimItem, type ClaimResult, type ClaimStatus } from '../stellar/registry.ts';

const STATUS_TEXT: Record<ClaimStatus, string> = {
  preparing: 'Preparing. Simulating your moves on the contract...',
  signing: 'Waiting for your signature...',
  submitting: 'Submitting to testnet...',
  confirmed: 'Confirmed on testnet.',
};

interface ClaimButtonProps {
  questId: number;
  moves: number[];
  label?: string;
}

/** One button: simulate, sign, submit, confirm. Never shows success early. */
export function ClaimButton({ questId, moves, label = 'Claim item' }: ClaimButtonProps) {
  const { address, sign, refreshBalance } = useSession();
  const [status, setStatus] = useState<ClaimStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ClaimResult | null>(null);

  const busy = status !== null && status !== 'confirmed';

  async function handleClick(): Promise<void> {
    if (!address) return;
    setError(null);
    setResult(null);
    try {
      const res = await claimItem(address, questId, moves, sign, setStatus);
      setResult(res);
      void refreshBalance();
    } catch (e) {
      setStatus(null);
      if (e instanceof ClaimRejected) {
        setError(e.message);
      } else {
        setError(e instanceof Error ? e.message : 'The claim failed.');
      }
    }
  }

  if (result) {
    return (
      <div className="card space-y-3 border-emerald-800 bg-emerald-950/30">
        <p className="font-semibold text-emerald-200">Item #{result.itemId} minted for you.</p>
        <div className="flex flex-wrap gap-3">
          <Link to={`/item/${result.itemId}`} className="btn-primary">
            Open the item
          </Link>
          <Link to="/collection" className="btn-secondary">
            View your collection
          </Link>
          <a
            className="btn-secondary"
            href={explorerTxUrl(result.hash)}
            target="_blank"
            rel="noreferrer"
          >
            See the transaction
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        className="btn-primary w-full text-lg"
        disabled={busy || !address}
        onClick={() => void handleClick()}
      >
        {busy ? 'Working...' : label}
      </button>
      {status && <p className="text-sm text-slate-300">{STATUS_TEXT[status]}</p>}
      {error && (
        <p className="rounded-xl border border-rose-800 bg-rose-950/40 p-3 text-sm text-rose-200">
          {error}
        </p>
      )}
    </div>
  );
}
