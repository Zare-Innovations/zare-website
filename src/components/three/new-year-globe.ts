import type * as Three from 'three';

/**
 * The New Year dress of the hero: rockets from the logo; the year, which the
 * particle field writes on the sphere as it builds it, and which lifts off as
 * the globe arrives; and on that globe, midnight travelling west with cities
 * lighting up behind it and a volley when it reaches Addis Ababa, while rockets
 * fly the delivery arcs and open where they land. Fireworks answer something
 * (arriving, the year turning, midnight at home, a delivery, a pointer on the
 * logo or the year); they never run as wallpaper. globe-write.js owns the scene and
 * calls `update` once a frame.
 */

type THREE = typeof Three;

const GOLD = 0xf2c46d; // --color-candle
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const ADDIS = [9.02, 38.75] as const;

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

/** How far the year stands closed on the sphere, 0 to 1: it closes with the
 *  write and goes as the globe is revealed. Scroll alone drives it. */
export function yearAt(form: number, reveal: number) {
  return Math.min(clamp01((form - 0.86) / 0.13), clamp01(1 - reveal * 3));
}

/** Seats a point of the frame (ndc) in view space at distance d. The third
 *  column carries the view offset the phone layout gives the camera. */
export const GLSL_SEAT =
  'vec3 seat(vec2 n, float d) { return vec3(' +
  '(n + vec2(projectionMatrix[2][0], projectionMatrix[2][1])) * d' +
  ' / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -d); }';

/**
 * Seats `count` grains in the year's digits, as x, y, depth triples. The digits
 * are one unit tall and centred on zero; depth runs from 0, the face, to 1, the
 * foot. The face is an even lattice and its edge a traced line, so it is as
 * sharp as type; what is left builds the sides. `aspect` is width / height, and
 * `near` tells whether a point is in a digit or within a hair of one.
 *
 * Every grain also has a seat in the year before, in `before`: its own where
 * the digit is the same, or one in the digit it is about to replace. `digit`
 * says which digit it is in, and `columns` where each stands.
 */
export function yearPoints(year: string, count: number) {
  const W = 2400;
  const H = 800;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const x = canvas.getContext('2d', { willReadFrequently: true })!;
  const sora = getComputedStyle(document.body).getPropertyValue('--font-sora');
  x.font = `600 680px ${sora || 'system-ui'}, sans-serif`;
  x.textBaseline = 'middle';
  const start = (W - x.measureText(year).width) / 2;
  /** Where digit `i` of `text` begins. */
  const begins = (text: string, i: number) => start + x.measureText(text.slice(0, i)).width;

  const draw = (text: string) => {
    x.clearRect(0, 0, W, H);
    x.fillText(text, start, H / 2);
    const data = x.getImageData(0, 0, W, H).data;
    return (px: number, py: number) =>
      px >= 0 && py >= 0 && px < W && py < H && data[(py * W + px) * 4 + 3] >= 128;
  };
  type Ink = ReturnType<typeof draw>;

  const survey = (ink: Ink, from: number, to: number) => {
    const edge: number[] = [];
    let area = 0, left = W, right = 0, top = H, bottom = 0;
    for (let py = 0; py < H; py++) {
      for (let px = Math.max(0, Math.floor(from)); px < Math.min(W, to); px++) {
        if (!ink(px, py)) continue;
        area++;
        left = Math.min(left, px);
        right = Math.max(right, px);
        top = Math.min(top, py);
        bottom = Math.max(bottom, py);
        if (!ink(px - 1, py) || !ink(px + 1, py) || !ink(px, py - 1) || !ink(px, py + 1)) {
          edge.push(px, py);
        }
      }
    }
    return { edge, area, left, right, top, bottom };
  };
  /** Up to `many` seats in what was surveyed, in pixels. */
  const seats = (ink: Ink, s: ReturnType<typeof survey>, many: number) => {
    const list: [number, number, number][] = [];
    if (!s.area) return list;
    const pitch = Math.sqrt((s.area / (many * 0.6)) * 1.1547);
    for (let row = 0, py = s.top; py <= s.bottom; row++, py += pitch * 0.866) {
      for (let px = s.left + (row % 2 ? pitch / 2 : 0); px <= s.right; px += pitch) {
        if (ink(Math.round(px), Math.round(py))) list.push([px, py, 0]);
      }
    }
    const rims = s.edge.length / 2;
    const traced = Math.round(many * 0.16);
    for (let i = 0; i < traced; i++) {
      const e = Math.floor((i / traced) * rims) * 2;
      list.push([s.edge[e], s.edge[e + 1], 0]);
    }
    while (list.length < many) {
      const e = Math.floor(Math.random() * rims) * 2;
      list.push([s.edge[e], s.edge[e + 1], Math.random()]);
    }
    list.length = many;
    return list;
  };

  const ink = draw(year);
  const all = survey(ink, 0, W);
  const tall = Math.max(1, all.bottom - all.top);
  const midX = (all.left + all.right) / 2;
  const midY = (all.top + all.bottom) / 2;
  const points = new Float32Array(count * 3);
  const digit = new Uint8Array(count);
  const members = Array.from(year, () => [] as number[]);
  const put = (out: Float32Array, i: number, [px, py, depth]: [number, number, number]) => {
    out[i * 3] = (px - midX) / tall;
    out[i * 3 + 1] = -(py - midY) / tall;
    out[i * 3 + 2] = depth;
  };
  const edges = Array.from(year, (_, i) => begins(year, i + 1));
  seats(ink, all, count).forEach((seat, i) => {
    put(points, i, seat);
    digit[i] = Math.max(0, edges.findIndex((end) => seat[0] < end));
    members[digit[i]].push(i);
  });

  const before = points.slice();
  const last = String(Number(year) - 1);
  const old = draw(last);
  members.forEach((grains, i) => {
    if (last.slice(0, i + 1) === year.slice(0, i + 1)) return;
    const from = survey(old, begins(last, i), begins(last, i + 1));
    seats(old, from, grains.length).forEach((seat, k) => put(before, grains[k], seat));
  });

  const near = (u: number, v: number) => {
    const px = Math.round(u * tall + midX);
    const py = Math.round(midY - v * tall);
    const m = Math.round(tall * 0.045);
    return ink(px, py) || ink(px - m, py) || ink(px + m, py) || ink(px, py - m) || ink(px, py + m);
  };
  return {
    points,
    before,
    digit,
    columns: edges.map((end, i) => ((begins(year, i) + end) / 2 - midX) / tall),
    aspect: Math.max(1, all.right - all.left) / tall,
    near,
  };
}

