import { shortAddress } from '../config.ts';
import { useSession } from '../stellar/session.tsx';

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
  const xpPercent = Math.min(100, Math.round((xpInLevel / xpNeeded) * 100));

  let progressText = 'Connect to load progress from items you own.';
  if (address && ownedStatus === 'loading') progressText = 'Syncing your on-chain items...';
  if (address && ownedStatus === 'error') progressText = 'Could not read your items right now.';
  if (address && ownedStatus === 'ready' && ownedCount !== null) {
    progressText = `From ${ownedCount} item${ownedCount === 1 ? '' : 's'} you own. 2 items per level.`;
  }

  return (
    <section className="hud-panel hud-scanlines overflow-hidden p-3 sm:p-4" aria-label="Player HUD">
      <div className="flex flex-wrap items-center gap-3 sm:gap-5">
        <div className="flex min-w-0 items-center gap-3">
          <div
            aria-hidden
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-cyan-300/40 bg-gradient-to-br from-cyan-500/25 via-indigo-500/25 to-fuchsia-500/25 shadow-[0_0_26px_rgba(34,211,238,0.3)]"
          >
            <svg viewBox="0 0 48 48" className="h-10 w-10">
              <circle cx="24" cy="17" r="8" fill="rgba(224,242,254,0.92)" />
              <rect x="15" y="14" width="18" height="8" rx="4" fill="rgba(8,47,73,0.95)" />
              <path d="M10 43c2-10 8-14 14-14s12 4 14 14" fill="rgba(103,232,249,0.55)" />
            </svg>
            <span className="absolute -inset-1 -z-10 rounded-full border border-cyan-300/20" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-cyan-300/80">
              Pilot
            </p>
            <p className="truncate font-mono text-sm font-semibold text-white">
              {address ? shortAddress(address) : 'Unregistered'}
            </p>
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              {address
                ? mode === 'demo'
                  ? 'Demo account, testnet'
                  : 'Connected wallet'
                : 'Visitor profile'}
            </p>
          </div>
        </div>

        <div className="min-w-[140px] flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
              Level
            </span>
            <span className="font-mono text-lg font-black text-cyan-200">
              {level !== null ? `LVL ${level}` : address ? 'LVL …' : 'LVL 1'}
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2 text-[10px] uppercase tracking-wider text-slate-400">
            <span>XP</span>
            <span className="font-mono text-slate-300">
              {xpInLevel}/{xpNeeded}
            </span>
          </div>
          <div
            className="mt-1 h-2 overflow-hidden rounded-full border border-cyan-400/20 bg-slate-950"
            role="progressbar"
            aria-label="XP progress"
            aria-valuemin={0}
            aria-valuemax={xpNeeded}
            aria-valuenow={xpInLevel}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-400 shadow-[0_0_12px_rgba(34,211,238,0.7)] transition-all duration-500"
              style={{ width: `${xpPercent}%` }}
            />
          </div>
          <p className="mt-1 text-[10px] leading-snug text-slate-500">{progressText}</p>
        </div>

        <div className="w-full rounded-xl border border-amber-300/20 bg-amber-400/[0.06] px-3 py-2 sm:w-auto">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-200/80">
            Currency
          </p>
          <p className="mt-0.5 font-mono text-lg font-black text-amber-100">
            {address ? (balance !== null ? `${balance} XLM` : '…') : '— XLM'}
          </p>
          <p className="text-[10px] uppercase tracking-wider text-slate-500">
            {address ? 'Testnet · on-chain' : 'Connect to view'}
          </p>
        </div>
      </div>

      {!address && (
        <div className="mt-3 flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-300 sm:mr-auto">
            Start in one click with a testnet demo account. No wallet, no real value.
          </p>
          <button
            type="button"
            className="btn-primary min-h-10 px-4 py-2 text-sm"
            disabled={busy}
            onClick={() => void startDemo().catch(() => undefined)}
          >
            {busy ? 'Preparing the account...' : 'Play now'}
          </button>
          <button
            type="button"
            className="btn-secondary min-h-10 px-4 py-2 text-sm"
            disabled={busy}
            onClick={() => void connect().catch(() => undefined)}
          >
            Connect wallet
          </button>
        </div>
      )}
      {!address && error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
    </section>
  );
}
