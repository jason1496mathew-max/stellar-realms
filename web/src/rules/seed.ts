import { Address, hash } from '@stellar/stellar-sdk';

const MAX_U32 = 0xffffffff;

function writeU32(out: Uint8Array, offset: number, value: number): void {
  out[offset] = (value >>> 24) & 0xff;
  out[offset + 1] = (value >>> 16) & 0xff;
  out[offset + 2] = (value >>> 8) & 0xff;
  out[offset + 3] = value & 0xff;
}

/**
 * Seed = sha256( XDR of player address as ScVal || quest_id as 4 bytes big-endian ).
 * Must produce the same bytes as `compute_seed` in the boss rules contract.
 */
export function computeSeed(playerAddress: string, questId: number): Uint8Array {
  const addrXdr = Address.fromString(playerAddress).toScVal().toXDR();
  const data = new Uint8Array(addrXdr.length + 4);
  data.set(addrXdr, 0);
  writeU32(data, addrXdr.length, questId >>> 0);
  return new Uint8Array(hash(data));
}

/**
 * Round-aware puzzle seed = sha256( XDR of player address as ScVal || quest_id
 * as 4 bytes big-endian || round as 4 bytes big-endian ).
 * Must produce the same bytes as `compute_round_seed` in the puzzle rules contract.
 */
export function computePuzzleSeed(
  playerAddress: string,
  questId: number,
  round: number,
): Uint8Array {
  if (!Number.isInteger(round) || round < 0 || round > MAX_U32) {
    throw new Error('The puzzle round must be a 32-bit unsigned integer.');
  }
  const addrXdr = Address.fromString(playerAddress).toScVal().toXDR();
  const data = new Uint8Array(addrXdr.length + 8);
  data.set(addrXdr, 0);
  writeU32(data, addrXdr.length, questId >>> 0);
  writeU32(data, addrXdr.length + 4, round >>> 0);
  return new Uint8Array(hash(data));
}

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}
