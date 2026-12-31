import {
  BOSS_QUEST_ID,
  BOSS_RULES_ID,
  LEGACY_PUZZLE_RULES_IDS,
  PUZZLE_QUEST_ID,
  PUZZLE_RULES_ID,
} from './config.ts';

export type ArtifactKind = 'boss' | 'puzzle' | 'unknown';

export const ARTIFACT_NAMES = {
  boss: "Warden's Crest",
  puzzle: 'Runic Relic',
  unknown: 'Artifact',
} as const;

export interface ArtifactIdentity {
  questId: number;
  rules?: string;
}

export interface ListingLike {
  seller: string;
}

export interface InventoryItem {
  id: number;
  questId: number;
  rules?: string;
  owner: string;
}

export interface ArtifactGroup<T extends InventoryItem> {
  key: string;
  kind: ArtifactKind;
  name: string;
  questId: number;
  /** Individually owned items that are not listed for sale. */
  items: T[];
  /** Individually owned items that are listed for sale. */
  listed: T[];
  /** Number of individually owned items that are not listed for sale. */
  quantity: number;
}

const KIND_ORDER: Record<ArtifactKind, number> = { boss: 0, puzzle: 1, unknown: 2 };

/**
 * Finds the artifact type from the item's quest ID. Falls back to the rules
 * contract only when the quest ID is not one of the known quests.
 */
export function artifactKind(item: ArtifactIdentity): ArtifactKind {
  if (BOSS_QUEST_ID !== null && item.questId === BOSS_QUEST_ID) return 'boss';
  if (PUZZLE_QUEST_ID !== null && item.questId === PUZZLE_QUEST_ID) return 'puzzle';
  if (item.rules !== undefined) {
    if (BOSS_RULES_ID !== null && item.rules === BOSS_RULES_ID) return 'boss';
    if (
      (PUZZLE_RULES_ID !== null && item.rules === PUZZLE_RULES_ID) ||
      LEGACY_PUZZLE_RULES_IDS.includes(item.rules)
    ) {
      return 'puzzle';
    }
  }
  return 'unknown';
}

/** Approved artifact name for an item's type. */
export function artifactName(item: ArtifactIdentity): string {
  return ARTIFACT_NAMES[artifactKind(item)];
}

/**
 * Splits items into those currently owned and not listed, and those that are
 * listed for sale. A listing only counts when the seller still owns the item.
 */
export function splitListedItems<T extends InventoryItem>(
  items: T[],
  listings: Record<number, ListingLike | null>,
): { owned: T[]; listed: T[] } {
  const owned: T[] = [];
  const listed: T[] = [];
  for (const item of items) {
    const listing = listings[item.id];
    if (listing && listing.seller === item.owner) listed.push(item);
    else owned.push(item);
  }
  return { owned, listed };
}

/**
 * Groups a player's inventory by artifact type. Each group keeps every
 * individual item, but the quantity counts only items that are currently
 * owned and not listed for sale.
 */
export function groupInventory<T extends InventoryItem>(
  items: T[],
  owner: string,
  listings: Record<number, ListingLike | null> = {},
): ArtifactGroup<T>[] {
  const mine = items.filter((item) => item.owner === owner);
  const { owned, listed } = splitListedItems(mine, listings);
  const groups = new Map<string, ArtifactGroup<T>>();

  const add = (item: T, target: 'items' | 'listed'): void => {
    const kind = artifactKind(item);
    const key = `${kind}:${item.questId}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        kind,
        name: ARTIFACT_NAMES[kind],
        questId: item.questId,
        items: [],
        listed: [],
        quantity: 0,
      };
      groups.set(key, group);
    }
    group[target].push(item);
  };

  for (const item of owned) add(item, 'items');
  for (const item of listed) add(item, 'listed');

  const out = Array.from(groups.values());
  for (const group of out) {
    group.items.sort((a, b) => b.id - a.id);
    group.listed.sort((a, b) => b.id - a.id);
    group.quantity = group.items.length;
  }
  out.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.questId - b.questId);
  return out;
}

/** Toggles one artifact group without changing any other group. */
export function toggleExpandedGroup(
  expanded: Record<string, boolean>,
  key: string,
): Record<string, boolean> {
  return { ...expanded, [key]: !expanded[key] };
}

/** Short secondary label with the unique on-chain item ID. */
export function artifactSerial(itemId: number): string {
  return `SR—${itemId}`;
}
