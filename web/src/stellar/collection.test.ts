import { describe, expect, it } from 'vitest';
import { ownedItems } from './registry.ts';

describe('collection ownership', () => {
  const player = 'GPLAYER';
  const other = 'GOTHER';

  it('shows earned and bought items owned by the player', () => {
    const items = [
      { id: 1, owner: player, original_earner: player }, // earned
      { id: 2, owner: player, original_earner: other }, // bought
      { id: 3, owner: other, original_earner: player }, // sold or transferred away
    ];
    expect(ownedItems(items, player).map((item) => item.id)).toEqual([2, 1]);
  });

  it('shows a buyer item in the collection after a purchase', () => {
    const before = [{ id: 1, owner: other }];
    expect(ownedItems(before, player)).toEqual([]);
    const after = [{ id: 1, owner: player }];
    expect(ownedItems(after, player).map((item) => item.id)).toEqual([1]);
  });

  it('returns an empty collection for an account with no items', () => {
    expect(ownedItems([{ id: 1, owner: other }], player)).toEqual([]);
  });
});
