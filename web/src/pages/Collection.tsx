import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SetupNotice } from '../components/SetupNotice.tsx';
import { contractsReady, shortAddress } from '../config.ts';
import { getCollection, getQuest, type ItemView } from '../stellar/registry.ts';
import { useSession } from '../stellar/session.tsx';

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
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">My collection</h1>
        {address && <span className="font-mono text-xs text-slate-400">{shortAddress(address)}</span>}
      </div>

      {!address && (
        <div className="card text-sm text-slate-300">
          Use Play now or Connect wallet at the top of the page to see your items. Win a boss fight or a
          puzzle level to earn an item, or buy one on the market.
        </div>
      )}

      {address && loading && <div className="card">Loading your items...</div>}

      {address && error && (
        <div className="card space-y-2">
          <p className="text-rose-200">{error}</p>
          <button type="button" className="btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}

      {address && !loading && !error && items && items.length === 0 && (
        <div className="card space-y-3 text-sm text-slate-300">
          <p>You have no items yet.</p>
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
          <p className="text-sm text-slate-400">
            {items.length} {items.length === 1 ? 'item' : 'items'} owned on chain.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {items.map((item) => {
              const earned = item.originalEarner === address;
              return (
                <div key={item.id} className="card space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-lg font-semibold">Item #{item.id}</h2>
                    <span
                      className={`rounded-lg px-2 py-1 text-xs font-semibold ${
                        earned
                          ? 'bg-emerald-500/15 text-emerald-200'
                          : 'bg-indigo-500/15 text-indigo-200'
                      }`}
                    >
                      {earned ? 'Earned by you' : 'Bought or received'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300">
                    {titles[item.questId] ?? `Quest #${item.questId}`} (#{item.questId})
                  </p>
                  <p className="text-xs text-slate-400">
                    Minted by {shortAddress(item.originalEarner)}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link to={`/item/${item.id}`} className="btn-secondary text-sm">
                      Open item
                    </Link>
                    <Link to={`/market?item=${item.id}`} className="btn-secondary text-sm">
                      Open in market
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
