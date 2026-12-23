import type * as Three from 'three';

/**
 * The Christmas skaters: small jointed 3D figures, shared by the hero cards
 * (hero-skaters.tsx) and the globe (winter-globe.ts). Real geometry, so a
 * pirouette turns through every side instead of flattening.
 *
 * One unit tall, feet at the origin, +Y up, facing +Z. The host supplies the
 * lights and places `root`; `pose` moves the joints.
 */

type THREE = typeof Three;

export interface SkaterLook {
  coat: number;
  trim: number;
  scarf: number;
  hat: number;
  legs: number;
}

/** Two couples. The hero cards use the first; the globe uses both. */
export const SKATERS: readonly SkaterLook[] = [
  { coat: 0xc4303b, trim: 0xf7f4ee, scarf: 0xf2c46d, hat: 0xc4303b, legs: 0x2b3f4d },
  { coat: 0x2aa3aa, trim: 0xf7f4ee, scarf: 0xc4303b, hat: 0xf7f4ee, legs: 0x35495a },
  { coat: 0xe0a83f, trim: 0xf7f4ee, scarf: 0x2aa3aa, hat: 0xe0a83f, legs: 0x3a2f3f },
  { coat: 0xeef3f5, trim: 0xc4303b, scarf: 0xc4303b, hat: 0xc4303b, legs: 0x2b3f4d },
];

export interface SkaterPose {
  /** Leg cycle in radians; one push per leg every 2 PI. */
  stride: number;
  /** 0..1, how far the body is gathered into a pirouette. */
  spin: number;
  /** Turn about the vertical, on top of the host's heading. */
  yaw: number;
  /** Roll into the curve, radians. */
  lean: number;
  /** Height off the ice, in skater heights. */
  hop: number;
}

export interface Skater {
  root: Three.Group;
  pose: (p: SkaterPose) => void;
  dispose: () => void;
}

const SKIN = 0x8d5a3b;
const HAIR = 0x2a1a14;
const BOOT = 0xf1ede4;
const STEEL = 0xdfeef4;

