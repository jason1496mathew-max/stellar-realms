import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StrKey } from '@stellar/stellar-sdk';
import { SetupNotice } from '../components/SetupNotice.tsx';
import { contractsReady, explorerTxUrl, shortAddress } from '../config.ts';
import {
  buyItem,
  cancelListing,
  getItem,
  getListing,
  getQuest,
  listItem,
  stroopsToXlm,
  transferItem,
  xlmToStroops,
  type ClaimStatus,
  type ItemView,
  type ListingView,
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
      void refreshBalance();
    } catch (e) {
      setNotice({ kind: 'error', text: e instanceof Error ? e.message : 'The transaction failed.' });
    } finally {
      setStatus(null);
    }
  }

  function handleList(event: FormEvent): void {
    event.preventDefault();
    if (!address || itemId === null) return;
    let priceStroops: bigint;
    try {
      priceStroops = xlmToStroops(priceInput);
    } catch (e) {
      setNotice({ kind: 'error', text: e instanceof Error ? e.message : 'Enter a valid price.' });
      return;
    }
    void run(
      (onStatus) => listItem(address, itemId, priceStroops, sign, onStatus),
      `Item #${itemId} is now listed.`,
    );
  }

  function handleCancel(): void {
    if (!address || itemId === null) return;
    void run(
      (onStatus) => cancelListing(address, itemId, sign, onStatus),
      `Listing for item #${itemId} is cancelled.`,
    );
  }

  function handleBuy(): void {
    if (!address || itemId === null || !listing) return;
    void run(
      (onStatus) => buyItem(address, itemId, listing.price, sign, onStatus),
      `You bought item #${itemId} for ${stroopsToXlm(listing.price)} XLM.`,
    );
  }

  function handleTransfer(event: FormEvent): void {
    event.preventDefault();
    if (!address || itemId === null) return;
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
      `Item #${itemId} is now owned by ${shortAddress(to)}.`,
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
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">Market</h1>
        <span className="text-sm text-slate-400">Prices are in testnet XLM</span>
      </div>

      <form className="card flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={handleLoad}>
        <label className="flex-1">
          <span className="label">Item number</span>
          <input
            className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-base text-slate-100"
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

      {loading && <div className="card">Loading the item...</div>}

      {error && (
        <div className="card space-y-2">
          <p className="text-rose-200">{error}</p>
          <p className="text-sm text-slate-400">
            Find item numbers on the pages you get after a claim, or open the link the owner shared.
          </p>
        </div>
      )}

      {item && quest && !loading && !error && (
        <>
          <div className="card space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-xl font-semibold">Item #{item.id}</h2>
              <Link to={`/item/${item.id}`} className="text-sm text-indigo-300 hover:underline">
                Open the item page →
              </Link>
            </div>
            <p className="text-sm text-slate-300">
              {quest.title} · minted by {shortAddress(item.originalEarner)}
            </p>
            <p className="text-sm text-slate-300">
              Owner: <span className="font-mono text-slate-100">{shortAddress(item.owner)}</span>
              {isOwner && <span className="ml-2 text-xs text-emerald-300">that is you</span>}
            </p>
            {listing ? (
              <p className="rounded-xl border border-indigo-800 bg-indigo-950/30 p-3 text-sm">
                <span className="label">For sale</span>
                <span className="mt-1 block text-lg font-semibold">
                  {stroopsToXlm(listing.price)} XLM
                </span>
                <span className="text-slate-300">Seller: {shortAddress(listing.seller)}</span>
              </p>
            ) : (
              <p className="text-sm text-slate-400">This item is not for sale.</p>
            )}
          </div>

          {!address && (
            <div className="card text-sm text-slate-300">
              Use Play now or Connect wallet at the top of the page to list, buy, cancel or transfer.
            </div>
          )}

          {address && (
            <div className="space-y-4">
              {isOwner && !listing && (
                <form className="card space-y-3" onSubmit={handleList}>
                  <h3 className="text-lg font-semibold">List for sale</h3>
                  <label className="block">
                    <span className="label">Price in XLM</span>
                    <input
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-base text-slate-100"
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
                <div className="card space-y-3">
                  <h3 className="text-lg font-semibold">Your listing</h3>
                  <p className="text-sm text-slate-300">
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
                <div className="card space-y-3">
                  <h3 className="text-lg font-semibold">Buy this item</h3>
                  <p className="text-sm text-slate-300">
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
                <form className="card space-y-3" onSubmit={handleTransfer}>
                  <h3 className="text-lg font-semibold">Transfer to another account</h3>
                  <p className="text-sm text-slate-300">
                    Give the item away. Any listing is cancelled. The history keeps the last 10
                    owners.
                  </p>
                  <label className="block">
                    <span className="label">Recipient address</span>
                    <input
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100"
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

          {status && (
            <p className="text-sm text-slate-300" role="status">
              {STATUS_TEXT[status]}
            </p>
          )}

          {notice && (
            <div
              className={`card space-y-2 ${
                notice.kind === 'ok'
                  ? 'border-emerald-800 bg-emerald-950/30 text-emerald-200'
                  : 'border-rose-800 bg-rose-950/40 text-rose-200'
              }`}
            >
              <p className="text-sm">{notice.text}</p>
              {notice.hash && (
                <a
                  className="text-sm text-indigo-300 hover:underline"
                  href={explorerTxUrl(notice.hash)}
                  target="_blank"
                  rel="noreferrer"
                >
                  See the transaction →
                </a>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
