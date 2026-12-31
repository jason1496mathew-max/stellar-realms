import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StrKey } from '@stellar/stellar-sdk';
import { artifactName, artifactSerial } from '../artifacts.ts';
import { SetupNotice } from '../components/SetupNotice.tsx';
import { PageHeader } from '../components/ui/PageHeader.tsx';
import { Panel } from '../components/ui/Panel.tsx';
import { contractsReady, explorerTxUrl, shortAddress } from '../config.ts';
import {
  buyItem,
  cancelListing,
  getItem,
  getListing,
  getListings,
  getQuest,
  listItem,
  stroopsToXlm,
  transferItem,
  xlmToStroops,
  type ClaimStatus,
  type ItemView,
  type ListingView,
  type MarketItemView,
  type QuestView,
} from '../stellar/registry.ts';
import { useSession } from '../stellar/session.tsx';

const STATUS_TEXT: Record<ClaimStatus, string> = {
  preparing: 'Preparing. Simulating on the contract...',
  signing: 'Waiting for your signature...',
  submitting: 'Submitting to testnet...',
  confirmed: 'Confirmed on testnet.',
};

interface Notice {
  kind: 'ok' | 'error';
  text: string;
  hash?: string;
}

export function MarketPage() {
  const { address, sign, refreshBalance } = useSession();
  const [params, setParams] = useSearchParams();
  const initialId = Number(params.get('item') ?? '');
  const [itemInput, setItemInput] = useState(
    Number.isInteger(initialId) && initialId > 0 ? String(initialId) : '',
  );
  const [itemId, setItemId] = useState<number | null>(
    Number.isInteger(initialId) && initialId > 0 ? initialId : null,
  );
  const [item, setItem] = useState<ItemView | null>(null);
  const [quest, setQuest] = useState<QuestView | null>(null);
  const [listing, setListing] = useState<ListingView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [priceInput, setPriceInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [status, setStatus] = useState<ClaimStatus | null>(null);
  const busy = status !== null && status !== 'confirmed';

  const [marketItems, setMarketItems] = useState<MarketItemView[] | null>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);

  const loadMarket = useCallback(async () => {
    setMarketLoading(true);
    setMarketError(null);
    try {
      setMarketItems(await getListings());
    } catch (e) {
      setMarketError(e instanceof Error ? e.message : 'Could not load the items for sale.');
    } finally {
      setMarketLoading(false);
    }
  }, []);

  const load = useCallback(async (id: number) => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const loadedItem = await getItem(id);
      const loadedQuest = await getQuest(loadedItem.questId);
      const loadedListing = await getListing(id);
      setItem(loadedItem);
      setQuest(loadedQuest);
      setListing(loadedListing);
      setPriceInput(loadedListing ? stroopsToXlm(loadedListing.price) : '');
    } catch (e) {
      setItem(null);
      setQuest(null);
      setListing(null);
      setError(e instanceof Error ? e.message : 'Could not load the item.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (itemId !== null && contractsReady()) void load(itemId);
  }, [itemId, load]);

  useEffect(() => {
    if (contractsReady()) void loadMarket();
  }, [loadMarket]);

  function handleLoad(event: FormEvent): void {
    event.preventDefault();
    const id = Number(itemInput);
    if (!Number.isInteger(id) || id < 1) {
      setError('Enter an item number, for example 1.');
      return;
    }
    setItemId(id);
    setParams({ item: String(id) }, { replace: true });
  }

  async function run(action: (onStatus: (s: ClaimStatus) => void) => Promise<string>, done: string): Promise<void> {
    if (!address || itemId === null) return;
    setNotice(null);
    setStatus('preparing');
    try {
      const hash = await action(setStatus);
      setNotice({ kind: 'ok', text: done, hash });
      await load(itemId);
      await loadMarket();
      void refreshBalance();
    } catch (e) {
      setNotice({ kind: 'error', text: e instanceof Error ? e.message : 'The transaction failed.' });
    } finally {
      setStatus(null);
    }
  }

  async function handleMarketBuy(entry: MarketItemView): Promise<void> {
    if (!address) return;
    setNotice(null);
    setStatus('preparing');
    try {
      const hash = await buyItem(address, entry.item.id, entry.listing.price, sign, setStatus);
      setNotice({
        kind: 'ok',
        text: `You bought ${artifactName(entry.item)} ${artifactSerial(entry.item.id)} for ${stroopsToXlm(entry.listing.price)} XLM.`,
        hash,
      });
      await loadMarket();
      if (itemId === entry.item.id) await load(itemId);
      void refreshBalance();
    } catch (e) {
      setNotice({ kind: 'error', text: e instanceof Error ? e.message : 'The transaction failed.' });
    } finally {
      setStatus(null);
    }
  }

  function handleList(event: FormEvent): void {
    event.preventDefault();
    if (!address || itemId === null || !item) return;
    let priceStroops: bigint;
    try {
      priceStroops = xlmToStroops(priceInput);
    } catch (e) {
      setNotice({ kind: 'error', text: e instanceof Error ? e.message : 'Enter a valid price.' });
      return;
    }
    void run(
      (onStatus) => listItem(address, itemId, priceStroops, sign, onStatus),
      `${artifactName(item)} ${artifactSerial(itemId)} is now listed.`,
    );
  }

  function handleCancel(): void {
    if (!address || itemId === null || !item) return;
    void run(
      (onStatus) => cancelListing(address, itemId, sign, onStatus),
      `The listing for ${artifactName(item)} ${artifactSerial(itemId)} is cancelled.`,
    );
  }

  function handleBuy(): void {
    if (!address || itemId === null || !item || !listing) return;
    void run(
      (onStatus) => buyItem(address, itemId, listing.price, sign, onStatus),
      `You bought ${artifactName(item)} ${artifactSerial(itemId)} for ${stroopsToXlm(listing.price)} XLM.`,
    );
  }

  function handleTransfer(event: FormEvent): void {
    event.preventDefault();
    if (!address || itemId === null || !item) return;
    const to = toInput.trim();
    if (!StrKey.isValidEd25519PublicKey(to)) {
      setNotice({ kind: 'error', text: 'Enter a valid Stellar address (starts with G).' });
      return;
    }
    if (to === address) {
      setNotice({ kind: 'error', text: 'That is already the owner.' });
      return;
    }
    void run(
      (onStatus) => transferItem(address, to, itemId, sign, onStatus),
      `${artifactName(item)} ${artifactSerial(itemId)} is now owned by ${shortAddress(to)}.`,
    );
  }

  if (!contractsReady()) {
    return (
      <div className="space-y-4">
        <SetupNotice />
        <div className="card">The market needs the deployed contracts.</div>
      </div>
    );
  }

  const isOwner = item !== null && address !== null && item.owner === address;

  return (
    <div className="relative isolate space-y-5">
      <div
        aria-hidden
        className="rpg-backdrop"
        style={{ backgroundImage: "url('/art/terminal.jpg')" }}
      />

      <PageHeader code="04 — Marketplace // Testnet XLM" title="Market">
        <span className="border-2 border-ink bg-paper px-3 py-1.5 text-xs font-bold uppercase tracking-wide shadow-[3px_3px_0_#151513]">
          Prices are in testnet XLM
        </span>
      </PageHeader>

      <Panel
        heading="Items for sale"
        action={
          <button
            type="button"
            className="btn-secondary min-h-9 px-3 py-1.5 text-xs disabled:opacity-50"
            disabled={marketLoading || busy}
            onClick={() => void loadMarket()}
          >
            {marketLoading ? 'Loading...' : 'Refresh'}
          </button>
        }
        bodyClassName="space-y-3 p-4"
      >
        {marketError && <p className="text-sm font-bold">{marketError}</p>}

        {marketItems === null && !marketError && (
          <p className="text-sm">Loading the items for sale...</p>
        )}

        {marketItems !== null && marketItems.length === 0 && !marketLoading && (
          <p className="text-sm text-ink/70">
            No items are for sale now. Load your item below and list it, or come back later.
          </p>
        )}

        {marketItems !== null && marketItems.length > 0 && (
          <ul className="space-y-2">
            {marketItems.map((entry) => {
              const mine = address !== null && entry.item.owner === address;
              return (
                <li
                  key={entry.item.id}
                  className="flex flex-col gap-2 border-2 border-ink p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <Link
                      to={`/item/${entry.item.id}`}
                      className="font-pixel text-xl leading-none font-bold uppercase underline underline-offset-4 hover:no-underline"
                    >
                      {artifactName(entry.item)}
                    </Link>
                    <p className="font-mono text-xs text-ink/70">
                      {artifactSerial(entry.item.id)}
                    </p>
                    <p className="text-sm">
                      {stroopsToXlm(entry.listing.price)} XLM · seller{' '}
                      {shortAddress(entry.listing.seller)}
                      {mine && (
                        <span className="ml-2 border border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase">
                          that is you
                        </span>
                      )}
                    </p>
                  </div>
                  {mine ? (
                    <span className="text-sm text-ink/70">This is your listing.</span>
                  ) : address ? (
                    <button
                      type="button"
                      className="btn-primary sm:w-auto"
                      disabled={busy}
                      onClick={() => void handleMarketBuy(entry)}
                    >
                      {busy ? 'Working...' : `Buy for ${stroopsToXlm(entry.listing.price)} XLM`}
                    </button>
                  ) : (
                    <span className="text-sm text-ink/70">Connect a wallet to buy.</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {status && (
        <p className="text-sm font-bold uppercase tracking-wide" role="status">
          {STATUS_TEXT[status]}
        </p>
      )}

      {notice && (
        <div
          className={`space-y-2 border-2 border-ink p-4 shadow-[4px_4px_0_#151513] ${
            notice.kind === 'ok' ? 'bg-ink text-paper' : 'bg-paper text-ink'
          }`}
        >
          <p className="text-sm">{notice.text}</p>
          {notice.hash && (
            <a
              className="inline-block text-sm font-bold underline underline-offset-2 hover:no-underline"
              href={explorerTxUrl(notice.hash)}
              target="_blank"
              rel="noreferrer"
            >
              See the transaction →
            </a>
          )}
        </div>
      )}

      <form className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-end" onSubmit={handleLoad}>
        <label className="flex-1">
          <span className="label">Item number</span>
          <input
            className="field mt-1"
            inputMode="numeric"
            placeholder="For example 1"
            value={itemInput}
            onChange={(e) => setItemInput(e.target.value)}
          />
        </label>
        <button type="submit" className="btn-primary" disabled={busy}>
          Load the item
        </button>
      </form>

      {loading && <div className="card text-sm font-bold uppercase">Loading the item...</div>}

      {error && (
        <div className="card space-y-2">
          <p className="text-sm font-bold">{error}</p>
          <p className="text-sm text-ink/70">
            Find item numbers on the pages you get after a claim, or open the link the owner shared.
          </p>
        </div>
      )}

      {item && quest && !loading && !error && (
        <>
          <Panel
            heading={artifactName(item)}
            action={
              <Link
                to={`/item/${item.id}`}
                className="text-sm font-bold underline underline-offset-2 hover:no-underline"
              >
                Open the item page →
              </Link>
            }
            bodyClassName="space-y-3 p-4"
          >
            <p className="font-mono text-xs text-ink/70">{artifactSerial(item.id)}</p>
            <p className="text-sm">
              {quest.title} · minted by {shortAddress(item.originalEarner)}
            </p>
            <p className="text-sm">
              Owner: <span className="font-mono font-bold">{shortAddress(item.owner)}</span>
              {isOwner && (
                <span className="ml-2 border border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase">
                  that is you
                </span>
              )}
            </p>
            {listing ? (
              <div className="border-2 border-ink bg-ink p-3 text-paper">
                <span className="label">For sale</span>
                <span className="mt-1 block font-pixel text-2xl leading-none font-bold">
                  {stroopsToXlm(listing.price)} XLM
                </span>
                <span className="text-sm text-haze">Seller: {shortAddress(listing.seller)}</span>
              </div>
            ) : (
              <p className="text-sm text-ink/70">Not currently listed for sale.</p>
            )}
          </Panel>

          {!address && (
            <div className="card text-sm">
              Use Play now or Connect wallet at the top of the page to list, buy, cancel or transfer.
            </div>
          )}

          {address && (
            <div className="grid gap-5 lg:grid-cols-2">
              {isOwner && !listing && (
                <form className="panel space-y-3 p-4" onSubmit={handleList}>
                  <h3 className="font-pixel text-2xl leading-none font-bold uppercase">List for sale</h3>
                  <label className="block">
                    <span className="label">Price in XLM</span>
                    <input
                      className="field mt-1"
                      inputMode="decimal"
                      placeholder="For example 10"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      disabled={busy}
                    />
                  </label>
                  <button type="submit" className="btn-primary w-full" disabled={busy}>
                    {busy ? 'Working...' : 'List item'}
                  </button>
                </form>
              )}

              {isOwner && listing && (
                <div className="panel space-y-3 p-4">
                  <h3 className="font-pixel text-2xl leading-none font-bold uppercase">Your listing</h3>
                  <p className="text-sm">
                    Listed for {stroopsToXlm(listing.price)} XLM. A buyer pays you in the same
                    transaction that changes the owner.
                  </p>
                  <button
                    type="button"
                    className="btn-danger w-full"
                    disabled={busy}
                    onClick={handleCancel}
                  >
                    {busy ? 'Working...' : 'Cancel listing'}
                  </button>
                </div>
              )}

              {!isOwner && listing && (
                <div className="panel space-y-3 p-4">
                  <h3 className="font-pixel text-2xl leading-none font-bold uppercase">Buy this item</h3>
                  <p className="text-sm">
                    You pay {stroopsToXlm(listing.price)} XLM. The contract checks the price before it
                    pays the seller and moves the item to you.
                  </p>
                  <button
                    type="button"
                    className="btn-primary w-full"
                    disabled={busy}
                    onClick={handleBuy}
                  >
                    {busy ? 'Working...' : `Buy for ${stroopsToXlm(listing.price)} XLM`}
                  </button>
                </div>
              )}

              {isOwner && (
                <form className="panel space-y-3 p-4" onSubmit={handleTransfer}>
                  <h3 className="font-pixel text-2xl leading-none font-bold uppercase">
                    Transfer to another account
                  </h3>
                  <p className="text-sm">
                    Give the item away. Any listing is cancelled. The history keeps the last 10
                    owners.
                  </p>
                  <label className="block">
                    <span className="label">Recipient address</span>
                    <input
                      className="field mt-1 font-mono text-sm"
                      placeholder="G..."
                      value={toInput}
                      onChange={(e) => setToInput(e.target.value)}
                      disabled={busy}
                    />
                  </label>
                  <button type="submit" className="btn-secondary w-full" disabled={busy}>
                    {busy ? 'Working...' : 'Transfer item'}
                  </button>
                </form>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
