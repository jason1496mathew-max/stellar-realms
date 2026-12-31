import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
  type Transaction,
} from '@stellar/stellar-sdk';
import { REGISTRY_ID, RPC_URL, TESTNET_PASSPHRASE } from '../config.ts';

/**
 * Registry contract client.
 *
 * The contract is the authority: the site only shows a result after the
 * network confirms it. A simulation that fails means no item is minted.
 */

export type ClaimStatus = 'preparing' | 'signing' | 'submitting' | 'confirmed';

export interface ClaimResult {
  itemId: number;
  hash: string;
}

export interface ItemView {
  id: number;
  questId: number;
  rules: string;
  originalEarner: string;
  timestamp: number;
  moves: number[];
  owner: string;
  history: string[];
}

export interface QuestView {
  id: number;
  creator: string;
  rules: string;
  title: string;
  verified: boolean;
}

export interface ListingView {
  seller: string;
  /** Price in stroops (1 XLM = 10,000,000 stroops). */
  price: bigint;
}

export interface MarketItemView {
  item: ItemView;
  listing: ListingView;
}

export interface TxResult {
  hash: string;
  value: unknown;
}

const READ_SOURCE = 'GBDYCFCNCE4M5PPXHCQI5KQR5WOTTFAOPHY2NQJJKYAI6OL7KKVW76IQ';

export const server = new rpc.Server(RPC_URL);

function registryContract(): Contract {
  if (!REGISTRY_ID) throw new Error('No registry contract ID is configured.');
  return new Contract(REGISTRY_ID);
}

const ERROR_TEXT: Record<number, string> = {
  1: 'That quest does not exist.',
  2: 'That item does not exist.',
  3: 'Rejected: the moves do not win the game, so no item is minted.',
  4: 'Only the owner can do that.',
  5: 'That item is not for sale.',
  6: 'The price changed. Reload the market and try again.',
  7: 'The price must be more than zero.',
};

/** Turns a contract error number or a raw host error into one plain sentence. */
export function plainError(message: string): string {
  const match = message.match(/Error\(Contract, #(\d+)\)/);
  if (match) {
    const code = Number(match[1]);
    return ERROR_TEXT[code] ?? `The contract rejected the call (error ${code}).`;
  }
  if (/insufficient/i.test(message)) return 'This account does not have enough XLM for the fee.';
  return message.length > 200 ? `${message.slice(0, 200)}...` : message;
}

export class ClaimRejected extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClaimRejected';
  }
}

function u32(value: number): xdr.ScVal {
  return nativeToScVal(value, { type: 'u32' });
}

function u32Vec(values: number[]): xdr.ScVal {
  return xdr.ScVal.scvVec(values.map(u32));
}

function i128(value: bigint): xdr.ScVal {
  return nativeToScVal(value, { type: 'i128' });
}

const STROOPS_PER_XLM = 10_000_000n;

/** Converts a typed XLM amount to stroops. Throws a plain message on bad input. */
export function xlmToStroops(input: string): bigint {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,7})?$/.test(trimmed)) {
    throw new Error('Enter an amount in XLM with up to 7 decimals.');
  }
  const [whole, frac = ''] = trimmed.split('.');
  const stroops = BigInt(whole) * STROOPS_PER_XLM + BigInt((frac + '0000000').slice(0, 7));
  if (stroops <= 0n) throw new Error('The amount must be more than zero.');
  return stroops;
}

/** Converts stroops to a short XLM string. */
export function stroopsToXlm(stroops: bigint): string {
  const whole = stroops / STROOPS_PER_XLM;
  const frac = (stroops % STROOPS_PER_XLM).toString().padStart(7, '0').replace(/0+$/, '');
  return frac === '' ? whole.toString() : `${whole}.${frac}`;
}

