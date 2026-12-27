import { ATTACK, BOSS_HP, MAX_MOVES, PLAYER_HP } from '../rules/boss.ts';
import type { BossIntent, BossStep } from '../rules/boss.ts';
import { sfx } from './sfx.ts';

/**
 * Draws and animates the boss fight on a canvas.
 *
 * It only shows what the rules already decided: the page runs `simulateBoss`
 * and hands each resulting step to `playTurn`. Nothing here can change who wins.
 */

const W = 960;
const H = 540;
const PLAYER = { x: 190, y: 340 };
const BOSS = { x: 745, y: 285 };
const CANNON_Y = 50;
const CANNON_X = -134;

type BattleState = 'idle' | 'busy' | 'won' | 'lost';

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

interface Projectile {
  kind: 'player' | 'strike' | 'heavy';
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  onHit: () => void;
}

interface Timer {
  at: number;
  fn: () => void;
}

export interface TurnOutcome {
  won: boolean;
  lost: boolean;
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
  private projectiles: Projectile[] = [];
  private timers: Timer[] = [];

  private state: BattleState = 'idle';
  private intent: BossIntent | null = null;
  private intentLevel = 0;
  private turn = 0;

  private shake = 0;
  private flashBoss = 0;
  private flashPlayer = 0;
  private shieldTarget = 0;
  private shieldAlpha = 0;
  private shieldFlash = 0;

