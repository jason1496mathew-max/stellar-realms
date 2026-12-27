import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheatPanel } from '../components/CheatPanel.tsx';
import { ClaimButton } from '../components/ClaimButton.tsx';
import { BOSS_QUEST_ID, contractsReady } from '../config.ts';
import { BattleRenderer } from '../game/BattleRenderer.ts';
import { isMuted, setMuted, sfx } from '../game/sfx.ts';
import { ATTACK, BLOCK, MAX_MOVES, bossIntent, computeSeed, simulateBoss } from '../rules/index.ts';
import { useSession } from '../stellar/session.tsx';

function practiceSeed(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(32));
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
  const [moves, setMoves] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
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

  // A new seed means a new fight.
  useEffect(() => {
    rendererRef.current?.reset();
    setMoves([]);
    setBusy(false);
  }, [seed]);

  const sim = useMemo(() => simulateBoss(seed, moves), [seed, moves]);
  const finished = sim.won || sim.lost || moves.length >= MAX_MOVES;
  const turn = moves.length;
  const intent = !finished ? bossIntent(seed, turn) : null;

  useEffect(() => {
    if (!busy) rendererRef.current?.setIntent(intent);
  }, [intent, busy]);

  const play = useCallback(
    (move: number): void => {
      const renderer = rendererRef.current;
      if (!renderer || busy || finished) return;
      const next = [...moves, move];
      const result = simulateBoss(seed, next);
      const step = result.steps[result.steps.length - 1];
      if (!step) return;
      setMoves(next);
      setBusy(true);
      void renderer
        .playTurn(step, { won: result.won, lost: result.lost })
        .then(() => setBusy(false));
    },
    [busy, finished, moves, seed],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'a' || key === '1') {
        e.preventDefault();
        play(ATTACK);
      } else if (key === 'b' || key === '2') {
        e.preventDefault();
        play(BLOCK);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [play]);

  function restart(): void {
    sfx('click');
    rendererRef.current?.reset();
    setMoves([]);
    setBusy(false);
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

  const heavy = intent === 'heavy';
  const showWin = sim.won && !busy;
  const showLoss = (sim.lost || (moves.length >= MAX_MOVES && !sim.won)) && !busy;
  const controlsOff = busy || finished;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black tracking-tight">The Realm Warden</h1>
          <p className="text-sm text-slate-400">
            Break its hull in {MAX_MOVES} turns or fewer. Read what it is charging, then answer.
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
            className="block h-auto w-full rounded-xl"
            style={{ aspectRatio: '16 / 9' }}
            role="img"
            aria-label="Battle scene. Your ship on the left, the Realm Warden on the right."
          />
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {sim.steps.length > 0 ? sim.steps[sim.steps.length - 1].note : ''}
      </p>

      {!finished && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={controlsOff}
            onClick={() => play(ATTACK)}
            className="group rounded-2xl border border-rose-400/40 bg-gradient-to-b from-rose-500/30 to-rose-900/30 px-4 py-4 text-left transition hover:border-rose-300 hover:from-rose-500/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex items-baseline justify-between">
              <span className="text-xl font-black text-rose-50">Attack</span>
              <kbd className="rounded border border-white/20 px-1.5 text-xs text-rose-100">A</kbd>
            </span>
            <span className="mt-1 block text-sm text-rose-100/80">
              Hit for 20. You take {heavy ? 35 : 10}.
            </span>
          </button>
          <button
            type="button"
            disabled={controlsOff}
            onClick={() => play(BLOCK)}
            className="group rounded-2xl border border-sky-400/40 bg-gradient-to-b from-sky-500/30 to-sky-900/30 px-4 py-4 text-left transition hover:border-sky-300 hover:from-sky-500/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex items-baseline justify-between">
              <span className="text-xl font-black text-sky-50">Block</span>
              <kbd className="rounded border border-white/20 px-1.5 text-xs text-sky-100">B</kbd>
            </span>
            <span className="mt-1 block text-sm text-sky-100/80">
              No damage dealt. You take {heavy ? 5 : 2}.
            </span>
          </button>
        </div>
      )}

      {showWin && (
        <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4">
          <p className="text-lg font-bold text-emerald-100">
            Warden down in {moves.length} turns.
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

      {showLoss && (
        <div className="space-y-3 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-4">
          <p className="text-lg font-bold text-rose-100">
            {sim.lost ? 'You fell. Nothing can be minted.' : `${MAX_MOVES} turns used. The Warden still stands.`}
          </p>
          <p className="text-sm text-rose-100/80">
            Tip: attacking into a Heavy strike costs 35. Blocking it costs 5.
          </p>
          <button type="button" className="btn-primary" onClick={restart}>
            Try again
          </button>
        </div>
      )}

      {counts && questId && (
        <CheatPanel
          questId={questId}
          badMoves={Array(MAX_MOVES).fill(ATTACK)}
          description="Attacking on every turn always loses. Send that list to the registry and watch it reject the claim."
        />
      )}

      {sim.steps.length > 0 && (
        <details className="card">
          <summary className="cursor-pointer text-sm font-semibold text-slate-200">
            Play by play ({sim.steps.length} turns)
          </summary>
          <ol className="mt-3 space-y-1 text-sm text-slate-300">
            {sim.steps.map((step) => (
              <li key={step.turn} className="flex gap-2">
                <span className="w-10 shrink-0 font-mono text-slate-500">T{step.turn + 1}</span>
                <span className="w-16 shrink-0">{step.move === ATTACK ? 'Attack' : 'Block'}</span>
                <span>{step.note}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