/** Runs a read-only contract call and returns the decoded result. */
async function readCall(method: string, args: xdr.ScVal[]): Promise<unknown> {
  const contract = registryContract();
  const tx = new TransactionBuilder(new Account(READ_SOURCE, '0'), {
    fee: BASE_FEE,
    networkPassphrase: TESTNET_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(plainError(sim.error));
  }
  if (!sim.result) throw new Error('The contract returned no value.');
  return scValToNative(sim.result.retval);
}

export async function getItemCount(): Promise<number> {
  return Number(await readCall('get_item_count', []));
}

export async function getItem(itemId: number): Promise<ItemView> {
  const raw = (await readCall('get_item', [u32(itemId)])) as Record<string, unknown>;
  return {
    id: Number(raw.id),
    questId: Number(raw.quest_id),
    rules: String(raw.rules),
    originalEarner: String(raw.original_earner),
    timestamp: Number(raw.timestamp),
    moves: (raw.moves as number[]).map(Number),
    owner: String(raw.owner),
    history: (raw.history as string[]).map(String),
  };
}

/** Items owned by `address`, newest first. Works for earned and bought items. */
export function ownedItems<T extends { id: number; owner: string }>(items: T[], address: string): T[] {
  return items.filter((item) => item.owner === address).sort((a, b) => b.id - a.id);
}

/** Reads every item that `address` owns. */
export async function getCollection(address: string): Promise<ItemView[]> {
  const count = await getItemCount();
  const all: ItemView[] = [];
  for (let start = 1; start <= count; start += 10) {
    const ids: number[] = [];
    for (let id = start; id <= count && id < start + 10; id++) ids.push(id);
    all.push(...(await Promise.all(ids.map((id) => getItem(id)))));
  }
  return ownedItems(all, address);
}

export async function getQuest(questId: number): Promise<QuestView> {
  const raw = (await readCall('get_quest', [u32(questId)])) as Record<string, unknown>;
  return {
    id: Number(raw.id),
    creator: String(raw.creator),
    rules: String(raw.rules),
    title: String(raw.title),
    verified: Boolean(raw.verified),
  };
}

/** Returns the listing for an item, or null when the item is not for sale. */
export async function getListing(itemId: number): Promise<ListingView | null> {
  try {
    const raw = (await readCall('get_listing', [u32(itemId)])) as Record<string, unknown>;
    return { seller: String(raw.seller), price: BigInt(String(raw.price)) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (/not for sale/i.test(message)) return null;
    throw e;
  }
}

/**
 * Keeps the items that have a valid listing: the seller must still own the
 * item (a transfer cancels the listing on the contract). Newest first.
 */
export function listedItems<T extends { id: number; owner: string }>(
  items: T[],
  listings: Record<number, ListingView | null>,
): Array<{ item: T; listing: ListingView }> {
  return items
    .flatMap((item) => {
      const listing = listings[item.id];
      if (!listing || listing.seller !== item.owner) return [];
      return [{ item, listing }];
    })
    .sort((a, b) => b.item.id - a.item.id);
}

/** Reads every item and returns the ones that are for sale. */
export async function getListings(): Promise<MarketItemView[]> {
  const count = await getItemCount();
  const found: MarketItemView[] = [];
  for (let start = 1; start <= count; start += 10) {
    const ids: number[] = [];
    for (let id = start; id <= count && id < start + 10; id++) ids.push(id);
    const rows = await Promise.all(
      ids.map(async (id) => {
        const [item, listing] = await Promise.all([getItem(id), getListing(id)]);
        return { item, listing };
      }),
    );
    const listings: Record<number, ListingView | null> = {};
    const items: ItemView[] = [];
    for (const row of rows) {
      listings[row.item.id] = row.listing;
      items.push(row.item);
    }
    found.push(...listedItems(items, listings));
  }
  return found.sort((a, b) => b.item.id - a.item.id);
}

/** Waits until the network reports the transaction as final. */
async function waitForTransaction(hash: string): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const res = await server.getTransaction(hash);
    if (res.status === 'SUCCESS') return;
    if (res.status === 'FAILED') throw new Error('The transaction failed on the network.');
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error('The transaction is taking long. Check the explorer link in a minute.');
}

/**
 * Reads the result code from a failed sendTransaction response. Returns an
 * empty string when the network gave no decoded error.
 */
export function submissionErrorDetail(errorResult?: xdr.TransactionResult): string {
  if (!errorResult) return '';
  try {
    const code = errorResult.result.type;
    return code ? ` (result code: ${code})` : '';
  } catch {
    return '';
  }
}

/**
 * Simulates a claim without signing, so a move list can be checked against the
 * real contract with no risk of a mint.
 */
export async function simulateClaim(
  address: string,
  questId: number,
  moves: number[],
): Promise<number> {
  const contract = registryContract();
  const account = await server.getAccount(address);
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: TESTNET_PASSPHRASE,
  })
    .addOperation(
      contract.call('claim', new Address(address).toScVal(), u32(questId), u32Vec(moves)),
    )
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new ClaimRejected(plainError(sim.error));
  if (!sim.result) throw new ClaimRejected('The simulation returned no item.');
  return Number(scValToNative(sim.result.retval));
}

