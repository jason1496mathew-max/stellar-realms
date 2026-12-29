import { describe, expect, it } from 'vitest';
import {
  DESTINATIONS,
  EXPLORE_STORAGE_KEY,
  SHIP,
  WORLD,
  bearingTo,
  clearDiscovered,
  combineInputs,
  createInitialShip,
  directionForKey,
  formatDistance,
  getNavigationTarget,
  inputFromKeys,
  loadDiscovered,
  nearestDestination,
  parseDiscovered,
  saveDiscovered,
  stepShip,
  vectorFromDirections,
  type DestinationId,
  type ShipState,
} from './explore.ts';

function run(
  ship: ShipState,
  input: { x: number; y: number },
  seconds: number,
  step = 1 / 60,
): ShipState {
  let current = ship;
  const frames = Math.round(seconds / step);
  for (let i = 0; i < frames; i++) current = stepShip(current, input, step);
  return current;
}

function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe('exploration destinations', () => {
  it('has four open destinations and two planets under preparation', () => {
    expect(DESTINATIONS.map((destination) => destination.name)).toEqual([
      'Ember Prime',
      'Rune-7',
      'Nova Station',
      'Celestial Vault',
      'Aurora-9',
      'Vespera',
    ]);
    expect(Object.fromEntries(DESTINATIONS.map((d) => [d.id, d.route]))).toEqual({
      ember: '/boss',
      rune: '/puzzle',
      nova: '/market',
      vault: '/collection',
      aurora: null,
      vespera: null,
    });
  });

  it('marks the two new planets as under preparation with no route', () => {
    const upcoming = DESTINATIONS.filter((destination) => destination.status === 'upcoming');
    expect(upcoming.map((destination) => destination.name)).toEqual(['Aurora-9', 'Vespera']);
    for (const destination of upcoming) {
      expect(destination.kind).toBe('planet');
      expect(destination.route).toBeNull();
      expect(destination.description).toMatch(/under preparation/i);
      expect(destination.description).toMatch(/available soon/i);
    }
  });

  it('gives every destination a guide hint with its name', () => {
    for (const destination of DESTINATIONS) {
      expect(destination.hint).toContain(destination.name);
    }
  });

  it('starts outside every scan radius', () => {
    expect(nearestDestination(createInitialShip())).toBeNull();
  });

  it('detects only the closest destination inside its scan radius', () => {
    const ember = DESTINATIONS[0]!;
    const found = nearestDestination({ x: ember.position.x + 20, y: ember.position.y });
    expect(found?.destination.id).toBe('ember');
    expect(found?.distance).toBeCloseTo(20);

    const tooFar = nearestDestination({
      x: ember.position.x + ember.interactRadius + 1,
      y: ember.position.y,
    });
    expect(tooFar).toBeNull();
  });

  it('points navigation at the closest undiscovered destination first', () => {
    const ship = createInitialShip();
    const none = new Set<DestinationId>();
    const first = getNavigationTarget(ship, none);
    expect(first.destination.id).toBe('aurora');
    expect(first.distance).toBeGreaterThan(900);

    const second = getNavigationTarget(ship, new Set<DestinationId>(['aurora']));
    expect(second.destination.id).toBe('vespera');

    const open = getNavigationTarget(
      ship,
      new Set<DestinationId>(['aurora', 'vespera', 'nova']),
    );
    expect(open.destination.id).toBe('ember');
  });

  it('points navigation at the closest destination after all are discovered', () => {
    const all = new Set<DestinationId>(['ember', 'rune', 'nova', 'vault', 'aurora', 'vespera']);
    const vault = DESTINATIONS.find((destination) => destination.id === 'vault')!;
    const target = getNavigationTarget(
      { x: vault.position.x + 30, y: vault.position.y },
      all,
    );
    expect(target.destination.id).toBe('vault');
    expect(target.distance).toBeCloseTo(30);
  });
});