  private bossHpTarget = BOSS_HP;
  private bossHpShown = BOSS_HP;
  private bossHpGhost = BOSS_HP;
  private playerHpTarget = PLAYER_HP;
  private playerHpShown = PLAYER_HP;
  private playerHpGhost = PLAYER_HP;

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
    this.timers = [];
    this.projectiles = [];
  }

  get busy(): boolean {
    return this.state === 'busy';
  }

  /** Back to a fresh fight at full health. */
  reset(): void {
    this.timers = [];
    this.projectiles = [];
    this.particles = [];
    this.floaters = [];
    this.rings = [];
    this.state = 'idle';
    this.intent = null;
    this.intentLevel = 0;
    this.turn = 0;
    this.shake = 0;
    this.flashBoss = 0;
    this.flashPlayer = 0;
    this.shieldTarget = 0;
    this.shieldAlpha = 0;
    this.shieldFlash = 0;
    this.bossHpTarget = this.bossHpShown = this.bossHpGhost = BOSS_HP;
    this.playerHpTarget = this.playerHpShown = this.playerHpGhost = PLAYER_HP;
    this.bossAlive = true;
    this.playerAlive = true;
    this.banner = null;
  }

  /** What the boss is charging for the next turn, or null when nothing is shown. */
  setIntent(intent: BossIntent | null): void {
    if (intent === 'heavy' && this.intent !== 'heavy') sfx('charge');
    this.intent = intent;
  }

  /** Jump the scene to a fight that already has moves (used by the replay). */
  setTurn(turn: number): void {
    this.turn = turn;
  }

  /** Play one turn of the fight. Resolves when the animation has finished. */
  playTurn(step: BossStep, outcome: TurnOutcome): Promise<void> {
    return new Promise((resolve) => {
      this.state = 'busy';
      this.turn = step.turn + 1;
      this.intent = null;

      const finish = (delay: number): void => {
        this.after(delay, () => {
          this.state = outcome.won ? 'won' : outcome.lost ? 'lost' : 'idle';
          resolve();
        });
      };

      const afterBossShot = (): void => {
        if (outcome.lost) {
          this.after(0.25, () => this.explodePlayer());
          finish(2.4);
        } else {
          finish(0.55);
        }
      };

      if (step.move === ATTACK) {
        this.firePlayerBolts(() => this.hitBoss(step));
        if (outcome.won) {
          this.after(0.5, () => this.explodeBoss());
          finish(3);
        } else {
          this.after(0.85, () => this.fireBoss(step, false, afterBossShot));
        }
      } else {
        sfx('shield');
        this.shieldTarget = 1;
        this.after(0.5, () =>
          this.fireBoss(step, true, () => {
            this.after(0.35, () => {
              this.shieldTarget = 0;
            });
            afterBossShot();
          }),
        );
      }
    });
  }

  // ---------------------------------------------------------------- timeline

  private after(seconds: number, fn: () => void): void {
    this.timers.push({ at: seconds, fn });
  }

  private firePlayerBolts(onFirstHit: () => void): void {
    sfx('laser');
    const sx = PLAYER.x + 58;
    const make = (dy: number, hit: () => void): Projectile => ({
      kind: 'player',
      sx,
      sy: PLAYER.y + dy,
      tx: BOSS.x - 112,
      ty: BOSS.y + dy * 2,
      t: 0,
      dur: 0.3,
      onHit: hit,
    });
    this.projectiles.push(make(-9, onFirstHit));
    this.after(0.08, () => {
      sfx('laser');
      this.projectiles.push(make(9, () => this.sparks(BOSS.x - 112, BOSS.y + 18, '#67e8f9', 8)));
    });
  }

  private hitBoss(step: BossStep): void {
    sfx('hit');
    this.bossHpTarget = step.bossHpAfter;
    this.flashBoss = 1;
    this.addShake(8);
    this.sparks(BOSS.x - 112, BOSS.y, '#e0f2fe', 22);
    this.floaters.push({
      x: BOSS.x - 40,
      y: BOSS.y - 60,
      text: `-${step.bossDamage}`,
      color: '#67e8f9',
      size: 34,
      life: 1.1,
    });
  }

  private fireBoss(step: BossStep, blocked: boolean, onImpact: () => void): void {
    const tx = blocked ? PLAYER.x + 84 : PLAYER.x + 30;
    const ty = PLAYER.y;

    const impact = (): void => {
      this.playerHpTarget = step.playerHpAfter;
      if (blocked) {
        sfx('shield');
        this.shieldFlash = 1;
        this.addShake(step.heavy ? 8 : 3);
        this.sparks(tx, ty, '#7dd3fc', step.heavy ? 26 : 12);
        this.rings.push({ x: tx, y: ty, r: 10, max: 70, life: 0.4, color: '125, 211, 252' });
        this.floaters.push({
          x: PLAYER.x + 60,
          y: PLAYER.y - 70,
          text: `Blocked -${step.playerDamage}`,
          color: '#7dd3fc',
          size: 26,
          life: 1.1,
        });
      } else {
        sfx('hit');
        this.flashPlayer = 1;
        this.addShake(step.heavy ? 20 : 9);
        this.sparks(tx, ty, step.heavy ? '#ff6b6b' : '#fbbf24', step.heavy ? 36 : 16);
        this.floaters.push({
          x: PLAYER.x + 30,
          y: PLAYER.y - 70,
          text: `-${step.playerDamage}`,
          color: '#fb7185',
          size: step.heavy ? 44 : 32,
          life: 1.2,
        });
      }
      onImpact();
    };

    this.intent = null;
    if (step.heavy) {
      sfx('enemy');
      this.projectiles.push({
        kind: 'heavy',
        sx: BOSS.x + CANNON_X,
        sy: BOSS.y,
        tx,
        ty,
        t: 0,
        dur: 0.7,
        onHit: impact,
      });
    } else {
      for (let i = 0; i < 3; i++) {
        const fromTop = i % 2 === 0;
        this.after(i * 0.1, () => {
          sfx('enemy');
          this.projectiles.push({
            kind: 'strike',
            sx: BOSS.x + CANNON_X,
            sy: BOSS.y + (fromTop ? -CANNON_Y : CANNON_Y),
            tx,
            ty: ty + (i - 1) * 14,
            t: 0,
            dur: 0.42,
            onHit: i === 2 ? impact : () => this.sparks(tx, ty, '#fbbf24', 6),
          });
        });
      }
    }
  }

  private explodeBoss(): void {
    sfx('boom');
    this.bossHpTarget = 0;
    for (let i = 0; i < 10; i++) {
      this.after(i * 0.1, () => {
        const x = BOSS.x + rnd(-90, 90);
        const y = BOSS.y + rnd(-80, 80);
        this.sparks(x, y, i % 2 ? '#fbbf24' : '#fb7185', 22);
        this.rings.push({ x, y, r: 6, max: rnd(50, 90), life: 0.5, color: '251, 191, 36' });
        this.addShake(10);
      });
    }
    this.after(1.15, () => {
      this.bossAlive = false;
      sfx('boom');
      this.sparks(BOSS.x, BOSS.y, '#ffffff', 70);
      this.rings.push({ x: BOSS.x, y: BOSS.y, r: 10, max: 420, life: 1.1, color: '255, 255, 255' });
      this.addShake(26);
    });
    this.after(1.5, () => {
      sfx('win');
      this.banner = { text: 'WARDEN DEFEATED', color: '#fde68a', age: 0 };
    });
  }

  private explodePlayer(): void {
    sfx('boom');
    this.sparks(PLAYER.x, PLAYER.y, '#fb7185', 50);
    this.rings.push({ x: PLAYER.x, y: PLAYER.y, r: 10, max: 260, life: 0.9, color: '251, 113, 133' });
    this.addShake(24);
    this.playerAlive = false;
    this.shieldTarget = 0;
    this.after(0.9, () => {
      sfx('lose');
      this.banner = { text: 'YOU FELL', color: '#fda4af', age: 0 };
    });
  }

  // ----------------------------------------------------------------- effects

  private addShake(amount: number): void {
    if (this.reduceMotion) return;
    this.shake = Math.min(30, Math.max(this.shake, amount));
  }

  private sparks(x: number, y: number, color: string, count: number): void {
    const n = this.reduceMotion ? Math.ceil(count / 3) : count;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      const s = rnd(60, 340);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rnd(0.3, 0.8),
        max: 0.8,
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

    // Timers run in the order they were added. A timer may add new timers.
    const due: Timer[] = [];
    const waiting: Timer[] = [];
    for (const t of this.timers) {
      t.at -= dt;
      (t.at <= 0 ? due : waiting).push(t);
    }
    this.timers = waiting;
    for (const t of due) t.fn();

    const ease = Math.min(1, dt * 10);
    this.bossHpShown += (this.bossHpTarget - this.bossHpShown) * ease;
    this.playerHpShown += (this.playerHpTarget - this.playerHpShown) * ease;
    if (this.bossHpGhost > this.bossHpShown) {
      this.bossHpGhost = Math.max(this.bossHpShown, this.bossHpGhost - 55 * dt);
    } else this.bossHpGhost = this.bossHpShown;
    if (this.playerHpGhost > this.playerHpShown) {
      this.playerHpGhost = Math.max(this.playerHpShown, this.playerHpGhost - 55 * dt);
    } else this.playerHpGhost = this.playerHpShown;

    const levelTarget = this.intent === 'heavy' ? 1 : this.intent === 'strike' ? 0.45 : 0;
    this.intentLevel += (levelTarget - this.intentLevel) * Math.min(1, dt * 5);

    this.shake *= Math.exp(-dt * 9);
    this.flashBoss = Math.max(0, this.flashBoss - dt * 4);
    this.flashPlayer = Math.max(0, this.flashPlayer - dt * 4);
    this.shieldFlash = Math.max(0, this.shieldFlash - dt * 3.5);
    this.shieldAlpha += (this.shieldTarget - this.shieldAlpha) * Math.min(1, dt * 9);

    for (const p of this.projectiles) p.t += dt;
    const arrived = this.projectiles.filter((p) => p.t >= p.dur);
    this.projectiles = this.projectiles.filter((p) => p.t < p.dur);
    for (const p of arrived) p.onHit();
    for (const p of this.projectiles) {
      if (p.kind === 'heavy' && Math.random() < 0.8) {
        const f = p.t / p.dur;
        this.particles.push({
          x: p.sx + (p.tx - p.sx) * f * f,
          y: p.sy + (p.ty - p.sy) * f * f,
          vx: rnd(-30, 30),
          vy: rnd(-30, 30),
          life: 0.35,
          max: 0.35,
          size: rnd(3, 7),
          color: '#ff4d6d',
        });
      }
    }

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
    g.save();
    g.beginPath();
    g.arc(cx, cy, r - 2, 0, Math.PI * 2);
    g.clip();
    g.strokeStyle = 'rgba(251, 146, 60, 0.18)';
    for (let i = 0; i < 6; i++) {
      g.lineWidth = rnd(2, 6);
      g.beginPath();
      g.ellipse(cx + rnd(-60, 60), cy - r + 30 + i * 22, r * 0.85, 40 + i * 9, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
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
    if (this.bossAlive) this.drawBoss(ctx);
    if (this.playerAlive) this.drawPlayer(ctx);
    this.drawProjectiles(ctx);
    this.drawEffects(ctx);
    ctx.restore();

    this.drawWarning(ctx);
    this.drawHud(ctx);
    this.drawIntent(ctx);
    this.drawBanner(ctx);
  }

  private drawStars(ctx: CanvasRenderingContext2D): void {
    for (const s of this.stars) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * 1.5 + s.phase));
      ctx.fillStyle = `rgba(226, 232, 240, ${(a * s.z).toFixed(3)})`;
      ctx.fillRect(s.x, s.y, 1 + s.z, 1 + s.z);
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const bob = Math.sin(this.time * 1.8) * 5;
    ctx.save();
    ctx.translate(PLAYER.x, PLAYER.y + bob);

    // Engine flame.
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
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#bae6fd';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(14, 0, 16, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#071526';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(18, -2, 7, 2.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.8)';
    ctx.fill();

    if (this.flashPlayer > 0) {
      hull();
      ctx.fillStyle = `rgba(255, 70, 70, ${(this.flashPlayer * 0.75).toFixed(3)})`;
      ctx.fill();
    }

    if (this.shieldAlpha > 0.02) this.drawShield(ctx);
    ctx.restore();
  }

  private drawShield(ctx: CanvasRenderingContext2D): void {
    const a = this.shieldAlpha;
    const pulse = 0.85 + 0.15 * Math.sin(this.time * 8);
    const cx = 24;
    const r = 88;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fill = ctx.createRadialGradient(cx, 0, r * 0.3, cx, 0, r);
    fill.addColorStop(0, 'rgba(56, 189, 248, 0)');
    fill.addColorStop(1, `rgba(56, 189, 248, ${(0.32 * a + this.shieldFlash * 0.4).toFixed(3)})`);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(125, 211, 252, ${(0.9 * a * pulse).toFixed(3)})`;
    ctx.lineWidth = 2.5 + this.shieldFlash * 4;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i + Math.PI / 6;
      const px = cx + Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  private drawBoss(ctx: CanvasRenderingContext2D): void {
    const bob = Math.sin(this.time * 1.2) * 7;
    const level = this.intentLevel;
    const heavy = this.intent === 'heavy';
    const eye = heavy ? '255, 42, 77' : level > 0.2 ? '251, 191, 36' : '244, 114, 182';

    ctx.save();
    ctx.translate(BOSS.x, BOSS.y + bob);

    // Rotating rings.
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
    ctx.rotate(-this.time * 0.9);
    ctx.strokeStyle = 'rgba(253, 164, 175, 0.65)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, 100, i * 1.571, i * 1.571 + 0.8);
      ctx.stroke();
    }
    ctx.restore();

    // Crown spikes and cannons.
    ctx.fillStyle = '#2a1020';
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-34, dir * 68);
      ctx.lineTo(0, dir * 128);
      ctx.lineTo(38, dir * 68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      roundedRect(ctx, CANNON_X + 12, dir * CANNON_Y - 9, 78, 18, 6);
      ctx.fill();
      ctx.stroke();
      roundedRect(ctx, CANNON_X, dir * CANNON_Y - 12, 22, 24, 5);
      ctx.fillStyle = '#3b1530';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2a1020';
    }

    // Hexagonal core.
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
    ctx.strokeStyle = 'rgba(253, 164, 175, 0.25)';
    ctx.lineWidth = 1.5;
    hex(56);
    ctx.stroke();

    // The eye follows the player and glows with the intent.
    const glow = 34 + level * 22 + Math.sin(this.time * (heavy ? 10 : 3)) * 3;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const eg = ctx.createRadialGradient(-12, 0, 2, -12, 0, glow);
    eg.addColorStop(0, `rgba(${eye}, 0.95)`);
    eg.addColorStop(1, `rgba(${eye}, 0)`);
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(-12, 0, glow, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(-12, 0, 26, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${eye})`;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-18, 0, 5, 15, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#12020a';
    ctx.fill();

    // Charge orbs at the cannon tips.
    if (level > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const orb = heavy ? '255, 60, 90' : '251, 191, 36';
      for (const dir of [-1, 1]) {
        const rad = 4 + level * 22 * (heavy ? 1 : 0.7);
        const og = ctx.createRadialGradient(CANNON_X - 4, dir * CANNON_Y, 1, CANNON_X - 4, dir * CANNON_Y, rad);
        og.addColorStop(0, `rgba(255, 255, 255, 0.95)`);
        og.addColorStop(0.3, `rgba(${orb}, 0.9)`);
        og.addColorStop(1, `rgba(${orb}, 0)`);
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(CANNON_X - 4, dir * CANNON_Y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (this.flashBoss > 0) {
      hex(76);
      ctx.fillStyle = `rgba(255, 255, 255, ${(this.flashBoss * 0.8).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.projectiles) {
      const f = Math.min(1, p.t / p.dur);
      const e = p.kind === 'heavy' ? f * f : f;
      const x = p.sx + (p.tx - p.sx) * e;
      const y = p.sy + (p.ty - p.sy) * e;
      if (p.kind === 'heavy') {
        const rad = 14 + 12 * f;
        const g = ctx.createRadialGradient(x, y, 1, x, y, rad * 1.8);
        g.addColorStop(0, 'rgba(255, 255, 255, 1)');
        g.addColorStop(0.35, 'rgba(255, 70, 100, 0.95)');
        g.addColorStop(1, 'rgba(255, 70, 100, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, rad * 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const dirX = Math.sign(p.tx - p.sx) || 1;
        const len = p.kind === 'player' ? 46 : 30;
        ctx.lineCap = 'round';
        ctx.strokeStyle = p.kind === 'player' ? '#67e8f9' : '#fbbf24';
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 14;
        ctx.lineWidth = p.kind === 'player' ? 5 : 4;
        ctx.beginPath();
        ctx.moveTo(x - dirX * len, y - ((p.ty - p.sy) / (Math.abs(p.tx - p.sx) || 1)) * len);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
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

  private drawWarning(ctx: CanvasRenderingContext2D): void {
    if (this.intent !== 'heavy' || this.state !== 'idle') return;
    const a = 0.1 + 0.08 * Math.sin(this.time * 7);
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, 'rgba(255, 30, 60, 0)');
    g.addColorStop(1, `rgba(255, 30, 60, ${a.toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  private bar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    shown: number,
    ghost: number,
    max: number,
    unit: number,
    colorA: string,
    colorB: string,
    fromRight: boolean,
  ): void {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
    roundedRect(ctx, x - 3, y - 3, w + 6, h + 6, 6);
    ctx.fill();
    const fillW = (v: number): number => (Math.max(0, v) / max) * w;
    const start = (width: number): number => (fromRight ? x + w - width : x);

    ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.fillRect(start(fillW(ghost)), y, fillW(ghost), h);
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, colorA);
    g.addColorStop(1, colorB);
    ctx.fillStyle = g;
    ctx.fillRect(start(fillW(shown)), y, fillW(shown), h);

    ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.lineWidth = 2;
    for (let v = unit; v < max; v += unit) {
      const px = x + (v / max) * w;
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px, y + h);
      ctx.stroke();
    }
  }

  private drawHud(ctx: CanvasRenderingContext2D): void {
    const barW = 300;
    ctx.textBaseline = 'alphabetic';

    ctx.textAlign = 'left';
    ctx.font = '700 13px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('YOU', 24, 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`${Math.round(this.playerHpShown)} / ${PLAYER_HP}`, 24 + barW, 26);
    this.bar(ctx, 24, 34, barW, 16, this.playerHpShown, this.playerHpGhost, PLAYER_HP, 10, '#22d3ee', '#34d399', false);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fecdd3';
    ctx.fillText('THE REALM WARDEN', W - 24 - barW, 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`${Math.round(this.bossHpShown)} / ${BOSS_HP}`, W - 24, 26);
    this.bar(ctx, W - 24 - barW, 34, barW, 16, this.bossHpShown, this.bossHpGhost, BOSS_HP, 20, '#fb7185', '#f97316', true);

    // Turn counter: one pip per allowed turn.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 13px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(`TURN ${Math.min(this.turn + (this.state === 'idle' ? 1 : 0), MAX_MOVES)} OF ${MAX_MOVES}`, W / 2, 26);
    const pip = 11;
    const gap = 4;
    const total = MAX_MOVES * pip + (MAX_MOVES - 1) * gap;
    for (let i = 0; i < MAX_MOVES; i++) {
      const px = W / 2 - total / 2 + i * (pip + gap);
      const used = i < this.turn;
      ctx.fillStyle = used ? '#67e8f9' : 'rgba(148, 163, 184, 0.28)';
      roundedRect(ctx, px, 36, pip, 12, 3);
      ctx.fill();
    }
  }

  private drawIntent(ctx: CanvasRenderingContext2D): void {
    if (!this.intent || this.state !== 'idle' || !this.bossAlive) return;
    const heavy = this.intent === 'heavy';
    const title = heavy ? 'HEAVY STRIKE' : 'STRIKE';
    const sub = heavy ? 'Attack: -35    Block: -5' : 'Attack: -10    Block: -2';
    const w = 244;
    const h = 56;
    const x = BOSS.x - w / 2;
    const y = BOSS.y - 190 + Math.sin(this.time * 3) * 3;
    ctx.fillStyle = heavy ? 'rgba(76, 5, 25, 0.88)' : 'rgba(66, 32, 6, 0.88)';
    roundedRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = heavy ? '#fb7185' : '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '800 20px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = heavy ? '#fecdd3' : '#fde68a';
    ctx.fillText(title, BOSS.x, y + 26);
    ctx.font = '600 14px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(sub, BOSS.x, y + 46);
  }

  private drawBanner(ctx: CanvasRenderingContext2D): void {
    if (!this.banner) return;
    const t = Math.min(1, this.banner.age * 2.2);
    ctx.save();
    ctx.globalAlpha = t;
    ctx.textAlign = 'center';
    ctx.font = `900 ${Math.round(56 + (1 - t) * 30)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
    ctx.strokeText(this.banner.text, W / 2, H / 2 + 10);
    ctx.shadowColor = this.banner.color;
    ctx.shadowBlur = 30;
    ctx.fillStyle = this.banner.color;
    ctx.fillText(this.banner.text, W / 2, H / 2 + 10);
    ctx.restore();
  }
}
