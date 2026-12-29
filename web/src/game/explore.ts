/**
 * Galaxy exploration rules, data and local demo progress.
 *
 * Everything here is local to the browser game. It does not read or write
 * wallet, XLM, XP or contract state.
 */

export interface Vec {
  x: number;
  y: number;
}

export type DestinationId = 'ember' | 'rune' | 'nova' | 'vault' | 'aurora' | 'vespera';
export type DestinationKind = 'planet' | 'station' | 'vault';
export type DestinationStatus = 'open' | 'upcoming';

export interface Destination {
  id: DestinationId;
  name: string;
  tag: string;
  description: string;
  /** Short hint shown in the destination guide bar on the Explore screen. */
  hint: string;
  /** Page opened when the ship enters, or null when the world is not open yet. */
  route: string | null;
  status: DestinationStatus;
  kind: DestinationKind;
  position: Vec;
  /** Visual radius of the world body, in world units. */
  radius: number;
  /** The ship discovers and can enter the destination inside this distance. */
  interactRadius: number;
  color: string;
  /** "r, g, b" used for canvas alpha colours. */
  rgb: string;
}

export interface ShipState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Heading in radians. 0 points right, positive turns clockwise. */
  angle: number;
}

export type MoveDirection = 'up' | 'down' | 'left' | 'right';

export interface InputVector {
  x: number;
  y: number;
}

export interface NavigationTarget {
  destination: Destination;
  distance: number;
}

export const WORLD = { width: 4200, height: 2800 } as const;

export const SHIP = {
  startX: 2100,
  startY: 1400,
  maxSpeed: 320,
  /** Higher values make acceleration and braking snappier. */
  response: 5.2,
  turnResponse: 10,
  margin: 72,
} as const;

export const DESTINATIONS: readonly Destination[] = [
  {
    id: 'ember',
    name: 'Ember Prime',
    tag: 'Boss Fight',
    description:
      'A burning world where the Realm Warden waits. Dodge its shots and break its hull to win.',
    hint: 'To fight the boss, go to Ember Prime.',
    route: '/boss',
    status: 'open',
    kind: 'planet',
    position: { x: 820, y: 700 },
    radius: 92,
    interactRadius: 270,
    color: '#fb7185',
    rgb: '251, 113, 133',
  },
  {
    id: 'rune',
    name: 'Rune-7',
    tag: 'Puzzle World',
    description:
      'An icy puzzle world. Pick the runes that add up to the target sum and claim your item.',
    hint: 'To solve the puzzle, go to Rune-7.',
    route: '/puzzle',
    status: 'open',
    kind: 'planet',
    position: { x: 3380, y: 680 },
    radius: 86,
    interactRadius: 270,
    color: '#22d3ee',
    rgb: '34, 211, 238',
  },
  {
    id: 'nova',
    name: 'Nova Station',
    tag: 'Marketplace',
    description:
      'A busy orbital station. Buy and sell relic items with testnet XLM on the marketplace.',
    hint: 'To buy or sell items, go to Nova Station.',
    route: '/market',
    status: 'open',
    kind: 'station',
    position: { x: 3320, y: 2180 },
    radius: 88,
    interactRadius: 270,
    color: '#a78bfa',
    rgb: '167, 139, 250',
  },
  {
    id: 'vault',
    name: 'Celestial Vault',
    tag: 'Collection',
    description:
      'A golden vault world. Open your collection of items earned by wins and bought on the market.',
    hint: 'To see your items, go to Celestial Vault.',
    route: '/collection',
    status: 'open',
    kind: 'vault',
    position: { x: 840, y: 2180 },
    radius: 90,
    interactRadius: 270,
    color: '#fbbf24',
    rgb: '251, 191, 36',
  },
  {
    id: 'aurora',
    name: 'Aurora-9',
    tag: 'New World',
    description: 'This planet is under preparation. It will be available soon.',
    hint: 'Aurora-9 is under preparation and will be available soon.',
    route: null,
    status: 'upcoming',
    kind: 'planet',
    position: { x: 2100, y: 430 },
    radius: 84,
    interactRadius: 270,
    color: '#34d399',
    rgb: '52, 211, 153',
  },
  {
    id: 'vespera',
    name: 'Vespera',
    tag: 'New World',
    description: 'This planet is under preparation. It will be available soon.',
    hint: 'Vespera is under preparation and will be available soon.',
    route: null,
    status: 'upcoming',
    kind: 'planet',
    position: { x: 2100, y: 2380 },
    radius: 90,
    interactRadius: 270,
    color: '#f472b6',
    rgb: '244, 114, 182',
  },
];

export const EXPLORE_STORAGE_KEY = 'stellar-realms:explore:v1';

const DESTINATION_IDS = new Set<string>(DESTINATIONS.map((destination) => destination.id));

export function createInitialShip(): ShipState {
  return {
    x: SHIP.startX,
    y: SHIP.startY,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
  };
}

