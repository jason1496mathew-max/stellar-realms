import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/art/Icon.tsx';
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
  const bossCount = owned?.filter((item) => item.questId === BOSS_QUEST_ID).length ?? 0;
  const puzzleCount = owned?.filter((item) => item.questId === PUZZLE_QUEST_ID).length ?? 0;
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
      tag: 'Boss Fight',
      title: 'Defeat the Realm Warden',
      detail: 'Dodge its shots and break its hull to win.',
      location: 'Ember Prime',
      done: bossCount > 0,
      status: !address
        ? 'Connect to track'
        : owned === null
          ? ownedStatus === 'loading'
            ? 'Syncing...'
            : 'Open'
          : bossCount > 0
            ? `${bossCount} item${bossCount === 1 ? '' : 's'} claimed`
            : 'Open: no item claimed yet',
      accent: 'border-2 border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]',
    },
    {
      tag: 'Puzzle World',
      title: 'Solve Rune Sum',
      detail: 'Pick the runes that add up to the target sum.',
      location: 'Rune-7',
      done: puzzleCount > 0,
      status: !address
        ? 'Connect to track'
        : owned === null
          ? ownedStatus === 'loading'
            ? 'Syncing...'
            : 'Open'
          : puzzleCount > 0
            ? `${puzzleCount} item${puzzleCount === 1 ? '' : 's'} claimed`
            : 'Open: no item claimed yet',
      accent: 'border-2 border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]',
    },
    {
      tag: 'Collection',
      title: 'Build your relic collection',
      detail: 'Own items from wins and purchases.',
      location: 'Celestial Vault',
      done: Boolean(owned && owned.length > 0),
      status:
        owned !== null
          ? `${owned.length} item${owned.length === 1 ? '' : 's'} owned`
          : ownedStatus === 'loading'
            ? 'Syncing...'
            : 'View collection',
      accent: 'border-2 border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]',
    },
    {
      tag: 'Marketplace',
      title: 'Trade on the XLM market',
      detail: 'Buy and sell items with testnet XLM.',
      location: 'Nova Station',
      done: boughtCount > 0,
      status:
        boughtCount > 0
          ? `${boughtCount} item${boughtCount === 1 ? '' : 's'} bought or received`
          : ownedStatus === 'loading'
            ? 'Syncing...'
            : 'Browse listings',
      accent: 'border-2 border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]',
    },
  ];

  const doneCount = missions.filter((mission) => mission.done).length;

  return (
    <aside className="hud-panel flex flex-col gap-3 p-3 sm:p-4" aria-label="Mission panel">
      <div className="flex items-end justify-between gap-2 px-1">
        <div>
          <p className="label mb-1">Mission log</p>
          <h2 className="font-pixel text-2xl leading-none font-bold uppercase">Available missions</h2>
        </div>
        {address && owned !== null ? (
          <span className="border-2 border-ink bg-ink px-2 py-1 font-mono text-xs font-bold text-paper">
            {doneCount}/{missions.length}
          </span>
        ) : (
          <span className="border border-ink px-2 py-1 text-[10px] font-bold uppercase tracking-wider">
            Live
          </span>
        )}
      </div>

      <p className="px-1 text-xs leading-snug text-ink/75">{syncText}</p>
      <p className="border-2 border-dashed border-ink px-3 py-2 text-xs leading-snug">
        Use Explore Galaxy to fly to a world. Missions open there.
      </p>

      {!contractsReady() && (
        <p className="border-2 border-ink bg-night px-3 py-2 text-xs text-paper">
          Contracts are not configured. You can play the games, but minting is off.
        </p>
      )}

      <div className="flex flex-col gap-2">
        {missions.map((mission) => (
          <div key={mission.title} className="border-2 border-ink p-3">
            <div className="flex items-start gap-2">
              <span
                aria-hidden
                className={`mt-1 size-2.5 shrink-0 border border-current ${
                  mission.done ? 'bg-current' : ''
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={mission.accent}>{mission.tag}</span>
                  {mission.done && (
                    <span className="text-[10px] font-bold uppercase tracking-wider">
                      Complete
                    </span>
                  )}
                </div>
                <p className="mt-1.5 font-pixel text-xl leading-none font-bold uppercase">
                  {mission.title}
                </p>
                <p className="mt-1 text-xs leading-snug opacity-80">{mission.detail}</p>
                <p className="mt-1 text-[11px] font-bold uppercase tracking-wider">
                  Where: {mission.location}
                </p>
                <p className="mt-1 text-[11px] font-bold uppercase tracking-wider">
                  {mission.status}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-auto grid grid-cols-3 gap-2 border-t-2 border-ink pt-3 text-center">
        {['Play', 'Verify', 'Own'].map((step, index) => (
          <div key={step} className="border border-ink px-2 py-2">
            <p className="font-mono text-[10px]">0{index + 1}</p>
            <p className="text-[11px] font-bold uppercase tracking-wider">{step}</p>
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
    <div className="relative isolate min-h-[100dvh] overflow-hidden bg-night text-paper">
      {/* Deep-space background: monochrome starfield and the distant planet art. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-night">
        <div className="star-layer star-layer-far animate-twinkle" />
        <div className="star-layer star-layer-near animate-twinkle-slow" />
        <div className="absolute inset-0 bg-[url('/art/planet.jpg')] bg-cover bg-center opacity-20 grayscale" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-night to-transparent" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-4 px-3 py-4 sm:px-6 lg:gap-5 lg:py-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-xs font-bold uppercase tracking-[0.1em] text-paper sm:text-sm">
          <span className="flex items-center gap-2">
            <Icon name="cross" size={15} /> SYS / 01 — COMMAND HUB
          </span>
          <span className="hidden sm:block">STELLAR TESTNET // SESSION ACTIVE</span>
        </div>

        {!contractsReady() && (
          <div className="mx-auto w-full max-w-3xl">
            <SetupNotice />
          </div>
        )}

        <PlayerHud ownedCount={ownedCount} ownedStatus={ownedStatus} />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <GalaxyMap owned={owned} />
          <MissionPanel address={address} owned={owned} ownedStatus={ownedStatus} />
        </div>

        <p className="px-1 text-xs leading-relaxed text-haze">
          Limits: a proven win shows the moves are correct, not that a human played; bots can solve
          both games. Extra wallets can claim extra items. Contracts are unaudited and run on
          testnet only.
        </p>
      </div>
    </div>
  );
}
