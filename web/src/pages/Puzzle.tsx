import { useEffect, useMemo, useState } from 'react';
import { CheatPanel } from '../components/CheatPanel.tsx';
import { ClaimButton } from '../components/ClaimButton.tsx';
import { SpaceArt, type SpaceArtType } from '../components/art/SpaceArt.tsx';
import { PageHeader } from '../components/ui/PageHeader.tsx';
import { PUZZLE_QUEST_ID, contractsReady } from '../config.ts';
import {
  RUNES,
  computeSeed,
  puzzleTarget,
  puzzleWin,
  runeValues,
} from '../rules/index.ts';
import { useSession } from '../stellar/session.tsx';

const RUNE_ART: SpaceArtType[] = ['rune', 'shard', 'beacon', 'compass', 'key', 'rune'];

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
    <div className="space-y-5">
      <PageHeader
        code="01 / B — Rune Vault // Target frequency"
        title="Rune Sum"
        description="Pick runes that add up to the target. Each rune can be used once."
      >
        <span
          className={`border-2 border-ink px-3 py-1.5 text-xs font-bold uppercase tracking-wide shadow-[3px_3px_0_#151513] ${
            counts ? 'bg-ink text-paper' : 'bg-paper text-ink'
          }`}
        >
          {counts ? `Quest #${questId}: this win can be minted` : 'Practice puzzle: wins do not mint'}
        </span>
      </PageHeader>

      <section className="panel">
        <div className="grid border-b-2 border-ink sm:grid-cols-2 sm:divide-x-2 sm:divide-ink">
          <div className="p-4 sm:p-6">
            <p className="label">Target</p>
            <p className="font-pixel text-6xl leading-none font-bold sm:text-7xl">{target}</p>
          </div>
          <div className="border-t-2 border-ink bg-ink p-4 text-paper sm:border-t-0 sm:p-6">
            <p className="label">Your sum</p>
            <p
              className={`font-pixel text-6xl leading-none font-bold sm:text-7xl ${
                sum === target ? 'underline decoration-4 underline-offset-8' : ''
              }`}
            >
              {sum}
            </p>
          </div>
        </div>

        <div className="space-y-4 p-4 sm:p-6">
          <div className="grid max-w-3xl grid-cols-4 gap-3">
            {values.map((value, index) => {
              const active = chosen.includes(index);
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => toggle(index)}
                  aria-pressed={active}
                  className={`flex aspect-square flex-col items-center justify-center gap-1 border-2 border-ink p-2 transition-colors ${
                    active
                      ? 'bg-ink text-paper shadow-[4px_4px_0_#a5a59d]'
                      : 'bg-paper text-ink hover:bg-ink hover:text-paper'
                  }`}
                >
                  <SpaceArt type={RUNE_ART[index % RUNE_ART.length]} className="h-9 w-11 sm:h-12 sm:w-14" />
                  <span className="font-pixel text-2xl leading-none font-bold sm:text-3xl">{value}</span>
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
            <div className="card space-y-3">
              <p className="font-pixel text-2xl leading-none font-bold uppercase">
                The runes match. Claim your item.
              </p>
              {counts && questId ? (
                <ClaimButton questId={questId} moves={chosen} />
              ) : (
                <div className="space-y-3">
                  <p className="border-2 border-dashed border-ink p-3 text-sm">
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
              <p className="text-xs">
                You can try again as often as you like. Retries are free, and each wallet can mint
                one item for this quest.
              </p>
            </div>
          )}
        </div>
      </section>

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
