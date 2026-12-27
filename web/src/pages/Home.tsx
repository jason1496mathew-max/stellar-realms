import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GalaxyMap } from '../components/GalaxyMap.tsx';
import { PlayerHud } from '../components/PlayerHud.tsx';
import { SetupNotice } from '../components/SetupNotice.tsx';
import { BOSS_QUEST_ID, PUZZLE_QUEST_ID, contractsReady } from '../config.ts';
import { getCollection, type ItemView } from '../stellar/registry.ts';
import { useSession } from '../stellar/session.tsx';

type CollectionStatus = 'idle' | 'loading' | 'ready' | 'error';

interface MissionPanelProps {
  address: string | null;
  owned: ItemView[] | null;
  ownedStatus: CollectionStatus;
}

function MissionPanel({ address, owned, ownedStatus }: MissionPanelProps) {
  const claimedBoss = owned?.some((item) => item.questId === BOSS_QUEST_ID) ?? false;
  const claimedPuzzle = owned?.some((item) => item.questId === PUZZLE_QUEST_ID) ?? false;
  const boughtCount =
    address && owned ? owned.filter((item) => item.originalEarner !== address).length : 0;

  let syncText = 'Connect an account to sync mission progress.';
  if (address && ownedStatus === 'loading') syncText = 'Syncing on-chain progress...';
  if (address && ownedStatus === 'error') syncText = 'Progress is unavailable right now.';
  if (address && ownedStatus === 'ready' && owned !== null) {
    syncText = 'Progress comes from the items your wallet owns on chain.';
  }

  const missions = [
    {
      to: '/boss',
      tag: 'Boss Fight',
      title: 'Defeat the Realm Warden',
      detail: 'Read the boss intent. Attack or block to win.',
      done: claimedBoss,
      status: !address
        ? 'Connect to track'
        : owned === null
          ? ownedStatus === 'loading'
            ? 'Syncing...'
            : 'Open'
          : claimedBoss
            ? 'Complete: item claimed'
            : 'Open: no item claimed yet',
      accent: 'text-rose-200 border-rose-300/25 bg-rose-400/10',
    },
    {
      to: '/puzzle',
      tag: 'Puzzle World',
      title: 'Solve Rune Sum',
      detail: 'Pick the runes that add up to the target sum.',
      done: claimedPuzzle,
      status: !address
        ? 'Connect to track'
        : owned === null
          ? ownedStatus === 'loading'
            ? 'Syncing...'
            : 'Open'
          : claimedPuzzle
            ? 'Complete: item claimed'
            : 'Open: no item claimed yet',
      accent: 'text-cyan-200 border-cyan-300/25 bg-cyan-400/10',
    },
    {
      to: '/collection',
      tag: 'Collection',
      title: 'Build your relic collection',
      detail: 'Own items from wins and purchases.',
      done: Boolean(owned && owned.length > 0),
      status:
        owned !== null
          ? `${owned.length} item${owned.length === 1 ? '' : 's'} owned`
          : ownedStatus === 'loading'
            ? 'Syncing...'
            : 'View collection',
      accent: 'text-amber-200 border-amber-300/25 bg-amber-400/10',
    },
    {
      to: '/market',
      tag: 'Marketplace',
      title: 'Trade on the XLM market',
      detail: 'Buy and sell items with testnet XLM.',
      done: boughtCount > 0,
      status:
        boughtCount > 0
          ? `${boughtCount} item${boughtCount === 1 ? '' : 's'} bought or received`
          : ownedStatus === 'loading'
            ? 'Syncing...'
            : 'Browse listings',
      accent: 'text-violet-200 border-violet-300/25 bg-violet-400/10',
    },
  ];

  const doneCount = missions.filter((mission) => mission.done).length;

  return (
    <aside className="hud-panel flex flex-col gap-3 p-3 sm:p-4" aria-label="Mission panel">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-cyan-300/80">
            Mission log
          </p>
          <h2 className="text-lg font-black uppercase tracking-tight text-white">
            Available missions
          </h2>
        </div>
        {address && owned !== null ? (
          <span className="rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-emerald-200">
            {doneCount}/{missions.length}
          </span>
        ) : (
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] uppercase tracking-wider text-slate-400">
            Live
          </span>
        )}
      </div>

      <p className="px-1 text-[11px] leading-snug text-slate-400">{syncText}</p>

      {!contractsReady() && (
        <p className="rounded-lg border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-[11px] text-amber-100/90">
          Contracts are not configured. You can play the games, but minting is off.
        </p>
      )}

      <div className="flex flex-col gap-2">
        {missions.map((mission) => (
          <Link
            key={mission.to}
            to={mission.to}
            className="group rounded-xl border border-white/10 bg-white/[0.03] p-3 transition hover:border-cyan-300/35 hover:bg-cyan-400/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            <div className="flex items-start gap-2">
              <span
                aria-hidden
                className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full border ${
                  mission.done
                    ? 'border-emerald-300 bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.9)]'
                    : 'border-cyan-300/60 bg-cyan-400/20'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] ${mission.accent}`}
                  >
                    {mission.tag}
                  </span>
                  {mission.done && (
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-emerald-200">
                      Complete
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm font-bold text-white group-hover:text-cyan-100">
                  {mission.title}
                </p>
                <p className="text-[11px] leading-snug text-slate-400">{mission.detail}</p>
                <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-slate-300">
                  {mission.status}
                </p>
              </div>
              <span
                aria-hidden
                className="text-sm text-cyan-300 opacity-60 transition group-hover:translate-x-0.5 group-hover:opacity-100"
              >
                →
              </span>
            </div>
          </Link>
        ))}
      </div>

      <div className="mt-auto grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
        {['Play', 'Verify', 'Own'].map((step, index) => (
          <div key={step} className="rounded-lg border border-white/[0.07] bg-black/20 px-2 py-2">
            <p className="font-mono text-[10px] text-cyan-300/80">0{index + 1}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-200">
              {step}
            </p>
          </div>
        ))}
      </div>
    </aside>
  );
}

/** Home: a full-screen galactic hub with the player HUD, map and missions. */
export function HomePage() {
  const { address } = useSession();
  const [owned, setOwned] = useState<ItemView[] | null>(null);
  const [ownedStatus, setOwnedStatus] = useState<CollectionStatus>('idle');

  useEffect(() => {
    let cancelled = false;
    setOwned(null);

    if (!address || !contractsReady()) {
      setOwnedStatus('idle');
      return;
    }

    setOwnedStatus('loading');
    getCollection(address)
      .then((items) => {
        if (cancelled) return;
        setOwned(items);
        setOwnedStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setOwned(null);
        setOwnedStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [address]);

  const ownedCount = useMemo(
    () => (ownedStatus === 'ready' && owned ? owned.length : null),
    [owned, ownedStatus],
  );

  return (
    <div className="relative isolate min-h-[calc(100vh-4rem)] overflow-hidden bg-[#030512] text-slate-100">
      {/* Deep-space background: nebula, stars, glow and a distant planet. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[75vh] w-[75vh] animate-drift rounded-full bg-[radial-gradient(circle_at_center,rgba(88,28,135,0.5),rgba(49,46,129,0.22)_45%,transparent_70%)] blur-2xl" />
        <div className="absolute -right-32 top-1/4 h-[65vh] w-[65vh] animate-drift rounded-full bg-[radial-gradient(circle_at_center,rgba(8,145,178,0.32),rgba(30,64,175,0.16)_45%,transparent_70%)] blur-2xl [animation-delay:-6s]" />
        <div className="absolute -bottom-56 left-1/3 h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(circle_at_center,rgba(190,24,93,0.22),transparent_68%)] blur-2xl" />
        <div className="star-layer star-layer-far animate-twinkle" />
        <div className="star-layer star-layer-near animate-twinkle-slow" />
        <div className="absolute right-[-6%] top-[16%] h-44 w-44 rounded-full bg-[radial-gradient(circle_at_30%_30%,rgba(129,140,248,0.45),rgba(30,27,75,0.75)_58%,rgba(3,5,18,0)_74%)] opacity-60 blur-[1px] sm:h-64 sm:w-64" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#030512] to-transparent" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-4 px-3 py-4 sm:px-5 lg:gap-5 lg:py-6">
        {!contractsReady() && (
          <div className="mx-auto w-full max-w-3xl [&_.card]:mb-0 [&_.card]:border-amber-400/25 [&_.card]:bg-amber-950/20 [&_.card]:p-3 [&_.card]:text-xs">
            <SetupNotice />
          </div>
        )}

        <PlayerHud ownedCount={ownedCount} ownedStatus={ownedStatus} />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <GalaxyMap owned={owned} />
          <MissionPanel address={address} owned={owned} ownedStatus={ownedStatus} />
        </div>

        <p className="px-1 text-[11px] leading-relaxed text-slate-500">
          Limits: a proven win shows the moves are correct, not that a human played; bots can solve
          both games. Extra wallets can claim extra items. Contracts are unaudited and run on
          testnet only.
        </p>
      </div>
    </div>
  );
}
