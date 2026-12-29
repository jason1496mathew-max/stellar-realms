import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheatPanel } from '../components/CheatPanel.tsx';
import { ClaimButton } from '../components/ClaimButton.tsx';
import { BOSS_QUEST_ID, contractsReady } from '../config.ts';
import { BattleRenderer } from '../game/BattleRenderer.ts';
import { isMuted, setMuted, sfx } from '../game/sfx.ts';
import {
  DIR_DOWN,
  DIR_STAY,
  DIR_UP,
  FIRE_HEAVY,
  FIRE_LIGHT,
  FIRE_NONE,
  FIRE_SPECIAL,
  HEAVY_RECOIL,
  LIGHT_RECOIL,
  SPECIAL_COST,
  SPECIAL_RECOIL,
  TICK_MS,
  computeSeed,
  newFight,
  stepFight,
  type FightState,
} from '../rules/index.ts';
import { useSession } from '../stellar/session.tsx';

function practiceSeed(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(32));
}

interface Hud {
  playerHp: number;
  bossHp: number;
  points: number;
  recoil: number;
}

export function BossPage() {
  const { address } = useSession();
  const questId = BOSS_QUEST_ID;

  // A fight counts for minting only with an account and deployed contracts.
  // Otherwise it is a practice fight with a random seed that cannot be claimed.
  const counts = Boolean(address && questId && contractsReady());
  const [practice, setPractice] = useState<Uint8Array>(practiceSeed);
  const seed = useMemo(
    () => (counts && address && questId ? computeSeed(address, questId) : practice),
    [counts, address, questId, practice],
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<BattleRenderer | null>(null);
  const keysRef = useRef({ up: false, down: false });
  const pendingFireRef = useRef(FIRE_NONE);
  const [runId, setRunId] = useState(0);
  const [hud, setHud] = useState<Hud>({ playerHp: 100, bossHp: 100, points: 0, recoil: 0 });
  const [phase, setPhase] = useState<'fight' | 'won' | 'lost'>('fight');
  const [moves, setMoves] = useState<number[]>([]);
  const [muted, setMutedState] = useState(isMuted());
  const [canvasError, setCanvasError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      rendererRef.current = new BattleRenderer(canvas);
    } catch (e) {
      setCanvasError(e instanceof Error ? e.message : 'The battle scene could not start.');
      return;
    }
    return () => {
      rendererRef.current?.destroy();
      rendererRef.current = null;
    };
  }, []);

  // A new seed or a restart starts a new fight. The rules run once every 50 ms
  // and every action is recorded, so the same list can be replayed on-chain.
  useEffect(() => {
    const fight: FightState = newFight(seed);
    const actions: number[] = [];
    pendingFireRef.current = FIRE_NONE;
    keysRef.current = { up: false, down: false };
    setPhase('fight');
    setMoves([]);
    setHud({ playerHp: fight.playerHp, bossHp: fight.bossHp, points: fight.points, recoil: fight.recoil });

    const renderer = rendererRef.current;
    renderer?.reset();
    renderer?.setFight(fight);

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let done = false;

    const loop = (now: number): void => {
      if (done) return;
      raf = requestAnimationFrame(loop);
      acc += Math.min(200, now - last);
      last = now;
      while (acc >= TICK_MS && !done) {
        acc -= TICK_MS;
        if (fight.over) break;
        const k = keysRef.current;
        const dir = k.up && !k.down ? DIR_UP : k.down && !k.up ? DIR_DOWN : DIR_STAY;
        let fire = FIRE_NONE;
        const pending = pendingFireRef.current;
        if (
          pending !== FIRE_NONE &&
          fight.recoil === 0 &&
          (pending !== FIRE_SPECIAL || fight.points >= SPECIAL_COST)
        ) {
          pendingFireRef.current = FIRE_NONE;
          fire = pending;
        }
        const action = dir * 4 + fire;
        actions.push(action);
        stepFight(fight, action);
        rendererRef.current?.pushEvents(fight.events);
        if (fight.over) {
          done = true;
          setHud({
            playerHp: fight.playerHp,
            bossHp: fight.bossHp,
            points: fight.points,
            recoil: fight.recoil,
          });
          setMoves([...actions]);
          setPhase(fight.won ? 'won' : 'lost');
        }
      }
      if (!done) {
        setHud({
          playerHp: fight.playerHp,
          bossHp: fight.bossHp,
          points: fight.points,
          recoil: fight.recoil,
        });
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      done = true;
      cancelAnimationFrame(raf);
    };
  }, [seed, runId]);

  useEffect(() => {
    function isFireKey(key: string): number {
      if (key === 'j' || key === '1') return FIRE_LIGHT;
      if (key === 'k' || key === '2') return FIRE_HEAVY;
      if (key === 'l' || key === '3') return FIRE_SPECIAL;
      return FIRE_NONE;
    }
    function onDown(e: KeyboardEvent): void {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'w' || key === 'arrowup') {
        e.preventDefault();
        keysRef.current.up = true;
      } else if (key === 's' || key === 'arrowdown') {
        e.preventDefault();
        keysRef.current.down = true;
      } else {
        const fire = isFireKey(key);
        if (fire !== FIRE_NONE && !e.repeat) {
          e.preventDefault();
          pendingFireRef.current = fire;
        }
      }
    }
    function onUp(e: KeyboardEvent): void {
      const key = e.key.toLowerCase();
      if (key === 'w' || key === 'arrowup') keysRef.current.up = false;
      else if (key === 's' || key === 'arrowdown') keysRef.current.down = false;
    }
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  function restart(): void {
    sfx('click');
    setRunId((n) => n + 1);
  }

  function newPattern(): void {
    sfx('click');
    setPractice(practiceSeed());
  }

  function toggleSound(): void {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  }

  function hold(dir: 'up' | 'down', on: boolean): void {
    keysRef.current[dir] = on;
  }

  function fire(kind: number): void {
    if (phase !== 'fight') return;
    pendingFireRef.current = kind;
  }

  const fighting = phase === 'fight';
  const specialReady = hud.points >= SPECIAL_COST;
  const recoilPct = Math.min(100, Math.round((hud.recoil / HEAVY_RECOIL) * 100));
  const seconds = Math.round((moves.length * TICK_MS) / 100) / 10;

  return (
    <div className="relative isolate space-y-4">
      <div
        aria-hidden
        className="rpg-backdrop"
        style={{ backgroundImage: "url('/art/boss.jpg')" }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black tracking-tight">The Realm Warden</h1>
          <p className="text-sm text-slate-400">
            Dodge its shots and break its hull. Light hits give 2 points, heavy hits give 5.
            30 points unlocks a special shot.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              counts
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
            }`}
          >
            {counts ? `Quest #${questId}: this win can be minted` : 'Practice fight: wins do not mint'}
          </span>
          <button
            type="button"
            className="btn-secondary !min-h-9 !px-3 !py-1 text-sm"
            onClick={toggleSound}
            aria-pressed={!muted}
          >
            {muted ? 'Sound off' : 'Sound on'}
          </button>
        </div>
      </div>

      <div className="hud-panel p-2">
        {canvasError ? (
          <p className="p-6 text-rose-200">{canvasError}</p>
        ) : (
          <canvas
            ref={canvasRef}
            className="block h-auto w-full touch-none rounded-xl"
            style={{ aspectRatio: '16 / 9' }}
            role="img"
            aria-label="Battle scene. Your ship on the left, the Realm Warden on the right."
          />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Your hull" value={`${hud.playerHp}`} tone="sky" />
        <Stat label="Warden hull" value={`${hud.bossHp}`} tone="rose" />
        <Stat label="Points" value={`${hud.points} / ${SPECIAL_COST}`} tone={specialReady ? 'violet' : 'slate'} />
        <Stat label="Recoil" value={hud.recoil > 0 ? `${recoilPct}%` : 'Ready'} tone={hud.recoil > 0 ? 'amber' : 'emerald'} />
      </div>

      {fighting && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              className="btn-secondary touch-none select-none !min-h-14 text-lg"
              onPointerDown={() => hold('up', true)}
              onPointerUp={() => hold('up', false)}
              onPointerLeave={() => hold('up', false)}
              onPointerCancel={() => hold('up', false)}
            >
              Move up ▲
            </button>
            <button
              type="button"
              className="btn-secondary touch-none select-none !min-h-14 text-lg"
              onPointerDown={() => hold('down', true)}
              onPointerUp={() => hold('down', false)}
              onPointerLeave={() => hold('down', false)}
              onPointerCancel={() => hold('down', false)}
            >
              Move down ▼
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              className="rounded-2xl border border-cyan-400/40 bg-gradient-to-b from-cyan-500/30 to-cyan-900/30 px-3 py-3 text-left transition hover:border-cyan-300 disabled:opacity-50"
              onClick={() => fire(FIRE_LIGHT)}
            >
              <span className="block text-lg font-black text-cyan-50">Light</span>
              <span className="block text-xs text-cyan-100/80">
                5 damage · +2 points · {LIGHT_RECOIL * TICK_MS / 1000}s recoil
              </span>
              <kbd className="mt-1 inline-block rounded border border-white/20 px-1.5 text-xs text-cyan-100">J</kbd>
            </button>
            <button
              type="button"
              className="rounded-2xl border border-amber-400/40 bg-gradient-to-b from-amber-500/30 to-amber-900/30 px-3 py-3 text-left transition hover:border-amber-300 disabled:opacity-50"
              onClick={() => fire(FIRE_HEAVY)}
            >
              <span className="block text-lg font-black text-amber-50">Heavy</span>
              <span className="block text-xs text-amber-100/80">
                15 damage · +5 points · {HEAVY_RECOIL * TICK_MS / 1000}s recoil
              </span>
              <kbd className="mt-1 inline-block rounded border border-white/20 px-1.5 text-xs text-amber-100">K</kbd>
            </button>
            <button
              type="button"
              disabled={!specialReady}
              className="rounded-2xl border border-fuchsia-400/40 bg-gradient-to-b from-fuchsia-500/30 to-fuchsia-900/30 px-3 py-3 text-left transition hover:border-fuchsia-300 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => fire(FIRE_SPECIAL)}
            >
              <span className="block text-lg font-black text-fuchsia-50">Special</span>
              <span className="block text-xs text-fuchsia-100/80">
                50 damage · costs {SPECIAL_COST} points · {SPECIAL_RECOIL * TICK_MS / 1000}s recoil
              </span>
              <kbd className="mt-1 inline-block rounded border border-white/20 px-1.5 text-xs text-fuchsia-100">L</kbd>
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Use W / S or the arrow keys (or the buttons on a phone) to move up and down. Dodge bullets,
            not every shot can land: watch your recoil bar before you fire again.
          </p>
        </div>
      )}

      {phase === 'won' && (
        <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4">
          <p className="text-lg font-bold text-emerald-100">
            Warden down in {seconds}s of fight ({moves.length} ticks).
          </p>
          {counts && questId ? (
            <>
              <p className="text-sm text-emerald-100/80">
                Claim it: the contract replays your moves and mints the item only if they win.
              </p>
              <ClaimButton questId={questId} moves={moves} />
            </>
          ) : (
            <p className="text-sm text-amber-100">
              That was a practice fight. To mint a win, use Play now or connect a wallet, and run
              the site with deployed contracts. Your moves then get replayed on-chain.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-secondary" onClick={restart}>
              Fight again
            </button>
            {!counts && (
              <button type="button" className="btn-secondary" onClick={newPattern}>
                New boss pattern
              </button>
            )}
            <Link to="/puzzle" className="btn-secondary">
              Try the Rune Sum puzzle
            </Link>
          </div>
        </div>
      )}

      {phase === 'lost' && (
        <div className="space-y-3 border-2 border-white/50 bg-black/85 p-4">
          <img
            src="/art/game-over.jpg"
            alt="Game over"
            className="rpg-frame h-auto w-44 max-w-full"
          />
          <p className="text-lg font-bold text-rose-100">
            {hud.playerHp <= 0 ? 'You fell. Nothing can be minted.' : 'Time ran out. The Warden still stands.'}
          </p>
          <p className="text-sm text-rose-100/80">
            Tip: the boss moves up and down. Line up with it before you fire, and keep moving to dodge
            red heavy shots that travel slower.
          </p>
          <button type="button" className="btn-primary" onClick={restart}>
            Try again
          </button>
        </div>
      )}

      {counts && questId && (
        <CheatPanel
          questId={questId}
          badMoves={[0]}
          description="One idle tick leaves the fight unfinished. Send that list to the registry and watch it reject the claim."
        />
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  const tones: Record<string, string> = {
    sky: 'border-sky-500/30 text-sky-100',
    rose: 'border-rose-500/30 text-rose-100',
    violet: 'border-fuchsia-500/40 text-fuchsia-100',
    amber: 'border-amber-500/30 text-amber-100',
    emerald: 'border-emerald-500/30 text-emerald-100',
    slate: 'border-slate-600/40 text-slate-200',
  };
  return (
    <div className={`rounded-xl border bg-slate-950/40 px-3 py-2 ${tones[tone] ?? tones.slate}`}>
      <span className="block text-xs uppercase tracking-wide text-slate-400">{label}</span>
      <span className="block text-lg font-bold">{value}</span>
    </div>
  );
}
