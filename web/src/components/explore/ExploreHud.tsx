import { useEffect, useRef, type ReactNode } from 'react';
import { AccountBar } from '../AccountBar.tsx';
import {
  DESTINATIONS,
  WORLD,
  formatDistance,
  type Destination,
  type DestinationId,
  type InputVector,
  type NavigationTarget,
} from '../../game/explore.ts';
import { TouchControls } from './TouchControls.tsx';

export interface HudSnapshot {
  x: number;
  y: number;
  angle: number;
  speed: number;
}

interface ExploreHudProps {
  snapshot: HudSnapshot;
  discovered: DestinationId[];
  nearby: Destination | null;
  navTarget: NavigationTarget;
  navBearing: number;
  paused: boolean;
  reducedMotion: boolean;
  toast: Destination | null;
  toastKey: number;
  onPause: () => void;
  onResume: () => void;
  onEnter: (destination: Destination) => void;
  onReset: () => void;
  onTouchChange: (vector: InputVector) => void;
}

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="border border-ink px-1 py-0.5 font-mono text-[10px] font-bold">
      {children}
    </kbd>
  );
}

function SectorMinimap({
  snapshot,
  discovered,
  targetId,
}: {
  snapshot: HudSnapshot;
  discovered: DestinationId[];
  targetId: DestinationId;
}) {
  const shipLeft = `${(snapshot.x / WORLD.width) * 100}%`;
  const shipTop = `${(snapshot.y / WORLD.height) * 100}%`;

  return (
    <div className="hud-panel p-2" aria-label="Sector minimap">
      <div className="mb-1 flex items-center justify-between gap-1 px-0.5">
        <span className="text-[9px] font-bold tracking-[0.16em] uppercase">Sector map</span>
        <span className="font-mono text-[9px]">
          {discovered.length}/{DESTINATIONS.length}
        </span>
      </div>
      <div
        role="img"
        aria-label={`Sector map. ${discovered.length} of ${DESTINATIONS.length} destinations discovered.`}
        className="relative aspect-[3/2] w-full overflow-hidden border-2 border-ink bg-night"
      >
        <div
          aria-hidden
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'linear-gradient(rgba(238,237,231,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(238,237,231,0.14) 1px, transparent 1px)',
            backgroundSize: '16.666% 16.666%',
          }}
        />
        {DESTINATIONS.map((destination) => {
          const visited = discovered.includes(destination.id);
          const isTarget = targetId === destination.id;
          return (
            <span
              key={destination.id}
              aria-hidden
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border ${
                isTarget ? 'h-3 w-3 border-paper' : 'h-2 w-2 border-paper/30'
              }`}
              style={{
                left: `${(destination.position.x / WORLD.width) * 100}%`,
                top: `${(destination.position.y / WORLD.height) * 100}%`,
                backgroundColor: destination.color,
                opacity: visited ? 1 : 0.62,
                boxShadow: `0 0 ${isTarget ? 10 : 5}px ${destination.color}`,
              }}
            />
          );
        })}
        <span
          aria-hidden
          className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-paper shadow-[0_0_8px_rgba(238,237,231,0.95)] transition-[left,top] duration-100 ease-linear"
          style={{ left: shipLeft, top: shipTop }}
        />
      </div>
    </div>
  );
}

function DestinationGuide() {
  return (
    <section className="hud-panel p-2" aria-label="Destination guide">
      <p className="mb-1.5 px-0.5 text-[9px] font-bold tracking-[0.16em] uppercase">
        Destination guide
      </p>
      <ul className="flex flex-col gap-1.5">
        {DESTINATIONS.map((destination) => (
          <li key={destination.id} className="flex items-start gap-1.5">
            <span
              aria-hidden
              className="mt-1 size-2 shrink-0 rounded-full border border-ink"
              style={{
                backgroundColor: destination.color,
                boxShadow: `0 0 6px rgba(${destination.rgb}, 0.7)`,
              }}
            />
            <p className="text-[9px] leading-snug sm:text-[10px]">{destination.hint}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ObjectivePanel({
  discovered,
  navTarget,
  navBearing,
  reducedMotion,
  onReset,
}: {
  discovered: DestinationId[];
  navTarget: NavigationTarget;
  navBearing: number;
  reducedMotion: boolean;
  onReset: () => void;
}) {
  const allFound = discovered.length === DESTINATIONS.length;
  const navDegrees = (navBearing * 180) / Math.PI;

  return (
    <section
      className="hud-panel hud-scanlines pointer-events-auto min-w-0 flex-1 p-3 sm:max-w-[360px] sm:p-4"
      aria-labelledby="explore-title"
    >
      <p className="text-[10px] font-bold tracking-[0.2em] uppercase">
        Exploration // Sector 7
      </p>

      <h1
        id="explore-title"
        className="mt-1 font-pixel text-2xl leading-none font-bold tracking-[-0.02em] uppercase sm:text-3xl"
      >
        Galaxy Explorer
      </h1>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold uppercase sm:text-sm">
          {allFound ? 'Sector surveyed' : 'Objective: survey the sector'}
        </p>
        <span
          className="font-mono text-[11px] font-bold"
          aria-label={`${discovered.length} of ${DESTINATIONS.length} destinations discovered`}
        >
          {discovered.length}/{DESTINATIONS.length}
        </span>
      </div>

      <div className="mt-1.5 flex items-center gap-1" aria-hidden>
        {DESTINATIONS.map((destination) => {
          const visited = discovered.includes(destination.id);
          return (
            <span
              key={destination.id}
              className="h-2 flex-1 border border-ink"
              style={{
                backgroundColor: visited ? destination.color : '#d4d3ca',
              }}
            />
          );
        })}
      </div>

      <p className="mt-1.5 text-[10px] leading-snug text-ink/75 sm:text-[11px]">
        {allFound
          ? 'All six beacons are scanned. Enter an open destination to play.'
          : 'Fly near a beacon to scan it. Enter a discovered open destination to play.'}
      </p>

      <div className="mt-2 flex items-center gap-2 border-2 border-ink bg-night px-2 py-1.5 text-paper">
        <span
          aria-hidden
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-paper/60 text-sm font-bold"
          style={{ transform: `rotate(${navDegrees.toFixed(1)}deg)` }}
        >
          ↑
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[9px] font-bold tracking-[0.16em] text-paper/70 uppercase">
            Nav target
          </p>
          <p className="truncate text-[11px] font-bold sm:text-xs">
            {navTarget.destination.name}{' '}
            <span className="font-mono font-normal text-haze">
              · {formatDistance(navTarget.distance)}
            </span>
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="text-[9px] leading-snug text-ink/70">
          Local demo progress on this device. Not on-chain. No XP or rewards.
          {reducedMotion ? ' Reduced motion is on; ambient effects are off.' : ''}
        </p>
        {discovered.length > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="border border-ink px-2 py-0.5 text-[10px] font-bold uppercase transition-colors hover:bg-ink hover:text-paper"
          >
            Reset survey
          </button>
        )}
      </div>
    </section>
  );
}

function DiscoveryCard({
  destination,
  onEnter,
}: {
  destination: Destination;
  onEnter: (destination: Destination) => void;
}) {
  const upcoming = destination.status === 'upcoming';
  return (
    <section
      className="hud-panel hud-scanlines pointer-events-auto mx-auto w-full max-w-[440px] p-3 sm:p-4"
      aria-label={`${destination.name} destination discovered`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="border border-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]">
              {destination.tag}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-[0.12em]">
              {upcoming ? 'Under preparation' : '✦ Destination in range'}
            </span>
          </div>
          <h2 className="mt-1 font-pixel text-2xl leading-none font-bold uppercase">
            {destination.name}
          </h2>
          <p className="mt-1 text-[11px] leading-snug sm:text-xs">{destination.description}</p>
        </div>
        {upcoming ? (
          <div className="shrink-0 self-center border-2 border-dashed border-ink px-2.5 py-2 text-center text-[10px] leading-tight font-bold uppercase tracking-wide">
            Under preparation
            <br />
            <span className="font-normal normal-case">Will be available soon</span>
          </div>
        ) : (
          <div className="flex shrink-0 flex-col items-center gap-1 self-center">
            <button
              type="button"
              onClick={() => onEnter(destination)}
              className="btn-primary min-h-11 px-4 py-2"
            >
              Enter <span aria-hidden>→</span>
            </button>
            <p className="hidden text-[9px] font-bold tracking-wider uppercase sm:block">or press E</p>
          </div>
        )}
      </div>
    </section>
  );
}

function PauseOverlay({
  onResume,
  onReset,
  discoveredCount,
}: {
  onResume: () => void;
  onReset: () => void;
  discoveredCount: number;
}) {
  const resumeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    resumeRef.current?.focus();
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="explore-paused-title"
      className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-night/85 p-4 backdrop-blur-sm"
    >
      <div className="hud-panel hud-scanlines w-full max-w-md p-5 text-center sm:p-6">
        <p className="text-[10px] font-bold tracking-[0.24em] uppercase">Exploration paused</p>
        <h2
          id="explore-paused-title"
          className="mt-1 font-pixel text-3xl leading-none font-bold uppercase"
        >
          Systems on standby
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed">
          The sector is frozen. Resume to keep flying. Survey progress is local demo data stored
          only in this browser.
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            ref={resumeRef}
            type="button"
            onClick={onResume}
            className="btn-primary min-h-11 px-5 py-2.5"
          >
            Resume exploration
          </button>
        </div>

        <div className="mt-4 grid gap-1.5 border-t-2 border-ink pt-3 text-left text-[11px] sm:grid-cols-2">
          <p>
            <Key>W A S D</Key> or <Key>Arrows</Key> move
          </p>
          <p>
            <Key>E</Key> enter a nearby destination
          </p>
          <p>
            <Key>Esc</Key> or <Key>P</Key> pause and resume
          </p>
          <p>Touch: use the on-screen pad</p>
        </div>

        {discoveredCount > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="mt-3 border border-ink px-3 py-1.5 text-[11px] font-bold uppercase transition-colors hover:bg-ink hover:text-paper"
          >
            Reset local survey progress
          </button>
        )}
      </div>
    </div>
  );
}

export function ExploreHud({
  snapshot,
  discovered,
  nearby,
  navTarget,
  navBearing,
  paused,
  reducedMotion,
  toast,
  toastKey,
  onPause,
  onResume,
  onEnter,
  onReset,
  onTouchChange,
}: ExploreHudProps) {
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-2 p-2.5 sm:p-4">
        <div className="flex items-start justify-between gap-2">
          <ObjectivePanel
            discovered={discovered}
            navTarget={navTarget}
            navBearing={navBearing}
            reducedMotion={reducedMotion}
            onReset={onReset}
          />

          <div className="flex w-[7rem] shrink-0 flex-col items-stretch gap-2 sm:w-56">
            <SectorMinimap
              snapshot={snapshot}
              discovered={discovered}
              targetId={navTarget.destination.id}
            />
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause exploration"
              className="hud-panel pointer-events-auto flex min-h-10 items-center justify-between gap-2 px-2.5 py-1.5 text-[10px] font-bold tracking-[0.16em] uppercase transition-colors hover:bg-ink hover:text-paper sm:px-3.5"
            >
              <span className="flex items-center gap-1.5">
                <span aria-hidden>❚❚</span> Pause
              </span>
              <span className="hidden font-mono text-[9px] font-normal tracking-normal normal-case sm:inline">
                Esc
              </span>
            </button>
            <div className="hidden sm:block">
              <DestinationGuide />
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex shrink-0 justify-end">
          <div className="flex flex-wrap justify-end border-2 border-ink bg-paper px-2 py-1.5 shadow-[4px_4px_0_#151513]">
            <AccountBar />
          </div>
        </div>

        <div className="flex min-h-8 shrink-0 justify-center">
          {toast && (
            <div
              key={toastKey}
              role="status"
              aria-live="polite"
              className="explore-toast pointer-events-none flex max-w-full items-center gap-2 border-2 border-ink bg-paper px-3 py-1.5 text-ink shadow-[4px_4px_0_#151513]"
            >
              <span aria-hidden className="text-sm" style={{ color: toast.color }}>
                ✦
              </span>
              <p className="text-[10px] font-bold tracking-[0.12em] uppercase sm:text-[11px]">
                {toast.status === 'upcoming' ? (
                  <>
                    Under preparation:{' '}
                    <span style={{ color: toast.color }}>{toast.name}</span> · will be available soon
                  </>
                ) : (
                  <>
                    Destination discovered:{' '}
                    <span style={{ color: toast.color }}>{toast.name}</span>
                  </>
                )}
              </p>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1" aria-hidden />

        <div className="flex shrink-0 flex-col gap-2">
          {nearby && <DiscoveryCard destination={nearby} onEnter={onEnter} />}

          <div className="flex items-end justify-between gap-2">
            <div className="hud-panel pointer-events-auto hidden max-w-[350px] p-3 md:block">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] font-bold tracking-wider uppercase">
                <span className="flex items-center gap-1">
                  <Key>W</Key>
                  <Key>A</Key>
                  <Key>S</Key>
                  <Key>D</Key>
                  <span className="text-ink/50">/</span>
                  <Key>↑</Key>
                  <Key>←</Key>
                  <Key>↓</Key>
                  <Key>→</Key>
                  <span className="ml-1">Move</span>
                </span>
                <span className="flex items-center gap-1">
                  <Key>E</Key>
                  <span>Enter</span>
                </span>
                <span className="flex items-center gap-1">
                  <Key>Esc</Key>
                  <span>Pause</span>
                </span>
              </div>
              <p className="mt-1.5 text-[10px] text-ink/70">
                {reducedMotion
                  ? 'Reduced motion: ambient animation and engine trails are off.'
                  : 'Local demo only. Fly close to a beacon to scan it.'}
              </p>
            </div>

            <div className="md:hidden">
              <TouchControls disabled={paused} onChange={onTouchChange} />
            </div>
          </div>
        </div>
      </div>

      {paused && (
        <PauseOverlay onResume={onResume} onReset={onReset} discoveredCount={discovered.length} />
      )}
    </>
  );
}