/**
 * Builds, simulates, signs, submits and waits for one registry call.
 *
 * Simulation runs the real contract. If it fails, nothing is sent and the
 * caller shows the plain rejection message.
 */
async function submitCall(
  address: string,
  method: string,
  args: xdr.ScVal[],
  sign: (xdr: string) => Promise<string>,
  onStatus: (status: ClaimStatus) => void,
): Promise<TxResult> {
  if (!REGISTRY_ID) throw new Error('No registry contract ID is configured.');
  onStatus('preparing');

  const contract = registryContract();
  const account = await server.getAccount(address);
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: TESTNET_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(300)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new ClaimRejected(plainError(sim.error));
  }
  const value = sim.result ? scValToNative(sim.result.retval) : null;

  const prepared = rpc.assembleTransaction(tx, sim).build();

  onStatus('signing');
  const signedXdr = await sign(prepared.toXDR());
  const signed = TransactionBuilder.fromXDR(signedXdr, TESTNET_PASSPHRASE) as Transaction;

  onStatus('submitting');
  const sent = await server.sendTransaction(signed);
  if (sent.status === 'ERROR') {
    throw new Error(
      `The network rejected the transaction${submissionErrorDetail(sent.errorResult)}. Try again.`,
    );
  }
  await waitForTransaction(sent.hash);

  onStatus('confirmed');
  return { hash: sent.hash, value };
}

/**
 * Builds, simulates, signs, submits and waits for a claim.
 *
 * Simulation runs the real rules contract. If the moves lose, the simulation
 * fails and nothing is sent; the caller shows "Rejected".
 */
export async function claimItem(
  address: string,
  questId: number,
  moves: number[],
  sign: (xdr: string) => Promise<string>,
  onStatus: (status: ClaimStatus) => void,
): Promise<ClaimResult> {
  const res = await submitCall(
    address,
    'claim',
    [new Address(address).toScVal(), u32(questId), u32Vec(moves)],
    sign,
    onStatus,
  );
  if (res.value === null || res.value === undefined) {
    throw new Error('The contract returned no item number.');
  }
  return { itemId: Number(res.value), hash: res.hash };
}

/** Lists an item for sale. Price is in stroops. */
export async function listItem(
  address: string,
  itemId: number,
  priceStroops: bigint,
  sign: (xdr: string) => Promise<string>,
  onStatus: (status: ClaimStatus) => void,
): Promise<string> {
  const res = await submitCall(
    address,
    'list',
    [new Address(address).toScVal(), u32(itemId), i128(priceStroops)],
    sign,
    onStatus,
  );
  return res.hash;
}

/** Cancels the listing of an item owned by `address`. */
export async function cancelListing(
  address: string,
  itemId: number,
  sign: (xdr: string) => Promise<string>,
  onStatus: (status: ClaimStatus) => void,
): Promise<string> {
  const res = await submitCall(
    address,
    'cancel',
    [new Address(address).toScVal(), u32(itemId)],
    sign,
    onStatus,
  );
  return res.hash;
}

/** Buys a listed item. The contract checks the price and pays the seller. */
export async function buyItem(
  address: string,
  itemId: number,
  expectedPriceStroops: bigint,
  sign: (xdr: string) => Promise<string>,
  onStatus: (status: ClaimStatus) => void,
): Promise<string> {
  const res = await submitCall(
    address,
    'buy',
    [new Address(address).toScVal(), u32(itemId), i128(expectedPriceStroops)],
    sign,
    onStatus,
  );
  return res.hash;
}

/** Transfers an item owned by `address` to `to`. Cancels any listing. */
export async function transferItem(
  address: string,
  to: string,
  itemId: number,
  sign: (xdr: string) => Promise<string>,
  onStatus: (status: ClaimStatus) => void,
): Promise<string> {
  const res = await submitCall(
    address,
    'transfer',
    [new Address(address).toScVal(), new Address(to).toScVal(), u32(itemId)],
    sign,
    onStatus,
  );
  return res.hash;
}
