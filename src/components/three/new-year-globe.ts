import type * as Three from 'three';

/**
 * The New Year dress of the hero: rockets fired from the logo, the year the
 * particle field writes on scroll, and, on the revealed globe, midnight travelling west with cities lighting up
 * behind it and fireworks rising from the far side. globe-write.js owns the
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
  const xy = new Float32Array(count * 2);
  for (let i = 0; ink.length && i < count; i++) {
    const at = ink[(Math.random() * ink.length) | 0];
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

/* Where shells open, in globe radii from its centre; the first is the one
   above Addis Ababa. Wide frames have room beside the globe but little under
   the header; upright phones have it the other way round. */
type Spots = readonly (readonly [number, number])[];
const WIDE: Spots = [
  [0, 0.98], [-0.96, 0.84], [0.94, 0.9], [-0.52, 0.98], [0.5, 0.98], [-1.28, 0.36], [-1.22, -0.5],
];
const UPRIGHT: Spots = [[0, 1.24], [-0.68, 1.1], [0.68, 1.12], [-0.38, 1.3], [0.4, 1.22]];
const TINTS = [GOLD, 0x6fe6ea, 0xffe3ad, 0x40c1c7];
const RISE = 0.8;
const LIFE = 2.8;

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

function createFireworks(T: THREE, scene: Three.Scene, slots: number, sparks: number, pr: number) {
  const TAIL = 6;
  const dir: number[] = [];
  const info: number[] = []; // slot, seed, place in the tail
  for (let s = 0; s < slots; s++) {
    for (let i = 0; i < sparks; i++) {
      // Even over a ball, so it opens round from any side.
      const y = 1 - ((i + 0.5) / sparks) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996 + s;
      const reach = 0.82 + 0.18 * Math.random();
      const seed = Math.random();
      for (let k = 0; k < TAIL; k++) {
        dir.push(Math.cos(a) * r * reach, y * reach, Math.sin(a) * r * reach);
        info.push(s, seed, k / TAIL);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(dir, 3));
  geometry.setAttribute('aInfo', new T.Float32BufferAttribute(info, 3));
  const shells = Array.from({ length: slots }, () => new T.Vector4(0, 0, 0, 99));
  const tints = Array.from({ length: slots }, () => new T.Color(GOLD));
  const uniforms = {
    uOpacity: { value: 0 },
    uPR: { value: pr },
    uR: { value: 1 },
    uCenter: { value: new T.Vector3() },
    uShell: { value: shells },
    uTint: { value: tints },
  };
  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        attribute vec3 aInfo;
        uniform vec4 uShell[${slots}]; uniform vec3 uTint[${slots}];
        uniform vec3 uCenter; uniform float uR; uniform float uPR;
        varying float vA; varying vec3 vCol;
        void main() {
          int s = int(aInfo.x + 0.5);
          vec4 shell = uShell[s];
          float seed = aInfo.y, tail = aInfo.z;
          /* Behind the globe, whose core hides whatever has not cleared it. */
          vec3 open = uCenter + vec3(shell.xy, -0.3) * uR;
          vec3 pos; float size;
          if (shell.w < ${RISE}) {
            float k = clamp(shell.w / ${RISE} - (seed * 0.8 + tail * 0.2) * 0.22, 0.0, 1.0);
            pos = mix(uCenter + vec3(shell.x * 0.7, shell.y * 0.55, -0.3) * uR, open, 1.0 - (1.0 - k) * (1.0 - k));
            vA = step(seed, 0.3) * (1.0 - seed * 2.6) * 0.35 * smoothstep(0.0, 0.25, shell.w);
            size = 2.6;
          } else {
            float b = (shell.w - ${RISE}) / ${LIFE};
            float q = max(0.0, b - tail * 0.05 * (1.0 - b));
            pos = open + position * uR * 0.5 * (1.0 - exp(-q * 5.0));
            pos.y -= uR * 0.2 * q * q;
            float dim = b < 1.0 ? pow(1.0 - b, 1.4) : 0.0;
            float glitter = mix(1.0, 0.45 + 0.55 * sin(shell.w * 9.0 + seed * 60.0), smoothstep(0.35, 0.8, b));
            vA = dim * glitter * (1.0 - tail) * smoothstep(0.0, 0.05, b);
            size = 5.2 - 2.8 * tail;
          }
          vCol = mix(uTint[s], vec3(1.0, 0.97, 0.9), 0.45 * (1.0 - tail) * step(shell.w, ${RISE} + 0.9));
          gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
          gl_PointSize = size * uPR;
        }`,
      fragmentShader: `
        uniform float uOpacity; varying float vA; varying vec3 vCol;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vCol, (1.0 - smoothstep(0.2, 1.0, r)) * vA * uOpacity);
        }`,
    }),
  );
  points.frustumCulled = false; // its positions are directions, not places
  scene.add(points);

  let slot = 0;
  let last = -1;
  const launch = (narrow: boolean, first: boolean) => {
    const spots = narrow ? UPRIGHT : WIDE;
    // A volley starts straight above Addis Ababa; never the same place twice.
    let pick = 0;
    if (!first) do pick = (Math.random() * spots.length) | 0; while (pick === last);
    last = pick;
    const [x, y] = spots[pick];
    shells[slot].set(x, y, 0, 0);
    tints[slot].setHex(first ? GOLD : TINTS[(Math.random() * TINTS.length) | 0]);
    slot = (slot + 1) % slots;
  };
  return { points, uniforms, shells, launch };
}

const FLIGHT = 1.15;
const BLOOM = 2.6;

/**
 * Rockets that leave from around the header's logo and open near the middle
 * of the frame. They fly in view space, behind the copy.
 */
function createRockets(T: THREE, scene: Three.Scene, slots: number, sparks: number, pr: number) {
  const TAIL = 5;
  const dir: number[] = [];
  const info: number[] = []; // slot, seed, place in the tail
  for (let s = 0; s < slots; s++) {
    for (let i = 0; i < sparks; i++) {
      const y = 1 - ((i + 0.5) / sparks) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996 + s;
      const reach = 0.8 + 0.2 * Math.random();
      const seed = Math.random();
      for (let k = 0; k < TAIL; k++) {
        dir.push(Math.cos(a) * r * reach, y * reach, Math.sin(a) * r * reach);
        info.push(s, seed, k / TAIL);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(dir, 3));
  geometry.setAttribute('aInfo', new T.Float32BufferAttribute(info, 3));
  const paths = Array.from({ length: slots }, () => new T.Vector4()); // from, to
  const ages = new Array<number>(slots).fill(99);
  const tints = Array.from({ length: slots }, () => new T.Color(GOLD));
  const uniforms = {
    uOpacity: { value: 0 },
    uPR: { value: pr },
    uSize: { value: 1 },
    uPath: { value: paths },
    uAge: { value: ages },
    uTint: { value: tints },
  };
  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        attribute vec3 aInfo;
        uniform vec4 uPath[${slots}]; uniform float uAge[${slots}]; uniform vec3 uTint[${slots}];
        uniform float uSize; uniform float uPR;
        varying float vA; varying vec3 vCol;
        ${GLSL_SEAT}
        void main() {
          int s = int(aInfo.x + 0.5);
          vec4 path = uPath[s];
          float age = uAge[s], seed = aInfo.y, tail = aInfo.z;
          vec3 from = seat(path.xy, 5.6), to = seat(path.zw, 5.6);
          vec3 pos; float size; float hot;
          if (age < ${FLIGHT}) {
            float muzzle = step(0.72, seed);
            /* The comet: its sparks trail behind the head and shed sideways. */
            float lag = seed / 0.72 * 0.34 + tail * 0.03;
            float k = clamp(age / ${FLIGHT} - lag, 0.0, 1.0);
            float e = 1.0 - pow(1.0 - k, 1.7);
            vec3 bend = mix(from, to, 0.55) + vec3(0.0, 0.32 * uSize, 0.0);
            vec3 comet = mix(mix(from, bend, e), mix(bend, to, e), e);
            comet += position * 0.09 * uSize * lag * 2.0 - vec3(0.0, 0.25 * uSize * lag * lag, 0.0);
            /* The muzzle: a small fountain where it left the logo. */
            float m = clamp(age / 0.75, 0.0, 1.0);
            vec3 burst = from + position * 0.34 * uSize * (1.0 - exp(-m * 4.0) - tail * 0.12);
            burst.y -= 0.16 * uSize * m * m;
            pos = mix(comet, burst, muzzle);
            float trail = (1.0 - lag * 2.2) * step(0.001, k) * step(tail, 0.45);
            vA = mix(max(0.0, trail), (1.0 - m) * (1.0 - tail), muzzle);
            hot = 1.0 - lag * 2.0;
            size = mix(6.4 - 9.0 * lag, 4.4, muzzle);
          } else {
            float b = (age - ${FLIGHT}) / ${BLOOM};
            float q = max(0.0, b - tail * 0.05 * (1.0 - b));
            pos = to + position * 0.95 * uSize * (1.0 - exp(-q * 5.0));
            pos.y -= 0.34 * uSize * q * q;
            float dim = b < 1.0 ? 1.0 - b * b : 0.0;
            float glitter = mix(1.0, 0.45 + 0.55 * sin(age * 9.0 + seed * 60.0), smoothstep(0.35, 0.8, b));
            vA = dim * glitter * (1.0 - tail) * smoothstep(0.0, 0.05, b);
            hot = 1.0 - smoothstep(0.0, 0.3, b);
            size = 7.5 - 3.6 * tail;
          }
          vCol = mix(uTint[s], vec3(1.0, 0.97, 0.9), clamp(hot, 0.0, 1.0) * 0.55);
          gl_Position = projectionMatrix * vec4(pos, 1.0);
          gl_PointSize = max(1.0, size) * uPR;
        }`,
      fragmentShader: `
        uniform float uOpacity; varying float vA; varying vec3 vCol;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vCol, (1.0 - smoothstep(0.2, 1.0, r)) * vA * uOpacity);
        }`,
    }),
  );
  points.frustumCulled = false; // its positions are directions, not places
  points.renderOrder = 3;
  scene.add(points);

  let slot = 0;
  let side = 1;
  let next = 1.2;
  let opening = 5; // the first few come quicker, as a welcome
  const update = (dt: number, opacity: number, narrow: boolean, logo: () => Logo | null) => {
    uniforms.uOpacity.value = opacity;
    uniforms.uSize.value = narrow ? 0.72 : 1;
    points.visible = opacity > 0.02;
    if (!points.visible) return;
    for (let i = 0; i < slots; i++) ages[i] += dt;
    next -= dt;
    if (next > 0) return;
    const box = logo();
    if (box) {
      // Anywhere along the logo's foot and right edge, to either side of centre.
      const along = Math.random();
      side = -side;
      paths[slot].set(
        box.x + (box.w * (along * 2 - 1)) / 2,
        box.y - box.h * (0.3 + 0.3 * Math.random()),
        side * (0.06 + 0.24 * Math.random()),
        -0.1 + 0.42 * Math.random(),
      );
      ages[slot] = 0;
      tints[slot].setHex(TINTS[(Math.random() * TINTS.length) | 0]);
      slot = (slot + 1) % slots;
    }
    if (opening > 0) opening--;
    next = opening > 0 ? 0.75 : 2.2 + Math.random() * 1.4;
  };
  return { update };
}

