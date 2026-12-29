import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SetupNotice } from '../components/SetupNotice.tsx';
import {
  BOSS_RULES_ID,
  PUZZLE_RULES_ID,
  contractsReady,
  explorerAccountUrl,
  explorerContractUrl,
  shortAddress,
} from '../config.ts';
import {
  RUNES,
  TICK_MS,
  computeSeed,
  puzzleTarget,
  puzzleWin,
  replaySteps,
  runeValues,
  simulateBoss,
} from '../rules/index.ts';
import { getItem, getQuest, type ItemView, type QuestView } from '../stellar/registry.ts';

export function ItemPage() {
  const { id } = useParams();
  const itemId = Number(id);
  const [item, setItem] = useState<ItemView | null>(null);
  const [quest, setQuest] = useState<QuestView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setItem(null);
    setQuest(null);

    if (!contractsReady()) {
      setLoading(false);
      return;
    }
    if (!Number.isInteger(itemId) || itemId < 1) {
      setError('That item number is not valid.');
      setLoading(false);
      return;
    }

    (async () => {
      try {
        const loadedItem = await getItem(itemId);
        const loadedQuest = await getQuest(loadedItem.questId);
        if (cancelled) return;
        setItem(loadedItem);
        setQuest(loadedQuest);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the item.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [itemId]);

  if (!contractsReady()) {
    return (
      <div className="space-y-4">
        <SetupNotice />
        <div className="card">Item pages need the deployed contracts.</div>
      </div>
    );
  }

  if (loading) return <div className="card">Loading the item...</div>;

  if (error) {
    return (
      <div className="card space-y-3">
        <p className="text-rose-200">{error}</p>
        <Link to="/" className="btn-secondary">
          Back home
        </Link>
      </div>
    );
  }

  if (!item || !quest) return null;

  const seed = computeSeed(item.originalEarner, item.questId);
  const isBoss = BOSS_RULES_ID !== null && item.rules === BOSS_RULES_ID;
  const isPuzzle = PUZZLE_RULES_ID !== null && item.rules === PUZZLE_RULES_ID;
  const bossSim = isBoss ? simulateBoss(seed, item.moves) : null;
  const replay = isBoss ? replaySteps(seed, item.moves) : [];
  const puzzleSum = isPuzzle
    ? item.moves.reduce((acc, i) => acc + runeValues(seed)[i], 0)
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">Item #{item.id}</h1>
        <span
          className={`rounded-lg px-2 py-1 text-xs font-semibold ${
            quest.verified
              ? 'bg-emerald-500/15 text-emerald-200'
              : 'bg-slate-700/50 text-slate-300'
          }`}
        >
          {quest.verified ? 'Verified rules' : 'Community rules'}
        </span>
      </div>

      <div className="card space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Quest">
            {quest.title} (#{quest.id})
          </Field>
          <Field label="Rules contract">
            <a
              className="font-mono text-xs text-indigo-300 hover:underline"
              href={explorerContractUrl(item.rules)}
              target="_blank"
              rel="noreferrer"
            >
              {shortAddress(item.rules)}
            </a>
          </Field>
          <Field label="Earner">
            <a
              className="font-mono text-xs text-indigo-300 hover:underline"
              href={explorerAccountUrl(item.originalEarner)}
              target="_blank"
              rel="noreferrer"
            >
              {shortAddress(item.originalEarner)}
            </a>
          </Field>
          <Field label="Owner">
            <a
              className="font-mono text-xs text-indigo-300 hover:underline"
              href={explorerAccountUrl(item.owner)}
              target="_blank"
              rel="noreferrer"
            >
              {shortAddress(item.owner)}
            </a>
          </Field>
          <Field label="Minted">
            {new Date(item.timestamp * 1000).toLocaleString()}
          </Field>
          <Field label="Winning moves">{item.moves.join(', ')}</Field>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-2 text-lg font-semibold">Replay</h2>
        {bossSim && (
          <div className="mb-3 space-y-1 text-sm text-slate-300">
            <p>
              {bossSim.won
                ? `The rules replay the fight: the boss fell after ${(bossSim.ticks * TICK_MS / 1000).toFixed(1)}s with ${bossSim.playerHp} HP left.`
                : 'The rules do not replay as a win. This is a bug; please report it.'}
            </p>
            <p className="text-xs text-slate-400">
              Shots: {bossSim.shots.light} light, {bossSim.shots.heavy} heavy, {bossSim.shots.special} special.
              Hits: {bossSim.hits.light} light, {bossSim.hits.heavy} heavy, {bossSim.hits.special} special.
            </p>
          </div>
        )}
        {replay.length > 0 && (
          <ol className="max-h-80 space-y-1 overflow-y-auto text-sm text-slate-300">
            {replay.map((step) => (
              <li key={step.tick} className="flex gap-2">
                <span className="w-16 shrink-0 font-mono text-slate-500">T{step.tick}</span>
                <span className="w-20 shrink-0 font-mono text-xs text-slate-400">{step.action}</span>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
        )}
        {isPuzzle && (
          <div className="space-y-2 text-sm text-slate-300">
            <p>
              Runes chosen: {item.moves.join(', ')}. Sum {puzzleSum}, target {puzzleTarget(seed)}.
            </p>
            <p>{puzzleWin(seed, item.moves) ? 'The sum matches the target.' : 'The sum does not match.'}</p>
            <p className="text-slate-500">Rune values: {runeValues(seed).slice(0, RUNES).join(', ')}</p>
          </div>
        )}
        {!bossSim && !isPuzzle && (
          <p className="text-sm text-slate-400">
            This item uses a rules contract this build does not know.
          </p>
        )}
      </div>

      <div className="card">
        <h2 className="mb-2 text-lg font-semibold">History</h2>
        <ol className="space-y-1 text-sm text-slate-300">
          {item.history.map((owner, index) => (
            <li key={`${owner}-${index}`} className="flex items-center gap-2">
              <span className="w-6 text-right font-mono text-slate-500">{index + 1}</span>
              <a
                className="font-mono text-indigo-300 hover:underline"
                href={explorerAccountUrl(owner)}
                target="_blank"
                rel="noreferrer"
              >
                {shortAddress(owner)}
              </a>
              {index === 0 && <span className="text-xs text-slate-500">earner</span>}
              {index === item.history.length - 1 && item.history.length > 1 && (
                <span className="text-xs text-slate-500">current owner</span>
              )}
            </li>
          ))}
        </ol>
      </div>

      <p className="text-xs text-slate-500">
        Contract:{' '}
        <a
          className="text-indigo-300 hover:underline"
          href={explorerContractUrl(item.rules)}
          target="_blank"
          rel="noreferrer"
        >
          rules
        </a>{' '}
        · The earner can share this page; reading it needs no wallet.{' '}
        <Link to={`/market?item=${item.id}`} className="text-indigo-300 hover:underline">
          Open item #{item.id} in the market
        </Link>
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="text-sm text-slate-100">{children}</div>
    </div>
  );
}
