/**
 * Category-flavoured particle bursts — no dependency, one shared canvas.
 *
 * Every vibe category gets its own physics and shape so a burst reads as the
 * thing that happened: fireworks for a party, notes for music, bubbles for a
 * chill table. One canvas and one rAF loop are shared by every burst, so
 * firing several at once (a busy map) stays cheap.
 */

import type { VibeCategory } from '@shared/types';
import { CATEGORY_META } from '@shared/vibes';

export type EffectKind =
  | 'firework'
  | 'notes'
  | 'bubbles'
  | 'leaves'
  | 'sparks'
  | 'streaks'
  | 'coins'
  | 'confetti';

const CATEGORY_EFFECT: Record<VibeCategory, EffectKind> = {
  PARTY: 'firework',
  MUSIC: 'notes',
  CHILL: 'bubbles',
  OUTDOOR: 'leaves',
  STUDY: 'sparks',
  SPORT: 'streaks',
  NETWORKING: 'coins',
  FOOD: 'confetti',
};

const BRAND = ['#FFC24B', '#FF7A3D', '#F5484D', '#22D3EE', '#3DDC97', '#FFB45C'];

interface Particle {
  kind: EffectKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  life: number;
  decay: number;
  /** horizontal sway phase, used by risers */
  phase: number;
  sway: number;
  /** firework shells carry a payload that detonates at the apex */
  fuse?: number;
  glyph?: string;
}

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let frame = 0;
let particles: Particle[] = [];

function reduced(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Phones get fewer particles — the effect reads the same and stays at 60fps. */
function scaleCount(n: number): number {
  const phone = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse) and (max-width: 820px)').matches;
  return Math.round(phone ? n * 0.6 : n);
}

function ensureCanvas(): CanvasRenderingContext2D {
  if (ctx && canvas) {
    // The viewport can change between bursts (rotation, keyboard, resize).
    const w = Math.round(innerWidth * devicePixelRatio);
    if (canvas.width !== w) sizeCanvas();
    return ctx;
  }
  canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d')!;
  sizeCanvas();
  return ctx;
}

function sizeCanvas(): void {
  if (!canvas || !ctx) return;
  canvas.width = Math.round(innerWidth * devicePixelRatio);
  canvas.height = Math.round(innerHeight * devicePixelRatio);
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}

function teardown(): void {
  cancelAnimationFrame(frame);
  frame = 0;
  particles = [];
  canvas?.remove();
  canvas = null;
  ctx = null;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];

/* ---------- spawners ---------- */