/** What the year can ask of the sky. Places are ndc. */
type Sky = {
  burst: (x: number, y: number, size: number) => void;
  salute: (count?: number) => void;
  sendTo: (x: number, y: number) => void;
};

/** An event's age when it is long over. */
const DONE = 99;
/** Seconds the old year stands, and that its last digit takes to turn. */
const STANDS = 1;
const TURNS = 1.5;
/** Seconds between the things it does by itself. */
const BEAT = 4.4;
/** A press this long is a hold, in seconds, and this much longer is a full one. */
const HOLD = 0.28;
const DRAW_IN = 1.1;

/**
 * The year on the sphere, as something that happens and something to play with.
 *
 * It arrives as the old year; a moment later the last digit flies apart and
 * lands as the new one, which sets off the sky. From then on it keeps itself
 * busy: a comet of its own grains laps the sphere, the digits hop, one bursts.
 * Pressing a digit bursts it; holding draws the whole year into a galaxy under
 * the pointer, and letting go blows it open.
 *
 * The shader is stateless, so this only keeps ages and positions for it. The
 * wake is a few followers, each slower than the last. Positions are ndc.
 */
export function createYearPlay(T: THREE, digits: number) {
  const at = { x: 0, y: 0 };
  let near = 0; // whether a pointer is over the frame
  const wake = Array.from({ length: 4 }, () => new T.Vector3());
  const ripple = { x: 0, y: 0, z: DONE }; // z: seconds since the press
  const pull = { x: 0, y: 0, z: 0 }; // z: how far the year is drawn in
  const lean = { x: 0, y: 0 }; // radians, about x and y
  const pops = new Array<number>(digits).fill(DONE);
  /** Where each digit stands; globe-write.js keeps these. */
  const places = Array.from({ length: digits }, () => ({ x: 0, y: 0 }));
  const uniforms = {
    uWake: { value: wake },
    uRipple: { value: ripple },
    uPull: { value: pull },
    uLean: { value: lean },
    uPop: { value: pops },
    uReach: { value: 1 },
    uTurn: { value: 0 },
    uWave: { value: DONE },
    uLap: { value: DONE },
  };

  let stood = 0; // seconds since the year closed
  let idle = 0;
  let turn = 0;
  let deed = 0;
  let held = -1; // seconds, or -1 when nothing is pressed
  let sky: Sky | null = null;

  const pop = (i: number, size = 1) => {
    pops[i] = 0;
    uniforms.uReach.value = 1;
    sky?.burst(places[i].x, places[i].y, size);
  };
  const ring = (x: number, y: number) => Object.assign(ripple, { x, y, z: 0 });

  const release = (blow: boolean) => {
    const full = pull.z;
    const tap = held >= 0 && held < HOLD;
    held = -1;
    if (!blow || !sky) return;
    idle = 0;
    if (tap) {
      ring(at.x, at.y);
      const gap = Math.abs(places[1].x - places[0].x);
      const i = places.findIndex(
        (p) => Math.abs(p.x - at.x) < gap * 0.55 && Math.abs(p.y - at.y) < 0.36,
      );
      if (i >= 0) pop(i);
      else sky.sendTo(at.x, at.y);
    } else if (full > 0.25) {
      pops.fill(0);
      uniforms.uReach.value = 1 + full * 0.9;
      ring(at.x, at.y);
      sky.burst(at.x, at.y, 1 + full);
      if (full > 0.8) sky.salute(4);
    }
  };

  return {
    uniforms,
    places,
    /** Whether the new year is up: the greeting waits for it. */
    turned: () => turn > 0.9,
    move(x: number, y: number) {
      // Arriving, the wake starts at the pointer instead of flying to it.
      if (!near && wake[0].z < 0.02) for (const w of wake) Object.assign(w, { x, y });
      Object.assign(at, { x, y });
      near = 1;
    },
    leave() {
      near = 0;
      release(false);
    },
    press() {
      held = 0;
      if (pull.z < 0.02) Object.assign(pull, at);
    },
    release: () => release(true),
    /** `year` is yearAt(): 1 while the year stands. */
    step(dt: number, year: number, over: Sky) {
      sky = over;
      wake.forEach((w, i) => {
        const k = 1 - Math.exp(-dt * (16 / (1 + i * 1.6)));
        w.x += (at.x - w.x) * k;
        w.y += (at.y - w.y) * k;
        w.z += (near * (1 - i * 0.2) * (1 - pull.z) - w.z) * (1 - Math.exp(-dt * 5));
      });
      const ease = 1 - Math.exp(-dt * 4);
      lean.x += (-at.y * 0.2 * near - lean.x) * ease;
      lean.y += (at.x * 0.26 * near - lean.y) * ease;
      ripple.z += dt;
      uniforms.uWave.value += dt;
      uniforms.uLap.value += dt;
      for (let i = 0; i < digits; i++) pops[i] += dt;

      const stands = year > 0.97;
      if (held >= 0) {
        held = stands ? held + dt : -1;
        const chase = 1 - Math.exp(-dt * 9);
        pull.x += (at.x - pull.x) * chase;
        pull.y += (at.y - pull.y) * chase;
      }
      if (held > HOLD) pull.z = Math.min(1, pull.z + dt / DRAW_IN);
      else pull.z *= Math.exp(-dt * 7);

      if (!stands) {
        // Out of sight, it goes back to the old year for the next arrival.
        stood = idle = 0;
        turn = year > 0 ? turn : Math.max(0, turn - dt * 2.5);
        uniforms.uTurn.value = turn;
        return;
      }
      const before = stood;
      stood += dt;
      if (before === 0 && turn < 0.1) uniforms.uWave.value = 0;
      if (stood > STANDS && turn < 1) {
        turn = Math.min(1, turn + dt / TURNS);
        if (turn === 1) {
          const end = places[digits - 1];
          ring(end.x, end.y);
          sky.burst(end.x, end.y, 1.2);
          sky.salute(3);
          uniforms.uWave.value = -0.35;
        }
      }
      uniforms.uTurn.value = turn;

      idle = held >= 0 || turn < 1 ? 0 : idle + dt;
      if (idle > BEAT) {
        idle = 0;
        const act = deed++ % 3;
        if (act === 0) uniforms.uLap.value = 0;
        else if (act === 1) uniforms.uWave.value = 0;
        else pop(Math.floor(Math.random() * digits), 0.8);
      }
    },
  };
}

