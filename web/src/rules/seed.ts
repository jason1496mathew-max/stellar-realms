import { Address, hash } from '@stellar/stellar-sdk';

/**
 * Seed = sha256( XDR of player address as ScVal || quest_id as 4 bytes big-endian ).
 * Must produce the same bytes as `compute_seed` in the Rust rules contracts.
 */
export function computeSeed(playerAddress: string, questId: number): Uint8Array {
  const addrXdr = Address.fromString(playerAddress).toScVal().toXDR();
  const data = new Uint8Array(addrXdr.length + 4);
  data.set(addrXdr, 0);
  data[addrXdr.length] = (questId >>> 24) & 0xff;
  data[addrXdr.length + 1] = (questId >>> 16) & 0xff;
  data[addrXdr.length + 2] = (questId >>> 8) & 0xff;
  data[addrXdr.length + 3] = questId & 0xff;
  return new Uint8Array(hash(data));
}

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}
