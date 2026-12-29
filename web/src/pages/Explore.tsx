import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExploreHud, type HudSnapshot } from '../components/explore/ExploreHud.tsx';
import { ExploreRenderer } from '../game/ExploreRenderer.ts';
import {
  DESTINATIONS,
  bearingTo,
  clearDiscovered,
  combineInputs,
  createInitialShip,
  directionForKey,
  getDestination,
  getNavigationTarget,
  inputFromKeys,
  loadDiscovered,
  nearestDestination,
  saveDiscovered,
  stepShip,
  type Destination,
  type DestinationId,
  type InputVector,
  type ShipState,
} from '../game/explore.ts';

interface ToastState {
  destinationId: DestinationId;
  key: number;
}

/** /explore: a playable 2D galaxy map. Progress here is local demo state only. */
export function ExplorePage() {
  const navigate = useNavigate();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<ExploreRenderer | null>(null);
  const shipRef = useRef<ShipState>(createInitialShip());
  const keysRef = useRef<Set<string>>(new Set());
  const touchRef = useRef<InputVector>({ x: 0, y: 0 });
  const toastCounterRef = useRef(0);

  const [discovered, setDiscovered] = useState<DestinationId[]>(() => loadDiscovered());
  const discoveredRef = useRef<Set<DestinationId>>(new Set(discovered));
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [nearbyId, setNearbyId] = useState<DestinationId | null>(null);
  const nearbyRef = useRef<DestinationId | null>(null);
  const [snapshot, setSnapshot] = useState<HudSnapshot>(() => {
    const ship = createInitialShip();
    return { x: ship.x, y: ship.y, angle: ship.angle, speed: 0 };
  });
  const [toast, setToast] = useState<ToastState | null>(null);
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const reducedMotionRef = useRef(reducedMotion);

  const applyPause = useCallback((next: boolean) => {
    if (pausedRef.current === next) return;
    pausedRef.current = next;
    setPaused(next);
    keysRef.current.clear();
    touchRef.current = { x: 0, y: 0 };
    if (next) {
      const ship = shipRef.current;
      shipRef.current = { ...ship, vx: 0, vy: 0 };
    }
  }, []);

  const pause = useCallback(() => applyPause(true), [applyPause]);
  const resume = useCallback(() => applyPause(false), [applyPause]);
  const handleEnter = useCallback(
    (destination: Destination) => {
      if (!destination.route) return;
      navigate(destination.route);
    },
    [navigate],
  );
  const handleTouchChange = useCallback((vector: InputVector) => {
    touchRef.current = vector;
  }, []);

  const handleReset = useCallback(() => {
    clearDiscovered();
    discoveredRef.current = new Set();
    setDiscovered([]);
    setToast(null);
    keysRef.current.clear();
    touchRef.current = { x: 0, y: 0 };
    nearbyRef.current = null;
    setNearbyId(null);
    shipRef.current = createInitialShip();
    rendererRef.current?.reset();
    const ship = createInitialShip();
    setSnapshot({ x: ship.x, y: ship.y, angle: ship.angle, speed: 0 });
  }, []);

  // React to the system reduced-motion preference while the game is open.
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      reducedMotionRef.current = query.matches;
      setReducedMotion(query.matches);
    };
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  // Discovery toast disappears after a short time.
  useEffect(() => {
    if (!toast) return;
    const key = toast.key;
    const timer = window.setTimeout(() => {
      setToast((current) => (current && current.key === key ? null : current));
    }, 4600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Keyboard controls: WASD/arrows move, E or Enter enters, Esc/P pauses.
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      if (target.isContentEditable) return true;
      return (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT'
      );
    };

    const isInteractiveTarget = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement &&
      target.closest('button, a, input, textarea, select, [role="button"]') !== null;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      const key = event.key.toLowerCase();

      if (directionForKey(key)) {
        if (pausedRef.current) return;
        keysRef.current.add(key);
        event.preventDefault();
        return;
      }

      if (key === 'escape' || key === 'p') {
        if (event.repeat) return;
        event.preventDefault();
        applyPause(!pausedRef.current);
        return;
      }

      if (key === 'e' || key === 'enter') {
        if (key === 'enter' && isInteractiveTarget(event.target)) return;
        if (event.repeat || pausedRef.current) return;
        const id = nearbyRef.current;
        if (!id) return;
        const destination = getDestination(id);
        if (!destination.route) return;
        event.preventDefault();
        navigate(destination.route);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      keysRef.current.delete(event.key.toLowerCase());
    };

    const onBlur = () => {
      keysRef.current.clear();
      if (!pausedRef.current) applyPause(true);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && !pausedRef.current) {
        keysRef.current.clear();
        applyPause(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [applyPause, navigate]);

  // Canvas sizing, game loop, discovery checks and HUD updates.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderer = new ExploreRenderer();
    rendererRef.current = renderer;

    const size = { width: 0, height: 0, dpr: 1 };
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const backingWidth = Math.round(width * dpr);
      const backingHeight = Math.round(height * dpr);
      if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
        canvas.width = backingWidth;
        canvas.height = backingHeight;
      }
      size.width = width;
      size.height = height;
      size.dpr = dpr;
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let raf = 0;
    let last = performance.now();
    let lastHud = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
      last = now;
      const isPaused = pausedRef.current;

      if (!isPaused) {
        const input = combineInputs(inputFromKeys(keysRef.current), touchRef.current);
        const next = stepShip(shipRef.current, input, dt);
        shipRef.current = next;

        const near = nearestDestination(next);
        const nextNearbyId = near ? near.destination.id : null;
        if (nextNearbyId !== nearbyRef.current) {
          nearbyRef.current = nextNearbyId;
          setNearbyId(nextNearbyId);
        }

        if (near && !discoveredRef.current.has(near.destination.id)) {
          discoveredRef.current.add(near.destination.id);
          const ids = DESTINATIONS.map((destination) => destination.id).filter((id) =>
            discoveredRef.current.has(id),
          );
          saveDiscovered(ids);
          setDiscovered(ids);
          toastCounterRef.current += 1;
          setToast({ destinationId: near.destination.id, key: toastCounterRef.current });
        }
      }

      if (size.width > 0 && size.height > 0) {
        renderer.render(ctx, {
          ship: shipRef.current,
          width: size.width,
          height: size.height,
          dpr: size.dpr,
          dt: isPaused ? 0 : dt,
          discovered: discoveredRef.current,
          nearbyId: nearbyRef.current,
          reducedMotion: reducedMotionRef.current,
        });
      }

      if (now - lastHud >= 64) {
        lastHud = now;
        const ship = shipRef.current;
        setSnapshot({
          x: ship.x,
          y: ship.y,
          angle: ship.angle,
          speed: Math.hypot(ship.vx, ship.vy),
        });
      }
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      rendererRef.current = null;
    };
  }, []);

  const discoveredSet = useMemo(() => new Set(discovered), [discovered]);
  const navTarget = useMemo(
    () => getNavigationTarget({ x: snapshot.x, y: snapshot.y }, discoveredSet),
    [discoveredSet, snapshot.x, snapshot.y],
  );
  const navBearing = useMemo(
    () =>
      bearingTo(
        { x: snapshot.x, y: snapshot.y, angle: snapshot.angle },
        navTarget.destination.position,
      ),
    [navTarget.destination.position, snapshot.angle, snapshot.x, snapshot.y],
  );
  const nearby = useMemo(
    () => (nearbyId ? (DESTINATIONS.find((destination) => destination.id === nearbyId) ?? null) : null),
    [nearbyId],
  );
  const toastDestination = useMemo(
    () =>
      toast
        ? (DESTINATIONS.find((destination) => destination.id === toast.destinationId) ?? null)
        : null,
    [toast],
  );

  return (
    <section
      className="explore-stage relative isolate h-[100dvh] min-h-[600px] w-full overflow-hidden bg-night text-paper"
      aria-label="Galaxy exploration"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full touch-none grayscale"
        role="img"
        aria-label="Interactive galaxy map with a player spaceship, six destinations and a minimap in the HUD."
      />
      <div aria-hidden className="explore-vignette pointer-events-none absolute inset-0 z-[1]" />
      <div aria-hidden className="explore-scanlines pointer-events-none absolute inset-0 z-[2]" />

      <ExploreHud
        snapshot={snapshot}
        discovered={discovered}
        nearby={nearby}
        navTarget={navTarget}
        navBearing={navBearing}
        paused={paused}
        reducedMotion={reducedMotion}
        toast={toastDestination}
        toastKey={toast?.key ?? 0}
        onPause={pause}
        onResume={resume}
        onEnter={handleEnter}
        onReset={handleReset}
        onTouchChange={handleTouchChange}
      />
    </section>
  );
}
