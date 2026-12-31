import { describe, expect, it } from 'vitest';
import {
  ARTIFACT_NAMES,
  artifactKind,
  artifactName,
  artifactSerial,
  groupInventory,
  splitListedItems,
  toggleExpandedGroup,
} from './artifacts.ts';
import { BOSS_QUEST_ID, BOSS_RULES_ID, PUZZLE_QUEST_ID, PUZZLE_RULES_ID } from './config.ts';

function item(
  id: number,
  questId: number,
  owner: string,
  rules = questId === BOSS_QUEST_ID ? (BOSS_RULES_ID ?? '') : (PUZZLE_RULES_ID ?? ''),
) {
  return { id, questId, rules, owner };
}

describe('artifact naming', () => {
  it('names boss rewards Warden\'s Crest and puzzle rewards Runic Relic', () => {
    expect(artifactName({ questId: BOSS_QUEST_ID! })).toBe("Warden's Crest");
    expect(artifactName({ questId: PUZZLE_QUEST_ID! })).toBe('Runic Relic');
  });

  it('uses the quest ID, not the item ID or display order', () => {
    // The same item ID gets a different name on a different quest.
    expect(artifactKind({ questId: BOSS_QUEST_ID!, id: 1 } as { questId: number })).toBe('boss');
    expect(artifactKind({ questId: PUZZLE_QUEST_ID!, id: 1 } as { questId: number })).toBe('puzzle');
    // A high item ID on the puzzle quest is still a Runic Relic.
    expect(artifactName({ questId: PUZZLE_QUEST_ID!, id: 999 } as { questId: number })).toBe(
      'Runic Relic',
    );
    // A low item ID on the boss quest is still a Warden's Crest.
    expect(artifactName({ questId: BOSS_QUEST_ID!, id: 1 } as { questId: number })).toBe(
      "Warden's Crest",
    );
  });

  it('falls back to the rules contract for an unknown quest ID', () => {
    expect(artifactKind({ questId: 999, rules: BOSS_RULES_ID! })).toBe('boss');
    expect(artifactKind({ questId: 999, rules: PUZZLE_RULES_ID! })).toBe('puzzle');
    expect(artifactKind({ questId: 999, rules: 'CUNKNOWN' })).toBe('unknown');
    expect(artifactName({ questId: 999, rules: 'CUNKNOWN' })).toBe(ARTIFACT_NAMES.unknown);
  });

  it('keeps the unique item ID as a secondary serial', () => {
    expect(artifactSerial(42)).toBe('SR—42');
  });
});

