import { useEffect, useMemo, useState } from 'react';
import { CheatPanel } from '../components/CheatPanel.tsx';
import { ClaimButton } from '../components/ClaimButton.tsx';
import { SetupNotice } from '../components/SetupNotice.tsx';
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

  useEffect(() => {
    setChosen([]);
  }, [address, questId]);

  const seed = useMemo(
    () => (address && questId ? computeSeed(address, questId) : null),
    [address, questId],
  );
  const values = useMemo(() => (seed ? runeValues(seed) : []), [seed]);
  const target = useMemo(() => (seed ? puzzleTarget(seed) : 0), [seed]);
  const sum = chosen.reduce((acc, i) => acc + (values[i] ?? 0), 0);
  const won = seed ? puzzleWin(seed, chosen) : false;

  function toggle(index: number): void {
    setChosen((prev) => {
      if (prev.includes(index)) return prev.filter((i) => i !== index);
      if (prev.length >= RUNES) return prev;
      return [...prev, index];
    });
  }

  if (!questId) {
    return (
      <div className="space-y-4">
        <SetupNotice />
        <div className="card">The puzzle quest ID is not set in this build.</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SetupNotice />
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">Rune Sum</h1>
        <span className="text-sm text-slate-400">Quest #{questId}</span>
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

        {!address && (
          <p className="text-sm text-slate-300">
            Use Play now or Connect wallet in the header to see your runes.
          </p>
        )}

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
                    ? 'border-indigo-400 bg-indigo-500/30 text-white'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                }`}
              >
                {address ? value : '?'}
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
            {contractsReady() ? (
              <ClaimButton questId={questId} moves={chosen} />
            ) : (
              <p className="text-sm text-amber-200">Minting needs the deployed contracts.</p>
            )}
            <p className="text-xs text-slate-400">
              You can try again as often as you like. Retries are free, and each wallet can mint
              one item for this quest.
            </p>
          </div>
        )}
      </div>

      {contractsReady() && (
        <CheatPanel
          questId={questId}
          badMoves={[0]}
          description="One rune alone almost never matches the target. Send that claim and watch it reject."
        />
      )}
    </div>
  );
}
