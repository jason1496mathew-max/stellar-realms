import { describe, expect, it } from 'vitest';
import { usesLegacyPuzzleRules } from './config.ts';

describe('puzzle contract config', () => {
  it('uses the legacy seed and moves for the old deployed puzzle contract', () => {
    expect(usesLegacyPuzzleRules('CAYXL5X7RHDGPTFRES76NXBHLPPBUFXDAO42ID2JSAICIIYIP645DZWB')).toBe(true);
    expect(usesLegacyPuzzleRules('CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')).toBe(false);
    expect(usesLegacyPuzzleRules(null)).toBe(false);
  });
});
