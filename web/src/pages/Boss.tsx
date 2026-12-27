import { useEffect, useMemo, useState } from 'react';
import { CheatPanel } from '../components/CheatPanel.tsx';
import { ClaimButton } from '../components/ClaimButton.tsx';
import { HpBar } from '../components/HpBar.tsx';
import { SetupNotice } from '../components/SetupNotice.tsx';
import { BOSS_QUEST_ID, contractsReady } from '../config.ts';
import { ATTACK, BLOCK, BOSS_HP, PLAYER_HP, bossIntent, computeSeed, simulateBoss } from '../rules/index.ts';
import { useSession } from '../stellar/session.tsx';

export function BossPage() {
  const { address } = useSession();
  const questId = BOSS_QUEST_ID;
  const [moves, setMoves] = useState<number[]>([]);

  useEffect(() => {
    setMoves([]);
  }, [address, questId]);

  const seed = useMemo(
    () => (address && questId ? computeSeed(address, questId) : null),
    [address, questId],
  );

  const sim = useMemo(() => (seed ? simulateBoss(seed, moves) : null), [seed, moves]);
  const finished = sim ? sim.won || sim.lost : false;
  const turn = moves.length;
  const intent = seed && !finished && turn < 14 ? bossIntent(seed, turn) : null;

  function play(move: number): void {
    setMoves((prev) => [...prev, move]);
  }

  if (!questId) {
    return (
      <div className="space-y-4">
        <SetupNotice />
        <div className="card">The boss quest ID is not set in this build.</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SetupNotice />
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">Stellar Realms</h1>
        <span className="text-sm text-slate-400">Quest #{questId}</span>
      </div>

      <div className="card space-y-4">
        <HpBar label="The Realm Warden" hp={sim?.bossHp ?? BOSS_HP} max={BOSS_HP} tone="boss" />
        <HpBar label="You" hp={sim?.playerHp ?? PLAYER_HP} max={PLAYER_HP} tone="player" />

        {!address && (
          <p className="text-sm text-slate-300">
            Use Play now or Connect wallet in the header to start the fight.
          </p>
        )}

        {address && !finished && intent && (
          <div className="rounded-xl border border-indigo-800 bg-indigo-950/30 p-3 text-sm">
            <span className="label">Boss intent</span>
            <p className="mt-1 text-base font-semibold">
              {intent === 'heavy'
                ? 'Heavy strike. Attack now costs you 35 HP. Block costs 5.'
                : 'Strike. Attack now costs you 10 HP. Block costs 2.'}
            </p>
          </div>
        )}

        {address && !finished && (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              className="btn-primary text-lg"
              onClick={() => play(ATTACK)}
              disabled={moves.length >= 14}
            >
              Attack
            </button>
            <button
              type="button"
              className="btn-secondary text-lg"
              onClick={() => play(BLOCK)}
              disabled={moves.length >= 14}
            >
              Block
            </button>
          </div>
        )}

        {sim?.won && (
          <div className="space-y-3 rounded-xl border border-emerald-800 bg-emerald-950/20 p-3">
            <p className="font-semibold text-emerald-200">
              The boss is defeated in {moves.length} turns. Claim your item.
            </p>
            {contractsReady() ? (
              <ClaimButton questId={questId} moves={moves} />
            ) : (
              <p className="text-sm text-amber-200">Minting needs the deployed contracts.</p>
            )}
            <p className="text-xs text-slate-400">
              You can play again as often as you like. Retries are free, and each wallet can mint
              one item for this quest.
            </p>
            <button type="button" className="btn-secondary" onClick={() => setMoves([])}>
              Play again
            </button>
          </div>
        )}

        {sim?.lost && (
          <div className="space-y-3 rounded-xl border border-rose-800 bg-rose-950/20 p-3">
            <p className="font-semibold text-rose-200">You fell. No item can be minted.</p>
            <button type="button" className="btn-secondary" onClick={() => setMoves([])}>
              Try again
            </button>
          </div>
        )}

        {moves.length >= 14 && !finished && (
          <div className="space-y-2">
            <p className="text-sm text-rose-200">14 turns used. The fight is unfinished.</p>
            <button type="button" className="btn-secondary" onClick={() => setMoves([])}>
              Restart
            </button>
          </div>
        )}
      </div>

      {sim && sim.steps.length > 0 && (
        <div className="card">
          <h2 className="mb-2 text-lg font-semibold">Play by play</h2>
          <ol className="space-y-1 text-sm text-slate-300">
            {sim.steps.map((step) => (
              <li key={step.turn} className="flex gap-2">
                <span className="w-14 shrink-0 font-mono text-slate-500">
                  T{step.turn + 1}
                </span>
                <span className="w-16 shrink-0">{step.move === ATTACK ? 'Attack' : 'Block'}</span>
                <span>{step.note}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {contractsReady() && (
        <CheatPanel
          questId={questId}
          badMoves={Array(14).fill(ATTACK)}
          description="Attacking on every turn always loses. Send that list to the registry and watch it reject the claim."
        />
      )}
    </div>
  );
}
