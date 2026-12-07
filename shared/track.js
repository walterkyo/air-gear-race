import { TRACK_LENGTH, ZONES } from './constants.js';

const STEP_M = 2;
const FRAME_COUNT = TRACK_LENGTH / STEP_M + 1; // 1401 frames (0..2800m every 2m)

function vec3(x, y, z) {
  return { x, y, z };
}

function add3(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function sub3(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scale3(a, s) {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function dot3(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross3(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function len3(a) {
  return Math.hypot(a.x, a.y, a.z);
}

function norm3(a) {
  const l = len3(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Catmull-Rom centripetal/uniform evaluator on control points
function evalCatmullRom(pts, t) {
  const n = pts.length;
  const scaled = Math.max(0, Math.min(n - 1, t * (n - 1)));
  const i = Math.min(n - 2, Math.floor(scaled));
  const u = scaled - i;

  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[Math.min(n - 1, i + 1)];
  const p3 = pts[Math.min(n - 1, i + 2)];

  const u2 = u * u;
  const u3 = u2 * u;

  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
    y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
    z: 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3)
  };
}

// Hand-tuned 3D control points spanning X, Y, and Z like iconic Air Gear manga battlegrounds:
// Zone 0: 東雲東中屋頂區 (+Z/-Z -> sharp +X rooftop slalom -> dive entry)
// Zone 1: 舊都心立體停車場・地下暴風水道 (Full 360-degree descending helix reversing T.z -> +Z -> -Z)
// Zone 2: 巨型管線與鋼鐵吊臂 (Sweeping cross-city diagonal X-Z climb over cables & pipes)
// Zone 3: 特洛伊木馬高塔 (Steep 3D spiral ascent wrapping around the central Trojan Tower monolith)
const RAW_CONTROL_POINTS = [
  // Zone 0: 東雲東中屋頂區 (0..700m)
  vec3(0, 84, 0),
  vec3(0, 86, -85),
  vec3(38, 102, -165),
  vec3(120, 114, -210),
  vec3(220, 100, -210),
  vec3(305, 86, -180),
  vec3(340, 76, -265),
  vec3(295, 74, -370),
  vec3(230, 72, -495),

  // Zone 1: 舊都心立體停車場 360° 螺旋下潛 + 暴風水道 (700..1450m)
  vec3(205, 68, -620),
  vec3(171, 59, -701),
  vec3(90, 49, -735),
  vec3(9, 39, -701),
  vec3(-25, 30, -620),
  vec3(9, 22, -539),
  vec3(90, 16, -505),
  vec3(171, 14, -539),
  vec3(255, 16, -635),

  // Zone 2: 巨型管線與鋼鐵吊臂高空橫跨 (1450..2150m)
  vec3(285, 24, -755),
  vec3(250, 42, -880),
  vec3(135, 64, -975),
  vec3(-25, 86, -1045),
  vec3(-180, 104, -1120),
  vec3(-275, 118, -1230),

  // Zone 3: 特洛伊木馬高塔 3D 螺旋登頂 // FIRE~~~! (2150..2800m)
  vec3(-275, 134, -1390),
  vec3(-238, 152, -1478),
  vec3(-150, 170, -1515),
  vec3(-62, 188, -1478),
  vec3(-25, 206, -1390),
  vec3(-62, 224, -1302),
  vec3(-150, 238, -1265),
  vec3(-235, 248, -1290)
];

function computeBankAngle(s, framesPos, idx) {
  // Centrifugal banking proportional to horizontal curvature (up to ±0.50 rad on 360° spiral turns)
  const i0 = Math.max(0, idx - 6);
  const i1 = Math.min(framesPos.length - 1, idx + 6);
  const p0 = framesPos[i0];
  const pm = framesPos[idx];
  const p1 = framesPos[i1];
  const v1 = norm3(sub3(pm, p0));
  const v2 = norm3(sub3(p1, pm));
  const turnCrossY = v1.z * v2.x - v1.x * v2.z;
  let bank = Math.max(-0.50, Math.min(0.50, turnCrossY * 2.6));
  // Flatten start grid and finish summit arch cleanly
  bank *= smoothstep(10, 80, s) * (1 - smoothstep(TRACK_LENGTH - 120, TRACK_LENGTH - 20, s));
  return bank;
}

function computeHalfWidth(s) {
  if (s < 160) return lerp(11.5, 9.6, smoothstep(40, 160, s));
  if (s < 700) return 9.6;
  if (s < 1450) return lerp(9.6, 11.2, Math.sin(((s - 700) / 750) * Math.PI));
  if (s < 2150) return lerp(9.6, 8.4, Math.sin(((s - 1450) / 700) * Math.PI));
  return lerp(8.8, 10.4, smoothstep(2150, 2800, s));
}

function getZoneIndex(s) {
  for (let i = 0; i < ZONES.length; i++) {
    if (s <= ZONES[i].sEnd) return i;
  }
  return ZONES.length - 1;
}

export function createTrack() {
  // 1. High-density raw curve evaluation
  const RAW_SAMPLES = 4000;
  const rawPts = new Array(RAW_SAMPLES + 1);
  const cumLen = new Float64Array(RAW_SAMPLES + 1);
  rawPts[0] = evalCatmullRom(RAW_CONTROL_POINTS, 0);
  cumLen[0] = 0;

  for (let i = 1; i <= RAW_SAMPLES; i++) {
    rawPts[i] = evalCatmullRom(RAW_CONTROL_POINTS, i / RAW_SAMPLES);
    cumLen[i] = cumLen[i - 1] + len3(sub3(rawPts[i], rawPts[i - 1]));
  }

  const totalRawLength = cumLen[RAW_SAMPLES];
  const worldScale = TRACK_LENGTH / totalRawLength;

  // 2. Resample uniformly every STEP_M (2m) so 1 unit of s === 1m in world space
  const positions = new Array(FRAME_COUNT);
  let rawCursor = 0;
  for (let i = 0; i < FRAME_COUNT; i++) {
    const targetRawLen = (i * STEP_M) / worldScale;
    while (rawCursor < RAW_SAMPLES - 1 && cumLen[rawCursor + 1] < targetRawLen) {
      rawCursor++;
    }
    const segLen = cumLen[rawCursor + 1] - cumLen[rawCursor] || 1;
    const alpha = Math.max(0, Math.min(1, (targetRawLen - cumLen[rawCursor]) / segLen));
    const pA = rawPts[rawCursor];
    const pB = rawPts[rawCursor + 1];
    positions[i] = {
      x: lerp(pA.x, pB.x, alpha) * worldScale,
      y: lerp(pA.y, pB.y, alpha) * worldScale,
      z: lerp(pA.z, pB.z, alpha) * worldScale
    };
  }

  // 3. Build World-Up Anchored Right-Handed Basis [R, U, -T]
  const frames = new Array(FRAME_COUNT);
  const worldUp = vec3(0, 1, 0);
  let prevBank = 0;

  for (let i = 0; i < FRAME_COUNT; i++) {
    const s = i * STEP_M;
    const prevP = positions[Math.max(0, i - 1)];
    const nextP = positions[Math.min(FRAME_COUNT - 1, i + 1)];
    const T = norm3(sub3(nextP, prevP));
    const R0 = norm3(cross3(T, worldUp));
    const U0 = norm3(cross3(R0, T));

    const targetBank = computeBankAngle(s, positions, i);
    const bank = lerp(prevBank, targetBank, 0.2);
    prevBank = bank;

    const c = Math.cos(bank);
    const sn = Math.sin(bank);
    const R = norm3(add3(scale3(R0, c), scale3(U0, sn)));
    const U = norm3(add3(scale3(R0, -sn), scale3(U0, c)));

    frames[i] = {
      s,
      pos: positions[i],
      T,
      R,
      U,
      bank,
      halfWidth: computeHalfWidth(s),
      zoneIndex: getZoneIndex(s)
    };
  }

  // 4. Track Gameplay Features (ordered along s)
  const gaps = [
    { id: 0, sStart: 258, sEnd: 294, dropY: -5.5 },
    { id: 1, sStart: 562, sEnd: 598, dropY: -5.5 },
    { id: 2, sStart: 1620, sEnd: 1662, dropY: -6.0 },
    { id: 3, sStart: 2350, sEnd: 2392, dropY: -5.5 }
  ];

  const ramps = [
    { id: 0, sStart: 120, sEnd: 136, xMin: -4.5, xMax: 4.5, height: 2.4, launchVy: 16.0, launchVs: 4.5 },
    { id: 1, sStart: 240, sEnd: 257, xMin: -7.5, xMax: 7.5, height: 3.3, launchVy: 19.0, launchVs: 6.5 },
    { id: 2, sStart: 420, sEnd: 436, xMin: -3.5, xMax: 4.0, height: 2.8, launchVy: 17.5, launchVs: 5.0 },
    { id: 3, sStart: 542, sEnd: 561, xMin: -7.5, xMax: 7.5, height: 3.4, launchVy: 19.5, launchVs: 7.0 },
    { id: 4, sStart: 780, sEnd: 796, xMin: -5.0, xMax: 5.0, height: 2.6, launchVy: 16.8, launchVs: 5.5 },
    { id: 5, sStart: 965, sEnd: 982, xMin: -2.0, xMax: 6.5, height: 3.0, launchVy: 18.0, launchVs: 6.0 },
    { id: 6, sStart: 1180, sEnd: 1196, xMin: -6.5, xMax: 2.5, height: 2.9, launchVy: 17.8, launchVs: 6.0 },
    { id: 7, sStart: 1385, sEnd: 1403, xMin: -5.5, xMax: 5.5, height: 3.4, launchVy: 20.0, launchVs: 7.2 },
    { id: 8, sStart: 1500, sEnd: 1517, xMin: -4.5, xMax: 4.5, height: 2.8, launchVy: 18.5, launchVs: 6.0 },
    { id: 9, sStart: 1600, sEnd: 1619, xMin: -7.0, xMax: 7.0, height: 3.6, launchVy: 20.5, launchVs: 7.5 },
    { id: 10, sStart: 1785, sEnd: 1802, xMin: -4.0, xMax: 4.0, height: 3.1, launchVy: 18.6, launchVs: 6.5 },
    { id: 11, sStart: 1960, sEnd: 1978, xMin: -5.5, xMax: 5.5, height: 3.2, launchVy: 19.2, launchVs: 6.8 },
    { id: 12, sStart: 2155, sEnd: 2173, xMin: -6.5, xMax: 6.5, height: 3.5, launchVy: 20.0, launchVs: 7.5 },
    { id: 13, sStart: 2330, sEnd: 2349, xMin: -7.5, xMax: 7.5, height: 3.6, launchVy: 21.0, launchVs: 7.5 },
    { id: 14, sStart: 2540, sEnd: 2558, xMin: -5.5, xMax: 5.5, height: 3.3, launchVy: 20.2, launchVs: 7.0 },
    { id: 15, sStart: 2665, sEnd: 2682, xMin: -4.5, xMax: 4.5, height: 3.0, launchVy: 18.5, launchVs: 6.5 }
  ];

  const walls = [
    { id: 0, sStart: 160, sEnd: 235, side: 1, maxHeight: 12, style: 'billboard' },
    { id: 1, sStart: 325, sEnd: 410, side: -1, maxHeight: 13, style: 'billboard' },
    { id: 2, sStart: 480, sEnd: 540, side: 1, maxHeight: 12, style: 'glass_facade' },
    { id: 3, sStart: 620, sEnd: 695, side: -1, maxHeight: 12, style: 'billboard' },
    { id: 4, sStart: 720, sEnd: 850, side: -1, maxHeight: 14, style: 'parking' },
    { id: 5, sStart: 870, sEnd: 1020, side: 1, maxHeight: 15, style: 'parking' },
    { id: 6, sStart: 1050, sEnd: 1175, side: -1, maxHeight: 14, style: 'parking' },
    { id: 7, sStart: 1220, sEnd: 1365, side: 1, maxHeight: 13, style: 'glass_facade' },
    { id: 8, sStart: 1480, sEnd: 1590, side: -1, maxHeight: 14, style: 'tower' },
    { id: 9, sStart: 1685, sEnd: 1780, side: 1, maxHeight: 14, style: 'tower' },
    { id: 10, sStart: 1840, sEnd: 1955, side: -1, maxHeight: 15, style: 'glass_facade' },
    { id: 11, sStart: 2010, sEnd: 2130, side: 1, maxHeight: 14, style: 'tower' },
    { id: 12, sStart: 2210, sEnd: 2320, side: -1, maxHeight: 16, style: 'tower' },
    { id: 13, sStart: 2415, sEnd: 2530, side: 1, maxHeight: 16, style: 'glass_facade' },
    { id: 14, sStart: 2575, sEnd: 2660, side: -1, maxHeight: 15, style: 'tower' },
    { id: 15, sStart: 2690, sEnd: 2770, side: 1, maxHeight: 15, style: 'billboard' }
  ];

  const rails = [
    { id: 0, sStart: 135, sEnd: 215, xStart: 0.0, xEnd: 3.5, yStart: 2.8, yEnd: 3.0, kind: 'rail' },
    { id: 1, sStart: 262, sEnd: 330, xStart: -5.0, xEnd: -4.2, yStart: 4.2, yEnd: 3.0, kind: 'rail' },
    { id: 2, sStart: 438, sEnd: 515, xStart: 2.2, xEnd: -2.2, yStart: 4.0, yEnd: 3.4, kind: 'rail' },
    { id: 3, sStart: 605, sEnd: 685, xStart: -5.5, xEnd: -5.5, yStart: 2.6, yEnd: 3.2, kind: 'pipe' },
    { id: 4, sStart: 798, sEnd: 885, xStart: 4.0, xEnd: 5.5, yStart: 3.8, yEnd: 3.4, kind: 'rail' },
    { id: 5, sStart: 984, sEnd: 1085, xStart: 3.5, xEnd: -2.0, yStart: 4.6, yEnd: 3.8, kind: 'pipe' },
    { id: 6, sStart: 1198, sEnd: 1295, xStart: -4.2, xEnd: 1.5, yStart: 4.2, yEnd: 3.2, kind: 'rail' },
    { id: 7, sStart: 1310, sEnd: 1395, xStart: 4.2, xEnd: 0.0, yStart: 3.4, yEnd: 4.5, kind: 'pipe' },
    { id: 8, sStart: 1405, sEnd: 1515, xStart: 0.0, xEnd: -4.5, yStart: 5.2, yEnd: 5.8, kind: 'pipe' },
    { id: 9, sStart: 1525, sEnd: 1615, xStart: 5.2, xEnd: 4.0, yStart: 4.2, yEnd: 5.0, kind: 'crane' },
    { id: 10, sStart: 1622, sEnd: 1715, xStart: -3.2, xEnd: 0.5, yStart: 5.6, yEnd: 5.0, kind: 'pipe' },
    { id: 11, sStart: 1804, sEnd: 1905, xStart: 0.0, xEnd: 4.8, yStart: 5.8, yEnd: 4.8, kind: 'crane' },
    { id: 12, sStart: 1980, sEnd: 2075, xStart: -4.5, xEnd: -1.5, yStart: 4.8, yEnd: 4.2, kind: 'pipe' },
    { id: 13, sStart: 2090, sEnd: 2170, xStart: 2.0, xEnd: 3.5, yStart: 4.0, yEnd: 5.2, kind: 'crane' },
    { id: 14, sStart: 2175, sEnd: 2275, xStart: 2.5, xEnd: -2.5, yStart: 5.6, yEnd: 4.6, kind: 'crane' },
    { id: 15, sStart: 2352, sEnd: 2445, xStart: -4.8, xEnd: 2.8, yStart: 6.0, yEnd: 4.6, kind: 'rail' },
    { id: 16, sStart: 2465, sEnd: 2555, xStart: 5.2, xEnd: 5.2, yStart: 3.5, yEnd: 4.2, kind: 'pipe' },
    { id: 17, sStart: 2560, sEnd: 2655, xStart: 0.0, xEnd: 0.0, yStart: 5.2, yEnd: 4.0, kind: 'crane' },
    { id: 18, sStart: 2684, sEnd: 2765, xStart: -3.8, xEnd: 3.8, yStart: 4.8, yEnd: 3.5, kind: 'rail' }
  ];

  // 8 destructible glass curtain walls (id 0..7 fits into u32 bitmask)
  const glassWalls = [
    { id: 0, s: 315, xMin: -4.2, xMax: 4.2, yMin: 0, yMax: 5.5 },
    { id: 1, s: 645, xMin: -5.5, xMax: 5.5, yMin: 0, yMax: 5.5 },
    { id: 2, s: 940, xMin: -6.5, xMax: 6.5, yMin: 0, yMax: 6.0 },
    { id: 3, s: 1335, xMin: -6.0, xMax: 6.0, yMin: 0, yMax: 6.0 },
    { id: 4, s: 1740, xMin: -5.5, xMax: 5.5, yMin: 0, yMax: 6.0 },
    { id: 5, s: 2110, xMin: -6.0, xMax: 6.0, yMin: 0, yMax: 6.5 },
    { id: 6, s: 2450, xMin: -6.5, xMax: 6.5, yMin: 0, yMax: 6.5 },
    { id: 7, s: 2625, xMin: -7.0, xMax: 7.0, yMin: 0, yMax: 7.0 }
  ];

  const windTunnels = [
    { id: 0, sStart: 360, sEnd: 415, x: 5.5, y: 4.2, radius: 3.6, boostVs: 22, liftVy: 6.0 },
    { id: 1, sStart: 890, sEnd: 945, x: -5.5, y: 4.0, radius: 3.6, boostVs: 24, liftVy: 5.5 },
    { id: 2, sStart: 1270, sEnd: 1330, x: 5.0, y: 4.4, radius: 3.8, boostVs: 25, liftVy: 6.2 },
    { id: 3, sStart: 1690, sEnd: 1755, x: -4.5, y: 5.6, radius: 3.8, boostVs: 26, liftVy: 6.8 },
    { id: 4, sStart: 2040, sEnd: 2105, x: 4.2, y: 5.2, radius: 3.8, boostVs: 26, liftVy: 6.5 },
    { id: 5, sStart: 2260, sEnd: 2320, x: 0.0, y: 5.4, radius: 3.8, boostVs: 27, liftVy: 6.8 },
    { id: 6, sStart: 2480, sEnd: 2540, x: -4.8, y: 5.5, radius: 4.0, boostVs: 28, liftVy: 7.0 }
  ];

  function sampleTrack(s, out) {
    const clamped = Math.max(0, Math.min(TRACK_LENGTH, s));
    const fIdx = clamped / STEP_M;
    const i0 = Math.min(FRAME_COUNT - 2, Math.floor(fIdx));
    const t = fIdx - i0;
    const a = frames[i0];
    const b = frames[i0 + 1];

    const res = out || {
      s: 0,
      pos: { x: 0, y: 0, z: 0 },
      T: { x: 0, y: 0, z: -1 },
      R: { x: 1, y: 0, z: 0 },
      U: { x: 0, y: 1, z: 0 },
      halfWidth: 9.6,
      bank: 0,
      zoneIndex: 0
    };

    res.s = clamped;
    res.pos.x = lerp(a.pos.x, b.pos.x, t);
    res.pos.y = lerp(a.pos.y, b.pos.y, t);
    res.pos.z = lerp(a.pos.z, b.pos.z, t);

    const tx = lerp(a.T.x, b.T.x, t);
    const ty = lerp(a.T.y, b.T.y, t);
    const tz = lerp(a.T.z, b.T.z, t);
    const tl = Math.hypot(tx, ty, tz) || 1;
    res.T.x = tx / tl;
    res.T.y = ty / tl;
    res.T.z = tz / tl;

    const rx = lerp(a.R.x, b.R.x, t);
    const ry = lerp(a.R.y, b.R.y, t);
    const rz = lerp(a.R.z, b.R.z, t);
    const rl = Math.hypot(rx, ry, rz) || 1;
    res.R.x = rx / rl;
    res.R.y = ry / rl;
    res.R.z = rz / rl;

    const ux = lerp(a.U.x, b.U.x, t);
    const uy = lerp(a.U.y, b.U.y, t);
    const uz = lerp(a.U.z, b.U.z, t);
    const ul = Math.hypot(ux, uy, uz) || 1;
    res.U.x = ux / ul;
    res.U.y = uy / ul;
    res.U.z = uz / ul;

    res.halfWidth = lerp(a.halfWidth, b.halfWidth, t);
    res.bank = lerp(a.bank, b.bank, t);
    res.zoneIndex = a.zoneIndex;
    return res;
  }

  const _tmpFrame = {
    s: 0,
    pos: { x: 0, y: 0, z: 0 },
    T: { x: 0, y: 0, z: -1 },
    R: { x: 1, y: 0, z: 0 },
    U: { x: 0, y: 1, z: 0 },
    halfWidth: 9.6,
    bank: 0,
    zoneIndex: 0
  };

  function trackToWorld(s, x, y, out) {
    const f = sampleTrack(s, _tmpFrame);
    const target = out || { x: 0, y: 0, z: 0 };
    target.x = f.pos.x + f.R.x * x + f.U.x * y;
    target.y = f.pos.y + f.R.y * x + f.U.y * y;
    target.z = f.pos.z + f.R.z * x + f.U.z * y;
    return target;
  }

  function getFloorY(s, x = 0) {
    for (let i = 0; i < gaps.length; i++) {
      const g = gaps[i];
      if (s >= g.sStart && s <= g.sEnd) {
        // Sidewalk catwalks at extreme outer edges stay at y = 0; main deck drops to lower catch-deck
        if (Math.abs(x) > 7.8) return 0;
        const entryEnd = g.sStart + 6;
        const exitStart = g.sEnd - 12;
        if (s < entryEnd) {
          return lerp(0, g.dropY, (s - g.sStart) / 6);
        }
        if (s > exitStart) {
          return lerp(g.dropY, 0, (s - exitStart) / 12);
        }
        return g.dropY;
      }
    }
    return 0;
  }

  function getRampSurface(s, x) {
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (s >= r.sStart && s <= r.sEnd && x >= r.xMin && x <= r.xMax) {
        const u = (s - r.sStart) / (r.sEnd - r.sStart);
        return {
          ramp: r,
          y: u * r.height,
          u
        };
      }
    }
    return null;
  }

  return {
    length: TRACK_LENGTH,
    stepM: STEP_M,
    frames,
    gaps,
    ramps,
    walls,
    rails,
    glassWalls,
    windTunnels,
    landmarks: {
      trojanTower: {
        x: -150 * worldScale,
        z: -1390 * worldScale,
        topY: 270 * worldScale
      }
    },
    sampleTrack,
    trackToWorld,
    getFloorY,
    getRampSurface
  };
}