/* Cities midnight lights: the served capitals, and enough others that every
   stretch of land it crosses answers. */
const CITIES: readonly (readonly [number, number])[] = [
  ADDIS, [38.9, -77], [45.4, -75.7], [14.7, -17.4], [-25.7, 28.2], [35.2, 33.4], [51.5, -0.1],
  [-1.3, 36.8], [30, 31.2], [6.5, 3.4], [-26.2, 28], [-33.9, 18.4], [33.6, -7.6], [15.6, 32.5],
  [-6.8, 39.3], [5.6, -0.2], [-4.3, 15.3], [0.3, 32.6], [11.6, 43.1], [48.9, 2.4], [52.5, 13.4],
  [40.4, -3.7], [41.9, 12.5], [59.3, 18.1], [52.2, 21], [50.5, 30.5], [55.8, 37.6], [41, 29],
  [38, 23.7], [25.2, 55.3], [24.7, 46.7], [35.7, 51.4], [32.1, 34.8], [24.9, 67], [28.6, 77.2],
  [19.1, 72.9], [13, 77.6], [23.8, 90.4], [13.8, 100.5], [1.4, 103.8], [-6.2, 106.8], [14.6, 121],
  [21, 105.8], [22.3, 114.2], [31.2, 121.5], [39.9, 116.4], [37.6, 127], [35.7, 139.7],
  [43.2, 76.9], [55, 82.9], [-33.9, 151.2], [-37.8, 145], [-32, 115.9], [-36.8, 174.8],
  [40.7, -74], [43.7, -79.4], [41.9, -87.6], [29.8, -95.4], [34, -118.2], [37.8, -122.4],
  [49.3, -123.1], [53.5, -113.5], [19.4, -99.1], [4.7, -74.1], [-12, -77], [-33.4, -70.7],
  [-34.6, -58.4], [-23.5, -46.6], [-22.9, -43.2], [-12.9, -38.5], [10.5, -66.9], [23.1, -82.4],
];

/** Degrees of longitude midnight crosses a second: about 8s across the disc. */
const MIDNIGHT_SPEED = 24;
/** Where it starts, east of the longitude facing the camera. */
const MIDNIGHT_LEAD = 72;

/* Where shells open over the globe, in its radii from its centre; the first is
   the one above Addis Ababa. Wide frames have room beside the globe but little
   under the header; upright phones have it the other way round. */
type Spots = readonly (readonly [number, number])[];
const WIDE: Spots = [[0, 1.02], [-0.98, 0.82], [0.9, 0.94], [-1.3, 0.2], [-0.5, 1.02]];
const UPRIGHT: Spots = [[0, 1.3], [-0.62, 1.16], [0.62, 1.18], [-0.3, 1.42], [0.34, 1.36]];
/* Where the logo's rockets open, in ndc: around the middle, as one group. */
const MIDDLE: Spots = [[-0.27, 0.12], [0.29, 0.24], [0.02, 0.4]];
const TINTS = [GOLD, 0x6fe6ea, 0xffe3ad];

const FLIGHT = 1.1;
const BLOOM = 3.2;

