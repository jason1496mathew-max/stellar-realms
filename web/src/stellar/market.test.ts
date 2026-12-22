import { describe, expect, it } from 'vitest';
import { stroopsToXlm, xlmToStroops } from './registry.ts';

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
