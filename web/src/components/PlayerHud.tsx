import { shortAddress } from '../config.ts';
import { useSession } from '../stellar/session.tsx';
import { Meter } from './ui/Meter.tsx';

type CollectionStatus = 'idle' | 'loading' | 'ready' | 'error';

interface PlayerHudProps {
  ownedCount: number | null;
  ownedStatus: CollectionStatus;
}

/**
 * Player HUD. XLM comes from the connected testnet account. Level and XP are
 * derived only from items the account owns on chain, never from invented data.
 */
export function PlayerHud({ ownedCount, ownedStatus }: PlayerHudProps) {
  const { address, balance, busy, error, mode, startDemo, connect } = useSession();

  const level = ownedCount === null ? null : 1 + Math.floor(ownedCount / 2);
  const xpInLevel = ownedCount === null ? 0 : (ownedCount % 2) * 100;
  const xpNeeded = 200;

  let progressText = 'Connect to load progress from items you own.';
  if (address && ownedStatus === 'loading') progressText = 'Syncing your on-chain items...';
  if (address && ownedStatus === 'error') progressText = 'Could not read your items right now.';
  if (address && ownedStatus === 'ready' && ownedCount !== null) {
    progressText = `From ${ownedCount} item${ownedCount === 1 ? '' : 's'} you own. 2 items per level.`;
  }

  return (
    <section className="hud-panel hud-scanlines overflow-hidden" aria-label="Player HUD">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
        <div className="flex min-w-0 items-center gap-3">
          <div aria-hidden className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <img src="/art/pilot.jpg" alt="" className="rpg-frame h-14 w-14 object-cover" />
          </div>
          <div className="min-w-0">
            <p className="label">Pilot</p>
            <p className="truncate font-pixel text-xl leading-none font-bold uppercase">
              {address ? shortAddress(address) : 'Unregistered'}
            </p>
            <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-ink/70">
              {address
                ? mode === 'demo'
                  ? 'Testnet wallet (Play now)'
                  : 'Connected wallet'
                : 'Visitor profile'}
            </p>
          </div>
        </div>

        <div className="min-w-[160px] flex-1 border-2 border-ink px-3 py-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="label">Level</span>
            <span className="font-pixel text-2xl leading-none font-bold">
              {level !== null ? `LVL ${level}` : address ? 'LVL ...' : 'LVL 1'}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2 text-[11px] font-bold uppercase tracking-wider">
            <span>XP</span>
            <span className="font-mono">
              {xpInLevel}/{xpNeeded}
            </span>
          </div>
          <Meter
            className="mt-1"
            value={xpInLevel}
            max={xpNeeded}
            name="XP progress"
            role="progressbar"
          />
          <p className="mt-1 text-[11px] leading-snug text-ink/70">{progressText}</p>
        </div>

        <div className="w-full border-2 border-ink px-3 py-2 sm:w-auto">
          <p className="label">Currency</p>
          <p className="mt-0.5 font-pixel text-2xl leading-none font-bold">
            {address ? (balance !== null ? `${balance} XLM` : '...') : '— XLM'}
          </p>
          <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-ink/70">
            {address ? 'Testnet · on-chain' : 'Connect to view'}
          </p>
        </div>
      </div>

      {!address && (
        <div className="flex flex-col gap-2 border-t-2 border-ink p-4 sm:flex-row sm:items-center">
          <p className="text-sm sm:mr-auto">
            Play now makes a free testnet wallet in this browser. It comes with test XLM that has no real money value.
          </p>
          <button
            type="button"
            className="btn-primary min-h-10 px-4 py-2"
            disabled={busy}
            onClick={() => void startDemo().catch(() => undefined)}
          >
            {busy ? 'Preparing the account...' : 'Play now'}
          </button>
          <button
            type="button"
            className="btn-secondary min-h-10 px-4 py-2"
            disabled={busy}
            onClick={() => void connect().catch(() => undefined)}
          >
            Connect wallet
          </button>
        </div>
      )}
      {!address && error && (
        <p className="border-t-2 border-ink px-4 py-2 text-sm font-bold">{error}</p>
      )}
    </section>
  );
}