const GLSL_TURN = `
  float turn(float a) { return mod(mod(a, ${TAU}) + ${TAU}, ${TAU}); }`;

function createMidnight(T: THREE, group: Three.Group, pr: number) {
  const uniforms = {
    uOpacity: { value: 0 },
    uLon: { value: 0 },
    uRing: { value: 99 },
    uPR: { value: pr },
    uGold: { value: new T.Color(GOLD) },
  };
  const point = (lat: number, lon: number, r: number) =>
    new T.Vector3(
      r * Math.cos(lat * RAD) * Math.sin(lon * RAD),
      r * Math.sin(lat * RAD),
      r * Math.cos(lat * RAD) * Math.cos(lon * RAD),
    );

  const sweep = new T.Mesh(
    new T.SphereGeometry(1.004, 64, 40),
    new T.ShaderMaterial({
      uniforms: { ...uniforms, uHome: { value: point(ADDIS[0], ADDIS[1], 1) } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        varying vec3 vO;
        void main() {
          vO = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uOpacity; uniform float uLon; uniform float uRing;
        uniform vec3 uGold; uniform vec3 uHome;
        varying vec3 vO;
        ${GLSL_TURN}
        void main() {
          vec3 o = normalize(vO);
          float cosLat = sqrt(max(0.0, 1.0 - o.y * o.y));
          /* Radians since midnight passed; the line itself is at zero. */
          float since = turn(atan(o.x, o.z) - uLon);
          float off = min(since, ${TAU} - since) * cosLat;
          float line = exp(-off * off / 0.00009) + 0.3 * exp(-off / 0.035);
          float wake = 0.2 * exp(-since / 0.42) * smoothstep(0.0, 0.25, cosLat);
          /* Midnight in Addis Ababa: one ring runs out from the city. */
          float d = acos(clamp(dot(o, uHome), -1.0, 1.0)) - uRing * 0.36;
          float ring = exp(-d * d / 0.0006) * max(0.0, 1.0 - uRing / 2.6) * 0.7;
          vec3 col = mix(uGold, vec3(1.0, 0.95, 0.84), clamp(line, 0.0, 1.0) * 0.6);
          gl_FragColor = vec4(col, min(1.0, line + wake + ring) * uOpacity);
        }`,
    }),
  );
  sweep.renderOrder = 1;

  const at: number[] = [];
  const lon: number[] = [];
  for (const [la, lo] of CITIES) {
    const p = point(la, lo, 1.008);
    at.push(p.x, p.y, p.z);
    lon.push(lo * RAD);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  geometry.setAttribute('aLon', new T.Float32BufferAttribute(lon, 1));
  const cities = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        attribute float aLon;
        uniform float uLon; uniform float uPR;
        varying float vA; varying float vHot;
        ${GLSL_TURN}
        void main() {
          float since = turn(aLon - uLon);
          vHot = exp(-since / 0.3);
          vA = max(vHot, 0.9 * (1.0 - smoothstep(1.6, 4.6, since)));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = (11.0 + 13.0 * vHot) * uPR;
        }`,
      fragmentShader: `
        uniform float uOpacity; uniform vec3 uGold;
        varying float vA; varying float vHot;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-r * r * 9.0) + 0.35 * exp(-r * r * 2.6) * (1.0 - r);
          vec3 col = mix(uGold, vec3(1.0, 0.96, 0.88), exp(-r * r * 14.0));
          gl_FragColor = vec4(col, max(0.0, a) * vA * uOpacity);
        }`,
    }),
  );
  cities.renderOrder = 1;
  group.add(sweep, cities);
  // Both materials read these same uniform objects.
  return uniforms;
}

/**
 * Fireworks drawn as light on film: every spark is one ribbon from its head
 * back along the path it has actually flown, hot at the tip and thinning to
 * nothing. Shells live in view space.
 */
function createFireworks(
  T: THREE,
  scene: Three.Scene,
  { slots, sparks, depthTest, pr }: { slots: number; sparks: number; depthTest: boolean; pr: number },
) {
  const STEPS = 9;
  const dir: number[] = [];
  const info: number[] = []; // slot, seed, place along the ribbon, side
  const index: number[] = [];
  for (let s = 0; s < slots; s++) {
    for (let i = 0; i < sparks; i++) {
      // Even over a ball, so it opens round from any side.
      const y = 1 - ((i + 0.5) / sparks) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996 + s;
      const reach = 0.86 + 0.14 * Math.random();
      const seed = i / sparks;
      for (let k = 0; k <= STEPS; k++) {
        const at = dir.length / 3;
        for (const side of [-1, 1]) {
          dir.push(Math.cos(a) * r * reach, y * reach, Math.sin(a) * r * reach);
          info.push(s, seed, k / STEPS, side);
        }
        if (k < STEPS) index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(dir, 3));
  geometry.setAttribute('aInfo', new T.Float32BufferAttribute(info, 4));
  geometry.setIndex(index);

  const from = Array.from({ length: slots }, () => new T.Vector3());
  const to = Array.from({ length: slots }, () => new T.Vector4(0, 0, 0, 1)); // w: radius
  const ages = new Array<number>(slots).fill(99);
  const tints = Array.from({ length: slots }, () => new T.Color(GOLD));
  const uniforms = {
    uOpacity: { value: 0 },
    uFrame: { value: new T.Vector2(1, 1) },
    uFrom: { value: from },
    uTo: { value: to },
    uAge: { value: ages },
    uTint: { value: tints },
  };
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader: `
        attribute vec4 aInfo;
        uniform vec3 uFrom[${slots}]; uniform vec4 uTo[${slots}];
        uniform float uAge[${slots}]; uniform vec3 uTint[${slots}];
        uniform vec2 uFrame;
        varying float vA; varying float vSide; varying vec3 vCol;
        vec3 climb(vec3 a, vec3 b, float k) {
          float e = 1.0 - pow(1.0 - clamp(k, 0.0, 1.0), 1.8);
          vec3 bend = mix(a, b, 0.6) + vec3(0.0, 0.28 * length(b - a) * 0.5, 0.0);
          return mix(mix(a, bend, e), mix(bend, b, e), e);
        }
        vec3 fall(vec3 c, vec3 d, float r, float q) {
          q = max(q, 0.0);
          return c + d * r * (1.0 - exp(-q * 5.5)) - vec3(0.0, r * 0.62 * q * q, 0.0);
        }
        void main() {
          int s = int(aInfo.x + 0.5);
          float seed = aInfo.y, v = aInfo.z, age = uAge[s];
          vec3 a = uFrom[s]; vec4 b = uTo[s];
          vec3 p; vec3 ahead; float width;
          if (age < ${FLIGHT}) {
            /* One spark climbs as the comet; the rest wait for the burst. */
            float k = age / ${FLIGHT};
            float t = max(0.0, k - v * 0.34 * (1.0 - k * 0.5));
            p = climb(a, b.xyz, t);
            ahead = climb(a, b.xyz, t + 0.01);
            vA = step(seed, 0.001) * pow(1.0 - v, 1.6) * smoothstep(0.0, 0.1, k) * 0.9;
            width = 2.6 * (1.0 - 0.6 * v);
            vCol = mix(vec3(1.0, 0.96, 0.88), uTint[s], v);
          } else {
            float q = (age - ${FLIGHT}) / ${BLOOM} / (0.82 + 0.18 * fract(seed * 91.7));
            float t = max(0.0, q - v * (0.05 + 0.2 * smoothstep(0.0, 0.5, q)));
            /* A tight heart in warm white inside the wide shell. */
            float heart = step(fract(seed * 47.13), 0.3);
            float reach = b.w * mix(1.0, 0.46, heart);
            p = fall(b.xyz, position, reach, t);
            ahead = fall(b.xyz, position, reach, t + 0.004);
            float life = q < 1.0 ? pow(1.0 - q, 1.25) : 0.0;
            float ember = 0.75 + 0.25 * sin(age * 7.0 + seed * 80.0);
            vA = life * pow(1.0 - v, 1.5) * mix(1.0, ember, smoothstep(0.3, 0.6, q));
            width = mix(2.3, 1.3, q) * (1.0 - 0.55 * v);
            /* White at the break, then the tint, then the last of the heat. */
            vCol = mix(vec3(1.0, 0.97, 0.9), mix(uTint[s], vec3(1.0, 0.86, 0.62), heart), smoothstep(0.02, 0.2, q + v * 0.12));
            vCol = mix(vCol, vec3(0.86, 0.5, 0.2), smoothstep(0.45, 1.0, q) * 0.6);
          }
          vec4 c0 = projectionMatrix * vec4(p, 1.0);
          vec4 c1 = projectionMatrix * vec4(ahead, 1.0);
          vec2 run = (c1.xy / c1.w - c0.xy / c0.w) * uFrame;
          run = length(run) > 1e-4 ? normalize(run) : vec2(0.0, 1.0);
          /* Four widths across, most of it soft glow around a thin core. */
          c0.xy += vec2(-run.y, run.x) * aInfo.w * width * 4.0 / uFrame * c0.w;
          if (vA < 0.004) c0 = vec4(2.0, 2.0, 2.0, 1.0);
          vSide = aInfo.w;
          gl_Position = c0;
        }`,
      fragmentShader: `
        uniform float uOpacity;
        varying float vA; varying float vSide; varying vec3 vCol;
        void main() {
          float core = exp(-vSide * vSide * 26.0);
          float glow = 0.26 * exp(-vSide * vSide * 4.5) * (1.0 - vSide * vSide);
          gl_FragColor = vec4(mix(vCol, vec3(1.0), core * 0.25), (core + glow) * vA * uOpacity);
        }`,
    }),
  );
  mesh.frustumCulled = false; // its positions are directions, not places
  mesh.renderOrder = 3;
  scene.add(mesh);

  /* The flash as a shell breaks: soft, brief, and far from white-out. */
  const flash = new T.Points(
    new T.BufferGeometry()
      .setAttribute('position', new T.Float32BufferAttribute(new Array(slots * 3).fill(0), 3))
      .setAttribute('aSlot', new T.Float32BufferAttribute(Array.from({ length: slots }, (_, i) => i), 1)),
    new T.ShaderMaterial({
      uniforms: { ...uniforms, uPR: { value: pr } },
      transparent: true,
      depthWrite: false,
      depthTest,
      blending: T.AdditiveBlending,
      vertexShader: `
        attribute float aSlot;
        uniform vec4 uTo[${slots}]; uniform float uAge[${slots}]; uniform vec3 uTint[${slots}];
        uniform vec2 uFrame; uniform float uPR;
        varying float vA; varying vec3 vCol;
        void main() {
          int s = int(aSlot + 0.5);
          float t = uAge[s] - ${FLIGHT};
          vA = t > 0.0 ? smoothstep(0.0, 0.06, t) * exp(-t * 4.0) * 0.4 : 0.0;
          vCol = mix(vec3(1.0, 0.95, 0.85), uTint[s], 0.5);
          gl_Position = projectionMatrix * vec4(uTo[s].xyz, 1.0);
          gl_PointSize = min(420.0, uTo[s].w * projectionMatrix[1][1] / gl_Position.w * uFrame.y * 1.1) * uPR;
        }`,
      fragmentShader: `
        uniform float uOpacity; varying float vA; varying vec3 vCol;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vCol, exp(-r * r * 5.0) * max(0.0, 1.0 - r) * vA * uOpacity);
        }`,
    }),
  );
  flash.frustumCulled = false;
  flash.renderOrder = 3;
  mesh.add(flash);

  let slot = 0;
  return {
    clear: () => ages.fill(99),
    /** One that opens where it is, with no climb. */
    burst(at: Three.Vector3, radius: number, tint: number) {
      this.launch(at, at, radius, tint);
      ages[(slot + slots - 1) % slots] = FLIGHT;
    },
    launch(a: Three.Vector3, b: Three.Vector3, radius: number, tint: number) {
      from[slot].copy(a);
      to[slot].set(b.x, b.y, b.z, radius);
      tints[slot].setHex(tint);
      ages[slot] = 0;
      slot = (slot + 1) % slots;
    },
    step(dt: number, opacity: number, width: number, height: number) {
      uniforms.uOpacity.value = opacity;
      uniforms.uFrame.value.set(width, height);
      for (let i = 0; i < slots; i++) ages[i] += dt;
      mesh.visible = opacity > 0.02 && ages.some((age) => age < FLIGHT + BLOOM);
    },
  };
}

/** The logo's centre and size, in ndc. */
type Logo = { x: number; y: number; w: number; h: number };

type Frame = {
  /** How far the globe has arrived, and how far the hero has let go. */
  reveal: number;
  leaving: number;
  /** How far the year stands closed on the sphere. */
  year: number;
  /** The globe's own rotation. */
  yaw: number;
  width: number;
  height: number;
};

/**
 * The delivery arcs' lights as rockets: each leaves Addis Ababa, draws its
 * tail along the arc and opens over the place it lands on, up and away from the
 * ground there. They take turns, so the globe is never all alight. Lives in
 * the globe's own space, so it turns with it and the core hides the far side.
 */
function createDeliveries(
  T: THREE,
  group: Three.Group,
  arcs: Three.QuadraticBezierCurve3[],
  { coarse, pr }: { coarse: boolean; pr: number },
) {
  const FLY = 2.3;
  const OPEN = 2.1;
  const TURN = Math.max(FLY + OPEN, arcs.length * 1.15); // one round, in seconds
  const STEPS = 9;
  const sparks = coarse ? 34 : 60;
  const n = arcs.length;
  const dir: number[] = [];
  const info: number[] = []; // arc, seed, place along the ribbon, side
  const index: number[] = [];
  const side = new T.Vector3();
  const over = new T.Vector3();
  const d = new T.Vector3();
  arcs.forEach((arc, s) => {
    const up = arc.v2.clone().normalize();
    side.set(0, 1, 0).cross(up).normalize();
    over.crossVectors(up, side);
    for (let i = 0; i < sparks; i++) {
      // Even over the dome that stands on the ground there.
      const y = 0.08 + 0.92 * ((i + 0.5) / sparks);
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996;
      d.copy(up).multiplyScalar(y)
        .addScaledVector(side, Math.cos(a) * r)
        .addScaledVector(over, Math.sin(a) * r)
        .multiplyScalar(0.8 + 0.2 * Math.random());
      for (let k = 0; k <= STEPS; k++) {
        const at = dir.length / 3;
        for (const edge of [-1, 1]) {
          dir.push(d.x, d.y, d.z);
          info.push(s, i / sparks, k / STEPS, edge);
        }
        if (k < STEPS) index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
      }
    }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(dir, 3));
  geometry.setAttribute('aInfo', new T.Float32BufferAttribute(info, 4));
  geometry.setIndex(index);

  const uniforms = {
    uOpacity: { value: 0 },
    uFrame: { value: new T.Vector2(1, 1) },
    uPR: { value: pr },
    uAge: { value: new Array<number>(n).fill(99) },
    uHome: { value: arcs[0].v0 },
    uMid: { value: arcs.map((arc) => arc.v1) },
    uEnd: { value: arcs.map((arc) => arc.v2) },
    uTint: { value: arcs.map((_, i) => new T.Color(TINTS[i % TINTS.length])) },
  };
  const shared = `
    uniform vec3 uHome; uniform vec3 uMid[${n}]; uniform vec3 uEnd[${n}];
    uniform float uAge[${n}]; uniform vec3 uTint[${n}];
    uniform vec2 uFrame; uniform float uPR;
    varying float vA; varying vec3 vCol;`;
  const look = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
  const trails = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      ...look,
      uniforms,
      side: T.DoubleSide,
      vertexShader: `
        ${shared}
        attribute vec4 aInfo;
        varying float vSide;
        vec3 fly(vec3 a, vec3 m, vec3 b, float k) {
          k = clamp(k, 0.0, 1.0);
          k = mix(k, k * k * (3.0 - 2.0 * k), 0.6);
          return mix(mix(a, m, k), mix(m, b, k), k);
        }
        vec3 fall(vec3 c, vec3 up, vec3 d, float q) {
          q = max(q, 0.0);
          return c + (d * (1.0 - exp(-q * 5.0)) - up * 0.5 * q * q) * 0.38;
        }
        void main() {
          int s = int(aInfo.x + 0.5);
          float seed = aInfo.y, v = aInfo.z, age = uAge[s];
          vec3 m = uMid[s]; vec3 b = uEnd[s]; vec3 up = normalize(b);
          vec3 p; vec3 ahead; float width;
          if (age < ${FLY.toFixed(2)}) {
            float k = age / ${FLY.toFixed(2)};
            float t = max(0.0, k - v * 0.3);
            p = fly(uHome, m, b, t);
            ahead = fly(uHome, m, b, t + 0.01);
            vA = age < 0.0 ? 0.0 : step(seed, 0.001) * pow(1.0 - v, 1.5) * smoothstep(0.0, 0.08, k);
            width = 3.6 * (1.0 - 0.65 * v);
            vCol = mix(vec3(1.0, 0.96, 0.88), uTint[s], smoothstep(0.0, 0.5, v));
          } else {
            float q = (age - ${FLY.toFixed(2)}) / ${OPEN.toFixed(2)} / (0.8 + 0.2 * fract(seed * 91.7));
            float t = max(0.0, q - v * (0.05 + 0.2 * smoothstep(0.0, 0.5, q)));
            float heart = step(fract(seed * 47.13), 0.3);
            vec3 way = position * mix(1.0, 0.45, heart);
            p = fall(b, up, way, t);
            ahead = fall(b, up, way, t + 0.004);
            float ember = 0.75 + 0.25 * sin(age * 9.0 + seed * 80.0);
            vA = (q < 1.0 ? pow(1.0 - q, 1.2) : 0.0) * pow(1.0 - v, 1.4)
              * mix(1.0, ember, smoothstep(0.3, 0.6, q));
            width = mix(2.1, 1.2, q) * (1.0 - 0.5 * v);
            vCol = mix(vec3(1.0, 0.97, 0.9), mix(uTint[s], vec3(1.0, 0.86, 0.62), heart),
              smoothstep(0.02, 0.22, q + v * 0.12));
          }
          mat4 view = projectionMatrix * modelViewMatrix;
          vec4 c0 = view * vec4(p, 1.0);
          vec4 c1 = view * vec4(ahead, 1.0);
          vec2 run = (c1.xy / c1.w - c0.xy / c0.w) * uFrame;
          run = length(run) > 1e-4 ? normalize(run) : vec2(0.0, 1.0);
          c0.xy += vec2(-run.y, run.x) * aInfo.w * width * 4.0 / uFrame * c0.w;
          if (vA < 0.004) c0 = vec4(2.0, 2.0, 2.0, 1.0);
          vSide = aInfo.w;
          gl_Position = c0;
        }`,
      fragmentShader: `
        uniform float uOpacity;
        varying float vA; varying float vSide; varying vec3 vCol;
        void main() {
          float core = exp(-vSide * vSide * 26.0);
          float glow = 0.26 * exp(-vSide * vSide * 4.5) * (1.0 - vSide * vSide);
          gl_FragColor = vec4(mix(vCol, vec3(1.0), core * 0.25), (core + glow) * vA * uOpacity);
        }`,
    }),
  );
  /* The glow a landing throws on the globe. */
  const flash = new T.Points(
    new T.BufferGeometry()
      .setAttribute('position', new T.Float32BufferAttribute(new Array(n * 3).fill(0), 3))
      .setAttribute('aSlot', new T.Float32BufferAttribute(arcs.map((_, i) => i), 1)),
    new T.ShaderMaterial({
      ...look,
      uniforms,
      vertexShader: `
        ${shared}
        attribute float aSlot;
        void main() {
          int s = int(aSlot + 0.5);
          float t = uAge[s] - ${FLY.toFixed(2)};
          vA = t > 0.0 ? smoothstep(0.0, 0.05, t) * exp(-t * 3.2) * 0.6 : 0.0;
          vCol = mix(vec3(1.0, 0.95, 0.85), uTint[s], 0.45);
          vec4 mv = modelViewMatrix * vec4(uEnd[s] * 1.03, 1.0);
          float r = length(modelViewMatrix[0].xyz) * 0.42;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(300.0, r * projectionMatrix[1][1] / -mv.z * uFrame.y) * uPR;
        }`,
      fragmentShader: `
        uniform float uOpacity; varying float vA; varying vec3 vCol;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vCol, exp(-r * r * 5.0) * max(0.0, 1.0 - r) * vA * uOpacity);
        }`,
    }),
  );
  for (const part of [trails, flash]) {
    part.frustumCulled = false; // positions are directions, not places
    part.renderOrder = 3;
    group.add(part);
  }

  let clock = 0;
  return {
    step(dt: number, opacity: number, width: number, height: number) {
      // Every arrival starts again from Addis Ababa.
      clock = opacity < 0.3 ? 0 : clock + dt;
      trails.visible = flash.visible = opacity >= 0.3;
      uniforms.uOpacity.value = opacity;
      uniforms.uFrame.value.set(width, height);
      arcs.forEach((_, i) => {
        const age = clock - (i / n) * TURN;
        uniforms.uAge.value[i] = age < 0 ? -1 : age % TURN;
      });
    },
  };
}

