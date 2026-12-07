import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createToonMaterial } from './toonMaterials.js';

// ---------------------------------------------------------------------------
// 8.5-head manga proportions (heights in metres, ground = 0)
//   head unit 0.235m, skate sole 0.17m  ->  crown at 0.17 + 8.5 * 0.235 = 2.1675m
// ---------------------------------------------------------------------------
export const HEAD_UNIT = 0.235;
export const SOLE_Y = 0.17;
const hy = (n) => SOLE_Y + n * HEAD_UNIT;

const HIP_Y = hy(4.3) - 0.02; // hip joint
const KNEE_Y = hy(2.25);
const ANKLE_Y = hy(0.3);
export const FIG = {
  hipY: HIP_Y,
  thighLen: HIP_Y - KNEE_Y,
  shinLen: KNEE_Y - ANKLE_Y,
  shoulderRel: hy(7.1) - HIP_Y - 0.03, // shoulder joint relative to hip joint
  chinRel: hy(7.5) - HIP_Y, // chin / head pivot relative to hip joint
  upperArm: 0.3,
  foreArm: 0.26
};

const SKIN = { light: 0xf6d2bc, fair: 0xf9dccb, tan: 0xd9a37e, deep: 0x8a5a3c, synth: 0xe9e6f2 };

// 8 original riders. Colours / silhouettes are deliberately distinct so racers read at a glance
// from the chase camera (back + side silhouette) and on the lobby turntable (front).
export const CHARACTER_LOOKS = {
  jin: {
    gender: 'm', hs: 1.0, sw: 0.44, hw: 1.0, th: 1.0,
    skin: SKIN.light, hair: 0xdde3ea, hairStyle: 'swept', eye: 0xffa640,
    top: { type: 'windbreaker', color: 0xf3f1ea, color2: 0xff7a1a, sleeve: 'long' },
    legs: { thigh: 0x2b2f38, shin: 0x2b2f38, stripe: 0xff7a1a },
    hands: 0x1c1f26,
    skate: { body: 0x1c1f26, accent: 0xff7a1a },
    extras: ['headphones']
  },
  mio: {
    gender: 'f', hs: 0.97, sw: 0.36, hw: 1.1, th: 0.9,
    skin: SKIN.fair, hair: 0x7ff0c8, hairStyle: 'ponytail', eye: 0x8a4dff,
    top: { type: 'hoodie', color: 0x8a4dff, color2: 0xf2f2f2, sleeve: 'long' },
    legs: { thigh: 'skin', shin: 0xf2f2f2, shorts: 0x1a1a22 },
    hands: 'skin',
    skate: { body: 0xf4f4f6, accent: 0x8a4dff },
    extras: []
  },
  rei: {
    gender: 'f', hs: 0.96, sw: 0.36, hw: 1.08, th: 0.9,
    skin: SKIN.light, hair: 0x15161c, hairStyle: 'bob', eye: 0xe0203a,
    top: { type: 'raincoat', color: 0xffd100, color2: 0x15161c, sleeve: 'long' },
    legs: { thigh: 0x1b1c22, shin: 0x1b1c22, shorts: 0x2a2d36 },
    hands: 'skin',
    skate: { body: 0xf4f4f4, accent: 0xffd100 },
    extras: []
  },
  tetsu: {
    gender: 'm', hs: 1.06, sw: 0.52, hw: 1.15, th: 1.25,
    skin: SKIN.deep, hair: 0x1a1410, hairStyle: 'dreads', eye: 0x6b3a1c,
    top: { type: 'vest', color: 0x5e6b2e, color2: 0xb59a6a, sleeve: 'none' },
    legs: { thigh: 0xb59a6a, shin: 0xb59a6a, pockets: 0x8f7a50 },
    hands: 'skin', wraps: 0xf2efe6,
    skate: { body: 0xf2b705, accent: 0x15161c },
    extras: ['belt']
  },
  kage: {
    gender: 'm', hs: 1.0, sw: 0.42, hw: 0.98, th: 0.95,
    skin: SKIN.light, hair: 0x2a2235, hairStyle: 'hood', eye: 0xff2a3a,
    top: { type: 'ninja', color: 0x2a2235, color2: 0xe0203a, sleeve: 'long' },
    legs: { thigh: 0x16141c, shin: 0x16141c, wraps: 0x3a3346 },
    hands: 0x16141c,
    skate: { body: 0x15161c, accent: 0xe0203a },
    extras: ['scarf']
  },
  hana: {
    gender: 'f', hs: 0.97, sw: 0.36, hw: 1.1, th: 0.9,
    skin: SKIN.fair, hair: 0x4a2a1c, hairStyle: 'buns', eye: 0x00c2b8,
    top: { type: 'track', color: 0xf6f6f2, color2: 0x00c2b8, sleeve: 'long' },
    legs: { thigh: 'skin', shin: 0xf6f6f2, skirt: 0x0f6f6a, shorts: 0x0f6f6a },
    hands: 'skin',
    skate: { body: 0x0f6f6a, accent: 0xf6f6f2 },
    extras: []
  },
  ryu: {
    gender: 'm', hs: 1.03, sw: 0.46, hw: 1.0, th: 1.05,
    skin: SKIN.tan, hair: 0x1d2a5a, hairStyle: 'longtail', eye: 0xd8b247,
    top: { type: 'longcoat', color: 0x0f7a45, color2: 0xd8b247, inner: 0x15161c, sleeve: 'long' },
    legs: { thigh: 0xe9e6dc, shin: 0xe9e6dc },
    hands: 0x15161c,
    skate: { body: 0xd8b247, accent: 0x15161c },
    extras: ['belt']
  },
  nova: {
    gender: 'f', hs: 0.99, sw: 0.38, hw: 1.06, th: 0.95,
    skin: SKIN.synth, hair: 0xf0b6e6, hairStyle: 'short', eye: 0xff2bd6,
    top: { type: 'armor', color: 0x2a2d36, color2: 0xeef0f4, glow: 0xff2bd6, sleeve: 'long' },
    legs: { thigh: 0x2a2d36, shin: 0x2a2d36, plates: 0xeef0f4, glow: 0xff2bd6 },
    hands: 0xc8ccd6,
    skate: { body: 0xc8ccd6, accent: 0xff2bd6 },
    extras: ['visor']
  }
};

