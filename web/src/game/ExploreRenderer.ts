/**
 * Canvas 2D renderer for the galaxy exploration screen.
 *
 * The renderer owns only visual state: starfield, camera easing, engine
 * particles and ambient animation time. Game state stays in explore.ts.
 */

import {
  DESTINATIONS,
  SHIP,
  WORLD,
  clamp,
  formatDistance,
  type Destination,
  type DestinationId,
  type ShipState,
  type Vec,
} from './explore.ts';

const TAU = Math.PI * 2;

function rgba(rgb: string, alpha: number): string {
  return `rgba(${rgb}, ${alpha})`;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/** Small deterministic PRNG so the starfield is stable between reloads. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
  phase: number;
  twinkleSpeed: number;
  color: string;
}

interface StarLayer {
  parallax: number;
  tile: number;
  stars: Star[];
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rgb: string;
}

export interface RenderFrame {
  ship: ShipState;
  width: number;
  height: number;
  dpr: number;
  /** Seconds since the last frame. Zero freezes ambient animation (pause). */
  dt: number;
  discovered: ReadonlySet<DestinationId>;
  nearbyId: DestinationId | null;
  reducedMotion: boolean;
}

const STAR_LAYERS = [
  { parallax: 0.12, tile: 560, count: 18, minSize: 0.5, maxSize: 1.2, minAlpha: 0.3, maxAlpha: 0.68 },
  { parallax: 0.24, tile: 700, count: 15, minSize: 0.7, maxSize: 1.7, minAlpha: 0.4, maxAlpha: 0.85 },
  { parallax: 0.42, tile: 860, count: 11, minSize: 1.0, maxSize: 2.2, minAlpha: 0.55, maxAlpha: 1.0 },
] as const;

const STAR_COLORS = ['255, 255, 255', '191, 219, 254', '165, 243, 252', '254, 240, 138', '221, 214, 254'];

const NEBULAS = [
  { x: 700, y: 250, radius: 660, rgb: '88, 28, 135', alpha: 0.42 },
  { x: 3500, y: 1350, radius: 760, rgb: '8, 145, 178', alpha: 0.25 },
  { x: 1350, y: 2700, radius: 580, rgb: '190, 24, 93', alpha: 0.18 },
  { x: 3900, y: 250, radius: 500, rgb: '67, 56, 202', alpha: 0.25 },
] as const;

const FAR_BODIES = [
  { fx: 0.82, fy: 0.24, scale: 0.2, rgb: '99, 102, 241', ring: true },
  { fx: 0.12, fy: 0.8, scale: 0.13, rgb: '34, 211, 238', ring: false },
] as const;

/** Static space illustration shown behind the sector map. */
const BACKGROUND_IMAGE_URL = '/explore-bg.jpg';

interface PlanetPalette {
  light: string;
  mid: string;
  dark: string;
  deep: string;
  bandRgb: string;
}

const PLANET_PALETTES: Record<'ember' | 'rune' | 'vault', PlanetPalette> = {
  ember: {
    light: '#ffe4d6',
    mid: '#fb7185',
    dark: '#b91c1c',
    deep: '#450a0a',
    bandRgb: '253, 224, 71',
  },
  rune: {
    light: '#e0f2fe',
    mid: '#22d3ee',
    dark: '#1d4ed8',
    deep: '#172554',
    bandRgb: '224, 242, 254',
  },
  vault: {
    light: '#fef3c7',
    mid: '#fbbf24',
    dark: '#b45309',
    deep: '#451a03',
    bandRgb: '255, 251, 235',
  },
};

export class ExploreRenderer {
  private readonly layers: StarLayer[];
  private readonly particles: Particle[] = [];
  private camera: Vec | null = null;
  private time = 0;
  private emitCarry = 0;
  private readonly background: HTMLImageElement | null = null;

  constructor() {
    if (typeof Image !== 'undefined') {
      const image = new Image();
      image.decoding = 'async';
      image.src = BACKGROUND_IMAGE_URL;
      this.background = image;
    }

    const random = seededRandom(0x51e11a2);
    this.layers = STAR_LAYERS.map((config) => {
      const stars: Star[] = [];
      for (let i = 0; i < config.count; i++) {
        stars.push({
          x: random() * config.tile,
          y: random() * config.tile,
          size: config.minSize + random() * (config.maxSize - config.minSize),
          alpha: config.minAlpha + random() * (config.maxAlpha - config.minAlpha),
          phase: random() * TAU,
          twinkleSpeed: 0.6 + random() * 1.4,
          color: STAR_COLORS[Math.floor(random() * STAR_COLORS.length)] ?? STAR_COLORS[0]!,
        });
      }
      return { parallax: config.parallax, tile: config.tile, stars };
    });
  }

