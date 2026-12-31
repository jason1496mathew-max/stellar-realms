import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  artifactSerial,
  groupInventory,
  type ArtifactGroup,
  type ArtifactKind,
} from '../artifacts.ts';
import { SetupNotice } from '../components/SetupNotice.tsx';
import { SpaceArt, type SpaceArtType } from '../components/art/SpaceArt.tsx';
import { PageHeader } from '../components/ui/PageHeader.tsx';
import { contractsReady, shortAddress } from '../config.ts';
import {
  getCollection,
  getListing,
  getQuest,
  type ItemView,
  type ListingView,
} from '../stellar/registry.ts';
import { useSession } from '../stellar/session.tsx';

function artForKind(kind: ArtifactKind): SpaceArtType {
  if (kind === 'boss') return 'boss';
  if (kind === 'puzzle') return 'rune';
  return 'shard';
}

interface ArtifactGroupCardProps {
  group: ArtifactGroup<ItemView>;
  address: string;
  title: string;
}

/** One artifact type card. Each card keeps its own collapsed/expanded state. */
function ArtifactGroupCard({ group, address, title }: ArtifactGroupCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const detailsId = `collection-group-${group.key}`;

  return (
    <article className="panel flex flex-col">
      <button
        type="button"
        onClick={() => setIsExpanded((open) => !open)}
        aria-expanded={isExpanded}
        aria-controls={detailsId}
        className="flex w-full flex-col text-left"
      >
        <div className="grid h-36 place-items-center border-b-2 border-ink bg-ink text-paper">
          <SpaceArt type={artForKind(group.kind)} className="h-28 w-32" />
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <div>
            <h2 className="font-pixel text-3xl leading-none font-bold">{group.name}</h2>
            <p className="mt-2 text-sm font-bold uppercase tracking-wide">
              Quantity owned: {group.quantity}
            </p>
          </div>
          <p className="text-xs text-ink/70">{title}</p>
          <p className="mt-1 text-xs font-bold uppercase tracking-wide">
            {isExpanded ? 'Hide items' : 'Show items'}
          </p>
        </div>
      </button>

      {isExpanded && (
        <div id={detailsId} className="flex flex-col gap-3 border-t-2 border-ink p-4">
          {group.items.length > 0 && (
            <ul className="space-y-3">
              {group.items.map((item) => {
                const earned = item.originalEarner === address;
                return (
                  <li key={item.id} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-sm">{artifactSerial(item.id)}</span>
                      <span
                        className={`border border-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          earned ? 'bg-ink text-paper' : ''
                        }`}
                      >
                        {earned ? 'Earned by you' : 'Bought or received'}
                      </span>
                    </div>
                    <p className="text-xs text-ink/70">
                      Minted by {shortAddress(item.originalEarner)}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Link
                        to={`/item/${item.id}`}
                        className="btn-primary min-h-9 px-3 py-1.5 text-xs"
                      >
                        Open artifact
                      </Link>
                      <Link
                        to={`/market?item=${item.id}`}
                        className="btn-secondary min-h-9 px-3 py-1.5 text-xs"
                      >
                        Open in market
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {group.listed.length > 0 && (
            <div className="space-y-2 border-t-2 border-dashed border-ink pt-3">
              <p className="label">Listed for sale — not counted above</p>
              <ul className="space-y-1">
                {group.listed.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                    <Link
                      to={`/item/${item.id}`}
                      className="font-mono underline decoration-1 underline-offset-2 hover:bg-ink hover:text-paper hover:no-underline"
                    >
                      {artifactSerial(item.id)}
                    </Link>
                    <Link
                      to={`/market?item=${item.id}`}
                      className="text-xs font-bold underline underline-offset-2 hover:no-underline"
                    >
                      Manage listing
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/** Items owned by the current account: earned from wins and bought on the market. */
export function CollectionPage() {
  const { address } = useSession();
  const [items, setItems] = useState<ItemView[] | null>(null);
  const [titles, setTitles] = useState<Record<number, string>>({});
  const [listings, setListings] = useState<Record<number, ListingView | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!address || !contractsReady()) {
      setItems(null);
      setTitles({});
      setListings({});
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
        const loadedTitles: Record<number, string> = {};
        const loadedListings: Record<number, ListingView | null> = {};
        await Promise.all([
          ...questIds.map(async (questId) => {
            try {
              loadedTitles[questId] = (await getQuest(questId)).title;
            } catch {
              loadedTitles[questId] = `Quest #${questId}`;
            }
          }),
          ...owned.map(async (item) => {
            loadedListings[item.id] = await getListing(item.id);
          }),
        ]);
        if (cancelled) return;
        setTitles(loadedTitles);
        setListings(loadedListings);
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

  const groups = address && items ? groupInventory(items, address, listings) : [];
  const totalOwned = groups.reduce((sum, group) => sum + group.quantity, 0);
  const totalListed = groups.reduce((sum, group) => sum + group.listed.length, 0);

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
            <Link to="/explore" className="btn-primary">
              Explore the galaxy
            </Link>
          </div>
        </div>
      )}

      {address && !loading && !error && items && items.length > 0 && (
        <>
          <p className="text-sm font-bold uppercase tracking-wide">
            {totalOwned} {totalOwned === 1 ? 'artifact' : 'artifacts'} owned
            {totalListed > 0 ? ` · ${totalListed} listed for sale` : ''}.
          </p>
          <div className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {groups.map((group) => (
              <ArtifactGroupCard
                key={group.key}
                group={group}
                address={address}
                title={`${titles[group.questId] ?? `Quest #${group.questId}`} (#${group.questId})`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
