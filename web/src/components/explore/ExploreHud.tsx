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
    <kbd className="rounded border border-white/15 bg-white/5 px-1 py-0.5 font-mono text-[10px] text-cyan-100">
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
        <span className="text-[9px] font-semibold tracking-[0.18em] text-cyan-300/80 uppercase">
          Sector map
        </span>
        <span className="font-mono text-[9px] text-slate-400">{discovered.length}/4</span>
      </div>
      <div
        role="img"
        aria-label={`Sector map. ${discovered.length} of ${DESTINATIONS.length} destinations discovered.`}
        className="relative aspect-[3/2] w-full overflow-hidden rounded-md border border-cyan-300/15 bg-[#030714]"
      >
        <div
          aria-hidden
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'linear-gradient(rgba(56,189,248,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.16) 1px, transparent 1px)',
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
                isTarget ? 'h-3 w-3 border-white/80' : 'h-2 w-2 border-white/20'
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
          className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_8px_rgba(103,232,249,0.95)] transition-[left,top] duration-100 ease-linear"
          style={{ left: shipLeft, top: shipTop }}
        />
      </div>
    </div>
  );
}

function DestinationGuide() {
  return (
    <section className="hud-panel p-2" aria-label="Destination guide">
      <p className="mb-1.5 px-0.5 text-[9px] font-semibold tracking-[0.18em] text-cyan-300/80 uppercase">
        Destination guide
      </p>
      <ul className="flex flex-col gap-1.5">
        {DESTINATIONS.map((destination) => (
          <li key={destination.id} className="flex items-start gap-1.5">
            <span
              aria-hidden
              className="mt-0.5 h-2 w-2 shrink-0 rounded-full"
              style={{
                backgroundColor: destination.color,
                boxShadow: `0 0 6px rgba(${destination.rgb}, 0.7)`,
              }}
            />
            <p className="text-[9px] leading-snug text-slate-300 sm:text-[10px]">
              {destination.hint}
            </p>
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
      className="hud-panel hud-scanlines pointer-events-auto min-w-0 flex-1 p-2.5 sm:max-w-[360px] sm:p-4"
      aria-labelledby="explore-title"
    >
      <p className="text-[9px] font-semibold tracking-[0.26em] text-cyan-300/80 uppercase">
        Exploration // Sector 7
      </p>

      <h1
        id="explore-title"
        className="text-glow mt-0.5 text-base font-black tracking-tight text-white uppercase sm:text-xl"
      >
        Galaxy Explorer
      </h1>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold text-cyan-50 sm:text-sm">
          {allFound ? 'Sector surveyed' : 'Objective: survey the sector'}
        </p>
        <span
          className="font-mono text-[11px] font-bold text-cyan-200"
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
              className="h-1.5 flex-1 rounded-full border"
              style={{
                backgroundColor: visited ? destination.color : 'rgba(15, 23, 42, 0.85)',
                borderColor: visited ? destination.color : `rgba(${destination.rgb}, 0.32)`,
                boxShadow: visited ? `0 0 8px rgba(${destination.rgb}, 0.55)` : undefined,
              }}
            />
          );
        })}
      </div>

      <p className="mt-1.5 text-[10px] leading-snug text-slate-400 sm:text-[11px]">
        {allFound
          ? 'All four beacons are scanned. Enter any destination to play.'
          : 'Fly near a beacon to scan it. Enter a discovered destination to play.'}
      </p>

      <div className="mt-2 flex items-center gap-2 rounded-lg border border-cyan-300/15 bg-cyan-400/[0.06] px-2 py-1.5">
        <span
          aria-hidden
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-cyan-300/30 bg-slate-950 text-sm font-bold text-cyan-200"
          style={{ transform: `rotate(${navDegrees.toFixed(1)}deg)` }}
        >
          ↑
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[9px] font-semibold tracking-[0.2em] text-cyan-300/75 uppercase">
            Nav target
          </p>
          <p className="truncate text-[11px] font-bold text-white sm:text-xs">
            {navTarget.destination.name}{' '}
            <span className="font-mono font-medium text-slate-400">
              · {formatDistance(navTarget.distance)}
            </span>
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="text-[9px] leading-snug text-slate-500">
          Local demo progress on this device. Not on-chain. No XP or rewards.
          {reducedMotion ? ' Reduced motion is on; ambient effects are off.' : ''}
        </p>
        {discovered.length > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-300 transition hover:border-rose-300/40 hover:text-rose-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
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
  return (
    <section
      className="hud-panel hud-scanlines pointer-events-auto mx-auto w-full max-w-[440px] p-3 sm:p-4"
      aria-label={`${destination.name} destination discovered`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="rounded-full border px-2 py-0.5 text-[9px] font-bold tracking-[0.18em] uppercase"
              style={{
                borderColor: `rgba(${destination.rgb}, 0.45)`,
                backgroundColor: `rgba(${destination.rgb}, 0.12)`,
                color: destination.color,
              }}
            >
              {destination.tag}
            </span>
            <span className="text-[9px] font-semibold tracking-[0.16em] text-emerald-200 uppercase">
              ✦ Destination in range
            </span>
          </div>
          <h2 className="mt-1 text-base font-black tracking-tight text-white uppercase sm:text-lg">
            {destination.name}
          </h2>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-300 sm:text-xs">
            {destination.description}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1 self-center">
          <button
            type="button"
            onClick={() => onEnter(destination)}
            className="btn-primary min-h-11 bg-cyan-500 px-4 py-2 text-xs font-bold tracking-[0.12em] uppercase hover:bg-cyan-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
            style={{ boxShadow: `0 0 22px rgba(${destination.rgb}, 0.35)` }}
          >
            Enter <span aria-hidden>→</span>
          </button>
          <p className="hidden text-[9px] tracking-wider text-slate-500 uppercase sm:block">
            or press E
          </p>
        </div>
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
      className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#02040d]/80 p-4 backdrop-blur-md"
    >
      <div className="hud-panel hud-scanlines w-full max-w-md p-5 text-center sm:p-6">
        <p className="text-[10px] font-semibold tracking-[0.3em] text-cyan-300/80 uppercase">
          Exploration paused
        </p>
        <h2
          id="explore-paused-title"
          className="text-glow mt-1 text-2xl font-black tracking-tight text-white uppercase"
        >
          Systems on standby
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate-300">
          The sector is frozen. Resume to keep flying. Survey progress is local demo data stored
          only in this browser.
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button
            ref={resumeRef}
            type="button"
            onClick={onResume}
            className="btn-primary min-h-11 bg-cyan-500 px-5 py-2.5 text-sm hover:bg-cyan-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
          >
            Resume exploration
          </button>
        </div>

        <div className="mt-4 grid gap-1.5 border-t border-white/10 pt-3 text-left text-[11px] text-slate-400 sm:grid-cols-2">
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
            className="mt-3 rounded-md border border-white/10 px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:border-rose-300/40 hover:text-rose-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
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
              className="hud-panel pointer-events-auto flex min-h-10 items-center justify-between gap-2 px-2.5 py-1.5 text-[10px] font-bold tracking-[0.16em] text-cyan-100 uppercase transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 sm:px-3.5"
            >
              <span className="flex items-center gap-1.5">
                <span aria-hidden>❚❚</span> Pause
              </span>
              <span className="hidden font-mono text-[9px] font-medium tracking-normal text-slate-400 normal-case sm:inline">
                Esc
              </span>
            </button>
            <div className="hidden sm:block">
              <DestinationGuide />
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex shrink-0 justify-end">
          <AccountBar />
        </div>

        <div className="flex min-h-8 shrink-0 justify-center">
          {toast && (
            <div
              key={toastKey}
              role="status"
              aria-live="polite"
              className="explore-toast pointer-events-none flex max-w-full items-center gap-2 rounded-xl border bg-[#050b1c]/92 px-3 py-1.5 backdrop-blur"
              style={{
                borderColor: `rgba(${toast.rgb}, 0.5)`,
                boxShadow: `0 0 26px rgba(${toast.rgb}, 0.25)`,
              }}
            >
              <span aria-hidden className="text-sm" style={{ color: toast.color }}>
                ✦
              </span>
              <p className="text-[10px] font-bold tracking-[0.12em] text-white uppercase sm:text-[11px]">
                Destination discovered:{' '}
                <span style={{ color: toast.color }}>{toast.name}</span>
              </p>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1" aria-hidden />

        <div className="flex shrink-0 flex-col gap-2">
          {nearby && <DiscoveryCard destination={nearby} onEnter={onEnter} />}

          <div className="flex items-end justify-between gap-2">
            <div className="hud-panel pointer-events-auto hidden max-w-[350px] p-3 md:block">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] font-medium tracking-wider text-slate-300 uppercase">
                <span className="flex items-center gap-1">
                  <Key>W</Key>
                  <Key>A</Key>
                  <Key>S</Key>
                  <Key>D</Key>
                  <span className="text-slate-500">/</span>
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
              <p className="mt-1.5 text-[10px] text-slate-500">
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
