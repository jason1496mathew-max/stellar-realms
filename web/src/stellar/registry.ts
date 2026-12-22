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
  4: 'This wallet already claimed an item for this quest.',
  5: 'Only the owner can do that.',
  6: 'That item is not for sale.',
  7: 'The price changed. Reload the market and try again.',
  8: 'The price must be more than zero.',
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
 * Simulates a claim without signing. Used by the "Try to cheat" panel so a
 * bad move list can be sent to the real contract with no risk of a mint.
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
  if (!REGISTRY_ID) throw new Error('No registry contract ID is configured.');
  onStatus('preparing');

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
  if (rpc.Api.isSimulationError(sim)) {
    throw new ClaimRejected(plainError(sim.error));
  }
  if (!sim.result) throw new ClaimRejected('The simulation returned no item.');
  const itemId = Number(scValToNative(sim.result.retval));

  const prepared = rpc.assembleTransaction(tx, sim).build();

  onStatus('signing');
  const signedXdr = await sign(prepared.toXDR());
  const signed = TransactionBuilder.fromXDR(signedXdr, TESTNET_PASSPHRASE) as Transaction;

  onStatus('submitting');
  const sent = await server.sendTransaction(signed);
  if (sent.status === 'ERROR') {
    throw new Error('The network rejected the transaction. Try again.');
  }
  await waitForTransaction(sent.hash);

  onStatus('confirmed');
  return { itemId, hash: sent.hash };
}