export function getDestination(id: DestinationId): Destination {
  const destination = DESTINATIONS.find((item) => item.id === id);
  if (!destination) throw new Error(`Unknown destination: ${id}`);
  return destination;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Keep a direction vector at length 1 or less. */
export function normalizeInput(input: InputVector): InputVector {
  const length = Math.hypot(input.x, input.y);
  if (length < 1e-6) return { x: 0, y: 0 };
  if (length <= 1) return { x: input.x, y: input.y };
  return { x: input.x / length, y: input.y / length };
}

/** Add several input sources (keys, touch pad) and cap the result at length 1. */
export function combineInputs(...inputs: readonly InputVector[]): InputVector {
  let x = 0;
  let y = 0;
  for (const input of inputs) {
    x += input.x;
    y += input.y;
  }
  return normalizeInput({ x, y });
}

export function directionForKey(key: string): MoveDirection | null {
  switch (key.toLowerCase()) {
    case 'w':
    case 'arrowup':
      return 'up';
    case 's':
    case 'arrowdown':
      return 'down';
    case 'a':
    case 'arrowleft':
      return 'left';
    case 'd':
    case 'arrowright':
      return 'right';
    default:
      return null;
  }
}

export function vectorFromDirections(directions: Iterable<MoveDirection>): InputVector {
  let x = 0;
  let y = 0;
  for (const direction of directions) {
    if (direction === 'left') x -= 1;
    if (direction === 'right') x += 1;
    if (direction === 'up') y -= 1;
    if (direction === 'down') y += 1;
  }
  return normalizeInput({ x, y });
}

/** Build an input vector from the keys that are currently held down. */
export function inputFromKeys(keys: ReadonlySet<string>): InputVector {
  const directions = new Set<MoveDirection>();
  for (const key of keys) {
    const direction = directionForKey(key);
    if (direction) directions.add(direction);
  }
  return vectorFromDirections(directions);
}

/**
 * Advance the ship by dt seconds. Velocity eases toward the input direction,
 * and the ship turns smoothly to face the way it is moving.
 */
export function stepShip(ship: ShipState, input: InputVector, dt: number): ShipState {
  const step = clamp(dt, 0, 0.05);
  if (step === 0) return { ...ship };

  const direction = normalizeInput(input);
  const hasInput = Math.hypot(direction.x, direction.y) > 0;
  const targetVx = direction.x * SHIP.maxSpeed;
  const targetVy = direction.y * SHIP.maxSpeed;
  const blend = 1 - Math.exp(-SHIP.response * step);

  let vx = ship.vx + (targetVx - ship.vx) * blend;
  let vy = ship.vy + (targetVy - ship.vy) * blend;

  if (!hasInput && Math.hypot(vx, vy) < 0.75) {
    vx = 0;
    vy = 0;
  }

  let x = ship.x + vx * step;
  let y = ship.y + vy * step;

  const minX = SHIP.margin;
  const maxX = WORLD.width - SHIP.margin;
  const minY = SHIP.margin;
  const maxY = WORLD.height - SHIP.margin;

  if (x < minX || x > maxX) {
    x = clamp(x, minX, maxX);
    vx = 0;
  }
  if (y < minY || y > maxY) {
    y = clamp(y, minY, maxY);
    vy = 0;
  }

  let angle = ship.angle;
  if (hasInput) {
    const targetAngle = Math.atan2(direction.y, direction.x);
    const delta = Math.atan2(Math.sin(targetAngle - angle), Math.cos(targetAngle - angle));
    angle += delta * (1 - Math.exp(-SHIP.turnResponse * step));
  }

  return { x, y, vx, vy, angle };
}

export interface NearbyDestination {
  destination: Destination;
  distance: number;
}

/** Return the closest destination inside its interact radius, or null. */
export function nearestDestination(
  position: Vec,
  destinations: readonly Destination[] = DESTINATIONS,
): NearbyDestination | null {
  let best: NearbyDestination | null = null;
  for (const destination of destinations) {
    const distance = Math.hypot(
      destination.position.x - position.x,
      destination.position.y - position.y,
    );
    if (distance > destination.interactRadius) continue;
    if (!best || distance < best.distance) best = { destination, distance };
  }
  return best;
}

/**
 * The nav target is the closest destination not yet discovered. After the
 * whole sector is surveyed, it points to the closest destination instead.
 */
export function getNavigationTarget(
  position: Vec,
  discovered: ReadonlySet<DestinationId>,
  destinations: readonly Destination[] = DESTINATIONS,
): NavigationTarget {
  const remaining = destinations.filter((destination) => !discovered.has(destination.id));
  const pool = remaining.length > 0 ? remaining : destinations;

  let best = pool[0] ?? DESTINATIONS[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const destination of pool) {
    const distance = Math.hypot(
      destination.position.x - position.x,
      destination.position.y - position.y,
    );
    if (distance < bestDistance) {
      best = destination;
      bestDistance = distance;
    }
  }
  return { destination: best, distance: bestDistance };
}

/** Bearing to a target relative to the ship's heading, in radians. */
export function bearingTo(ship: Pick<ShipState, 'x' | 'y' | 'angle'>, target: Vec): number {
  const worldAngle = Math.atan2(target.y - ship.y, target.x - ship.x);
  return Math.atan2(Math.sin(worldAngle - ship.angle), Math.cos(worldAngle - ship.angle));
}

/** Game distance label. Orbit units are shown as kilometres for readability. */
export function formatDistance(units: number): string {
  const km = units / 10;
  return `${km >= 100 ? Math.round(km) : km.toFixed(1)} km`;
}

/** Parse saved local progress, dropping unknown or repeated destination IDs. */
export function parseDiscovered(raw: string | null): DestinationId[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<DestinationId>();
    for (const value of parsed) {
      if (typeof value === 'string' && DESTINATION_IDS.has(value)) {
        seen.add(value as DestinationId);
      }
    }
    return [...seen];
  } catch {
    return [];
  }
}

type ProgressStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): ProgressStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadDiscovered(storage: ProgressStorage | null = defaultStorage()): DestinationId[] {
  if (!storage) return [];
  try {
    return parseDiscovered(storage.getItem(EXPLORE_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveDiscovered(
  discovered: Iterable<DestinationId>,
  storage: ProgressStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  const wanted = new Set(discovered);
  const ids = DESTINATIONS.map((destination) => destination.id).filter((id) => wanted.has(id));
  try {
    storage.setItem(EXPLORE_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Storage can be full or blocked. Progress still works for this session.
  }
}

export function clearDiscovered(storage: ProgressStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(EXPLORE_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}