// ---------------------------------------------------------------------------
// Ink outline: inverted hull pushed along vertex normals (works on merged geometry)
// ---------------------------------------------------------------------------
const OUTLINE_MAT = new THREE.ShaderMaterial({
  uniforms: {
    uThickness: { value: 0.0105 },
    uColor: { value: new THREE.Color(0x0b0c10) }
  },
  vertexShader: /* glsl */ `
    uniform float uThickness;
    void main() {
      vec3 p = position + normalize(normal) * uThickness;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    void main() { gl_FragColor = vec4(uColor, 1.0); }
  `,
  side: THREE.BackSide
});
export const SHARED_OUTLINE_MATERIAL = OUTLINE_MAT;

// ---------------------------------------------------------------------------
// Geometry helpers (transforms are baked so parts can be merged per bone)
// ---------------------------------------------------------------------------
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function place(geo, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  _e.set(r[0], r[1], r[2]);
  _q.setFromEuler(_e);
  _m.compose(_p.set(p[0], p[1], p[2]), _q, _s.set(s[0], s[1], s[2]));
  geo.applyMatrix4(_m);
  return geo;
}

// Ellipsoid: radii [rx, ry, rz] at p
function ell(p, radii, r = [0, 0, 0], ws = 14, hs = 10) {
  return place(new THREE.SphereGeometry(1, ws, hs), p, r, radii);
}

// Tapered limb whose top sits at p and which extends down local -Y by len
function limb(rTop, rBot, len, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], seg = 10) {
  const g = new THREE.CylinderGeometry(rTop, rBot, len, seg, 1);
  g.translate(0, -len / 2, 0);
  return place(g, p, r, s);
}

function box(size, p, r = [0, 0, 0]) {
  return place(new THREE.BoxGeometry(size[0], size[1], size[2]), p, r);
}

// Cone with apex pointing along local +Y (base centred at p), rotated by r
function spike(radius, height, p, r = [0, 0, 0], seg = 6) {
  const g = new THREE.ConeGeometry(radius, height, seg);
  g.translate(0, height / 2, 0);
  return place(g, p, r);
}

// Open shell segment (for coats, skirts, hair curtains). theta 0 = +Z (rear)
function shell(rTop, rBot, h, p, thetaStart = 0, thetaLen = Math.PI * 2, s = [1, 1, 1], seg = 14) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, true, thetaStart, thetaLen);
  g.translate(0, -h / 2, 0);
  return place(g, p, [0, 0, 0], s);
}

function positionNormalOnly(g) {
  const c = new THREE.BufferGeometry();
  c.setAttribute('position', g.getAttribute('position'));
  c.setAttribute('normal', g.getAttribute('normal'));
  if (g.index) c.setIndex(g.index);
  return c;
}

function mergeList(list) {
  if (list.length === 1) return list[0];
  return mergeGeometries(list, false);
}

// Collects primitives for one bone and merges them per material -> few draw calls per rider
class Bone {
  constructor(group) {
    this.group = group;
    this.byMat = new Map();
    this.outline = [];
  }

  add(geo, mat, outline = true) {
    let list = this.byMat.get(mat);
    if (!list) {
      list = [];
      this.byMat.set(mat, list);
    }
    list.push(geo);
    if (outline) this.outline.push(geo);
    return this;
  }

  build() {
    for (const [mat, list] of this.byMat) {
      this.group.add(new THREE.Mesh(mergeList(list), mat));
    }
    if (this.outline.length) {
      const og = mergeList(this.outline.map(positionNormalOnly));
      this.group.add(new THREE.Mesh(og, OUTLINE_MAT));
    }
  }
}

