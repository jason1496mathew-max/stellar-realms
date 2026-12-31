import { describe, expect, it } from 'vitest';
import { xdr } from '@stellar/stellar-sdk';
import {
  listedItems,
  stroopsToXlm,
  submissionErrorDetail,
  xlmToStroops,
  type ListingView,
} from './registry.ts';

describe('market price conversion', () => {
  it('converts XLM to stroops', () => {
    expect(xlmToStroops('1')).toBe(10_000_000n);
    expect(xlmToStroops('0.0000001')).toBe(1n);
    expect(xlmToStroops('12.5')).toBe(125_000_000n);
    expect(xlmToStroops(' 250 ')).toBe(2_500_000_000n);
  });

  it('shows stroops as a short XLM string', () => {
    expect(stroopsToXlm(10_000_000n)).toBe('1');
    expect(stroopsToXlm(125_000_000n)).toBe('12.5');
    expect(stroopsToXlm(1n)).toBe('0.0000001');
    expect(stroopsToXlm(250_000_000n)).toBe('25');
  });

  it('round trips', () => {
    for (const value of ['1', '0.5', '10.1234567', '999']) {
      expect(stroopsToXlm(xlmToStroops(value))).toBe(value);
    }
  });

  it('rejects bad prices', () => {
    expect(() => xlmToStroops('')).toThrow();
    expect(() => xlmToStroops('0')).toThrow();
    expect(() => xlmToStroops('-3')).toThrow();
    expect(() => xlmToStroops('1.12345678')).toThrow();
    expect(() => xlmToStroops('abc')).toThrow();
  });
});

describe('market listings', () => {
  const seller = 'GSELLER';
  const other = 'GOTHER';
  const items = [
    { id: 1, owner: seller },
    { id: 2, owner: other },
    { id: 3, owner: seller },
  ];
  const listing = (who: string, price: bigint): ListingView => ({ seller: who, price });

  it('shows only items that are for sale, newest first', () => {
    const rows = listedItems(items, {
      1: listing(seller, 50_000_000n),
      2: null,
      3: listing(seller, 20_000_000n),
    });
    expect(rows.map((row) => row.item.id)).toEqual([3, 1]);
    expect(rows[0].listing.price).toBe(20_000_000n);
  });

  it('drops a listing whose seller is no longer the owner', () => {
    const rows = listedItems(items, { 1: listing(other, 10_000_000n) });
    expect(rows).toEqual([]);
  });
});

describe('claim submission errors', () => {
  it('shows the decoded result code when the network rejects a transaction', () => {
    const result = new xdr.TransactionResult({
      feeCharged: 100n,
      result: xdr.TransactionResultResult.txTooLate(),
      ext: xdr.TransactionResultExt.v0(),
    });
    expect(submissionErrorDetail(result)).toBe(' (result code: txTooLate)');
  });

  it('returns no detail when the network gave no error result', () => {
    expect(submissionErrorDetail(undefined)).toBe('');
  });
});
