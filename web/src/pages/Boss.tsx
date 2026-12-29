import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheatPanel } from '../components/CheatPanel.tsx';
import { ClaimButton } from '../components/ClaimButton.tsx';
import { PageHeader } from '../components/ui/PageHeader.tsx';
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
    <div className="relative isolate space-y-5">
      <div
        aria-hidden
        className="rpg-backdrop"
        style={{ backgroundImage: "url('/art/boss.jpg')" }}
      />

      <PageHeader
        code="01 / A — Boss Arena // Training or Quest"
        title="The Realm Warden"
        description="Dodge its shots and break its hull. Light hits give 2 points, heavy hits give 5. 30 points unlocks a special shot."
      >
        <span
          className={`border-2 border-ink px-3 py-1.5 text-xs font-bold uppercase tracking-wide shadow-[3px_3px_0_#151513] ${
            counts ? 'bg-ink text-paper' : 'bg-paper text-ink'
          }`}
        >
          {counts ? `Quest #${questId}: this win can be minted` : 'Practice fight: wins do not mint'}
        </span>
        <button
          type="button"
          className="btn-secondary !min-h-9 !px-3 !py-1.5 text-xs"
          onClick={toggleSound}
          aria-pressed={!muted}
        >
          {muted ? 'Sound off' : 'Sound on'}
        </button>
      </PageHeader>

      <div className="hud-panel p-2">
        {canvasError ? (
          <p className="p-6 text-sm font-bold">{canvasError}</p>
        ) : (
          <canvas
            ref={canvasRef}
            className="block h-auto w-full touch-none border-2 border-ink bg-night"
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
              className="btn-secondary touch-none !min-h-14 text-lg select-none"
              onPointerDown={() => hold('up', true)}
              onPointerUp={() => hold('up', false)}
              onPointerLeave={() => hold('up', false)}
              onPointerCancel={() => hold('up', false)}
            >
              Move up ▲
            </button>
            <button
              type="button"
              className="btn-secondary touch-none !min-h-14 text-lg select-none"
              onPointerDown={() => hold('down', true)}
              onPointerUp={() => hold('down', false)}
              onPointerLeave={() => hold('down', false)}
              onPointerCancel={() => hold('down', false)}
            >
              Move down ▼
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              className="border-2 border-ink bg-paper px-3 py-3 text-left shadow-[4px_4px_0_#151513] transition-colors enabled:hover:bg-ink enabled:hover:text-paper disabled:opacity-50"
              onClick={() => fire(FIRE_LIGHT)}
            >
              <span className="block font-pixel text-2xl leading-none font-bold uppercase">Light</span>
              <span className="mt-1 block text-xs">
                5 damage · +2 points · {LIGHT_RECOIL * TICK_MS / 1000}s recoil
              </span>
              <kbd className="mt-1 inline-block border border-current px-1.5 text-[11px] font-bold">J</kbd>
            </button>
            <button
              type="button"
              className="border-2 border-ink bg-ink px-3 py-3 text-left text-paper shadow-[4px_4px_0_#a5a59d] transition-colors enabled:hover:bg-paper enabled:hover:text-ink disabled:opacity-50"
              onClick={() => fire(FIRE_HEAVY)}
            >
              <span className="block font-pixel text-2xl leading-none font-bold uppercase">Heavy</span>
              <span className="mt-1 block text-xs">
                15 damage · +5 points · {HEAVY_RECOIL * TICK_MS / 1000}s recoil
              </span>
              <kbd className="mt-1 inline-block border border-current px-1.5 text-[11px] font-bold">K</kbd>
            </button>
            <button
              type="button"
              disabled={!specialReady}
              className="border-2 border-dashed border-ink bg-paper px-3 py-3 text-left shadow-[4px_4px_0_#151513] transition-colors enabled:hover:bg-ink enabled:hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => fire(FIRE_SPECIAL)}
            >
              <span className="block font-pixel text-2xl leading-none font-bold uppercase">Special</span>
              <span className="mt-1 block text-xs">
                50 damage · costs {SPECIAL_COST} points · {SPECIAL_RECOIL * TICK_MS / 1000}s recoil
              </span>
              <kbd className="mt-1 inline-block border border-current px-1.5 text-[11px] font-bold">L</kbd>
            </button>
          </div>
          <p className="text-xs leading-relaxed text-ink/75">
            Use W / S or the arrow keys (or the buttons on a phone) to move up and down. Dodge bullets,
            not every shot can land: watch your recoil bar before you fire again.
          </p>
        </div>
      )}

      {phase === 'won' && (
        <div className="card space-y-3">
          <p className="font-pixel text-2xl leading-none font-bold uppercase">
            Warden down in {seconds}s of fight ({moves.length} ticks).
          </p>
          {counts && questId ? (
            <>
              <p className="text-sm">
                Claim it: the contract replays your moves and mints the item only if they win.
              </p>
              <ClaimButton questId={questId} moves={moves} />
            </>
          ) : (
            <p className="border-2 border-dashed border-ink p-3 text-sm">
              That was a practice fight. To mint a win, use Play now or connect a wallet, and run
              the site with deployed contracts. Your moves then get replayed on-chain.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-primary" onClick={restart}>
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
        <div className="card space-y-3">
          <img
            src="/art/game-over.jpg"
            alt="Game over"
            className="rpg-frame h-auto w-44 max-w-full"
          />
          <p className="font-pixel text-2xl leading-none font-bold uppercase">
            {hud.playerHp <= 0 ? 'You fell. Nothing can be minted.' : 'Time ran out. The Warden still stands.'}
          </p>
          <p className="text-sm">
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
    sky: 'bg-paper text-ink',
    rose: 'bg-paper text-ink',
    violet: 'bg-ink text-paper',
    amber: 'bg-paper text-ink',
    emerald: 'bg-paper text-ink',
    slate: 'bg-paper text-ink',
  };
  return (
    <div
      className={`border-2 border-ink px-3 py-2 shadow-[3px_3px_0_#151513] ${tones[tone] ?? tones.slate}`}
    >
      <span className="label block">{label}</span>
      <span className="block font-pixel text-2xl leading-none font-bold">{value}</span>
    </div>
  );
}