describe('spaceship motion', () => {
  it('accelerates smoothly instead of jumping to full speed', () => {
    const start = createInitialShip();
    const next = stepShip(start, { x: 1, y: 0 }, 1 / 60);
    expect(next.vx).toBeGreaterThan(0);
    expect(next.vx).toBeLessThan(SHIP.maxSpeed);
    expect(next.x).toBeGreaterThan(start.x);
    expect(next.y).toBe(start.y);

    const cruise = run(start, { x: 1, y: 0 }, 2);
    expect(cruise.vx).toBeCloseTo(SHIP.maxSpeed, 0);
    expect(cruise.x).toBeGreaterThan(start.x + 400);
  });

  it('caps diagonal movement at the same top speed', () => {
    const start = createInitialShip();
    const diagonal = run(start, { x: 1, y: 1 }, 2);
    const speed = Math.hypot(diagonal.vx, diagonal.vy);
    expect(speed).toBeLessThanOrEqual(SHIP.maxSpeed + 0.01);
    expect(speed).toBeGreaterThan(SHIP.maxSpeed * 0.95);
    expect(diagonal.vx).toBeCloseTo(diagonal.vy, 4);
  });

  it('turns toward the movement direction along the shortest arc', () => {
    const right = stepShip(createInitialShip(), { x: 1, y: 0 }, 1 / 60);
    expect(right.angle).toBeGreaterThan(-Math.PI / 2);
    expect(right.angle).toBeLessThanOrEqual(0);

    const facingRight: ShipState = { x: 1000, y: 1000, vx: 0, vy: 0, angle: 0 };
    const up = run(facingRight, { x: 0, y: -1 }, 1);
    expect(up.angle).toBeCloseTo(-Math.PI / 2, 1);

    const down = run(facingRight, { x: 0, y: 1 }, 1);
    expect(down.angle).toBeCloseTo(Math.PI / 2, 1);
  });

  it('brakes smoothly when input stops', () => {
    const moving = run(createInitialShip(), { x: 1, y: 0 }, 1);
    const coast = stepShip(moving, { x: 0, y: 0 }, 1 / 60);
    expect(coast.vx).toBeLessThan(moving.vx);
    expect(coast.vx).toBeGreaterThan(0);

    const stopped = run(moving, { x: 0, y: 0 }, 3);
    expect(stopped.vx).toBe(0);
    expect(stopped.vy).toBe(0);
  });

  it('stops at the sector boundary without leaving the world', () => {
    const edge: ShipState = {
      x: SHIP.margin + 4,
      y: SHIP.margin + 4,
      vx: -SHIP.maxSpeed,
      vy: -SHIP.maxSpeed,
      angle: 0,
    };
    const next = run(edge, { x: -1, y: -1 }, 1);
    expect(next.x).toBe(SHIP.margin);
    expect(next.y).toBe(SHIP.margin);
    expect(next.vx).toBe(0);
    expect(next.vy).toBe(0);
    expect(next.x).toBeGreaterThanOrEqual(0);
    expect(next.y).toBeGreaterThanOrEqual(0);
    expect(WORLD.width).toBeGreaterThan(next.x);
  });

  it('ignores zero-length time steps', () => {
    const start = createInitialShip();
    expect(stepShip(start, { x: 1, y: 1 }, 0)).toEqual(start);
  });
});

describe('control input', () => {
  it('maps WASD and arrow keys to directions', () => {
    expect(directionForKey('w')).toBe('up');
    expect(directionForKey('ArrowUp')).toBe('up');
    expect(directionForKey('a')).toBe('left');
    expect(directionForKey('ArrowLeft')).toBe('left');
    expect(directionForKey('s')).toBe('down');
    expect(directionForKey('ArrowDown')).toBe('down');
    expect(directionForKey('d')).toBe('right');
    expect(directionForKey('ArrowRight')).toBe('right');
    expect(directionForKey('x')).toBeNull();
  });

  it('builds one normalized vector from held keys', () => {
    const up = inputFromKeys(new Set(['w']));
    expect(up).toEqual({ x: 0, y: -1 });

    const diagonal = inputFromKeys(new Set(['d', 'ArrowDown']));
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1);
    expect(diagonal.x).toBeGreaterThan(0);
    expect(diagonal.y).toBeGreaterThan(0);

    const cancel = inputFromKeys(new Set(['a', 'ArrowRight']));
    expect(cancel).toEqual({ x: 0, y: 0 });
  });

  it('combines keys and touch input without exceeding unit length', () => {
    const combined = combineInputs(
      vectorFromDirections(['right']),
      vectorFromDirections(['down']),
    );
    expect(Math.hypot(combined.x, combined.y)).toBeCloseTo(1);
    expect(combined.x).toBeGreaterThan(0);
    expect(combined.y).toBeGreaterThan(0);

    expect(combineInputs({ x: 0, y: 0 }, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe('navigation helpers', () => {
  it('computes bearing relative to the ship heading', () => {
    const ship = { x: 0, y: 0, angle: 0 };
    expect(bearingTo(ship, { x: 100, y: 0 })).toBeCloseTo(0);
    expect(bearingTo(ship, { x: 0, y: 100 })).toBeCloseTo(Math.PI / 2);
    expect(bearingTo(ship, { x: 0, y: -100 })).toBeCloseTo(-Math.PI / 2);
  });

  it('formats game distance', () => {
    expect(formatDistance(1450)).toBe('145 km');
    expect(formatDistance(250)).toBe('25.0 km');
  });
});

describe('local demo progress storage', () => {
  it('drops unknown, repeated and malformed values', () => {
    expect(parseDiscovered(null)).toEqual([]);
    expect(parseDiscovered('not json')).toEqual([]);
    expect(parseDiscovered('{"ember":true}')).toEqual([]);
    expect(parseDiscovered('["ember","unknown","ember","vault",42]')).toEqual([
      'ember',
      'vault',
    ]);
  });

  it('saves, loads and clears discovery progress in browser storage', () => {
    const storage = fakeStorage();
    expect(loadDiscovered(storage)).toEqual([]);

    saveDiscovered(['vault', 'ember', 'vault'], storage);
    expect(storage.getItem(EXPLORE_STORAGE_KEY)).toBe('["ember","vault"]');
    expect(loadDiscovered(storage)).toEqual(['ember', 'vault']);

    clearDiscovered(storage);
    expect(loadDiscovered(storage)).toEqual([]);
  });

  it('does not throw when storage is unavailable', () => {
    expect(loadDiscovered(null)).toEqual([]);
    expect(() => saveDiscovered(['ember'], null)).not.toThrow();
    expect(() => clearDiscovered(null)).not.toThrow();
  });
});