function spawn(kind: EffectKind, x: number, y: number, tint: string): Particle[] {
  const out: Particle[] = [];
  const palette = [tint, ...BRAND];

  switch (kind) {
    case 'firework': {
      // Shells arc up from the tap point and detonate at the top of their climb.
      for (let i = 0; i < scaleCount(3); i += 1) {
        out.push({
          kind: 'firework',
          x: x + rand(-30, 30),
          y,
          vx: rand(-1.4, 1.4),
          vy: rand(-15, -11),
          size: 3,
          color: pick(palette),
          rot: 0,
          vr: 0,
          life: 1,
          decay: 0,
          phase: 0,
          sway: 0,
          fuse: rand(26, 46),
        });
      }
      break;
    }
    case 'notes': {
      for (let i = 0; i < scaleCount(16); i += 1) {
        out.push({
          kind: 'notes',
          x: x + rand(-40, 40),
          y: y + rand(-10, 10),
          vx: rand(-0.5, 0.5),
          vy: rand(-3.4, -1.9),
          size: rand(13, 24),
          color: pick(palette),
          rot: rand(-0.3, 0.3),
          vr: rand(-0.02, 0.02),
          life: 1,
          decay: rand(0.008, 0.014),
          phase: rand(0, Math.PI * 2),
          sway: rand(0.5, 1.4),
          glyph: pick(['♪', '♫', '♬', '♩']),
        });
      }
      break;
    }
    case 'bubbles': {
      for (let i = 0; i < scaleCount(22); i += 1) {
        out.push({
          kind: 'bubbles',
          x: x + rand(-45, 45),
          y: y + rand(-8, 18),
          vx: rand(-0.3, 0.3),
          vy: rand(-2.6, -1.1),
          size: rand(4, 15),
          color: pick(palette),
          rot: 0,
          vr: 0,
          life: 1,
          decay: rand(0.006, 0.011),
          phase: rand(0, Math.PI * 2),
          sway: rand(0.4, 1.1),
        });
      }
      break;
    }
    case 'leaves': {
      for (let i = 0; i < scaleCount(20); i += 1) {
        const a = rand(0, Math.PI * 2);
        const s = rand(2, 6);
        out.push({
          kind: 'leaves',
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s - 3,
          size: rand(6, 12),
          color: pick(palette),
          rot: rand(0, Math.PI),
          vr: rand(-0.12, 0.12),
          life: 1,
          decay: rand(0.008, 0.013),
          phase: rand(0, Math.PI * 2),
          sway: rand(0.8, 1.8),
        });
      }
      break;
    }
    case 'sparks': {
      for (let i = 0; i < scaleCount(26); i += 1) {
        const a = rand(0, Math.PI * 2);
        const s = rand(2, 9);
        out.push({
          kind: 'sparks',
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          size: rand(5, 12),
          color: pick(palette),
          rot: rand(0, Math.PI),
          vr: rand(-0.1, 0.1),
          life: 1,
          decay: rand(0.014, 0.026),
          phase: rand(0, Math.PI * 2),
          sway: 0,
        });
      }
      break;
    }
    case 'streaks': {
      for (let i = 0; i < scaleCount(24); i += 1) {
        const a = rand(0, Math.PI * 2);
        const s = rand(7, 17);
        out.push({
          kind: 'streaks',
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          size: rand(8, 20),
          color: pick(palette),
          rot: a,
          vr: 0,
          life: 1,
          decay: rand(0.02, 0.035),
          phase: 0,
          sway: 0,
        });
      }
      break;
    }
    case 'coins': {
      for (let i = 0; i < scaleCount(20); i += 1) {
        const a = rand(0, Math.PI * 2);
        const s = rand(3, 8);
        out.push({
          kind: 'coins',
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s - 7,
          size: rand(5, 10),
          color: pick(['#FBBF24', '#FFC24B', '#FFE9A8', tint]),
          rot: 0,
          vr: rand(0.12, 0.3),
          life: 1,
          decay: rand(0.008, 0.013),
          phase: rand(0, Math.PI * 2),
          sway: 0,
        });
      }
      break;
    }
    default: {
      for (let i = 0; i < scaleCount(70); i += 1) {
        const a = rand(0, Math.PI * 2);
        const s = rand(4, 13);
        out.push({
          kind: 'confetti',
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s - 6,
          size: rand(4, 9),
          color: pick(palette),
          rot: rand(0, Math.PI),
          vr: rand(-0.2, 0.2),
          life: 1,
          decay: 0.012,
          phase: 0,
          sway: 0,
        });
      }
    }
  }
  return out;
}

/** A firework shell reaching apex turns into a ring of sparks. */
function detonate(p: Particle): Particle[] {
  const out: Particle[] = [];
  const n = scaleCount(30);
  for (let i = 0; i < n; i += 1) {
    const a = (Math.PI * 2 * i) / n + rand(-0.05, 0.05);
    const s = rand(3.5, 7.5);
    out.push({
      kind: 'sparks',
      x: p.x,
      y: p.y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      size: rand(3, 6),
      color: Math.random() < 0.25 ? '#FFFFFF' : p.color,
      rot: 0,
      vr: 0,
      life: 1,
      decay: rand(0.012, 0.02),
      phase: 0,
      sway: 0,
    });
  }
  return out;
}

/* ---------- draw ---------- */

function drawLeaf(c: CanvasRenderingContext2D, s: number): void {
  c.beginPath();
  c.moveTo(0, -s / 2);
  c.quadraticCurveTo(s / 2, 0, 0, s / 2);
  c.quadraticCurveTo(-s / 2, 0, 0, -s / 2);
  c.fill();
}

function drawStar(c: CanvasRenderingContext2D, s: number): void {
  c.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI / 4) * i;
    const r = i % 2 === 0 ? s / 2 : s / 7;
    const fn = i === 0 ? 'moveTo' : 'lineTo';
    c[fn](Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
}

