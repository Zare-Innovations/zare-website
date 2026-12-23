/**
 * The Christmas skaters, drawn with canvas paths so one figure serves both
 * the hero cards (hero-skaters.tsx) and the globe's rim (globe-write.js).
 */

export interface SkaterLook {
  coat: string;
  scarf: string;
  hat: string;
}

/* Canvas cannot read Tailwind tokens. These mirror the season tokens and the
   accent in globals.css. */
const SNOW = '#f7f4ee';
const ICE = '#cfe6ee';

export const SKATERS: readonly SkaterLook[] = [
  { coat: '#c4303b', scarf: '#f2c46d', hat: SNOW },
  { coat: '#40c1c7', scarf: SNOW, hat: '#c4303b' },
];

export interface Glide {
  /** -1..1 along the run. */
  x: number;
  /** -1..1, facing left..right; sweeps through 0 as the skater pirouettes. */
  face: number;
  /** 0..1, how far into a pirouette. */
  spin: number;
}

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

/** Back and forth forever, with a pirouette at each end. A pure function of
 *  time, so a trail is simply the same path sampled in the past. */
export function glide(seconds: number, period: number): Glide {
  const w = (seconds / period) * Math.PI * 2;
  const v = Math.cos(w);
  const s = clamp01(0.5 - v / 0.7);
  const eased = s * s * (3 - 2 * s);
  return {
    x: Math.sin(w),
    face: Math.cos(eased * Math.PI * 5),
    spin: Math.sin(eased * Math.PI),
  };
}

/**
 * Draws one skater, feet at the context's origin, `height` px tall. `stride`
 * is the leg cycle in radians.
 */
export function drawSkater(
  ctx: CanvasRenderingContext2D,
  height: number,
  look: SkaterLook,
  stride: number,
  { face, spin }: Pick<Glide, 'face' | 'spin'>,
) {
  const mix = (a: number, b: number) => a + (b - a) * spin;
  const kick = 0.5 + 0.5 * Math.sin(stride);
  const wave = Math.sin(stride * 2.3) * 2.5;
  const limb = (color: string, width: number, ...p: number[]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke();
  };

  ctx.save();
  // Never fully edge-on, or the figure blinks out mid-spin.
  const width = Math.abs(face) < 0.22 ? (face < 0 ? -0.22 : 0.22) : face;
  ctx.scale((height / 84) * width, height / 84);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Free leg: pushes out behind, tucks in for the spin.
  const fx = mix(-13 - 15 * kick, 5);
  const fy = mix(-7 - 12 * kick, -15);
  limb(ICE, 6, -1, -36, mix(-8 - 3 * kick, 8), mix(-22, -25), fx, fy);
  limb('#ffffff', 2, fx - 6, fy + 3.5, fx + 5, fy + 4.5);

  // Back arm.
  limb(look.coat, 5, 3, -56, mix(-8, -4), mix(-50, -68), mix(-17, 1), mix(-47 - 3 * kick, -82));

  // Standing leg and blade.
  limb(ICE, 6.5, 0, -36, mix(5, 1), -20, 1, -5);
  limb('#ffffff', 2.2, -6, -1, 8, -1);

  // Coat, flared at the hem.
  ctx.fillStyle = look.coat;
  ctx.beginPath();
  ctx.moveTo(mix(1, -5), -60);
  ctx.quadraticCurveTo(-6, -46, -11, -31);
  ctx.quadraticCurveTo(0, -27, 9, -32);
  ctx.quadraticCurveTo(9, -48, mix(11, 6), -58);
  ctx.closePath();
  ctx.fill();

  // Scarf tail, streaming behind.
  limb(look.scarf, 3.6, 4, -60, -8, -61 + wave * 0.5, -19, -58 + wave);

  // Front arm.
  limb(look.coat, 5, 6, -56, mix(14, 9), mix(-50, -68), mix(22, 3), mix(-54 + 3 * kick, -83));

  // Head, scarf collar, hat and pompom.
  const hx = mix(8, 1);
  ctx.fillStyle = '#a86f4c';
  ctx.beginPath();
  ctx.arc(hx, -68, 6.4, 0, Math.PI * 2);
  ctx.fill();
  limb(look.scarf, 4.2, hx - 5, -61, hx + 4, -60.5);
  ctx.fillStyle = look.hat;
  ctx.beginPath();
  ctx.arc(hx, -69.5, 7, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx - 1, -78, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
