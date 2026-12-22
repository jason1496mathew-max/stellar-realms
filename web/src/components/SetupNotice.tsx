import { contractsReady } from '../config.ts';

/**
 * Shown when this build has no contract IDs, e.g. before scripts/deploy.sh ran.
 * The rules still run in the browser; only the mint is unavailable.
 */
export function SetupNotice() {
  if (contractsReady()) return null;
  return (
    <div className="card mb-4 border-amber-800 bg-amber-950/30 text-sm text-amber-100">
      <p className="font-semibold">Contracts are not set in this build.</p>
      <p className="mt-1">
        Run <code className="rounded bg-black/30 px-1">scripts/deploy.sh</code> to deploy the
        contracts on testnet and write <code className="rounded bg-black/30 px-1">web/.env</code>.
        Until then you can play, but you cannot mint.
      </p>
    </div>
  );
}