function draw(c: CanvasRenderingContext2D, p: Particle): void {
  c.save();
  c.globalAlpha = Math.max(0, Math.min(1, p.life));
  c.translate(p.x, p.y);
  c.fillStyle = p.color;

  switch (p.kind) {
    case 'firework':
      c.shadowBlur = 12;
      c.shadowColor = p.color;
      c.beginPath();
      c.arc(0, 0, p.size, 0, Math.PI * 2);
      c.fill();
      break;
    case 'notes':
      c.rotate(p.rot);
      c.font = `${p.size}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.shadowBlur = 10;
      c.shadowColor = p.color;
      c.fillText(p.glyph ?? '♪', 0, 0);
      break;
    case 'bubbles':
      c.strokeStyle = p.color;
      c.lineWidth = 1.5;
      c.globalAlpha *= 0.5;
      c.beginPath();
      c.arc(0, 0, p.size, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = Math.max(0, p.life);
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.75)';
      c.beginPath();
      c.arc(-p.size * 0.3, -p.size * 0.35, Math.max(1, p.size * 0.16), 0, Math.PI * 2);
      c.fill();
      break;
    case 'leaves':
      c.rotate(p.rot);
      drawLeaf(c, p.size);
      break;
    case 'sparks':
      c.rotate(p.rot);
      c.shadowBlur = 10;
      c.shadowColor = p.color;
      drawStar(c, p.size);
      break;
    case 'streaks': {
      c.rotate(p.rot);
      const g = c.createLinearGradient(-p.size, 0, 0, 0);
      g.addColorStop(0, 'transparent');
      g.addColorStop(1, p.color);
      c.strokeStyle = g;
      c.lineWidth = 2.5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-p.size, 0);
      c.lineTo(0, 0);
      c.stroke();
      break;
    }
    case 'coins':
      // Spin read as a squashed ellipse rather than a rotation.
      c.scale(Math.abs(Math.cos(p.rot)) * 0.9 + 0.1, 1);
      c.beginPath();
      c.arc(0, 0, p.size, 0, Math.PI * 2);
      c.fill();
      break;
    default:
      c.rotate(p.rot);
      c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
  }
  c.restore();
}

/* ---------- loop ---------- */

function tick(): void {
  const c = ctx;
  const cv = canvas;
  if (!c || !cv) return;
  c.clearRect(0, 0, cv.width, cv.height);

  const next: Particle[] = [];
  const born: Particle[] = [];

  for (const p of particles) {
    switch (p.kind) {
      case 'firework':
        p.vy += 0.3;
        p.x += p.vx;
        p.y += p.vy;
        p.fuse = (p.fuse ?? 0) - 1;
        if ((p.fuse ?? 0) <= 0 || p.vy >= 0) {
          born.push(...detonate(p));
          continue;
        }
        break;
      case 'notes':
      case 'bubbles':
        p.phase += 0.07;
        p.x += p.vx + Math.sin(p.phase) * p.sway;
        p.y += p.vy;
        p.vy *= 0.995;
        p.life -= p.decay;
        break;
      case 'leaves':
        p.phase += 0.09;
        p.vy += 0.12;
        p.vx *= 0.98;
        p.x += p.vx + Math.sin(p.phase) * p.sway;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= p.decay;
        break;
      case 'sparks':
        p.vy += 0.14;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= p.decay;
        break;
      case 'streaks':
        p.vx *= 0.9;
        p.vy *= 0.9;
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        break;
      case 'coins':
        p.vy += 0.34;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= p.decay;
        break;
      default:
        p.vy += 0.32;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= p.decay;
    }

    if (p.life > 0 && p.y < innerHeight + 80) {
      draw(c, p);
      next.push(p);
    }
  }

  particles = next.concat(born);
  if (particles.length > 0) frame = requestAnimationFrame(tick);
  else teardown();
}

/* ---------- public ---------- */

/** Fire the burst that belongs to a category, centred on a screen point. */
export function celebrate(category: VibeCategory, x: number, y: number): void {
  if (reduced()) return;
  const kind = CATEGORY_EFFECT[category] ?? 'confetti';
  const tint = CATEGORY_META[category]?.color ?? '#FF7A3D';
  ensureCanvas();
  particles = particles.concat(spawn(kind, x, y, tint));
  if (!frame) frame = requestAnimationFrame(tick);
}

/** Category-agnostic burst, for moments that aren't tied to one vibe. */
export function confettiBurst(x: number, y: number): void {
  if (reduced()) return;
  ensureCanvas();
  particles = particles.concat(spawn('confetti', x, y, '#FF7A3D'));
  if (!frame) frame = requestAnimationFrame(tick);
}

export { CATEGORY_EFFECT };