export function createSkater(T: THREE, look: SkaterLook): Skater {
  const trash: { dispose: () => void }[] = [];
  const mats = new Map<number, Three.MeshStandardMaterial>();
  const mat = (color: number) => {
    let m = mats.get(color);
    if (!m) {
      m = new T.MeshStandardMaterial({
        color,
        roughness: color === STEEL ? 0.25 : 0.82,
        metalness: color === STEEL ? 0.6 : 0,
      });
      mats.set(color, m);
      trash.push(m);
    }
    return m;
  };
  const add = (
    parent: Three.Object3D,
    geometry: Three.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    trash.push(geometry);
    const mesh = new T.Mesh(geometry, mat(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const joint = (parent: Three.Object3D, x: number, y: number, z: number) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  /** A limb segment hanging from its joint. */
  const segment = (parent: Three.Object3D, r: number, len: number, color: number) =>
    add(parent, new T.CapsuleGeometry(r, len, 5, 12), color, 0, -len / 2, 0);

  const root = new T.Group();
  const body = joint(root, 0, 0, 0);
  const pelvis = joint(body, 0, 0.44, 0);
  const torso = joint(pelvis, 0, 0, 0);

  // Coat: a turned profile, flared at the hem, over fur trim.
  const profile = [
    [0.128, -0.05],
    [0.116, 0.0],
    [0.088, 0.07],
    [0.08, 0.12],
    [0.092, 0.2],
    [0.094, 0.255],
    [0.072, 0.305],
    [0.036, 0.33],
  ].map(([x, y]) => new T.Vector2(x, y));
  const coat = add(torso, new T.LatheGeometry(profile, 24), look.coat);
  coat.scale.z = 0.86;
  coat.material.side = T.DoubleSide;
  const hem = add(torso, new T.TorusGeometry(0.126, 0.02, 8, 24), look.trim, 0, -0.05, 0);
  hem.rotation.x = Math.PI / 2;
  hem.scale.y = 0.86;
  const belt = add(torso, new T.TorusGeometry(0.08, 0.011, 8, 24), HAIR, 0, 0.105, 0);
  belt.rotation.x = Math.PI / 2;
  belt.scale.y = 0.88;

  // Head, face, hair, hat.
  const head = joint(torso, 0, 0.335, 0);
  add(head, new T.SphereGeometry(0.078, 20, 16), SKIN, 0, 0.075, 0);
  const hair = add(head, new T.SphereGeometry(0.081, 18, 14), HAIR, 0, 0.07, -0.014);
  hair.scale.set(1, 0.95, 0.92);
  for (const side of [-1, 1]) {
    add(head, new T.SphereGeometry(0.0095, 8, 8), HAIR, side * 0.028, 0.082, 0.073);
  }
  add(head, new T.SphereGeometry(0.012, 8, 8), SKIN, 0, 0.066, 0.079);
  const cap = add(
    head,
    new T.SphereGeometry(0.086, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    look.hat,
    0,
    0.1,
    -0.004,
  );
  cap.scale.y = 1.05;
  const band = add(head, new T.TorusGeometry(0.081, 0.019, 8, 24), look.trim, 0, 0.106, -0.004);
  band.rotation.x = Math.PI / 2;
  add(head, new T.SphereGeometry(0.031, 12, 10), look.trim, 0, 0.206, -0.01);

  // Scarf: a wrap, and a two-joint tail that streams behind.
  const wrap = add(torso, new T.TorusGeometry(0.052, 0.025, 8, 20), look.scarf, 0, 0.325, 0);
  wrap.rotation.x = Math.PI / 2;
  const tailA = joint(torso, 0.03, 0.32, -0.05);
  add(tailA, new T.BoxGeometry(0.045, 0.014, 0.12), look.scarf, 0, 0, -0.06);
  const tailB = joint(tailA, 0, 0, -0.115);
  add(tailB, new T.BoxGeometry(0.045, 0.012, 0.12), look.scarf, 0, 0, -0.055);

  const arms = [-1, 1].map((side) => {
    const shoulder = joint(torso, side * 0.092, 0.268, 0);
    segment(shoulder, 0.031, 0.115, look.coat);
    const elbow = joint(shoulder, 0, -0.125, 0);
    segment(elbow, 0.027, 0.095, look.coat);
    const cuff = add(elbow, new T.TorusGeometry(0.026, 0.011, 6, 14), look.trim, 0, -0.105, 0);
    cuff.rotation.x = Math.PI / 2;
    add(elbow, new T.SphereGeometry(0.03, 12, 10), look.scarf, 0, -0.135, 0);
    return { side, shoulder, elbow };
  });

  const legs = [-1, 1].map((side) => {
    const hip = joint(pelvis, side * 0.048, -0.01, 0);
    segment(hip, 0.043, 0.18, look.legs);
    const knee = joint(hip, 0, -0.195, 0);
    segment(knee, 0.034, 0.16, look.legs);
    const ankle = joint(knee, 0, -0.18, 0);
    add(ankle, new T.CapsuleGeometry(0.036, 0.03, 5, 12), BOOT, 0, 0.012, 0);
    const toe = add(ankle, new T.SphereGeometry(0.036, 14, 10), BOOT, 0, -0.014, 0.03);
    toe.scale.set(0.92, 0.72, 1.5);
    add(ankle, new T.BoxGeometry(0.008, 0.02, 0.15), STEEL, 0, -0.047, 0.018);
    return { side, hip, knee, ankle };
  });

  const pose = ({ stride, spin, yaw, lean, hop }: SkaterPose) => {
    const to = (glide: number, turn: number) => glide + (turn - glide) * spin;
    const s = Math.sin(stride);

    body.rotation.set(0, yaw, lean * (1 - spin));
    body.position.y = hop;
    // The knees bend at the end of each push, so the hips dip with them.
    pelvis.position.y = to(0.425 - 0.012 * Math.abs(s), 0.445);
    torso.rotation.set(to(0.3, 0), to(s * 0.22, 0), to(-s * 0.06, 0));
    head.rotation.x = to(-0.2, -0.12);

    for (const { side, hip, knee, ankle } of legs) {
      const push = Math.max(0, s * side) ** 0.8;
      const free = side > 0 ? spin : 0;
      hip.rotation.x = to(-0.38 + 1.2 * push, 0) - 1.05 * free;
      hip.rotation.z = side * to(0.03 + 0.34 * push, 0.02);
      knee.rotation.x = to(0.62 - 0.32 * push, 0.02) + 1.75 * free;
      ankle.rotation.x = -(hip.rotation.x + knee.rotation.x) * (1 - 0.45 * push);
      ankle.rotation.z = -hip.rotation.z * (1 - push);
    }
    for (const { side, shoulder, elbow } of arms) {
      shoulder.rotation.x = to(side * s * 0.75 - 0.15, 0);
      shoulder.rotation.z = side * to(0.62, 2.72);
      elbow.rotation.x = to(-0.35, 0);
      elbow.rotation.z = side * to(0.1, 0.5);
    }
    const wave = Math.sin(stride * 1.7);
    tailA.rotation.set(0.25 + 0.16 * wave - 0.3 * spin, 0.2 * wave, 0);
    tailB.rotation.set(-0.2 + 0.3 * Math.sin(stride * 1.7 - 1.1), 0, 0);
  };

  pose({ stride: 0, spin: 0, yaw: 0, lean: 0, hop: 0 });
  return { root, pose, dispose: () => trash.forEach((d) => d.dispose()) };
}

/** Key light from the upper left, matching the globe's, over a cold sky. */
export function addWinterLights(T: THREE, scene: Three.Scene) {
  const key = new T.DirectionalLight(0xfff1dc, 2.6);
  key.position.set(-5, 7, 5.5);
  scene.add(key, new T.HemisphereLight(0xd8eefa, 0x17394a, 1.7));
}

/** A soft contact shadow, one unit across, lying flat at the origin. */
export function createContactShadow(T: THREE): Three.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  if (x) {
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(2,15,24,.75)');
    g.addColorStop(1, 'rgba(2,15,24,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  }
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
    }),
  );
  return mesh;
}
