/**
 * Party poppers: paper and streamers thrown over the page from a point, on a
 * canvas that exists only while something is in the air. Plain 2D; loaded on
 * the first pop.
 */

const TOKENS = [
  '--color-candle',
  '--color-accent',
  '--color-accent-bright',
  '--color-festive-snow',
  '--color-festive-red',
];
const GRAVITY = 760; // px/s²
const TRAIL = 22; // points in a streamer
const MOST = 700;

type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  tint: string;
  spin: number;
  turn: number;
  sway: number;
  age: number;
  round: boolean;
  /** A streamer's path so far, newest first; null for paper. */
  trail: number[] | null;
};

type Popper = {
  x: number;
  y: number;
  /** Where it points, in radians; 0 is right, down is positive. */
  aim: number;
  spread: number;
  /** px/s at the mouth. */
  force: number;
  count: number;
};

let canvas: HTMLCanvasElement | null = null;
let pieces: Piece[] = [];
let raf = 0;
let last = 0;

const between = (a: number, b: number) => a + Math.random() * (b - a);

function load({ x, y, aim, spread, force, count }: Popper) {
  const css = getComputedStyle(document.documentElement);
  const tints = TOKENS.map((token) => css.getPropertyValue(token).trim());
  for (let i = 0; i < count && pieces.length < MOST; i++) {
    const a = aim + (Math.random() + Math.random() - 1) * spread;
    const v = force * between(0.35, 1);
    const streamer = i % 9 === 0;
    pieces.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      size: streamer ? between(2.5, 4) : between(5, 10),
      tint: tints[i % tints.length],
      spin: between(4, 13) * (Math.random() < 0.5 ? -1 : 1),
      turn: Math.random() * 6.28,
      sway: Math.random() * 6.28,
      age: 0,
      round: Math.random() < 0.18,
      trail: streamer ? [] : null,
    });
  }
}

function drawStreamer(ctx: CanvasRenderingContext2D, p: Piece) {
  const t = p.trail!;
  if (t.length < 6) return;
  // The ribbon keeps its curl: a wave across its own path, wider to the tail.
  ctx.beginPath();
  for (let i = 0; i < t.length; i += 2) {
    const j = Math.min(i + 2, t.length - 2);
    const k = Math.max(i - 2, 0);
    const dx = t[j] - t[k];
    const dy = t[j + 1] - t[k + 1];
    const len = Math.hypot(dx, dy) || 1;
    const curl = Math.sin(i * 0.55 + p.sway + p.age * 5) * Math.min(7, 1.5 + i * 0.25);
    const px = t[i] - (dy / len) * curl;
    const py = t[i + 1] + (dx / len) * curl;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.strokeStyle = p.tint;
  ctx.lineWidth = p.size;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawPaper(ctx: CanvasRenderingContext2D, p: Piece) {
  const flip = Math.cos(p.turn);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.sway + p.turn * 0.22);
  ctx.scale(1, flip);
  ctx.fillStyle = p.tint;
  if (p.round) {
    ctx.beginPath();
    ctx.arc(0, 0, p.size * 0.5, 0, 6.29);
    ctx.fill();
  } else {
    ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
  }
  ctx.restore();
}

function frame(now: number) {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  // Flight takes small steps; age keeps real time, so slow frames cannot
  // stretch a party out.
  const passed = Math.max(0, now - last) / 1000;
  const dt = Math.min(passed, 0.04);
  last = now;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  for (const p of pieces) {
    p.age += passed;
    // Air stops paper quickly, then lets it flutter down at its own pace.
    const drag = Math.exp(-dt * (p.trail ? 1.5 : 2.1));
    p.vx *= drag;
    p.vy = p.vy * drag + GRAVITY * dt * (p.trail ? 0.7 : 0.55);
    p.turn += p.spin * dt;
    p.x += (p.vx + Math.sin(p.age * 3.1 + p.sway) * 34) * dt;
    p.y += p.vy * dt;
    ctx.globalAlpha = Math.max(0, Math.min(1, (6 - p.age) / 0.8));
    if (p.trail) {
      p.trail.unshift(p.x, p.y);
      p.trail.length = Math.min(p.trail.length, TRAIL * 2);
      drawStreamer(ctx, p);
    } else drawPaper(ctx, p);
  }
  pieces = pieces.filter((p) => p.age < 6 && p.y < h + 160);

  if (pieces.length) raf = requestAnimationFrame(frame);
  else {
    canvas.remove();
    canvas = null;
    raf = 0;
  }
}

function pop(popper: Popper) {
  load(popper);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'party';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
  }
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A small popper, from a point near the top of the page. */
export function toss(from: { x: number; y: number }) {
  if (!calm()) pop({ ...from, aim: 0.75, spread: 0.8, force: 700, count: 30 });
}

/** One popper from a point near the top of the page, then one from each foot of
 *  the screen; without a point, the feet alone, and twice. */
export function party(from?: { x: number; y: number }) {
  if (calm()) return;
  const small = window.innerWidth < 768;
  const feet = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const lean = Math.atan2(h * 0.85, w * 0.36);
    const shot = { y: h + 10, spread: 0.36, force: 900 + h * 1.9, count: small ? 55 : 105 };
    pop({ ...shot, x: -10, aim: -lean });
    pop({ ...shot, x: w + 10, aim: lean - Math.PI });
  };
  if (from) {
    pop({ ...from, aim: 0.75, spread: 0.8, force: small ? 900 : 1300, count: small ? 45 : 80 });
    window.setTimeout(feet, 260);
  } else {
    feet();
    window.setTimeout(feet, 900);
  }
  // The hero, where there is one, answers with rockets.
  window.dispatchEvent(new Event('zare:celebrate'));
}
