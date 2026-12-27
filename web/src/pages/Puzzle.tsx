import { useEffect, useMemo, useState } from 'react';
import { CheatPanel } from '../components/CheatPanel.tsx';
import { ClaimButton } from '../components/ClaimButton.tsx';
import { PUZZLE_QUEST_ID, contractsReady } from '../config.ts';
import {
  RUNES,
  computeSeed,
  puzzleTarget,
  puzzleWin,
  runeValues,
} from '../rules/index.ts';
import { useSession } from '../stellar/session.tsx';

export function PuzzlePage() {
  const { address } = useSession();
  const questId = PUZZLE_QUEST_ID;
  const [chosen, setChosen] = useState<number[]>([]);


  // Counts for minting only with an account and deployed contracts; otherwise a practice puzzle.
  const counts = Boolean(address && questId && contractsReady());
  const [practice, setPractice] = useState<Uint8Array>(() =>
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const seed = useMemo(
    () => (counts && address && questId ? computeSeed(address, questId) : practice),
    [counts, address, questId, practice],
  );
  const values = useMemo(() => runeValues(seed), [seed]);
  const target = useMemo(() => puzzleTarget(seed), [seed]);

  useEffect(() => {
    setChosen([]);
  }, [seed]);
  const sum = chosen.reduce((acc, i) => acc + (values[i] ?? 0), 0);
  const won = puzzleWin(seed, chosen);

  function toggle(index: number): void {
    setChosen((prev) => {
      if (prev.includes(index)) return prev.filter((i) => i !== index);
      if (prev.length >= RUNES) return prev;
      return [...prev, index];
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-black tracking-tight">Rune Sum</h1>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            counts
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
          }`}
        >
          {counts ? `Quest #${questId}: this win can be minted` : 'Practice puzzle: wins do not mint'}
        </span>
      </div>

      <div className="card space-y-4">
        <p className="text-sm text-slate-300">
          Pick runes that add up to the target. Each rune can be used once.
        </p>
        <div className="flex items-baseline justify-between">
          <div>
            <span className="label">Target</span>
            <p className="text-3xl font-black">{target}</p>
          </div>
          <div className="text-right">
            <span className="label">Your sum</span>
            <p className={`text-3xl font-black ${sum === target ? 'text-emerald-300' : ''}`}>
              {sum}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-3">
          {values.map((value, index) => {
            const active = chosen.includes(index);
            return (
              <button
                key={index}
                type="button"
                onClick={() => toggle(index)}
                aria-pressed={active}
                className={`aspect-square rounded-2xl border text-2xl font-black transition ${
                  active
                    ? 'border-cyan-300 bg-cyan-400/20 text-white shadow-[0_0_24px_rgba(34,211,238,0.45)]'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400/60 hover:text-white'
                }`}
              >
                {value}
              </button>
            );
          })}
        </div>

        {chosen.length > 0 && (
          <button type="button" className="btn-secondary" onClick={() => setChosen([])}>
            Clear the runes
          </button>
        )}

        {won && (
          <div className="space-y-3 rounded-xl border border-emerald-800 bg-emerald-950/20 p-3">
            <p className="font-semibold text-emerald-200">The runes match. Claim your item.</p>
            {counts && questId ? (
              <ClaimButton questId={questId} moves={chosen} />
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-amber-200">
                  Practice solved. Minting needs an account and the deployed contracts.
                </p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setPractice(crypto.getRandomValues(new Uint8Array(32)))}
                >
                  New puzzle
                </button>
              </div>
            )}
            <p className="text-xs text-slate-400">
              You can try again as often as you like. Retries are free, and each wallet can mint
              one item for this quest.
            </p>
          </div>
        )}
      </div>

      {counts && questId && (
        <CheatPanel
          questId={questId}
          badMoves={[0]}
          description="One rune alone almost never matches the target. Send that claim and watch it reject."
        />
      )}
    </div>
  );
}
