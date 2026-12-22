import { useState } from 'react';
import { useSession } from '../stellar/session.tsx';
import { ClaimRejected, plainError, simulateClaim } from '../stellar/registry.ts';

interface CheatPanelProps {
  questId: number;
  badMoves: number[];
  description: string;
}

/**
 * Sends a losing move list to the real contract as a simulation.
 * A failed simulation proves the contract rejects it; nothing is minted.
 */
export function CheatPanel({ questId, badMoves, description }: CheatPanelProps) {
  const { address } = useSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function tryCheat(): Promise<void> {
    if (!address) return;
    setBusy(true);
    setMessage(null);
    setFailed(false);
    try {
      const itemId = await simulateClaim(address, questId, badMoves);
      setMessage(
        `The simulation would mint item #${itemId}. That should not happen. Please report this.`,
      );
      setFailed(true);
    } catch (e) {
      if (e instanceof ClaimRejected) {
        setMessage(`${e.message} This was a simulation, so nothing was minted.`);
      } else {
        setMessage(plainError(e instanceof Error ? e.message : 'The simulation failed.'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-3 border-slate-800">
      <h2 className="text-lg font-semibold">Try to cheat</h2>
      <p className="text-sm text-slate-300">{description}</p>
      <button
        type="button"
        className="btn-danger w-full"
        disabled={!address || busy}
        onClick={() => void tryCheat()}
      >
        {busy ? 'Simulating...' : 'Send these moves to the contract'}
      </button>
      {!address && <p className="text-xs text-slate-500">Start a demo account or connect a wallet.</p>}
      {message && (
        <p
          className={`rounded-xl border p-3 text-sm ${
            failed
              ? 'border-rose-700 bg-rose-950/40 text-rose-200'
              : 'border-emerald-800 bg-emerald-950/30 text-emerald-200'
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
