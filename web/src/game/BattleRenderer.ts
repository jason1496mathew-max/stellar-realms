import {
  ARENA_BOTTOM,
  ARENA_TOP,
  BOSS_HP,
  BOSS_X,
  HEAVY_RECOIL,
  PLAYER_HP,
  PLAYER_X,
  SPECIAL_COST,
} from '../rules/boss.ts';
import type { BossBullet, FightEvent, FightState, PlayerBullet } from '../rules/boss.ts';
import { sfx } from './sfx.ts';

/**
 * Draws the real-time boss fight on a canvas.
 *
 * It only shows the state that `stepFight` already produced. It cannot change
 * who wins: the page runs the rules and records the action for each tick.
 */

const W = 960;
const H = 540;

interface Star {
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  max: number;
  life: number;
  color: string;
}

function rnd(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export class BattleRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly dpr: number;
  private readonly reduceMotion: boolean;
  private readonly background: HTMLCanvasElement;

  private raf = 0;
  private last = 0;
  private time = 0;

  private stars: Star[] = [];
  private particles: Particle[] = [];
  private floaters: Floater[] = [];
  private rings: Ring[] = [];

  private fight: FightState | null = null;

  private shake = 0;
  private flashBoss = 0;
  private flashPlayer = 0;
  private bossAlive = true;
  private playerAlive = true;
  private banner: { text: string; color: string; age: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    this.ctx = ctx;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    canvas.width = Math.round(W * this.dpr);
    canvas.height = Math.round(H * this.dpr);

    for (let i = 0; i < 140; i++) {
      this.stars.push({ x: rnd(0, W), y: rnd(0, H), z: rnd(0.2, 1), phase: rnd(0, Math.PI * 2) });
    }
    this.background = this.buildBackground();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Stop the animation loop. Call when the page unmounts. */
  destroy(): void {
    cancelAnimationFrame(this.raf);
  }

  /** Back to a fresh fight with no effects. */
  reset(): void {
    this.particles = [];
    this.floaters = [];
    this.rings = [];
    this.shake = 0;
    this.flashBoss = 0;
    this.flashPlayer = 0;
    this.bossAlive = true;
    this.playerAlive = true;
    this.banner = null;
    this.fight = null;
  }

  /** The fight state that `stepFight` updates in place. */
  setFight(fight: FightState): void {
    this.fight = fight;
  }

  /** Turn the events of the last tick into sound and effects. */
  pushEvents(events: FightEvent[]): void {
    for (const e of events) {
      if (e.type === 'playerFire') {
        sfx(e.kind === 2 ? 'enemy' : 'laser');
        if (e.kind === 2) this.addShake(4);
        if (e.kind === 3) this.addShake(8);
        const sx = PLAYER_X + 30;
        this.sparks(sx, e.y, e.kind === 1 ? '#67e8f9' : e.kind === 2 ? '#fbbf24' : '#f0abfc', 10);
      } else if (e.type === 'bossFire') {
        sfx('charge');
      } else if (e.type === 'bossHit') {
        sfx('hit');
        this.flashBoss = 1;
        this.addShake(e.kind === 3 ? 18 : e.kind === 2 ? 10 : 5);
        this.sparks(BOSS_X, e.y, e.kind === 1 ? '#67e8f9' : e.kind === 2 ? '#fbbf24' : '#f0abfc', 22);
        this.floaters.push({
          x: BOSS_X - 40,
          y: e.y - 40,
          text: e.points > 0 ? `-${e.damage}  +${e.points}` : `-${e.damage}`,
          color: e.kind === 1 ? '#67e8f9' : e.kind === 2 ? '#fde68a' : '#f0abfc',
          size: e.kind === 3 ? 40 : 30,
          life: 1,
        });
      } else if (e.type === 'playerHit') {
        sfx('hit');
        this.flashPlayer = 1;
        this.addShake(e.kind === 2 ? 18 : 8);
        this.sparks(PLAYER_X + 10, e.y, e.kind === 2 ? '#ff4d6d' : '#fbbf24', e.kind === 2 ? 30 : 14);
        this.floaters.push({
          x: PLAYER_X + 40,
          y: e.y - 40,
          text: `-${e.damage}`,
          color: '#fb7185',
          size: e.kind === 2 ? 38 : 28,
          life: 1,
        });
      } else if (e.type === 'bossDown') {
        this.explodeBoss();
      } else if (e.type === 'playerDown') {
        this.explodePlayer();
      }
    }
  }

  private explodeBoss(): void {
    sfx('boom');
    for (let i = 0; i < 8; i++) {
      const x = BOSS_X + rnd(-70, 70);
      const y = (this.fight?.bossY ?? 270) + rnd(-60, 60);
      this.sparks(x, y, i % 2 ? '#fbbf24' : '#fb7185', 20);
      this.rings.push({ x, y, r: 6, max: rnd(50, 90), life: 0.5, color: '251, 191, 36' });
    }
    this.bossAlive = false;
    this.sparks(BOSS_X, this.fight?.bossY ?? 270, '#ffffff', 50);
    this.addShake(24);
    sfx('win');
    this.banner = { text: 'WARDEN DEFEATED', color: '#fde68a', age: 0 };
  }

  private explodePlayer(): void {
    sfx('boom');
    this.sparks(PLAYER_X, this.fight?.playerY ?? 270, '#fb7185', 40);
    this.addShake(22);
    this.playerAlive = false;
    sfx('lose');
    this.banner = { text: 'YOU FELL', color: '#fda4af', age: 0 };
  }

  private addShake(amount: number): void {
    if (this.reduceMotion) return;
    this.shake = Math.min(26, Math.max(this.shake, amount));
  }

  private sparks(x: number, y: number, color: string, count: number): void {
    const n = this.reduceMotion ? Math.ceil(count / 3) : count;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      const s = rnd(60, 300);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rnd(0.25, 0.6),
        max: 0.6,
        size: rnd(1.5, 4),
        color,
      });
    }
  }

  // ------------------------------------------------------------------ update

  private frame = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.update(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  private update(dt: number): void {
    this.time += dt;
    this.shake *= Math.exp(-dt * 9);
    this.flashBoss = Math.max(0, this.flashBoss - dt * 4);
    this.flashPlayer = Math.max(0, this.flashPlayer - dt * 4);

    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2;
      p.vy *= 1 - dt * 2;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const f of this.floaters) {
      f.y -= 38 * dt;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);

    for (const r of this.rings) {
      r.life -= dt;
      r.r += (r.max / 0.5) * dt;
    }
    this.rings = this.rings.filter((r) => r.life > 0 && r.r < r.max * 1.4);

    for (const s of this.stars) {
      s.x -= 6 * s.z * dt;
      if (s.x < 0) {
        s.x += W;
        s.y = rnd(0, H);
      }
    }

    if (this.banner) this.banner.age += dt;
  }

  // -------------------------------------------------------------------- draw

  private buildBackground(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = Math.round(W * this.dpr);
    c.height = Math.round(H * this.dpr);
    const g = c.getContext('2d');
    if (!g) return c;
    g.scale(this.dpr, this.dpr);

    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#02030c');
    sky.addColorStop(1, '#14061a');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    const nebula = (x: number, y: number, r: number, color: string): void => {
      const n = g.createRadialGradient(x, y, 0, x, y, r);
      n.addColorStop(0, color);
      n.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = n;
      g.fillRect(0, 0, W, H);
    };
    nebula(200, 120, 360, 'rgba(76, 29, 149, 0.35)');
    nebula(820, 90, 300, 'rgba(8, 145, 178, 0.22)');
    nebula(520, 330, 380, 'rgba(159, 18, 57, 0.2)');

    // The burning planet the fight takes place above.
    const cx = 500;
    const cy = 880;
    const r = 470;
    g.save();
    g.shadowColor = 'rgba(251, 113, 133, 0.9)';
    g.shadowBlur = 60;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = '#12040a';
    g.fill();
    g.restore();
    const surface = g.createRadialGradient(cx, cy - r * 0.9, 20, cx, cy, r);
    surface.addColorStop(0, '#7f1d3a');
    surface.addColorStop(0.35, '#3b0d1c');
    surface.addColorStop(1, '#0d0308');
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = surface;
    g.fill();
    g.strokeStyle = 'rgba(253, 164, 175, 0.9)';
    g.lineWidth = 3;
    g.stroke();
    return c;
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(this.background, 0, 0, W, H);

    ctx.save();
    if (this.shake > 0.3) {
      ctx.translate(rnd(-this.shake, this.shake), rnd(-this.shake, this.shake));
    }

    this.drawStars(ctx);
    this.drawLanes(ctx);

    const f = this.fight;
    if (f) {
      if (this.bossAlive) this.drawBoss(ctx, f.bossY);
      if (this.playerAlive) this.drawPlayer(ctx, f.playerY);
      for (const b of f.playerBullets) this.drawPlayerBullet(ctx, b);
      for (const b of f.bossBullets) this.drawBossBullet(ctx, b);
    }
    this.drawEffects(ctx);
    ctx.restore();

    if (f) this.drawHud(ctx, f);
    this.drawBanner(ctx);
  }

  private drawStars(ctx: CanvasRenderingContext2D): void {
    for (const s of this.stars) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * 1.5 + s.phase));
      ctx.fillStyle = `rgba(226, 232, 240, ${(a * s.z).toFixed(3)})`;
      ctx.fillRect(s.x, s.y, 1 + s.z, 1 + s.z);
    }
  }

  private drawLanes(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 10]);
    ctx.beginPath();
    ctx.moveTo(0, ARENA_TOP - 10);
    ctx.lineTo(W, ARENA_TOP - 10);
    ctx.moveTo(0, ARENA_BOTTOM + 10);
    ctx.lineTo(W, ARENA_BOTTOM + 10);
    ctx.stroke();
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, y: number): void {
    ctx.save();
    ctx.translate(PLAYER_X, y);
    ctx.scale(0.62, 0.62);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flame = 26 + Math.random() * 14;
    const fg = ctx.createLinearGradient(-30, 0, -30 - flame, 0);
    fg.addColorStop(0, 'rgba(125, 211, 252, 0.95)');
    fg.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-28, -8);
    ctx.lineTo(-30 - flame, 0);
    ctx.lineTo(-28, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const hull = (): void => {
      ctx.beginPath();
      ctx.moveTo(58, 0);
      ctx.lineTo(-10, -14);
      ctx.lineTo(-38, -44);
      ctx.lineTo(-26, -10);
      ctx.lineTo(-34, 0);
      ctx.lineTo(-26, 10);
      ctx.lineTo(-38, 44);
      ctx.lineTo(-10, 14);
      ctx.closePath();
    };
    const body = ctx.createLinearGradient(-38, 0, 58, 0);
    body.addColorStop(0, '#0c4a6e');
    body.addColorStop(0.55, '#38bdf8');
    body.addColorStop(1, '#f0f9ff');
    hull();
    ctx.fillStyle = body;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#bae6fd';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(14, 0, 16, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#071526';
    ctx.fill();

    if (this.flashPlayer > 0) {
      hull();
      ctx.fillStyle = `rgba(255, 70, 70, ${(this.flashPlayer * 0.75).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBoss(ctx: CanvasRenderingContext2D, y: number): void {
    ctx.save();
    ctx.translate(BOSS_X, y);
    ctx.scale(0.65, 0.65);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = '#fb7185';
    ctx.shadowBlur = 16;
    ctx.rotate(this.time * 0.45);
    ctx.strokeStyle = '#be123c';
    ctx.lineWidth = 8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, 122, i * 2.094, i * 2.094 + 1.3);
      ctx.stroke();
    }
    ctx.restore();

    const hex = (r: number): void => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    const core = ctx.createRadialGradient(-14, -14, 6, 0, 0, 78);
    core.addColorStop(0, '#5b2442');
    core.addColorStop(1, '#14060f');
    hex(76);
    ctx.fillStyle = core;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fb7185';
    ctx.stroke();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = 34 + Math.sin(this.time * 3) * 3;
    const eg = ctx.createRadialGradient(-12, 0, 2, -12, 0, glow);
    eg.addColorStop(0, 'rgba(244, 114, 182, 0.95)');
    eg.addColorStop(1, 'rgba(244, 114, 182, 0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(-12, 0, glow, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(-12, 0, 26, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgb(244, 114, 182)';
    ctx.fill();

    if (this.flashBoss > 0) {
      hex(76);
      ctx.fillStyle = `rgba(255, 255, 255, ${(this.flashBoss * 0.8).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPlayerBullet(ctx: CanvasRenderingContext2D, b: PlayerBullet): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (b.kind === 2) {
      const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 22);
      g.addColorStop(0, 'rgba(255, 255, 255, 1)');
      g.addColorStop(0.4, 'rgba(251, 191, 36, 0.95)');
      g.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 22, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.kind === 3) {
      const g = ctx.createLinearGradient(b.x - 60, 0, b.x + 20, 0);
      g.addColorStop(0, 'rgba(240, 171, 252, 0)');
      g.addColorStop(1, 'rgba(255, 255, 255, 1)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#f0abfc';
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.moveTo(b.x - 60, b.y);
      ctx.lineTo(b.x + 10, b.y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#67e8f9';
      ctx.shadowColor = '#67e8f9';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x - 26, b.y);
      ctx.lineTo(b.x + 6, b.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBossBullet(ctx: CanvasRenderingContext2D, b: BossBullet): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (b.kind === 2) {
      const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 26);
      g.addColorStop(0, 'rgba(255, 255, 255, 1)');
      g.addColorStop(0.35, 'rgba(255, 70, 100, 0.95)');
      g.addColorStop(1, 'rgba(255, 70, 100, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 26, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#fbbf24';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x + 20, b.y);
      ctx.lineTo(b.x - 6, b.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawEffects(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      ctx.strokeStyle = `rgba(${r.color}, ${Math.max(0, Math.min(1, r.life * 2)).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.restore();

    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      const a = Math.max(0, Math.min(1, f.life * 1.6));
      ctx.font = `800 ${f.size}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = `rgba(2, 6, 23, ${a.toFixed(3)})`;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.globalAlpha = a;
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }

  private bar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    value: number,
    max: number,
    colorA: string,
    colorB: string,
    fromRight: boolean,
  ): void {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
    roundedRect(ctx, x - 3, y - 3, w + 6, h + 6, 6);
    ctx.fill();
    const fillW = (Math.max(0, value) / max) * w;
    const sx = fromRight ? x + w - fillW : x;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, colorA);
    g.addColorStop(1, colorB);
    ctx.fillStyle = g;
    ctx.fillRect(sx, y, fillW, h);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
    ctx.fillRect(x + (fromRight ? w - (max / 2 / max) * w : 0) - 1, y, 2, h);
  }

  private drawHud(ctx: CanvasRenderingContext2D, f: FightState): void {
    const barW = 280;
    ctx.textBaseline = 'alphabetic';

    ctx.textAlign = 'left';
    ctx.font = '700 13px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('YOU', 24, 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`${f.playerHp} / ${PLAYER_HP}`, 24 + barW, 26);
    this.bar(ctx, 24, 34, barW, 16, f.playerHp, PLAYER_HP, '#22d3ee', '#34d399', false);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fecdd3';
    ctx.fillText('THE REALM WARDEN', W - 24 - barW, 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`${f.bossHp} / ${BOSS_HP}`, W - 24, 26);
    this.bar(ctx, W - 24 - barW, 34, barW, 16, f.bossHp, BOSS_HP, '#fb7185', '#f97316', true);

    // Points and recoil in the centre.
    ctx.textAlign = 'center';
    ctx.font = '700 13px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = f.points >= SPECIAL_COST ? '#f0abfc' : '#cbd5e1';
    ctx.fillText(
      `POINTS ${f.points} / ${SPECIAL_COST}${f.points >= SPECIAL_COST ? '  SPECIAL READY' : ''}`,
      W / 2,
      24,
    );
    const rw = 180;
    const rx = W / 2 - rw / 2;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
    roundedRect(ctx, rx - 2, 33, rw + 4, 12, 4);
    ctx.fill();
    if (f.recoil > 0) {
      const frac = Math.min(1, f.recoil / HEAVY_RECOIL);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(rx, 35, rw * frac, 8);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText('RECOIL', W / 2, 58);
    } else {
      ctx.fillStyle = '#34d399';
      ctx.fillRect(rx, 35, rw, 8);
    }
  }

  private drawBanner(ctx: CanvasRenderingContext2D): void {
    if (!this.banner) return;
    const t = Math.min(1, this.banner.age * 2.2);
    ctx.save();
    ctx.globalAlpha = t;
    ctx.textAlign = 'center';
    ctx.font = `900 ${Math.round(52 + (1 - t) * 26)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
    ctx.strokeText(this.banner.text, W / 2, 280);
    ctx.shadowColor = this.banner.color;
    ctx.shadowBlur = 30;
    ctx.fillStyle = this.banner.color;
    ctx.fillText(this.banner.text, W / 2, 280);
    ctx.restore();
  }
}