/** The logo's centre and size, in ndc. */
type Logo = { x: number; y: number; w: number; h: number };

export function createNewYearGlobe(
  T: THREE,
  scene: Three.Scene,
  group: Three.Group,
  worldR: number,
  { coarse, pixelRatio }: { coarse: boolean; pixelRatio: number },
) {
  const midnight = createMidnight(T, group, pixelRatio);
  const show = createFireworks(T, scene, 5, coarse ? 44 : 72, pixelRatio);
  show.uniforms.uR.value = worldR;
  const rockets = createRockets(T, scene, 5, coarse ? 48 : 90, pixelRatio);

  let running = false;
  let lon = 0; // degrees, unwrapped, always falling
  let next = 0;
  let volley = 0;

  /**
   * `reveal` is how far the globe has arrived, `leaving` how far the hero has
   * let go, `yaw` the globe's own rotation, `center` its place, `narrow` whether it fills the
   * frame's width, `logo` finds the header's logo.
   */
  const update = (
    dt: number,
    { reveal, leaving, yaw, center, narrow, logo }: {
      reveal: number;
      leaving: number;
      yaw: number;
      center: Three.Vector3;
      narrow: boolean;
      logo: () => Logo | null;
    },
  ) => {
    const lit = reveal * (1 - leaving);
    midnight.uOpacity.value = reveal;
    rockets.update(dt, clamp01(1 - reveal * 2.5), narrow, logo);
    show.uniforms.uOpacity.value = lit;
    show.points.visible = lit > 0.02;
    show.uniforms.uCenter.value.copy(center);

    if (reveal < 0.3) {
      running = false;
      return;
    }
    if (!running) {
      // Every arrival starts the show again, with midnight on its way in.
      running = true;
      lon = -yaw / RAD + MIDNIGHT_LEAD;
      next = 0.5;
      volley = 0;
      midnight.uRing.value = 99;
      for (const shell of show.shells) shell.w = 99;
    }

    const before = lon;
    lon -= MIDNIGHT_SPEED * dt;
    midnight.uLon.value = (lon % 360) * RAD;
    midnight.uRing.value += dt;
    for (const shell of show.shells) shell.w += dt;

    const crossed = Math.floor((before - ADDIS[1]) / 360) !== Math.floor((lon - ADDIS[1]) / 360);
    if (crossed) {
      midnight.uRing.value = 0;
      volley = 6;
      next = 0;
    }
    next -= dt;
    if (next <= 0) {
      show.launch(narrow, volley === 6);
      if (volley > 0) volley--;
      next = volley > 0 ? 0.85 : 2.4 + Math.random() * 1.2;
    }
  };

  return { update };
}