export function createNewYearGlobe(
  T: THREE,
  scene: Three.Scene,
  group: Three.Group,
  camera: Three.PerspectiveCamera,
  worldR: number,
  { coarse, pixelRatio, logo, arcs }: {
    coarse: boolean;
    pixelRatio: number;
    logo: () => Logo | null;
    /** The delivery arcs, each from Addis Ababa. */
    arcs: Three.QuadraticBezierCurve3[];
  },
) {
  const midnight = createMidnight(T, group, pixelRatio);
  const deliveries = createDeliveries(T, group, arcs, { coarse, pr: pixelRatio });
  const sparks = coarse ? 56 : 110;
  const over = createFireworks(T, scene, { slots: 5, sparks, depthTest: true, pr: pixelRatio });
  const front = createFireworks(T, scene, { slots: 8, sparks, depthTest: false, pr: pixelRatio });
  const a = new T.Vector3();
  const b = new T.Vector3();

  /* ---- Rockets from the logo ---- */
  // Seats a point of the frame in view space, view offset included.
  const seat = (v: Three.Vector3, x: number, y: number, d: number) => {
    const m = camera.projectionMatrix.elements;
    return v.set(((x + m[8]) * d) / m[0], ((y + m[9]) * d) / m[5], -d);
  };
  let queue = 3; // the welcome
  let wait = 1.1;
  let shot = 0;
  let quiet = 0;
  let written = false;
  const fire = () => {
    const box = logo();
    if (!box) return;
    seat(a, box.x + box.w * (Math.random() - 0.3) * 0.8, box.y - box.h * 0.5, 5.6);
    if (written) {
      // Around the sphere, clear of the year on its face.
      const spots = narrow ? UPRIGHT : WIDE;
      const [x, y] = spots[(shot % (spots.length - 1)) + 1];
      b.copy(group.position).sub(camera.position);
      b.x += x * 1.08 * worldR;
      b.y += y * 1.08 * worldR;
    } else {
      const [x, y] = MIDDLE[shot % MIDDLE.length];
      seat(b, x * (narrow ? 1.7 : 1), y, 5.6);
    }
    front.launch(a, b, narrow ? 0.62 : written ? 0.8 : 1.02, TINTS[shot % TINTS.length]);
    shot++;
  };
  let narrow = false;
  /** One from the logo to a point of the frame, for a click beside the year. */
  const sendTo = (x: number, y: number) => {
    const box = logo();
    if (!box) return;
    seat(a, box.x, box.y - box.h * 0.5, 5.6);
    seat(b, x, y, 5.6);
    front.launch(a, b, narrow ? 0.5 : 0.8, TINTS[shot++ % TINTS.length]);
  };
  /** One that opens at once, for the year itself. */
  const burst = (x: number, y: number, size: number) => {
    seat(b, x, y, 5.6);
    front.burst(b, size * (narrow ? 0.45 : 0.75), TINTS[shot++ % TINTS.length]);
  };
  const salute = (count = 1) => {
    if (queue > 0) return;
    queue = count;
    wait = 0;
  };

  /* ---- Midnight, and the volley over Addis Ababa ---- */
  let running = false;
  let lon = 0; // degrees, unwrapped, always falling
  let volley = -1;
  let next = 0;

  const update = (dt: number, { reveal, leaving, year, yaw, width, height }: Frame) => {
    narrow = width < height;

    const open = clamp01(1 - reveal * 2.5);
    front.step(dt, open, width, height);
    written = year > 0.97;
    wait -= dt;
    quiet = queue > 0 ? 0 : quiet + dt;
    if (quiet > 9 && open === 1) salute(1);
    if (queue > 0 && wait <= 0 && open > 0.5) {
      fire();
      queue--;
      wait = 0.5;
    }

    midnight.uOpacity.value = reveal;
    deliveries.step(dt, reveal, width, height);
    over.step(dt, reveal * (1 - leaving), width, height);
    if (reveal < 0.3) {
      running = false;
      return;
    }
    if (!running) {
      // Every arrival starts the show again, with midnight on its way in.
      running = true;
      lon = -yaw / RAD + MIDNIGHT_LEAD;
      volley = -1;
      midnight.uRing.value = 99;
      over.clear();
    }
    const before = lon;
    lon -= MIDNIGHT_SPEED * dt;
    midnight.uLon.value = (lon % 360) * RAD;
    midnight.uRing.value += dt;
    if (Math.floor((before - ADDIS[1]) / 360) !== Math.floor((lon - ADDIS[1]) / 360)) {
      midnight.uRing.value = 0;
      volley = 0;
      next = 0;
    }
    const spots = narrow ? UPRIGHT : WIDE;
    next -= dt;
    if (volley >= 0 && volley < spots.length && next <= 0) {
      const [x, y] = spots[volley];
      // Behind the globe, whose core hides whatever has not cleared it.
      const z = -camera.position.z - worldR * 0.3;
      a.set(group.position.x + x * 0.6 * worldR, group.position.y + y * 0.5 * worldR, z);
      b.set(group.position.x + x * worldR, group.position.y + y * worldR, z);
      over.launch(a, b, worldR * (volley ? 0.42 : 0.56), TINTS[volley % TINTS.length]);
      volley++;
      next = 0.6;
    }
  };

  return { update, sendTo, burst, salute };
}
