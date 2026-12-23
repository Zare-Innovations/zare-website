import type * as Three from 'three';

import { addWinterLights, createContactShadow, createSkater, SKATERS } from './skater';

/**
 * The Christmas dress of the hero globe: its frozen surface, the pines and
 * cabins that stand on it, and the skaters who lap it. globe-write.js owns
 * the scene and calls `update` once a frame.
 */

type THREE = typeof Three;

const LIGHT = 'normalize(vec3(-0.5, 0.7, 0.55))';

/**
 * Snowfields on land, ice on the sea, both from the land mask the engine has
 * already loaded. Relief comes from screen-space derivatives of one height
 * field, so there is no second texture to download.
 */
export function createIceMaterial(T: THREE, mask: HTMLImageElement) {
  const map = new T.Texture(mask);
  // No mipmaps: they would draw a seam down the antimeridian.
  map.minFilter = map.magFilter = T.LinearFilter;
  map.generateMipmaps = false;
  map.wrapS = T.RepeatWrapping;
  map.needsUpdate = true;
  return new T.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, uMask: { value: map } },
    transparent: true,
    vertexShader: `
      varying vec3 vN; varying vec3 vP; varying vec3 vO;
      void main() {
        vO = position;
        vN = normalize(normalMatrix * normal);
        vec4 m = modelViewMatrix * vec4(position, 1.0);
        vP = m.xyz;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `
      uniform float uOpacity; uniform sampler2D uMask;
      varying vec3 vN; varying vec3 vP; varying vec3 vO;
      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1); p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise(vec3 x) {
        vec3 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                       mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                       mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float landAt(vec2 uv) { return 1.0 - texture2D(uMask, uv).r; }
      void main() {
        vec3 o = normalize(vO);
        vec2 uv = vec2(atan(o.x, o.z) / 6.2831853 + 0.5, asin(o.y) / 3.1415927 + 0.5);
        vec2 px = vec2(1.0 / 1600.0, 1.0 / 800.0) * 1.2;
        float land = (landAt(uv) * 2.0 + landAt(uv + vec2(px.x, 0.0)) + landAt(uv - vec2(px.x, 0.0))
                   + landAt(uv + vec2(0.0, px.y)) + landAt(uv - vec2(0.0, px.y))) / 6.0;
        land = smoothstep(0.3, 0.7, land);

        float broad = noise(o * 7.0) * 0.6 + noise(o * 15.0) * 0.4;
        float fine = noise(o * 38.0);
        float height = land * (0.55 + 0.75 * broad + 0.28 * fine) + (1.0 - land) * 0.10 * broad;

        vec3 n = normalize(vN);
        vec3 dx = dFdx(vP), dy = dFdy(vP);
        vec3 r1 = cross(dy, n), r2 = cross(n, dx);
        float det = dot(dx, r1);
        vec3 bent = normalize(abs(det) * n
          - sign(det) * (dFdx(height) * r1 + dFdy(height) * r2) * 0.034);

        vec3 L = ${LIGHT}, E = normalize(-vP);
        float form = dot(n, L);
        float day = smoothstep(-0.35, 0.85, form);
        float lit = max(0.0, dot(bent, L));

        /* Deep snow toward the poles, a dusting over the tropics, so the
           gold on Addis Ababa keeps a dark ground. */
        float cover = clamp(smoothstep(0.30, 0.78, abs(o.y) + (broad - 0.5) * 0.30) + 0.10, 0.0, 1.0);
        vec3 ground = mix(vec3(0.035, 0.125, 0.165), vec3(0.10, 0.27, 0.32), lit);
        vec3 snow = mix(vec3(0.17, 0.32, 0.42), vec3(0.90, 0.95, 0.97), pow(lit, 0.85));
        vec3 landC = mix(ground, snow, cover * (0.88 + 0.12 * fine));

        /* Sea ice: dark and clear, pale at the pole, veined with cracks. */
        float vein = 1.0 - abs(noise(o * 9.0 + broad) * 2.0 - 1.0);
        float hair = 1.0 - abs(noise(o * 21.0 + 4.0) * 2.0 - 1.0);
        float crack = pow(vein, 26.0) * 0.55 + pow(hair, 30.0) * 0.25;
        vec3 ice = mix(vec3(0.010, 0.060, 0.095), vec3(0.055, 0.215, 0.295), day);
        ice += vec3(0.32, 0.55, 0.63) * crack * (0.12 + 0.55 * day);
        ice = mix(ice, snow, smoothstep(0.86, 0.97, o.y + (broad - 0.5) * 0.12) * 0.9);
        float gloss = pow(max(0.0, dot(bent, normalize(L + E))), 46.0);
        ice += vec3(0.75, 0.90, 0.95) * gloss * 0.42;

        vec3 c = mix(ice, landC, land);
        float rim = pow(1.0 - max(0.0, dot(n, E)), 3.2);
        c += vec3(0.32, 0.60, 0.72) * rim * (0.15 + 0.75 * day);
        gl_FragColor = vec4(c, uOpacity);
      }`,
  });
}

/* ---- Things that stand on the sphere ------------------------------- */

type Tri = [number, number, number][];

/** Flat-shaded geometry from coloured triangles. */
function facets(T: THREE, tris: { t: Tri; color: number }[]) {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new T.Color();
  for (const { t, color } of tris) {
    c.set(color);
    for (const v of t) {
      pos.push(...v);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** A fir, one unit tall: trunk and five drooping, ragged tiers under snow. */
function pine(T: THREE) {
  const tris: { t: Tri; color: number }[] = [];
  const ring = (n: number, r: number, y: number, turn: number, ragged = 0) =>
    Array.from({ length: n }, (_, i): [number, number, number] => {
      const a = (i / n) * Math.PI * 2 + turn;
      const out = r * (i % 2 ? 1 - ragged : 1);
      return [Math.cos(a) * out, y + (i % 2 ? ragged * 0.07 : 0), Math.sin(a) * out];
    });
  const low = ring(6, 0.05, -0.04, 0);
  const high = ring(6, 0.04, 0.2, 0);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    tris.push({ t: [low[i], high[i], high[j]], color: 0x4a3425 });
    tris.push({ t: [low[i], high[j], low[j]], color: 0x4a3425 });
  }
  const N = 14;
  for (let k = 0; k < 5; k++) {
    const y0 = 0.12 + k * 0.155;
    const top = y0 + 0.34 - k * 0.025;
    const r = 0.3 - k * 0.052;
    const rim = ring(N, r, y0, k * 0.9, 0.3);
    const mid = ring(N, r * 0.62, y0 + (top - y0) * 0.4, k * 0.9, 0.22);
    const apex: [number, number, number] = [0, top, 0];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const green = i % 2 ? 0x1f6a55 : 0x18574a;
      tris.push({ t: [apex, mid[j], mid[i]], color: k === 4 || i % 3 ? 0xf3f8fa : 0x2a7a63 });
      tris.push({ t: [mid[i], mid[j], rim[j]], color: green });
      tris.push({ t: [mid[i], rim[j], rim[i]], color: i % 4 === 1 ? 0xdcebf1 : green });
    }
  }
  return facets(T, tris);
}

/** A log cabin with a snowed-over roof, and its lit windows and door apart. */
function cabin(T: THREE) {
  const tris: { t: Tri; color: number }[] = [];
  const quad = (a: Tri[number], b: Tri[number], c: Tri[number], d: Tri[number], color: number) =>
    tris.push({ t: [a, b, c], color }, { t: [a, c, d], color });
  const w = 0.42, d = 0.32, h = 0.42, p = 0.82, e = 0.1;
  const wall = 0x7a4e32, end = 0x6a4229, snow = 0xf5f9fb, eave = 0xcfe0e8;
  quad([-w, -0.1, d], [w, -0.1, d], [w, h, d], [-w, h, d], wall);
  quad([w, -0.1, -d], [-w, -0.1, -d], [-w, h, -d], [w, h, -d], wall);
  quad([w, -0.1, d], [w, -0.1, -d], [w, h, -d], [w, h, d], end);
  quad([-w, -0.1, -d], [-w, -0.1, d], [-w, h, d], [-w, h, -d], end);
  tris.push({ t: [[w, h, d], [w, h, -d], [w, p - 0.06, 0]], color: end });
  tris.push({ t: [[-w, h, -d], [-w, h, d], [-w, p - 0.06, 0]], color: end });
  const W = w + e, D = d + e, y = h - 0.09, th = 0.09;
  quad([-W, y + th, D], [W, y + th, D], [W, p + th, 0], [-W, p + th, 0], snow);
  quad([W, y + th, -D], [-W, y + th, -D], [-W, p + th, 0], [W, p + th, 0], snow);
  quad([-W, y, D], [W, y, D], [W, y + th, D], [-W, y + th, D], eave);
  quad([W, y, -D], [-W, y, -D], [-W, y + th, -D], [W, y + th, -D], eave);
  for (const s of [-1, 1]) {
    quad([s * W, y, s * D], [s * W, p, 0], [s * W, p + th, 0], [s * W, y + th, s * D], eave);
    quad([s * W, p, 0], [s * W, y, -s * D], [s * W, y + th, -s * D], [s * W, p + th, 0], eave);
  }
  const lit: { t: Tri; color: number }[] = [];
  const pane = (x0: number, x1: number, y0: number, y1: number, z: number) => {
    const s = Math.sign(z);
    lit.push(
      { t: [[x0 * s, y0, z], [x1 * s, y0, z], [x1 * s, y1, z]], color: 0xffc866 },
      { t: [[x0 * s, y0, z], [x1 * s, y1, z], [x0 * s, y1, z]], color: 0xffd88a },
    );
  };
  for (const z of [d + 0.006, -d - 0.006]) {
    pane(-0.33, -0.13, 0.1, 0.3, z);
    pane(0.13, 0.33, 0.1, 0.3, z);
  }
  return { house: facets(T, tris), windows: facets(T, lit) };
}

/* [lat, lon, height]. Clear of every marker, and of the star. */
const PINES: readonly [number, number, number][] = [
  [62, 10, 0.13], [59.5, 14, 0.1], [64, 17, 0.11], [61, 26, 0.13], [58, 31, 0.1],
  [63.5, 34, 0.12], [55, 36, 0.09], [60, 46, 0.13], [57, 51, 0.1], [62, 56, 0.12],
  [56, 64, 0.1], [61, 72, 0.13], [58, 77, 0.1], [54, 86, 0.11], [60, 94, 0.13],
  [57, 101, 0.1], [62, 112, 0.13], [56, 121, 0.11], [47.5, 13, 0.09], [45.5, 6, 0.08],
  [49, 21, 0.09], [43, -5, 0.075], [47, 38, 0.08], [48, 68, 0.09], [47, 97, 0.1],
  [61, -118, 0.13], [57, -122, 0.11], [59, -97, 0.12], [51, -119, 0.11],
  [50, -88, 0.12], [48, -73, 0.11], [45, -110, 0.11], [64, -146, 0.12], [38, -82, 0.09],
];

const CABINS: readonly [number, number, number][] = [
  [58.5, 41, 0.075], [51.5, 58, 0.07], [64.5, 25, 0.07], [53, 108, 0.075],
  [55, -112, 0.075], [44, -87, 0.07],
];

export function createWinterGlobe(
  T: THREE,
  scene: Three.Scene,
  group: Three.Group,
  worldR: number,
) {
  addWinterLights(T, scene);

  /* Static props: instanced, in the globe's own frame, so they turn with it. */
  const UP = new T.Vector3(0, 1, 0);
  const plant = (
    spots: readonly [number, number, number][],
    geometry: Three.BufferGeometry,
    material: Three.Material,
  ) => {
    const mesh = new T.InstancedMesh(geometry, material, spots.length);
    mesh.frustumCulled = false;
    group.add(mesh);
    const seats = spots.map(([lat, lon, size], i) => {
      const la = (lat * Math.PI) / 180;
      const lo = (lon * Math.PI) / 180;
      const n = new T.Vector3(
        Math.cos(la) * Math.sin(lo),
        Math.sin(la),
        Math.cos(la) * Math.cos(lo),
      );
      const q = new T.Quaternion()
        .setFromUnitVectors(UP, n)
        .multiply(new T.Quaternion().setFromAxisAngle(UP, i * 2.4));
      return { n, q, size };
    });
    return { mesh, seats };
  };
  const solid = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    flatShading: true,
    side: T.DoubleSide,
  });
  const hut = cabin(T);
  const props = [
    plant(PINES, pine(T), solid),
    plant(CABINS, hut.house, solid),
    plant(CABINS, hut.windows, new T.MeshBasicMaterial({ vertexColors: true })),
  ];

  /* The skaters' lap: a circle around the globe in VIEW space, its axis
     leaning left. It passes across the front above the middle, where they are
     seen from the side rather than from overhead, rounds the edge, and
     disappears behind. Kept out of the spinning frame so that stays true.
     The two couples skate half a lap apart, so one is nearly always in view. */
  const LAP = 26;
  const RISE = 0.7; /* radians above the lap's equator */
  const axis = new T.Vector3(-0.26, 0.96, -0.03).normalize();
  const u = new T.Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
  const v = new T.Vector3().crossVectors(axis, u);
  const onLap = (theta: number, out: Three.Vector3) =>
    out
      .copy(axis)
      .multiplyScalar(Math.sin(RISE))
      .addScaledVector(u, Math.cos(theta) * Math.cos(RISE))
      .addScaledVector(v, Math.sin(theta) * Math.cos(RISE));

  const TRAIL = 56;
  const skaters = SKATERS.map((look, i) => {
    const skater = createSkater(T, look);
    const shadow = createContactShadow(T);
    scene.add(skater.root, shadow);

    const colors: number[] = [];
    const index: number[] = [];
    for (let k = 0; k < TRAIL; k++) {
      const f = (1 - k / (TRAIL - 1)) ** 1.8 * 0.8;
      for (let e = 0; e < 2; e++) colors.push(0.8 * f, 0.95 * f, f);
      if (k) index.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2, k * 2 - 1, k * 2 + 1);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(new Float32Array(TRAIL * 6), 3),
    );
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    const trail = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
      }),
    );
    trail.frustumCulled = false;
    scene.add(trail);
    return { skater, shadow, trail, at: new T.Vector3(), size: i % 2 ? 0.205 : 0.245, lag: (i % 2) * 0.27 + (i >> 1) * Math.PI };
  });

  const n = new T.Vector3();
  const ahead = new T.Vector3();
  const right = new T.Vector3();
  const basis = new T.Matrix4();
  const m = new T.Matrix4();
  const p = new T.Vector3();
  const s = new T.Vector3();

  /** `t` seconds, `g` 0..1 across the reveal. */
  const update = (t: number, g: number) => {
    const on = g > 0.02;
    const grow = g * g * (3 - 2 * g);
    const center = group.position;

    for (const { skater, shadow, trail, at, size, lag } of skaters) {
      skater.root.visible = shadow.visible = trail.visible = on;
      if (!on) continue;
      const run = (t / LAP) * Math.PI * 2;
      const theta = run - lag;
      const stride = t * 3.4 - lag * 4;

      onLap(theta, n);
      onLap(theta + 0.02, ahead).sub(n).normalize();
      right.crossVectors(n, ahead).normalize();
      ahead.crossVectors(right, n);
      at.copy(center).addScaledVector(n, worldR * 1.0);
      skater.root.quaternion.setFromRotationMatrix(basis.makeBasis(right, n, ahead));
      skater.root.position.copy(at);
      skater.root.scale.setScalar(worldR * size * Math.max(0.001, grow));

      /* Twice a lap, a jump into a pirouette: three turns, still gliding. */
      const beat = ((((theta / Math.PI) % 1) + 1) % 1 - 0.36) / 0.2;
      const k = Math.min(1, Math.max(0, beat));
      const spin = Math.sin(k * Math.PI) ** 0.7;
      const eased = k * k * (3 - 2 * k);
      const hop = Math.max(0, Math.sin(Math.min(1, k / 0.3) * Math.PI)) * 0.2;
      skater.pose({ stride, spin, yaw: eased * Math.PI * 6, lean: 0.14, hop });

      shadow.position.copy(at).addScaledVector(n, worldR * 0.004);
      shadow.quaternion.copy(skater.root.quaternion);
      shadow.scale.setScalar(worldR * size * (0.62 - hop) * Math.max(0.001, grow));

      const tp = trail.geometry.getAttribute('position');
      for (let q = 0; q < TRAIL; q++) {
        onLap(theta - q * 0.016, n);
        onLap(theta - q * 0.016 + 0.02, ahead).sub(n);
        right.crossVectors(n, ahead).normalize();
        for (let e = 0; e < 2; e++) {
          p.copy(center)
            .addScaledVector(n, worldR * 1.003)
            .addScaledVector(right, (e ? 1 : -1) * worldR * 0.0055 * (1 - (q / TRAIL) * 0.6));
          tp.setXYZ(q * 2 + e, p.x, p.y, p.z);
        }
      }
      tp.needsUpdate = true;
      (trail.material as Three.Material).opacity = 0.75 * g;
    }

    for (const { mesh, seats } of props) {
      mesh.visible = on;
      if (!on) continue;
      seats.forEach((seat, i) => {
        /* Props sink into the snow as a skater comes through, and rise after. */
        p.copy(seat.n).applyQuaternion(group.quaternion).multiplyScalar(worldR).add(center);
        const near = Math.min(...skaters.map((x) => x.at.distanceTo(p))) / worldR;
        const clear = Math.min(1, Math.max(0, (near - 0.07) / 0.13));
        const size = seat.size * grow * clear * clear * (3 - 2 * clear);
        m.compose(p.copy(seat.n).multiplyScalar(0.994), seat.q, s.setScalar(Math.max(1e-4, size)));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  return { update };
}