// ---------------------------------------------------------------------------
// Rider builder
// ---------------------------------------------------------------------------
export function buildRider(charId, roadInfo) {
  const look = CHARACTER_LOOKS[charId] || CHARACTER_LOOKS.jin;
  const female = look.gender === 'f';
  const th = look.th;
  const sw = look.sw;
  const hw = look.hw;

  // Material cache (per rider so road glow can be recoloured independently)
  const matCache = new Map();
  const mat = (color, opts = {}) => {
    const key = `${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.side ?? ''}`;
    let m = matCache.get(key);
    if (!m) {
      m = createToonMaterial({ color, ...opts });
      matCache.set(key, m);
    }
    return m;
  };
  const colorOf = (c) => (c === 'skin' ? look.skin : c);

  const skinM = mat(look.skin);
  const hairM = mat(look.hair);
  const hairDS = mat(look.hair, { side: THREE.DoubleSide });
  const topM = mat(look.top.color);
  const top2M = mat(look.top.color2);
  const thighM = mat(colorOf(look.legs.thigh));
  const shinM = mat(colorOf(look.legs.shin));
  const handM = mat(colorOf(look.hands));
  const skateBodyM = mat(look.skate.body);
  const skateAccentM = mat(look.skate.accent);
  const frameM = mat(0x262c38);
  const eyeWhiteM = mat(0xfbfaf6);
  const eyeM = mat(look.eye, { emissive: look.eye, emissiveIntensity: 0.35 });
  const inkM = mat(0x111318);
  const mouthM = mat(0x7a2a2a);
  // Road-tinted glow (wheels, heel motor) — recoloured by setRoadColors()
  const glowM = createToonMaterial({ color: roadInfo.color, emissive: roadInfo.color, emissiveIntensity: 0.9 });

  const body = new THREE.Group();
  body.scale.setScalar(look.hs);

  const mk = (parent, pos = [0, 0, 0]) => {
    const g = new THREE.Group();
    g.position.set(pos[0], pos[1], pos[2]);
    parent.add(g);
    return { g, b: new Bone(g) };
  };

  const pelvis = mk(body, [0, FIG.hipY, 0]);
  const spine = mk(pelvis.g, [0, 0.02, 0]);
  const head = mk(spine.g, [0, FIG.chinRel - 0.02, 0]);
  const allBones = [pelvis.b, spine.b, head.b];

  // ---------------- Torso ----------------
  const chestRx = sw * 0.46;
  const waistRx = female ? 0.108 : 0.122;
  const sleeveless = look.top.sleeve === 'none';
  const torsoM = look.top.type === 'armor' ? topM : topM;

  spine.b.add(ell([0, 0.17, 0], [waistRx, 0.18, female ? 0.08 : 0.088]), torsoM);
  spine.b.add(ell([0, 0.45, 0.005], [chestRx, 0.2, female ? 0.112 : 0.122]), torsoM);
  if (female) {
    spine.b.add(ell([-0.052, 0.43, -0.082], [0.046, 0.042, 0.036]), torsoM);
    spine.b.add(ell([0.052, 0.43, -0.082], [0.046, 0.042, 0.036]), torsoM);
  }
  // Neck
  spine.b.add(limb(0.04 * th, 0.047 * th, 0.17, [0, FIG.chinRel, 0.008]), skinM);
  // Shoulder caps
  const capM = sleeveless ? skinM : topM;
  const shoulderY = FIG.shoulderRel - 0.02;
  spine.b.add(ell([-sw / 2, shoulderY, 0], [0.064 * th, 0.06 * th, 0.064 * th]), capM);
  spine.b.add(ell([sw / 2, shoulderY, 0], [0.064 * th, 0.06 * th, 0.064 * th]), capM);
  if (sleeveless) {
    // trapezius bridge so bare shoulders read as muscle, not floating balls
    spine.b.add(ell([0, shoulderY + 0.005, 0.01], [sw * 0.4, 0.05, 0.08]), skinM);
  }

  // Pelvis / hips
  const hipM = mat(colorOf(look.legs.shorts ?? look.legs.thigh));
  pelvis.b.add(ell([0, 0.01, 0], [0.15 * hw, 0.12, 0.102]), hipM);

  // ---------------- Outfit details per top type ----------------
  const coatBones = [];
  const addCoatPanels = (length, rBot, colorMat, trimMat, frontToo) => {
    const panels = [
      { start: 0, len: Math.PI * 0.5, back: true }, // back-right
      { start: -Math.PI * 0.5, len: Math.PI * 0.5, back: true } // back-left
    ];
    if (frontToo) {
      panels.push({ start: Math.PI * 0.5, len: Math.PI * 0.34, back: false }); // front-right
      panels.push({ start: Math.PI * 1.16, len: Math.PI * 0.34, back: false }); // front-left
    }
    for (const pnl of panels) {
      const bone = mk(pelvis.g, [0, 0.1, 0]);
      bone.b.add(shell(0.158 * hw, rBot, length, [0, 0, 0], pnl.start, pnl.len, [1, 1, 0.82], 8), colorMat);
      if (trimMat) {
        bone.b.add(
          shell(rBot + 0.006, rBot + 0.008, 0.045, [0, -length + 0.045, 0], pnl.start, pnl.len, [1, 1, 0.82], 8),
          trimMat,
          false
        );
      }
      coatBones.push({ g: bone.g, back: pnl.back, side: pnl.start >= 0 && pnl.start < Math.PI ? 1 : -1 });
      allBones.push(bone.b);
    }
  };

  const zipFront = (m) => spine.b.add(box([0.01, 0.5, 0.008], [0, 0.33, -0.128]), m, false);
  const hoodDown = (m, big = 1) =>
    spine.b.add(ell([0, 0.6, 0.12], [0.13 * big, 0.075 * big, 0.07 * big]), m);
  const collar = (m, r = 0.062, tube = 0.022) =>
    spine.b.add(place(new THREE.TorusGeometry(r, tube, 8, 18), [0, FIG.shoulderRel + 0.005, 0.008], [Math.PI / 2, 0, 0]), m);

  switch (look.top.type) {
    case 'windbreaker': {
      spine.b.add(ell([0, 0.55, 0.005], [chestRx * 1.02, 0.075, 0.126]), top2M); // shoulder yoke
      spine.b.add(ell([0, 0.02, 0], [waistRx * 1.25, 0.045, 0.1]), top2M); // hem band
      zipFront(inkM);
      hoodDown(topM);
      collar(topM);
      break;
    }
    case 'hoodie': {
      hoodDown(topM, 1.15);
      spine.b.add(box([0.17, 0.08, 0.02], [0, 0.14, -0.086]), topM); // kangaroo pocket
      spine.b.add(limb(0.005, 0.005, 0.12, [-0.03, 0.6, -0.11]), top2M, false);
      spine.b.add(limb(0.005, 0.005, 0.12, [0.03, 0.6, -0.11]), top2M, false);
      spine.b.add(ell([0, 0.02, 0], [waistRx * 1.25, 0.04, 0.098]), topM);
      break;
    }
    case 'raincoat': {
      hoodDown(topM, 1.1);
      collar(topM, 0.066, 0.026);
      spine.b.add(box([0.012, 0.52, 0.008], [0, 0.32, -0.128]), top2M, false);
      for (let i = 0; i < 4; i++) spine.b.add(ell([0.03, 0.5 - i * 0.12, -0.13], [0.01, 0.01, 0.006]), top2M, false);
      addCoatPanels(0.44, 0.23 * hw, topM, null, true);
      break;
    }
    case 'vest': {
      collar(topM, 0.07, 0.024);
      for (const sx of [-1, 1]) {
        spine.b.add(box([0.08, 0.07, 0.03], [sx * 0.075, 0.42, -0.12]), top2M);
        spine.b.add(box([0.08, 0.07, 0.03], [sx * 0.07, 0.24, -0.1]), top2M);
      }
      zipFront(inkM);
      break;
    }
    case 'ninja': {
      spine.b.add(ell([0, 0.08, 0], [waistRx * 1.2, 0.05, 0.1]), top2M); // sash
      spine.b.add(box([0.05, 0.62, 0.012], [0, 0.34, -0.128], [0, 0, 0.55]), top2M, false); // cross strap
      break;
    }
    case 'track': {
      collar(top2M, 0.06, 0.02);
      zipFront(top2M);
      spine.b.add(ell([0, 0.02, 0], [waistRx * 1.25, 0.04, 0.096]), top2M);
      break;
    }
    case 'longcoat': {
      const innerM = mat(look.top.inner);
      spine.b.add(box([0.11, 0.42, 0.02], [0, 0.34, -0.116]), innerM);
      for (const sx of [-1, 1]) {
        spine.b.add(box([0.022, 0.4, 0.012], [sx * 0.07, 0.38, -0.127], [0, 0, sx * -0.18]), top2M, false); // lapels
      }
      spine.b.add(shell(0.075, 0.068, 0.12, [0, FIG.shoulderRel + 0.08, 0.008], -Math.PI * 0.8, Math.PI * 1.6, [1, 1, 1], 12), topM); // high collar
      addCoatPanels(0.66, 0.27 * hw, topM, top2M, true);
      break;
    }
    case 'armor': {
      const plateM = top2M;
      const glowLine = mat(look.top.glow, { emissive: look.top.glow, emissiveIntensity: 1.0 });
      spine.b.add(ell([0, 0.47, -0.035], [chestRx * 0.88, 0.15, 0.1]), plateM);
      spine.b.add(ell([0, 0.2, -0.04], [waistRx * 0.75, 0.1, 0.06]), plateM);
      spine.b.add(box([0.008, 0.3, 0.006], [0, 0.42, -0.137]), glowLine, false);
      spine.b.add(box([0.16, 0.008, 0.006], [0, 0.36, -0.132]), glowLine, false);
      for (const sx of [-1, 1]) {
        spine.b.add(ell([sx * sw * 0.52, shoulderY + 0.03, 0], [0.085, 0.05, 0.085], [0, 0, sx * -0.35]), plateM);
      }
      collar(plateM, 0.058, 0.02);
      break;
    }
    default:
      break;
  }

  if (look.extras.includes('belt')) {
    const beltM = look.top.type === 'longcoat' ? top2M : mat(0x2a2016);
    pelvis.b.add(ell([0, 0.085, 0], [0.158 * hw, 0.032, 0.11]), beltM);
    pelvis.b.add(box([0.05, 0.04, 0.01], [0, 0.085, -0.112]), mat(0xc9ccd4), false);
  }
  if (look.extras.includes('headphones')) {
    const hpM = top2M;
    spine.b.add(place(new THREE.TorusGeometry(0.078, 0.014, 8, 20), [0, FIG.shoulderRel + 0.03, 0.01], [Math.PI / 2 + 0.25, 0, 0]), inkM);
    spine.b.add(place(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 14), [-0.07, FIG.shoulderRel + 0.02, -0.04], [0, 0, Math.PI / 2]), hpM);
    spine.b.add(place(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 14), [0.07, FIG.shoulderRel + 0.02, -0.04], [0, 0, Math.PI / 2]), hpM);
  }

  // Skirt (static on pelvis, flared so strides read through it)
  if (look.legs.skirt) {
    const skirtM = mat(look.legs.skirt, { side: THREE.DoubleSide });
    pelvis.b.add(shell(0.152 * hw, 0.26 * hw, 0.22, [0, 0.07, 0], 0, Math.PI * 2, [1, 1, 0.85], 16), skirtM);
  }

  // Scarf (animated tails trail behind neck)
  let scarfBone = null;
  if (look.extras.includes('scarf')) {
    const scarfM = mat(look.top.color2, { side: THREE.DoubleSide });
    spine.b.add(place(new THREE.TorusGeometry(0.062, 0.032, 8, 16), [0, FIG.shoulderRel + 0.04, 0.008], [Math.PI / 2, 0, 0]), scarfM);
    const sb = mk(spine.g, [0, FIG.shoulderRel + 0.04, 0.07]);
    sb.b.add(box([0.07, 0.012, 0.78], [-0.035, 0, 0.39], [0, 0.08, 0]), scarfM);
    sb.b.add(box([0.06, 0.012, 0.6], [0.04, -0.02, 0.3], [0, -0.1, 0]), scarfM);
    scarfBone = sb.g;
    allBones.push(sb.b);
  }

  // ---------------- Head ----------------
  const faceHidden = look.hairStyle === 'hood';
  if (!faceHidden) {
    head.b.add(ell([0, 0.135, 0], [0.092, 0.1, 0.098]), skinM);
    head.b.add(ell([0, 0.075, -0.012], [0.068, 0.075, 0.075]), skinM);
    head.b.add(ell([-0.09, 0.11, 0.004], [0.013, 0.03, 0.02]), skinM, false);
    head.b.add(ell([0.09, 0.11, 0.004], [0.013, 0.03, 0.02]), skinM, false);
    head.b.add(ell([0, 0.088, -0.099], [0.008, 0.012, 0.008]), skinM, false); // nose
    head.b.add(box([0.022, 0.0045, 0.004], [0, 0.046, -0.085]), mouthM, false);
    if (look.hairStyle !== 'short') {
      for (const sx of [-1, 1]) {
        head.b.add(ell([sx * 0.036, 0.112, -0.088], [0.023, female ? 0.019 : 0.016, 0.01]), eyeWhiteM, false);
        head.b.add(ell([sx * 0.034, 0.11, -0.095], [0.012, female ? 0.017 : 0.015, 0.006]), eyeM, false);
        head.b.add(ell([sx * 0.033, 0.112, -0.1], [0.005, 0.007, 0.002]), inkM, false);
        head.b.add(box([0.034, 0.006, 0.005], [sx * 0.04, 0.137, -0.099], [0, 0, sx * (female ? -0.12 : -0.22)]), mat(look.hair), false);
      }
    }
  }

  const helmet = (scale = [0.1, 0.105, 0.108], center = [0, 0.152, 0.01]) => head.b.add(ell(center, scale, [0, 0, 0], 16, 12), hairM);
  const bangs = (list) => {
    for (const [x, y, rz, h, r] of list) head.b.add(spike(r ?? 0.03, h ?? 0.06, [x, y, -0.094], [Math.PI, 0, rz]), hairM);
  };

  let tailBone = null;
  switch (look.hairStyle) {
    case 'swept': {
      helmet();
      const spikes = [
        [0, 0.235, 0.0, 1.1, 0, 0.045, 0.16],
        [-0.05, 0.225, 0.03, 1.25, 0.45, 0.04, 0.14],
        [0.05, 0.225, 0.03, 1.25, -0.45, 0.04, 0.14],
        [0, 0.2, 0.08, 1.65, 0, 0.042, 0.15],
        [-0.075, 0.17, 0.06, 1.5, 0.75, 0.035, 0.12],
        [0.075, 0.17, 0.06, 1.5, -0.75, 0.035, 0.12],
        [0, 0.13, 0.1, 2.1, 0, 0.04, 0.12]
      ];
      for (const [x, y, z, rx, rz, r, h] of spikes) head.b.add(spike(r, h, [x, y, z], [rx, 0, rz]), hairM);
      // asymmetric swept fringe over the left brow
      head.b.add(spike(0.034, 0.1, [0.01, 0.205, -0.085], [Math.PI - 0.35, 0, -0.75]), hairM);
      head.b.add(spike(0.026, 0.07, [-0.045, 0.19, -0.088], [Math.PI - 0.2, 0, -0.35]), hairM);
      break;
    }
    case 'ponytail': {
      helmet();
      bangs([
        [-0.04, 0.19, 0.25, 0.065],
        [0.0, 0.195, 0.0, 0.07],
        [0.042, 0.19, -0.25, 0.065]
      ]);
      head.b.add(place(new THREE.TorusGeometry(0.022, 0.009, 6, 12), [0, 0.22, 0.09], [0.6, 0, 0]), mat(0xf2f2f2), false);
      const tb = mk(head.g, [0, 0.225, 0.095]);
      tb.b.add(ell([0, -0.02, 0], [0.04, 0.05, 0.04]), hairM);
      const t = new THREE.ConeGeometry(0.052, 0.55, 9);
      t.rotateX(Math.PI);
      t.translate(0, -0.3, 0);
      tb.b.add(t, hairM);
      tailBone = tb.g;
      allBones.push(tb.b);
      break;
    }
    case 'bob': {
      helmet([0.106, 0.108, 0.112]);
      head.b.add(shell(0.108, 0.12, 0.15, [0, 0.175, 0.008], -Math.PI * 0.72, Math.PI * 1.44, [1, 1, 1.04], 16), hairDS);
      head.b.add(shell(0.104, 0.106, 0.05, [0, 0.19, 0.006], Math.PI - Math.PI * 0.32, Math.PI * 0.64, [1, 1, 1], 12), hairDS);
      break;
    }
    case 'dreads': {
      helmet([0.097, 0.1, 0.104], [0, 0.148, 0.01]);
      head.b.add(place(new THREE.TorusGeometry(0.098, 0.012, 6, 20), [0, 0.17, 0.008], [Math.PI / 2 + 0.12, 0, 0]), mat(look.top.color), false);
      for (let k = -3; k <= 3; k++) {
        const a = k * 0.3;
        const len = 0.3 + (3 - Math.abs(k)) * 0.03;
        head.b.add(
          limb(0.017, 0.012, len, [Math.sin(a) * 0.085, 0.19, 0.012 + Math.cos(a) * 0.088], [-0.4, 0, Math.sin(a) * 0.35], [1, 1, 1], 6),
          hairM
        );
      }
      break;
    }
    case 'hood': {
      head.b.add(ell([0, 0.13, 0.015], [0.118, 0.128, 0.13], [0, 0, 0], 16, 12), topM);
      head.b.add(spike(0.05, 0.08, [0, 0.215, -0.08], [Math.PI * 0.62, 0, 0]), topM);
      head.b.add(spike(0.05, 0.16, [0, 0.12, 0.13], [Math.PI * 0.85, 0, 0]), topM);
      head.b.add(ell([0, 0.1, -0.103], [0.072, 0.076, 0.016]), mat(0x07070a), false); // shadowed face
      head.b.add(ell([0, 0.064, -0.112], [0.068, 0.04, 0.014]), mat(0x1b1b22), false); // mask
      const eyeGlow = mat(look.eye, { emissive: look.eye, emissiveIntensity: 1.2 });
      for (const sx of [-1, 1]) {
        head.b.add(box([0.03, 0.008, 0.004], [sx * 0.031, 0.112, -0.121], [0, 0, sx * -0.22]), eyeGlow, false);
      }
      break;
    }
    case 'buns': {
      helmet();
      bangs([
        [-0.038, 0.19, 0.2, 0.06],
        [0.004, 0.193, -0.05, 0.065],
        [0.045, 0.188, -0.3, 0.06]
      ]);
      const ribbonM = mat(look.top.color2);
      for (const sx of [-1, 1]) {
        head.b.add(ell([sx * 0.072, 0.225, 0.03], [0.052, 0.05, 0.05]), hairM);
        head.b.add(box([0.05, 0.022, 0.014], [sx * 0.072, 0.18, 0.03], [0, 0, sx * 0.4]), ribbonM, false);
        head.b.add(spike(0.018, 0.13, [sx * 0.088, 0.16, -0.045], [Math.PI, 0, sx * -0.06]), hairM);
      }
      break;
    }
    case 'longtail': {
      helmet();
      head.b.add(spike(0.032, 0.11, [-0.03, 0.205, -0.088], [Math.PI - 0.15, 0, 0.55]), hairM);
      head.b.add(spike(0.032, 0.11, [0.03, 0.205, -0.088], [Math.PI - 0.15, 0, -0.55]), hairM);
      for (const sx of [-1, 1]) head.b.add(spike(0.022, 0.18, [sx * 0.085, 0.17, -0.045], [Math.PI, 0, sx * -0.05]), hairM);
      head.b.add(place(new THREE.TorusGeometry(0.024, 0.01, 6, 12), [0, 0.06, 0.1], [0.3, 0, 0]), top2M, false);
      const tb = mk(head.g, [0, 0.07, 0.1]);
      const t = new THREE.ConeGeometry(0.046, 0.7, 9);
      t.rotateX(Math.PI);
      t.translate(0, -0.36, 0);
      tb.b.add(t, hairM);
      tailBone = tb.g;
      allBones.push(tb.b);
      break;
    }
    case 'short': {
      helmet([0.102, 0.105, 0.108]);
      head.b.add(spike(0.045, 0.12, [0.035, 0.215, -0.08], [Math.PI - 0.45, 0, -0.85]), hairM);
      head.b.add(spike(0.03, 0.08, [-0.06, 0.18, -0.07], [Math.PI - 0.2, 0, 0.2]), hairM);
      for (const sx of [-1, 0, 1]) head.b.add(spike(0.03, 0.08, [sx * 0.05, 0.08, 0.095], [Math.PI * 0.8, 0, -sx * 0.3]), hairM);
      const visorM = mat(look.top.glow, { emissive: look.top.glow, emissiveIntensity: 1.1, side: THREE.DoubleSide });
      head.b.add(shell(0.103, 0.101, 0.036, [0, 0.13, 0], Math.PI - Math.PI * 0.42, Math.PI * 0.84, [1, 1, 1.02], 16), visorM, false);
      const chrome = mat(0xc8ccd6);
      for (const sx of [-1, 1]) {
        head.b.add(place(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 12), [sx * 0.1, 0.112, 0], [0, 0, Math.PI / 2]), chrome);
        head.b.add(limb(0.006, 0.004, 0.07, [sx * 0.112, 0.18, 0.01], [0, 0, sx * -0.3]), chrome, false);
      }
      break;
    }
    default:
      helmet();
  }

  // ---------------- Arms ----------------
  const arms = [];
  for (const sx of [-1, 1]) {
    const upper = mk(spine.g, [sx * sw / 2, shoulderY, 0]);
    const fore = mk(upper.g, [0, -FIG.upperArm, 0]);
    const long = look.top.sleeve === 'long';
    const upM = sleeveless ? skinM : topM;
    const foM = long ? topM : skinM;
    const sleeveBulk = long && look.top.type !== 'armor' && look.top.type !== 'ninja' ? 1.12 : 1;
    upper.b.add(limb(0.05 * th * sleeveBulk, 0.042 * th * sleeveBulk, FIG.upperArm), upM);
    upper.b.add(ell([0, -FIG.upperArm, 0], [0.043 * th * sleeveBulk, 0.043 * th * sleeveBulk, 0.043 * th * sleeveBulk]), upM);
    fore.b.add(limb(0.042 * th * sleeveBulk, 0.031 * th * sleeveBulk, FIG.foreArm), foM);
    fore.b.add(ell([0, -FIG.foreArm - 0.045, -0.006], [0.032, 0.058, 0.043]), handM);
    fore.b.add(ell([sx * -0.026, -FIG.foreArm - 0.03, -0.03], [0.012, 0.03, 0.013], [0.5, 0, 0]), handM, false);

    if (look.top.type === 'windbreaker' || look.top.type === 'track') {
      fore.b.add(limb(0.039 * th * sleeveBulk, 0.037 * th * sleeveBulk, 0.05, [0, -FIG.foreArm + 0.04, 0]), top2M);
    }
    if (look.top.type === 'track') {
      upper.b.add(box([0.012, FIG.upperArm, 0.02], [sx * 0.052, -FIG.upperArm / 2, 0]), top2M, false);
      fore.b.add(box([0.012, FIG.foreArm, 0.02], [sx * 0.042, -FIG.foreArm / 2, 0]), top2M, false);
    }
    if (look.wraps) {
      fore.b.add(limb(0.035 * th, 0.033 * th, 0.08, [0, -FIG.foreArm + 0.07, 0]), mat(look.wraps));
    }
    if (look.top.type === 'armor') {
      fore.b.add(ell([0, -0.12, -0.005], [0.045, 0.1, 0.045]), top2M);
      const glowLine = mat(look.top.glow, { emissive: look.top.glow, emissiveIntensity: 1.0 });
      fore.b.add(box([0.006, 0.16, 0.006], [sx * 0.046, -0.12, 0]), glowLine, false);
    }
    arms.push({ upper: upper.g, fore: fore.g, side: sx });
    allBones.push(upper.b, fore.b);
  }

  // ---------------- Legs + A-T skates ----------------
  const legs = [];
  for (const sx of [-1, 1]) {
    const thigh = mk(pelvis.g, [sx * 0.085 * hw, -0.01, 0]);
    const shin = mk(thigh.g, [0, -FIG.thighLen, 0]);
    const ankle = mk(shin.g, [0, -FIG.shinLen, 0]);
    const tR = (female ? 0.086 : 0.088) * th;
    thigh.b.add(limb(tR, 0.058 * th, FIG.thighLen), thighM);
    thigh.b.add(ell([0, -FIG.thighLen, 0], [0.058 * th, 0.06 * th, 0.06 * th]), thighM);
    shin.b.add(limb(0.058 * th, 0.045 * th, FIG.shinLen), shinM);
    shin.b.add(ell([0, -0.13, 0.016], [0.056 * th, 0.11, 0.058 * th]), shinM);

    if (look.legs.shorts) {
      thigh.b.add(limb(tR * 1.12, tR * 1.02, 0.19, [0, 0.02, 0]), mat(look.legs.shorts));
    }
    if (look.legs.stripe) {
      thigh.b.add(box([0.012, FIG.thighLen, 0.022], [sx * (tR - 0.012), -FIG.thighLen / 2, 0], [0, 0, sx * -0.06]), mat(look.legs.stripe), false);
      shin.b.add(box([0.012, FIG.shinLen * 0.7, 0.02], [sx * 0.052, -FIG.shinLen * 0.35, 0], [0, 0, sx * -0.03]), mat(look.legs.stripe), false);
    }
    if (look.legs.pockets) {
      thigh.b.add(box([0.03, 0.1, 0.08], [sx * (tR - 0.004), -0.24, 0]), mat(look.legs.pockets));
    }
    if (look.legs.wraps) {
      shin.b.add(limb(0.05 * th, 0.047 * th, 0.12, [0, -FIG.shinLen + 0.3, 0]), mat(look.legs.wraps));
    }
    if (look.legs.plates) {
      const plateM = mat(look.legs.plates);
      const glowLine = mat(look.legs.glow, { emissive: look.legs.glow, emissiveIntensity: 1.0 });
      thigh.b.add(ell([0, -0.2, -0.03], [0.07, 0.15, 0.06]), plateM);
      shin.b.add(ell([0, -0.17, -0.025], [0.052, 0.14, 0.05]), plateM);
      shin.b.add(box([0.006, 0.2, 0.006], [0, -0.17, -0.077]), glowLine, false);
    }

    // A-T boot cuff hugging the lower shin
    shin.b.add(limb(0.06 * th, 0.064 * th, 0.18, [0, -FIG.shinLen + 0.18, 0]), skateBodyM);
    shin.b.add(place(new THREE.TorusGeometry(0.064 * th, 0.011, 6, 14), [0, -FIG.shinLen + 0.12, 0], [Math.PI / 2, 0, 0]), skateAccentM, false);

    // Foot shell, sole, chassis, 3 inline wheels and the heel motor
    ankle.b.add(ell([0, -0.03, -0.04], [0.058, 0.052, 0.135]), skateBodyM);
    ankle.b.add(ell([0, -0.036, -0.15], [0.05, 0.04, 0.05]), skateAccentM);
    ankle.b.add(box([0.105, 0.024, 0.3], [0, -0.07, -0.04]), frameM);
    ankle.b.add(box([0.036, 0.08, 0.32], [0, -0.12, -0.04]), frameM);
    ankle.b.add(box([0.008, 0.05, 0.22], [sx * 0.056, -0.04, -0.02]), skateAccentM, false);
    for (const wz of [-0.16, -0.045, 0.07]) {
      ankle.b.add(place(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 14), [0, -0.1885, wz], [0, 0, Math.PI / 2]), glowM);
    }
    ankle.b.add(place(new THREE.CylinderGeometry(0.036, 0.036, 0.08, 10), [0, -0.1, 0.13], [0, 0, Math.PI / 2]), glowM);

    legs.push({ thigh: thigh.g, shin: shin.g, ankle: ankle.g, side: sx });
    allBones.push(thigh.b, shin.b, ankle.b);
  }

  for (const b of allBones) b.build();

  function setRoadColors(color) {
    glowM.color.set(color);
    glowM.emissive.set(color);
  }

  function dispose() {
    body.traverse((o) => {
      if (o.isMesh) o.geometry.dispose();
    });
    for (const m of matCache.values()) m.dispose();
    glowM.dispose();
  }

  return {
    body,
    look,
    bones: {
      pelvis: pelvis.g,
      spine: spine.g,
      head: head.g,
      arms,
      legs,
      coat: coatBones,
      tail: tailBone,
      scarf: scarfBone
    },
    setRoadColors,
    dispose
  };
}
