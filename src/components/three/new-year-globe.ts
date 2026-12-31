import type * as Three from 'three';

/**
 * The New Year dress of the hero: rockets from the logo, the year the particle
 * field writes on scroll, and, on the revealed globe, midnight travelling west
 * with cities lighting up behind it and a volley when it reaches Addis Ababa.
 * Fireworks answer something (arriving, the year forming, midnight at home, a
 * pointer on the logo); they never run as wallpaper. globe-write.js owns the
 * scene and calls `update` once a frame.
 */

type THREE = typeof Three;

const GOLD = 0xf2c46d; // --color-candle
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const ADDIS = [9.02, 38.75] as const;

/** The year on the formation clock: it starts as the copy lifts, stands while
 *  the frame is clear, and is gone before the globe closes. */
const WRITE = { from: 0.08, full: 0.42, until: 0.6, gone: 0.86 };

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

/** How gathered the year is, 0 to 1. Scroll alone drives it, so it reverses. */
export function yearAt(form: number) {
  return Math.min(
    clamp01((form - WRITE.from) / (WRITE.full - WRITE.from)),
    clamp01((WRITE.gone - form) / (WRITE.gone - WRITE.until)),
  );
}

/** Seats a point of the frame (ndc) in view space at distance d. The third
 *  column carries the view offset the phone layout gives the camera. */
export const GLSL_SEAT =
  'vec3 seat(vec2 n, float d) { return vec3(' +
  '(n + vec2(projectionMatrix[2][0], projectionMatrix[2][1])) * d' +
  ' / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -d); }';

/**
 * `count` points spread evenly over the year's digits, as x, y pairs. The
 * digits are one unit tall and centred on zero; `aspect` is width / height.
 */
export function yearPoints(year: string, count: number) {
  const W = 1200;
  const H = 400;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const x = canvas.getContext('2d', { willReadFrequently: true })!;
  const sora = getComputedStyle(document.body).getPropertyValue('--font-sora');
  x.font = `600 340px ${sora || 'system-ui'}, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(year, W / 2, H / 2);
  const data = x.getImageData(0, 0, W, H).data;

  const ink: number[] = [];
  let left = W, right = 0, top = H, bottom = 0;
  for (let i = 0; i < W * H; i++) {
    if (data[i * 4 + 3] < 128) continue;
    ink.push(i);
    const px = i % W;
    const py = (i / W) | 0;
    left = Math.min(left, px);
    right = Math.max(right, px);
    top = Math.min(top, py);
    bottom = Math.max(bottom, py);
  }
  const tall = Math.max(1, bottom - top);
  // Nearly half the grains trace the rim, so the digits read as drawn.
  const inked = (i: number) => data[i * 4 + 3] >= 128;
  const R = 7;
  const rim = ink.filter(
    (i) => !inked(i - R) || !inked(i + R) || !inked(i - R * W) || !inked(i + R * W),
  );
  const xy = new Float32Array(count * 2);
  for (let i = 0; ink.length && i < count; i++) {
    const from = rim.length && i % 9 < 4 ? rim : ink;
    const at = from[(Math.random() * from.length) | 0];
    xy[i * 2] = ((at % W) + Math.random() - (left + right) / 2) / tall;
    xy[i * 2 + 1] = -(((at / W) | 0) + Math.random() - (top + bottom) / 2) / tall;
  }
  return { xy, aspect: Math.max(1, right - left) / tall };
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
  { slots, sparks, depthTest }: { slots: number; sparks: number; depthTest: boolean },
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
            p = fall(b.xyz, position, b.w, t);
            ahead = fall(b.xyz, position, b.w, t + 0.004);
            float life = q < 1.0 ? pow(1.0 - q, 1.25) : 0.0;
            float ember = 0.75 + 0.25 * sin(age * 7.0 + seed * 80.0);
            vA = life * pow(1.0 - v, 1.5) * mix(1.0, ember, smoothstep(0.3, 0.6, q));
            width = mix(2.3, 1.3, q) * (1.0 - 0.55 * v);
            /* White at the break, then the tint, then the last of the heat. */
            vCol = mix(vec3(1.0, 0.97, 0.9), uTint[s], smoothstep(0.02, 0.2, q + v * 0.12));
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

  let slot = 0;
  return {
    clear: () => ages.fill(99),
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
  /** How gathered the year is. */
  year: number;
  /** The globe's own rotation. */
  yaw: number;
  width: number;
  height: number;
};

export function createNewYearGlobe(
  T: THREE,
  scene: Three.Scene,
  group: Three.Group,
  camera: Three.PerspectiveCamera,
  worldR: number,
  { coarse, pixelRatio, logo }: { coarse: boolean; pixelRatio: number; logo: () => Logo | null },
) {
  const midnight = createMidnight(T, group, pixelRatio);
  const sparks = coarse ? 46 : 84;
  const over = createFireworks(T, scene, { slots: 5, sparks, depthTest: true });
  const front = createFireworks(T, scene, { slots: 5, sparks, depthTest: false });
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
  const fire = (narrow: boolean) => {
    const box = logo();
    if (!box) return;
    const [x, y] = MIDDLE[shot % MIDDLE.length];
    seat(a, box.x + box.w * (Math.random() - 0.3) * 0.8, box.y - box.h * 0.5, 5.6);
    seat(b, x * (narrow ? 1.7 : 1), y, 5.6);
    front.launch(a, b, narrow ? 0.62 : 1.02, TINTS[shot % TINTS.length]);
    shot++;
  };
  const salute = (count: number) => {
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
    const narrow = width < height;

    const open = clamp01(1 - reveal * 2.5);
    front.step(dt, open, width, height);
    if (year > 0.97 !== written) {
      written = !written;
      if (written) salute(3);
    }
    wait -= dt;
    quiet = queue > 0 ? 0 : quiet + dt;
    if (quiet > 9 && open === 1) salute(1);
    if (queue > 0 && wait <= 0 && open > 0.5) {
      fire(narrow);
      queue--;
      wait = 0.5;
    }

    midnight.uOpacity.value = reveal;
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

  return { update, salute: () => salute(1) };
}