  /** Snap the camera back to the ship and clear transient effects. */
  reset(): void {
    this.camera = null;
    this.particles.length = 0;
    this.time = 0;
    this.emitCarry = 0;
  }

  render(ctx: CanvasRenderingContext2D, frame: RenderFrame): void {
    const { width, height, dpr, ship, dt, reducedMotion } = frame;
    if (width <= 0 || height <= 0) return;

    // In reduced-motion mode, ambient animation stays still. Movement still works.
    if (!reducedMotion) this.time += dt;
    const animTime = this.time;

    const cam = this.updateCamera(ship, width, height, dt, reducedMotion);
    this.updateParticles(ship, dt, reducedMotion);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, width, height);

    this.drawBackdrop(ctx, width, height, cam);
    this.drawStars(ctx, width, height, cam, animTime, reducedMotion);
    this.drawWorld(ctx, frame, cam, animTime, reducedMotion);
    this.drawEdgeMarkers(ctx, width, height, cam, animTime, frame, reducedMotion);
  }

  private updateCamera(
    ship: ShipState,
    width: number,
    height: number,
    dt: number,
    reducedMotion: boolean,
  ): Vec {
    const lookAhead = reducedMotion ? 0 : 0.16;
    const rawX = ship.x + ship.vx * lookAhead;
    const rawY = ship.y + ship.vy * lookAhead;

    const halfW = width / 2;
    const halfH = height / 2;
    const minX = Math.min(halfW, WORLD.width / 2);
    const maxX = Math.max(WORLD.width - halfW, WORLD.width / 2);
    const minY = Math.min(halfH, WORLD.height / 2);
    const maxY = Math.max(WORLD.height - halfH, WORLD.height / 2);

    const target: Vec = {
      x: clamp(rawX, minX, maxX),
      y: clamp(rawY, minY, maxY),
    };

    if (!this.camera || reducedMotion) {
      this.camera = target;
    } else {
      const blend = 1 - Math.exp(-5 * dt);
      this.camera = {
        x: this.camera.x + (target.x - this.camera.x) * blend,
        y: this.camera.y + (target.y - this.camera.y) * blend,
      };
    }

    return {
      x: clamp(this.camera.x, minX, maxX),
      y: clamp(this.camera.y, minY, maxY),
    };
  }

  private updateParticles(ship: ShipState, dt: number, reducedMotion: boolean): void {
    if (reducedMotion) {
      this.particles.length = 0;
      return;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const particle = this.particles[i]!;
      particle.life -= dt;
      if (particle.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 1 - 1.8 * dt;
      particle.vy *= 1 - 1.8 * dt;
    }

    const speed = Math.hypot(ship.vx, ship.vy);
    if (dt <= 0 || speed < 45) {
      this.emitCarry = 0;
      return;
    }

    this.emitCarry += dt * (18 + speed * 0.11);
    while (this.emitCarry >= 1) {
      this.emitCarry -= 1;
      if (this.particles.length >= 180) break;

      const back = ship.angle + Math.PI;
      const spread = (Math.random() - 0.5) * 0.55;
      const side = (Math.random() - 0.5) * 9;
      const sideAngle = back + Math.PI / 2;
      const boost = 65 + Math.random() * 80;
      const life = 0.35 + Math.random() * 0.45;
      this.particles.push({
        x: ship.x + Math.cos(back) * 16 + Math.cos(sideAngle) * side,
        y: ship.y + Math.sin(back) * 16 + Math.sin(sideAngle) * side,
        vx: ship.vx * 0.12 + Math.cos(back + spread) * boost,
        vy: ship.vy * 0.12 + Math.sin(back + spread) * boost,
        life,
        maxLife: life,
        size: 1.8 + Math.random() * 3.2,
        rgb: Math.random() < 0.72 ? '103, 232, 249' : '165, 243, 252',
      });
    }
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number, cam: Vec): void {
    ctx.fillStyle = '#02040d';
    ctx.fillRect(0, 0, width, height);

    const image = this.background;
    if (image && image.complete && image.naturalWidth > 0) {
      // Cover the whole viewport and keep the image centred.
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const drawWidth = image.naturalWidth * scale;
      const drawHeight = image.naturalHeight * scale;
      ctx.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
      // Darken the art so the HUD, planets and labels stay easy to read.
      ctx.fillStyle = 'rgba(2, 4, 13, 0.4)';
      ctx.fillRect(0, 0, width, height);
      return;
    }

    for (const nebula of NEBULAS) {
      const px = width * 0.5 + (nebula.x - cam.x * 0.2);
      const py = height * 0.5 + (nebula.y - cam.y * 0.2);
      const gradient = ctx.createRadialGradient(px, py, 0, px, py, nebula.radius);
      gradient.addColorStop(0, rgba(nebula.rgb, nebula.alpha));
      gradient.addColorStop(0.45, rgba(nebula.rgb, nebula.alpha * 0.35));
      gradient.addColorStop(0.72, rgba(nebula.rgb, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(px - nebula.radius, py - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }

    const base = Math.min(width, height);
    for (const body of FAR_BODIES) {
      const px = width * body.fx - (cam.x - WORLD.width / 2) * 0.025;
      const py = height * body.fy - (cam.y - WORLD.height / 2) * 0.025;
      const r = base * body.scale;

      const halo = ctx.createRadialGradient(px, py, r * 0.6, px, py, r * 1.7);
      halo.addColorStop(0, rgba(body.rgb, 0.16));
      halo.addColorStop(1, rgba(body.rgb, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(px, py, r * 1.7, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.globalAlpha = 0.62;
      if (body.ring) {
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.65, r * 0.4, -0.35, Math.PI, TAU);
        ctx.strokeStyle = rgba(body.rgb, 0.4);
        ctx.lineWidth = Math.max(2, r * 0.045);
        ctx.stroke();
      }

      const sphere = ctx.createRadialGradient(
        px - r * 0.32,
        py - r * 0.36,
        r * 0.08,
        px,
        py,
        r * 1.08,
      );
      sphere.addColorStop(0, rgba(body.rgb, 0.55));
      sphere.addColorStop(0.42, 'rgba(30, 27, 75, 0.75)');
      sphere.addColorStop(1, 'rgba(3, 7, 20, 0.95)');
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fillStyle = sphere;
      ctx.fill();

      if (body.ring) {
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.65, r * 0.4, -0.35, 0, Math.PI);
        ctx.strokeStyle = rgba(body.rgb, 0.32);
        ctx.lineWidth = Math.max(2, r * 0.045);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawStars(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cam: Vec,
    animTime: number,
    reducedMotion: boolean,
  ): void {
    for (const layer of this.layers) {
      const offsetX = (((-cam.x * layer.parallax) % layer.tile) + layer.tile) % layer.tile;
      const offsetY = (((-cam.y * layer.parallax) % layer.tile) + layer.tile) % layer.tile;

      for (let tileX = offsetX - layer.tile; tileX < width; tileX += layer.tile) {
        for (let tileY = offsetY - layer.tile; tileY < height; tileY += layer.tile) {
          for (const star of layer.stars) {
            const sx = tileX + star.x;
            const sy = tileY + star.y;
            if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) continue;

            const twinkle = reducedMotion
              ? 1
              : 0.72 + 0.28 * Math.sin(animTime * star.twinkleSpeed + star.phase);
            ctx.fillStyle = rgba(star.color, star.alpha * twinkle);
            ctx.beginPath();
            ctx.arc(sx, sy, star.size, 0, TAU);
            ctx.fill();
          }
        }
      }
    }
  }

  private drawWorld(
    ctx: CanvasRenderingContext2D,
    frame: RenderFrame,
    cam: Vec,
    animTime: number,
    reducedMotion: boolean,
  ): void {
    const { width, height } = frame;

    ctx.save();
    ctx.translate(width / 2 - cam.x, height / 2 - cam.y);

    // Sector floor and grid.
    ctx.fillStyle = 'rgba(3, 7, 20, 0.2)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD.width; x += 350) {
      ctx.strokeStyle = x % 1400 === 0 ? 'rgba(56, 189, 248, 0.11)' : 'rgba(56, 189, 248, 0.05)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD.height);
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD.height; y += 350) {
      ctx.strokeStyle = y % 1400 === 0 ? 'rgba(56, 189, 248, 0.11)' : 'rgba(56, 189, 248, 0.05)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD.width, y);
      ctx.stroke();
    }

    // Sector boundary.
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.34)';
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(34, 211, 238, 0.5)';
    ctx.shadowBlur = 24;
    roundRectPath(ctx, 14, 14, WORLD.width - 28, WORLD.height - 28, 36);
    ctx.stroke();
    ctx.restore();

    // Destination scan rings first, so bodies and labels sit above them.
    for (const destination of DESTINATIONS) {
      this.drawDetectionRing(
        ctx,
        destination,
        frame.discovered.has(destination.id),
        frame.nearbyId === destination.id,
        animTime,
      );
    }

    for (const destination of DESTINATIONS) {
      this.drawDestinationBody(ctx, destination, animTime);
    }

    for (const destination of DESTINATIONS) {
      this.drawDestinationLabel(
        ctx,
        destination,
        frame.discovered.has(destination.id),
        frame.nearbyId === destination.id,
      );
    }

    this.drawParticles(ctx);
    this.drawShip(ctx, frame.ship, animTime, reducedMotion);

    ctx.restore();
  }

  private drawDetectionRing(
    ctx: CanvasRenderingContext2D,
    destination: Destination,
    visited: boolean,
    nearby: boolean,
    animTime: number,
  ): void {
    const { x, y } = destination.position;
    const pulse = 0.5 + 0.5 * Math.sin(animTime * 2 + x * 0.01);

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, destination.interactRadius, 0, TAU);
    ctx.setLineDash([10, 14]);
    ctx.lineDashOffset = -animTime * 16;
    ctx.lineWidth = nearby ? 2 : 1.5;
    ctx.strokeStyle = rgba(destination.rgb, nearby ? 0.55 + pulse * 0.25 : visited ? 0.13 : 0.24);
    ctx.stroke();
    ctx.setLineDash([]);

    if (nearby) {
      const scan = ctx.createRadialGradient(x, y, destination.radius, x, y, destination.interactRadius);
      scan.addColorStop(0, rgba(destination.rgb, 0));
      scan.addColorStop(0.72, rgba(destination.rgb, 0.04 + pulse * 0.04));
      scan.addColorStop(1, rgba(destination.rgb, 0.12 + pulse * 0.05));
      ctx.fillStyle = scan;
      ctx.beginPath();
      ctx.arc(x, y, destination.interactRadius, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDestinationBody(
    ctx: CanvasRenderingContext2D,
    destination: Destination,
    animTime: number,
  ): void {
    const { x, y } = destination.position;
    const { radius, rgb } = destination;

    // Ambient halo.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(x, y, radius * 0.55, x, y, radius * 2.5);
    halo.addColorStop(0, rgba(rgb, 0.3));
    halo.addColorStop(0.45, rgba(rgb, 0.1));
    halo.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, radius * 2.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (destination.kind === 'station') {
      this.drawStation(ctx, destination, animTime);
      return;
    }

    const palette = destination.id === 'vault' ? PLANET_PALETTES.vault : destination.id === 'rune' ? PLANET_PALETTES.rune : PLANET_PALETTES.ember;

    // Back half of the vault ring sits behind the planet.
    if (destination.kind === 'vault') {
      this.drawRingHalf(ctx, x, y, radius * 1.62, radius * 0.42, -0.32, '253, 230, 138', 0.55, radius * 0.12, Math.PI, TAU);
    }

    // Sphere with moving bands.
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.clip();

    const sphere = ctx.createRadialGradient(
      x - radius * 0.38,
      y - radius * 0.42,
      radius * 0.08,
      x,
      y,
      radius * 1.15,
    );
    sphere.addColorStop(0, palette.light);
    sphere.addColorStop(0.32, palette.mid);
    sphere.addColorStop(0.7, palette.dark);
    sphere.addColorStop(1, palette.deep);
    ctx.fillStyle = sphere;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

    for (let i = 0; i < 5; i++) {
      const phase = animTime * 0.2 + i * 1.27;
      const bandY = y - radius * 0.66 + i * radius * 0.3 + Math.sin(phase * 0.7 + i) * radius * 0.045;
      ctx.beginPath();
      ctx.ellipse(
        x + Math.sin(phase) * radius * 0.22,
        bandY,
        radius * 1.25,
        radius * 0.085,
        -0.14,
        0,
        TAU,
      );
      ctx.fillStyle = rgba(palette.bandRgb, i % 2 === 0 ? 0.14 : 0.09);
      ctx.fill();
    }

    if (destination.id === 'ember') {
      // Lava cracks and a hot core.
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.62)';
      ctx.lineWidth = Math.max(1.5, radius * 0.03);
      for (let i = 0; i < 3; i++) {
        const offset = (i - 1) * radius * 0.34;
        ctx.beginPath();
        ctx.moveTo(x - radius * 0.7, y + offset + radius * 0.05);
        ctx.quadraticCurveTo(
          x - radius * 0.1,
          y + offset - radius * 0.22 + Math.sin(animTime * 0.5 + i) * radius * 0.04,
          x + radius * 0.62,
          y + offset + radius * 0.08,
        );
        ctx.stroke();
      }
      const core = ctx.createRadialGradient(x - radius * 0.15, y + radius * 0.12, 0, x - radius * 0.15, y + radius * 0.12, radius * 0.48);
      core.addColorStop(0, 'rgba(254, 240, 138, 0.5)');
      core.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(x - radius * 0.15, y + radius * 0.12, radius * 0.48, 0, TAU);
      ctx.fill();
    }

    // Light and shadow shading.
    const shade = ctx.createRadialGradient(
      x - radius * 0.36,
      y - radius * 0.4,
      radius * 0.18,
      x,
      y,
      radius * 1.2,
    );
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
    shade.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.52)');
    ctx.fillStyle = shade;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();

    if (destination.kind === 'vault') {
      this.drawRingHalf(ctx, x, y, radius * 1.62, radius * 0.42, -0.32, '253, 230, 138', 0.85, radius * 0.12, 0, Math.PI);

      // Vault sigil.
      ctx.save();
      ctx.translate(x, y);
      ctx.shadowColor = 'rgba(253, 230, 138, 0.85)';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.86)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.34);
      ctx.lineTo(radius * 0.26, 0);
      ctx.lineTo(0, radius * 0.34);
      ctx.lineTo(-radius * 0.26, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.15);
      ctx.lineTo(radius * 0.11, 0);
      ctx.lineTo(0, radius * 0.15);
      ctx.lineTo(-radius * 0.11, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 251, 235, 0.72)';
      ctx.fill();
      ctx.restore();
    }

    if (destination.id === 'rune') {
      // Three rune shards on a tilted orbit.
      const orbitR = radius * 1.5;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.34);
      for (let i = 0; i < 3; i++) {
        const angle = animTime * 0.35 + i * (TAU / 3);
        const sx = Math.cos(angle) * orbitR;
        const sy = Math.sin(angle) * orbitR * 0.48;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(angle * 1.5);
        ctx.shadowColor = 'rgba(34, 211, 238, 0.9)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = 'rgba(165, 243, 252, 0.95)';
        ctx.beginPath();
        ctx.moveTo(0, -radius * 0.12);
        ctx.lineTo(radius * 0.075, 0);
        ctx.lineTo(0, radius * 0.12);
        ctx.lineTo(-radius * 0.075, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    if (destination.id === 'ember') {
      // A small ember moon.
      const moonAngle = animTime * 0.28 + 0.8;
      const moonX = x + Math.cos(moonAngle) * radius * 1.72;
      const moonY = y + Math.sin(moonAngle) * radius * 0.58;
      ctx.save();
      ctx.shadowColor = 'rgba(251, 113, 133, 0.9)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#fecdd3';
      ctx.beginPath();
      ctx.arc(moonX, moonY, radius * 0.11, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawRingHalf(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    tilt: number,
    rgb: string,
    alpha: number,
    lineWidth: number,
    start: number,
    end: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, start, end);
    ctx.strokeStyle = rgba(rgb, alpha);
    ctx.lineWidth = lineWidth;
    ctx.shadowColor = rgba(rgb, 0.6);
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.restore();
  }

  private drawStation(
    ctx: CanvasRenderingContext2D,
    destination: Destination,
    animTime: number,
  ): void {
    const { x, y } = destination.position;
    const r = destination.radius;

    ctx.save();
    ctx.translate(x, y);

    // Rotating outer beacon ring.
    ctx.save();
    ctx.rotate(animTime * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.18, 0, TAU);
    ctx.setLineDash([4, 13]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.6)';
    ctx.stroke();
    ctx.restore();

    // Main ring.
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, 0, TAU);
    ctx.lineWidth = r * 0.24;
    ctx.strokeStyle = '#3b1d8f';
    ctx.stroke();
    ctx.lineWidth = r * 0.075;
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.82)';
    ctx.stroke();

    // Four spokes, slowly rotating.
    ctx.save();
    ctx.rotate(animTime * 0.08);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * TAU) / 4);
      ctx.beginPath();
      ctx.moveTo(r * 0.16, 0);
      ctx.lineTo(r * 0.8, 0);
      ctx.lineWidth = r * 0.11;
      ctx.strokeStyle = '#4c1d95';
      ctx.stroke();
      ctx.lineWidth = r * 0.035;
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.65)';
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Core.
    const core = ctx.createRadialGradient(-r * 0.1, -r * 0.12, r * 0.02, 0, 0, r * 0.36);
    core.addColorStop(0, '#f5f3ff');
    core.addColorStop(0.35, '#a78bfa');
    core.addColorStop(0.8, '#4c1d95');
    core.addColorStop(1, '#1e1b4b');
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, TAU);
    ctx.fillStyle = core;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(221, 214, 254, 0.7)';
    ctx.stroke();

    // Docking lights.
    ctx.shadowColor = 'rgba(103, 232, 249, 0.9)';
    ctx.shadowBlur = 10;
    for (let i = 0; i < 8; i++) {
      const angle = animTime * 0.25 + (i * TAU) / 8;
      const px = Math.cos(angle) * r * 0.8;
      const py = Math.sin(angle) * r * 0.8;
      const blink = 0.55 + 0.45 * Math.sin(animTime * 2.2 + i * 1.4);
      ctx.fillStyle = i % 2 === 0 ? `rgba(103, 232, 249, ${0.45 + blink * 0.5})` : `rgba(253, 230, 138, ${0.35 + blink * 0.45})`;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.048, 0, TAU);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  private drawDestinationLabel(
    ctx: CanvasRenderingContext2D,
    destination: Destination,
    visited: boolean,
    nearby: boolean,
  ): void {
    const x = destination.position.x;
    const y = destination.position.y + destination.radius + (destination.kind === 'station' ? 48 : 42);
    const roleText = `${destination.tag.toUpperCase()}${visited ? '  ·  VISITED' : ''}`;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 16px ui-sans-serif, system-ui, sans-serif';
    const nameWidth = ctx.measureText(destination.name).width;
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    const roleWidth = ctx.measureText(roleText).width;

    const boxWidth = Math.max(nameWidth, roleWidth) + 30;
    const boxHeight = 50;
    const boxX = x - boxWidth / 2;
    const boxY = y;

    roundRectPath(ctx, boxX, boxY, boxWidth, boxHeight, 10);
    ctx.fillStyle = 'rgba(3, 7, 20, 0.8)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(destination.rgb, nearby ? 0.78 : 0.36);
    ctx.stroke();

    ctx.font = '800 16px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(destination.name, x, boxY + 17);

    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(destination.rgb, 0.96);
    ctx.fillText(roleText, x, boxY + 35);
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const particle of this.particles) {
      const lifeRatio = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.fillStyle = rgba(particle.rgb, lifeRatio * 0.4);
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size * (0.6 + lifeRatio * 0.6), 0, TAU);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 255, 255, ${lifeRatio * 0.35})`;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size * 0.36, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawShip(
    ctx: CanvasRenderingContext2D,
    ship: ShipState,
    animTime: number,
    reducedMotion: boolean,
  ): void {
    const speed = Math.hypot(ship.vx, ship.vy);
    const ratio = clamp(speed / SHIP.maxSpeed, 0, 1);

    ctx.save();
    ctx.translate(ship.x, ship.y);

    // Shield ring.
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(animTime * 3);
    ctx.beginPath();
    ctx.arc(0, 0, 28 + pulse * 2, 0, TAU);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = `rgba(103, 232, 249, ${0.2 + ratio * 0.28})`;
    ctx.stroke();

    if (!reducedMotion && ratio > 0.05) {
      ctx.beginPath();
      ctx.arc(0, 0, 32, animTime * 2.2, animTime * 2.2 + 1.1);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.5)';
      ctx.stroke();
    }

    ctx.rotate(ship.angle);

    // Engine flame.
    const flameLength = 12 + ratio * 24 + (reducedMotion ? 0 : Math.sin(animTime * 30) * 3);
    const flame = ctx.createLinearGradient(-14 - flameLength, 0, -12, 0);
    flame.addColorStop(0, 'rgba(251, 146, 60, 0)');
    flame.addColorStop(0.45, 'rgba(251, 191, 36, 0.78)');
    flame.addColorStop(1, 'rgba(224, 242, 254, 0.96)');
    ctx.beginPath();
    ctx.moveTo(-13, -4.5);
    ctx.lineTo(-14 - flameLength, 0);
    ctx.lineTo(-13, 4.5);
    ctx.closePath();
    ctx.fillStyle = flame;
    ctx.fill();

    // Hull.
    ctx.shadowColor = 'rgba(34, 211, 238, 0.9)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(21, 0);
    ctx.lineTo(3, -7);
    ctx.lineTo(-8, -13);
    ctx.lineTo(-13, -5);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-13, 5);
    ctx.lineTo(-8, 13);
    ctx.lineTo(3, 7);
    ctx.closePath();
    ctx.fillStyle = '#e0f2fe';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#67e8f9';
    ctx.stroke();

    // Wing accents.
    ctx.fillStyle = 'rgba(34, 211, 238, 0.78)';
    ctx.beginPath();
    ctx.moveTo(-9, -10.5);
    ctx.lineTo(-1, -6.5);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-11, -5.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9, 10.5);
    ctx.lineTo(-1, 6.5);
    ctx.lineTo(-5, 5);
    ctx.lineTo(-11, 5.5);
    ctx.closePath();
    ctx.fill();

    // Cockpit and engine light.
    ctx.beginPath();
    ctx.ellipse(4, 0, 5, 2.8, 0, 0, TAU);
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-11.5, 0, 2.6, 0, TAU);
    ctx.fillStyle = '#fde68a';
    ctx.fill();

    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(165, 243, 252, 0.85)';
    ctx.fillText('YOU', ship.x, ship.y + 46);
    ctx.restore();
  }

  private drawEdgeMarkers(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cam: Vec,
    animTime: number,
    frame: RenderFrame,
    reducedMotion: boolean,
  ): void {
    const margin = 56;

    for (const destination of DESTINATIONS) {
      const screenX = destination.position.x - cam.x + width / 2;
      const screenY = destination.position.y - cam.y + height / 2;

      // No edge marker when the world body itself is on screen.
      if (
        screenX > -destination.radius &&
        screenX < width + destination.radius &&
        screenY > -destination.radius &&
        screenY < height + destination.radius
      ) {
        continue;
      }

      const dx = screenX - width / 2;
      const dy = screenY - height / 2;
      const halfW = Math.max(16, width / 2 - margin);
      const halfH = Math.max(16, height / 2 - margin);
      const tx = Math.abs(dx) > 1e-6 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
      const ty = Math.abs(dy) > 1e-6 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY;
      const edge = Math.min(tx, ty);
      const px = width / 2 + dx * edge;
      const py = height / 2 + dy * edge;
      const angle = Math.atan2(dy, dx);
      const visited = frame.discovered.has(destination.id);
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(animTime * 3.4 + destination.position.x * 0.01);
      const distance = Math.hypot(
        destination.position.x - frame.ship.x,
        destination.position.y - frame.ship.y,
      );

      ctx.save();
      ctx.translate(px, py);
      ctx.globalAlpha = visited ? 0.68 : 0.96;

      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, TAU);
      ctx.fillStyle = 'rgba(3, 7, 20, 0.84)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = rgba(destination.rgb, 0.55 + pulse * 0.3);
      ctx.shadowColor = rgba(destination.rgb, 0.75);
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-2, -5.5);
      ctx.lineTo(0.5, 0);
      ctx.lineTo(-2, 5.5);
      ctx.closePath();
      ctx.fillStyle = rgba(destination.rgb, 0.96);
      ctx.fill();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
      ctx.shadowBlur = 4;
      ctx.fillStyle = rgba(destination.rgb, 0.94);
      ctx.fillText(formatDistance(distance), 0, 20);
      ctx.restore();
    }
  }
}
