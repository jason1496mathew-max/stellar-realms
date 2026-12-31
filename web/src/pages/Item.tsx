import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { artifactKind, artifactName, artifactSerial } from '../artifacts.ts';
import { SetupNotice } from '../components/SetupNotice.tsx';
import { SpaceArt, type SpaceArtType } from '../components/art/SpaceArt.tsx';
import { PageHeader } from '../components/ui/PageHeader.tsx';
import { Panel } from '../components/ui/Panel.tsx';
import {
  BOSS_RULES_ID,
  LEGACY_PUZZLE_RULES_IDS,
  PUZZLE_RULES_ID,
  contractsReady,
  explorerAccountUrl,
  explorerContractUrl,
  shortAddress,
} from '../config.ts';
import {
  RUNES,
  TICK_MS,
  computePuzzleSeed,
  computeSeed,
  decodePuzzleMoves,
  puzzleTarget,
  puzzleWin,
  replaySteps,
  runeValues,
  simulateBoss,
} from '../rules/index.ts';
import { getItem, getQuest, type ItemView, type QuestView } from '../stellar/registry.ts';

const LINK_CLASS =
  'font-mono text-xs underline decoration-1 underline-offset-2 hover:bg-ink hover:text-paper hover:no-underline';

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

  if (loading) return <div className="card text-sm font-bold uppercase">Loading the item...</div>;

  if (error) {
    return (
      <div className="card space-y-3">
        <p className="text-sm font-bold">{error}</p>
        <Link to="/" className="btn-secondary">
          Back home
        </Link>
      </div>
    );
  }

  if (!item || !quest) return null;

  const seed = computeSeed(item.originalEarner, item.questId);
  const isBoss = BOSS_RULES_ID !== null && item.rules === BOSS_RULES_ID;
  const isPuzzle =
    (PUZZLE_RULES_ID !== null && item.rules === PUZZLE_RULES_ID) ||
    LEGACY_PUZZLE_RULES_IDS.includes(item.rules);
  const bossSim = isBoss ? simulateBoss(seed, item.moves) : null;
  const replay = isBoss ? replaySteps(seed, item.moves) : [];
  // Old puzzle items store rune indices only. Round-aware items start with the marker.
  const decodedPuzzle = isPuzzle ? decodePuzzleMoves(item.moves) : null;
  const puzzleSeed = decodedPuzzle
    ? computePuzzleSeed(item.originalEarner, item.questId, decodedPuzzle.round)
    : seed;
  const puzzleMoves = decodedPuzzle ? decodedPuzzle.runes : item.moves;
  const puzzleSum = isPuzzle
    ? puzzleMoves.reduce((acc, i) => acc + (runeValues(puzzleSeed)[i] ?? 0), 0)
    : 0;
  const kind = artifactKind(item);
  const name = artifactName(item);
  const art: SpaceArtType = kind === 'boss' ? 'boss' : kind === 'puzzle' ? 'rune' : 'shard';

  return (
    <div className="space-y-5">
      <PageHeader
        code="03 / FILE — Artifact record"
        title={name}
        description={`${artifactSerial(item.id)} · ${quest.title} (#${quest.id})`}
      >
        <span
          className={`border-2 border-ink px-3 py-1.5 text-xs font-bold uppercase tracking-wide shadow-[3px_3px_0_#151513] ${
            quest.verified ? 'bg-ink text-paper' : 'bg-paper text-ink'
          }`}
        >
          {quest.verified ? 'Verified rules' : 'Community rules'}
        </span>
      </PageHeader>

      <Panel heading="Artifact record" meta={artifactSerial(item.id)} bodyClassName="space-y-4 p-4">
        <div className="grid h-40 place-items-center border-2 border-ink bg-ink text-paper sm:h-48">
          <SpaceArt type={art} className="h-32 w-40" />
        </div>
        <div>
          <h2 className="font-pixel text-3xl leading-none font-bold">{name}</h2>
          <p className="mt-1 font-mono text-xs text-ink/70">{artifactSerial(item.id)}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quest">
            {quest.title} (#{quest.id})
          </Field>
          <Field label="Rules contract">
            <a
              className={LINK_CLASS}
              href={explorerContractUrl(item.rules)}
              target="_blank"
              rel="noreferrer"
            >
              {shortAddress(item.rules)}
            </a>
          </Field>
          <Field label="Earner">
            <a
              className={LINK_CLASS}
              href={explorerAccountUrl(item.originalEarner)}
              target="_blank"
              rel="noreferrer"
            >
              {shortAddress(item.originalEarner)}
            </a>
          </Field>
          <Field label="Owner">
            <a
              className={LINK_CLASS}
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
          <Field label="Winning moves">{isPuzzle ? puzzleMoves.join(', ') : item.moves.join(', ')}</Field>
        </div>
      </Panel>

      <Panel heading="Replay" bodyClassName="space-y-3 p-4">
        {bossSim && (
          <div className="space-y-1 text-sm">
            <p>
              {bossSim.won
                ? `The rules replay the fight: the boss fell after ${(bossSim.ticks * TICK_MS / 1000).toFixed(1)}s with ${bossSim.playerHp} HP left.`
                : 'The rules do not replay as a win. This is a bug; please report it.'}
            </p>
            <p className="text-xs text-ink/70">
              Shots: {bossSim.shots.light} light, {bossSim.shots.heavy} heavy, {bossSim.shots.special} special.
              Hits: {bossSim.hits.light} light, {bossSim.hits.heavy} heavy, {bossSim.hits.special} special.
            </p>
          </div>
        )}
        {replay.length > 0 && (
          <ol className="max-h-80 space-y-1 overflow-y-auto border-t-2 border-ink pt-2 text-sm">
            {replay.map((step) => (
              <li key={step.tick} className="flex gap-2">
                <span className="w-16 shrink-0 font-mono text-ink/60">T{step.tick}</span>
                <span className="w-20 shrink-0 font-mono text-xs text-ink/70">{step.action}</span>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
        )}
        {isPuzzle && (
          <div className="space-y-2 text-sm">
            <p>
              {decodedPuzzle ? `Round ${decodedPuzzle.round}. ` : ''}
              Runes chosen: {puzzleMoves.join(', ')}. Sum {puzzleSum}, target {puzzleTarget(puzzleSeed)}.
            </p>
            <p className="font-bold uppercase">
              {puzzleWin(puzzleSeed, puzzleMoves) ? 'The sum matches the target.' : 'The sum does not match.'}
            </p>
            <p className="text-ink/60">Rune values: {runeValues(puzzleSeed).slice(0, RUNES).join(', ')}</p>
          </div>
        )}
        {!bossSim && !isPuzzle && (
          <p className="text-sm text-ink/70">
            This item uses a rules contract this build does not know.
          </p>
        )}
      </Panel>

      <Panel heading="History" bodyClassName="p-4">
        <ol className="space-y-1 text-sm">
          {item.history.map((owner, index) => (
            <li key={`${owner}-${index}`} className="flex items-center gap-2">
              <span className="w-6 text-right font-mono text-ink/60">{index + 1}</span>
              <a
                className={LINK_CLASS}
                href={explorerAccountUrl(owner)}
                target="_blank"
                rel="noreferrer"
              >
                {shortAddress(owner)}
              </a>
              {index === 0 && <span className="text-xs font-bold uppercase">earner</span>}
              {index === item.history.length - 1 && item.history.length > 1 && (
                <span className="text-xs font-bold uppercase">current owner</span>
              )}
            </li>
          ))}
        </ol>
      </Panel>

      <p className="text-xs leading-relaxed">
        Contract:{' '}
        <a
          className="underline underline-offset-2 hover:bg-ink hover:text-paper hover:no-underline"
          href={explorerContractUrl(item.rules)}
          target="_blank"
          rel="noreferrer"
        >
          rules
        </a>{' '}
        · The earner can share this page; reading it needs no wallet.{' '}
        <Link
          to={`/market?item=${item.id}`}
          className="underline underline-offset-2 hover:bg-ink hover:text-paper hover:no-underline"
        >
          Open {name} {artifactSerial(item.id)} in the market
        </Link>
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="mt-0.5 text-sm">{children}</div>
    </div>
  );
}