describe('inventory grouping', () => {
  const player = 'GPLAYER';
  const other = 'GOTHER';

  it('groups multiple artifacts by type and shows the quantity owned', () => {
    const boss = BOSS_QUEST_ID!;
    const puzzle = PUZZLE_QUEST_ID!;
    const items = [
      item(1, boss, player),
      item(2, boss, player),
      item(3, boss, player),
      item(4, puzzle, player),
      item(5, puzzle, player),
      item(6, puzzle, player),
      item(7, puzzle, player),
      item(8, puzzle, player),
    ];
    const groups = groupInventory(items, player);
    expect(groups.map((group) => group.name)).toEqual(["Warden's Crest", 'Runic Relic']);
    expect(groups[0].quantity).toBe(3);
    expect(groups[1].quantity).toBe(5);
    expect(groups[0].items.map((entry) => entry.id)).toEqual([3, 2, 1]);
    expect(groups[1].items.map((entry) => entry.id)).toEqual([8, 7, 6, 5, 4]);
  });

  it('decreases the quantity owned when one item is listed for sale', () => {
    const boss = BOSS_QUEST_ID!;
    const items = [item(1, boss, player), item(2, boss, player), item(3, boss, player)];
    const before = groupInventory(items, player);
    expect(before[0].quantity).toBe(3);

    const listings = { 3: { seller: player } };
    const { owned, listed } = splitListedItems(items, listings);
    expect(owned.map((entry) => entry.id)).toEqual([1, 2]);
    expect(listed.map((entry) => entry.id)).toEqual([3]);

    const after = groupInventory(items, player, listings);
    expect(after[0].name).toBe("Warden's Crest");
    expect(after[0].quantity).toBe(2);
    expect(after[0].items.map((entry) => entry.id)).toEqual([2, 1]);
    expect(after[0].listed.map((entry) => entry.id)).toEqual([3]);
  });

  it('ignores a listing whose seller no longer owns the item', () => {
    const boss = BOSS_QUEST_ID!;
    const items = [item(1, boss, player)];
    const groups = groupInventory(items, player, { 1: { seller: other } });
    expect(groups[0].quantity).toBe(1);
    expect(groups[0].listed).toEqual([]);
  });

  it('increases the quantity owned after a purchase', () => {
    const puzzle = PUZZLE_QUEST_ID!;
    const listed = item(10, puzzle, other);
    const listings = { 10: { seller: other } };

    const sellerBefore = groupInventory([listed], other, listings);
    expect(sellerBefore[0].quantity).toBe(0);
    expect(sellerBefore[0].listed.map((entry) => entry.id)).toEqual([10]);

    const buyerBefore = groupInventory([listed], player, listings);
    expect(buyerBefore).toEqual([]);

    // The contract moves ownership to the buyer and removes the listing.
    const sold = { ...listed, owner: player };
    const sellerAfter = groupInventory([sold], other);
    expect(sellerAfter).toEqual([]);
    const buyerAfter = groupInventory([sold], player);
    expect(buyerAfter[0].name).toBe('Runic Relic');
    expect(buyerAfter[0].quantity).toBe(1);
    expect(buyerAfter[0].items.map((entry) => entry.id)).toEqual([10]);
  });

  it('does not count a transferred item for the old owner', () => {
    const boss = BOSS_QUEST_ID!;
    const transferred = item(5, boss, other);
    expect(groupInventory([transferred], player)).toEqual([]);
    const newOwner = groupInventory([transferred], other);
    expect(newOwner[0].quantity).toBe(1);
    expect(newOwner[0].items[0].id).toBe(5);
  });

  it('preserves individual item records and opens each item by its own ID', () => {
    const boss = BOSS_QUEST_ID!;
    const hint = 'GIVER';
    const items = [
      { ...item(21, boss, player), history: [player] },
      { ...item(22, boss, player), history: [hint, player] },
    ];
    const groups = groupInventory(items, player);
    expect(groups).toHaveLength(1);
    expect(groups[0].items.map((entry) => entry.id)).toEqual([22, 21]);
    expect(groups[0].items[0].history).toEqual([hint, player]);
    expect(groups[0].items[1].history).toEqual([player]);
  });

  it('expands and collapses each artifact group independently', () => {
    const boss = BOSS_QUEST_ID!;
    const puzzle = PUZZLE_QUEST_ID!;
    const groups = groupInventory(
      [item(1, boss, player), item(2, puzzle, player)],
      player,
    );
    const [bossGroup, puzzleGroup] = groups;

    let expanded: Record<string, boolean> = {};
    expect(expanded[bossGroup.key]).toBeUndefined();
    expect(expanded[puzzleGroup.key]).toBeUndefined();

    expanded = toggleExpandedGroup(expanded, bossGroup.key);
    expect(expanded[bossGroup.key]).toBe(true);
    expect(expanded[puzzleGroup.key]).toBeUndefined();

    expanded = toggleExpandedGroup(expanded, puzzleGroup.key);
    expect(expanded[bossGroup.key]).toBe(true);
    expect(expanded[puzzleGroup.key]).toBe(true);

    expanded = toggleExpandedGroup(expanded, bossGroup.key);
    expect(expanded[bossGroup.key]).toBe(false);
    expect(expanded[puzzleGroup.key]).toBe(true);
  });

  it('keeps one group even when every item is listed', () => {
    const puzzle = PUZZLE_QUEST_ID!;
    const items = [item(1, puzzle, player), item(2, puzzle, player)];
    const groups = groupInventory(items, player, {
      1: { seller: player },
      2: { seller: player },
    });
    expect(groups).toHaveLength(1);
    expect(groups[0].name).toBe('Runic Relic');
    expect(groups[0].quantity).toBe(0);
    expect(groups[0].listed.map((entry) => entry.id)).toEqual([2, 1]);
  });
});
