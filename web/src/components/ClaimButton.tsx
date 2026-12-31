import { useState } from 'react';
import { Link } from 'react-router-dom';
import { artifactName, artifactSerial } from '../artifacts.ts';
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
  /** Called when the player clicks "Claim another" after a mint. */
  onClaimAnother?: () => void;
}

/** One button: simulate, sign, submit, confirm. Never shows success early. */
export function ClaimButton({ questId, moves, label = 'Claim item', onClaimAnother }: ClaimButtonProps) {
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
      <div className="card space-y-3">
        <div>
          <p className="font-pixel text-2xl leading-none font-bold uppercase">
            {artifactName({ questId })} minted for you.
          </p>
          <p className="mt-1 font-mono text-xs text-ink/70">{artifactSerial(result.itemId)}</p>
        </div>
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
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setResult(null);
              setStatus(null);
              setError(null);
              onClaimAnother?.();
            }}
          >
            Claim another
          </button>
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
      {status && <p className="text-sm">{STATUS_TEXT[status]}</p>}
      {error && (
        <p className="border-2 border-ink bg-night p-3 text-sm text-paper">{error}</p>
      )}
    </div>
  );
}
