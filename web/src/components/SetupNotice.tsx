import { contractsReady } from '../config.ts';

/**
 * Shown when this build has no contract IDs, e.g. before scripts/deploy.sh ran.
 * The rules still run in the browser; only the mint is unavailable.
 */
export function SetupNotice() {
  if (contractsReady()) return null;
  return (
    <div className="mb-4 border-2 border-ink bg-night p-4 text-sm text-paper shadow-[4px_4px_0_#151513]">
      <p className="font-pixel text-xl leading-none font-bold uppercase">
        Contracts are not set in this build.
      </p>
      <p className="mt-2">
        Run <code className="border border-paper/50 bg-paper/10 px-1">scripts/deploy.sh</code> to
        deploy the contracts on testnet and write{' '}
        <code className="border border-paper/50 bg-paper/10 px-1">web/.env</code>. Until then you
        can play, but you cannot mint.
      </p>
    </div>
  );
}
