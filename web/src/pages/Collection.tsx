import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SetupNotice } from '../components/SetupNotice.tsx';
import { SpaceArt, type SpaceArtType } from '../components/art/SpaceArt.tsx';
import { PageHeader } from '../components/ui/PageHeader.tsx';
import {
  BOSS_RULES_ID,
  PUZZLE_RULES_ID,
  contractsReady,
  shortAddress,
} from '../config.ts';
import { getCollection, getQuest, type ItemView } from '../stellar/registry.ts';
import { useSession } from '../stellar/session.tsx';

function artForRules(rules: string): SpaceArtType {
  if (BOSS_RULES_ID !== null && rules === BOSS_RULES_ID) return 'boss';
  if (PUZZLE_RULES_ID !== null && rules === PUZZLE_RULES_ID) return 'rune';
  return 'shard';
}

/** Items owned by the current account: earned from wins and bought on the market. */
export function CollectionPage() {
  const { address } = useSession();
  const [items, setItems] = useState<ItemView[] | null>(null);
  const [titles, setTitles] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!address || !contractsReady()) {
      setItems(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const owned = await getCollection(address);
        if (cancelled) return;
        setItems(owned);

        const questIds = Array.from(new Set(owned.map((item) => item.questId)));
        const loaded: Record<number, string> = {};
        await Promise.all(
          questIds.map(async (questId) => {
            try {
              loaded[questId] = (await getQuest(questId)).title;
            } catch {
              loaded[questId] = `Quest #${questId}`;
            }
          }),
        );
        if (!cancelled) setTitles(loaded);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load your collection.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [address, reloadKey]);

  if (!contractsReady()) {
    return (
      <div className="space-y-4">
        <SetupNotice />
        <div className="card">The collection needs the deployed contracts.</div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader code="03 — Collection // On-chain inventory" title="My collection">
        {address && (
          <span
            className="border-2 border-ink bg-paper px-3 py-1.5 font-mono text-xs shadow-[3px_3px_0_#151513]"
            title={address}
          >
            {shortAddress(address)}
          </span>
        )}
      </PageHeader>

      {!address && (
        <div className="card text-sm">
          Use Play now or Connect wallet at the top of the page to see your items. Win a boss fight or a
          puzzle level to earn an item, or buy one on the market.
        </div>
      )}

      {address && loading && <div className="card text-sm font-bold uppercase">Loading your items...</div>}

      {address && error && (
        <div className="card space-y-3">
          <p className="text-sm font-bold">{error}</p>
          <button type="button" className="btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}

      {address && !loading && !error && items && items.length === 0 && (
        <div className="card space-y-3 text-sm">
          <p className="font-pixel text-2xl leading-none font-bold uppercase">You have no items yet.</p>
          <p>Failed attempts cost no XLM and mint nothing. Keep trying as often as you like.</p>
          <div className="flex flex-wrap gap-3">
            <Link to="/boss" className="btn-primary">
              Play the boss fight
            </Link>
            <Link to="/puzzle" className="btn-secondary">
              Play the puzzle
            </Link>
          </div>
        </div>
      )}

      {address && !loading && !error && items && items.length > 0 && (
        <>
          <p className="text-sm font-bold uppercase tracking-wide">
            {items.length} {items.length === 1 ? 'item' : 'items'} owned on chain.
          </p>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => {
              const earned = item.originalEarner === address;
              return (
                <article key={item.id} className="panel flex flex-col">
                  <div className="grid h-36 place-items-center border-b-2 border-ink bg-ink text-paper">
                    <SpaceArt type={artForRules(item.rules)} className="h-28 w-32" />
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm">SR—{item.id}</span>
                      <span
                        className={`border border-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          earned ? 'bg-ink text-paper' : ''
                        }`}
                      >
                        {earned ? 'Earned by you' : 'Bought or received'}
                      </span>
                    </div>
                    <h2 className="font-pixel text-3xl leading-none font-bold">Item #{item.id}</h2>
                    <p className="text-sm">
                      {titles[item.questId] ?? `Quest #${item.questId}`} (#{item.questId})
                    </p>
                    <p className="text-xs text-ink/70">
                      Minted by {shortAddress(item.originalEarner)}
                    </p>
                    <div className="mt-auto flex flex-wrap gap-2 pt-2">
                      <Link to={`/item/${item.id}`} className="btn-primary min-h-9 px-3 py-1.5 text-xs">
                        Open item
                      </Link>
                      <Link to={`/market?item=${item.id}`} className="btn-secondary min-h-9 px-3 py-1.5 text-xs">
                        Open in market
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
