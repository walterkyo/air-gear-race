import { SCENE_THEME_POOL, SCENE_THEMES, TRACK_LENGTH } from './constants.js';

const STEP_M = 2;
const FRAME_COUNT = TRACK_LENGTH / STEP_M + 1; // 1401 frames (0..2800m every 2m)

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
    z: 0.5 * (2 * p1.z + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3)
  };
}

function pickZonesForSeed(rng) {
  const pool = [...SCENE_THEME_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  const selectedIds = [pool[0], pool[1], pool[2], 'tropaeum'];
  const bounds = [
    [0, 700],
    [700, 1450],
    [1450, 2150],
    [2150, TRACK_LENGTH]
  ];
  return selectedIds.map((themeId, index) => {
    const t = SCENE_THEMES[themeId];
    return {
      index,
      themeId,
      sStart: bounds[index][0],
      sEnd: bounds[index][1],
      name: t.name,
      shortName: t.shortName,
      enName: t.enName,
      roadColor: t.roadColor,
      curbColor: t.curbColor,
      accentColor: t.accentColor,
      skyTop: t.skyTop,
      skyBottom: t.skyBottom,
      wallStyle: t.wallStyle
    };
  });
}

function buildSeededControlPoints(rng) {
  const dir = rng() < 0.5 ? 1 : -1;
  const xAmp = 0.88 + rng() * 0.28;
  const yAmp = 0.9 + rng() * 0.22;
  const helixTurn = 1;
  const towerTurn = 1;
  const j = (range) => (rng() - 0.5) * range;

  // Center coordinates for Zone 1 360° helix and Zone 3 TROPAEUM spiral ascent
  const hCx = dir * 95 * xAmp;
  const hCz = -620;
  const hRad = 112 + rng() * 14;

  const tCx = dir * -140 * xAmp;
  const tCz = -1395;
  const tRad = 122 + rng() * 14;

  const pts = [
    // Zone 0: Opening straight + sweeping X/Y/Z slalom
    vec3(0, 86, 0),
    vec3(0, 88, -88),
    vec3(dir * 42 * xAmp + j(16), 88 + 16 * yAmp, -168),
    vec3(dir * 128 * xAmp + j(20), 88 + 26 * yAmp, -212 + j(16)),
    vec3(dir * 230 * xAmp + j(20), 88 + 12 * yAmp, -210 + j(18)),
    vec3(dir * 308 * xAmp + j(18), 88 - 2 * yAmp, -182 + j(16)),
    vec3(dir * 342 * xAmp + j(16), 80 - 4 * yAmp, -268),
    vec3(dir * 295 * xAmp + j(18), 76, -372),
    vec3(dir * 228 * xAmp + j(14), 72, -495),

    // Zone 1: Full 360° descending sky-helix (guarantees T.z reverses smoothly)
    vec3(hCx + dir * hRad, 68, hCz),
    vec3(hCx + dir * hRad * 0.707, 58, hCz - helixTurn * hRad * 0.707),
    vec3(hCx, 48, hCz - helixTurn * hRad),
    vec3(hCx - dir * hRad * 0.707, 38, hCz - helixTurn * hRad * 0.707),
    vec3(hCx - dir * hRad, 29, hCz),
    vec3(hCx - dir * hRad * 0.707, 21, hCz + helixTurn * hRad * 0.707),
    vec3(hCx, 15, hCz + helixTurn * hRad),
    vec3(hCx + dir * hRad * 0.707, 14, hCz + helixTurn * hRad * 0.707),
    vec3(dir * (245 + j(24)) * xAmp, 16, -645),

    // Zone 2: Cross-city diagonal climb with S-wave variation
    vec3(dir * (280 + j(22)) * xAmp, 25, -760),
    vec3(dir * (240 + j(28)) * xAmp, 43, -885),
    vec3(dir * (120 + j(30)) * xAmp, 64 + j(8), -980),
    vec3(dir * (-30 + j(35)) * xAmp, 86 + j(8), -1050),
    vec3(dir * (-180 + j(28)) * xAmp, 104 + j(8), -1125),
    vec3(dir * (-268 + j(18)) * xAmp, 120, -1235),

    // Zone 3: Grand Finale TROPAEUM 3D spiral summit
    vec3(tCx - dir * tRad, 136, tCz),
    vec3(tCx - dir * tRad * 0.707, 154, tCz - towerTurn * tRad * 0.707),
    vec3(tCx, 172, tCz - towerTurn * tRad),
    vec3(tCx + dir * tRad * 0.707, 190, tCz - towerTurn * tRad * 0.707),
    vec3(tCx + dir * tRad, 208, tCz),
    vec3(tCx + dir * tRad * 0.707, 226, tCz + towerTurn * tRad * 0.707),
    vec3(tCx, 240, tCz + towerTurn * tRad),
    vec3(tCx - dir * 82, 250, tCz + towerTurn * 100)
  ];

  return {
    pts,
    dir,
    trojanCenter: { x: tCx, z: tCz, topY: 274 }
  };
}

function computeBankAngle(s, framesPos, idx) {
  const i0 = Math.max(0, idx - 6);
  const i1 = Math.min(framesPos.length - 1, idx + 6);
  const p0 = framesPos[i0];
  const pm = framesPos[idx];
  const p1 = framesPos[i1];
  const v1 = norm3(sub3(pm, p0));
  const v2 = norm3(sub3(p1, pm));
  const turnCrossY = v1.z * v2.x - v1.x * v2.z;
  let bank = Math.max(-0.5, Math.min(0.5, turnCrossY * 2.6));
  bank *= smoothstep(10, 80, s) * (1 - smoothstep(TRACK_LENGTH - 120, TRACK_LENGTH - 20, s));
  return bank;
}

function computeHalfWidth(s) {
  if (s < 160) return lerp(11.5, 9.6, smoothstep(40, 160, s));
  if (s < 700) return 9.6;
  if (s < 1450) return lerp(9.6, 11.2, Math.sin(((s - 700) / 750) * Math.PI));
  if (s < 2150) return lerp(9.6, 8.6, Math.sin(((s - 1450) / 700) * Math.PI));
  return lerp(8.8, 10.4, smoothstep(2150, 2800, s));
}

function getZoneIndex(s, zones) {
  for (let i = 0; i < zones.length; i++) {
    if (s <= zones[i].sEnd) return i;
  }
  return zones.length - 1;
}

export function createTrack(seed = 1) {
  const numericSeed = Math.max(1, (Number(seed) || 1) >>> 0);
  const rng = mulberry32(numericSeed);
  const zones = pickZonesForSeed(rng);
  const mapName = `${zones[0].shortName} × ${zones[1].shortName} × ${zones[2].shortName}`;

  // 1. High-density raw curve evaluation
  const { pts: controlPts, trojanCenter } = buildSeededControlPoints(rng);
  const RAW_SAMPLES = 4000;
  const rawPts = new Array(RAW_SAMPLES + 1);
  const cumLen = new Float64Array(RAW_SAMPLES + 1);
  rawPts[0] = evalCatmullRom(controlPts, 0);
  cumLen[0] = 0;

  for (let i = 1; i <= RAW_SAMPLES; i++) {
    rawPts[i] = evalCatmullRom(controlPts, i / RAW_SAMPLES);
    cumLen[i] = cumLen[i - 1] + len3(sub3(rawPts[i], rawPts[i - 1]));
  }

  const totalRawLength = cumLen[RAW_SAMPLES];
  const worldScale = TRACK_LENGTH / totalRawLength;

  // 2. Resample uniformly every STEP_M (2m)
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
      zoneIndex: getZoneIndex(s, zones)
    };
  }

  // 4. Procedural Multi-Route Gameplay Features along 0..2800m
  const gaps = [
    { id: 0, sStart: 262, sEnd: 298, dropY: -5.5, kind: 'catch_deck' },
    { id: 1, sStart: 560 + Math.round(rng() * 14), sEnd: 598 + Math.round(rng() * 14), dropY: -5.8, kind: 'split_bridge' },
    { id: 2, sStart: 1230 + Math.round(rng() * 20), sEnd: 1270 + Math.round(rng() * 20), dropY: -6.0, kind: 'split_bridge' },
    { id: 3, sStart: 1620 + Math.round(rng() * 18), sEnd: 1662 + Math.round(rng() * 18), dropY: -6.0, kind: 'catch_deck' },
    { id: 4, sStart: 2345 + Math.round(rng() * 16), sEnd: 2388 + Math.round(rng() * 16), dropY: -5.8, kind: 'split_bridge' }
  ];

  // Opening guaranteed features (aligned with unit tests) + seeded LED Ramps, Walls, Rails, Elevated Decks, Glass/Fences, Wind Tunnels
  const ramps = [
    { id: 0, sStart: 118, sEnd: 134, xMin: -4.5, xMax: 4.5, height: 2.5, launchVy: 16.5, launchVs: 4.8 },
    { id: 1, sStart: 242, sEnd: 260, xMin: -7.5, xMax: 7.5, height: 3.3, launchVy: 19.2, launchVs: 6.5 }
  ];

  const elevatedDecks = [];
  const walls = [
    { id: 0, sStart: 160, sEnd: 235, side: 1, maxHeight: 13, style: zones[0].wallStyle, isVerticalClimb: false, climbTopY: 12 }
  ];
  const rails = [
    { id: 0, sStart: 135, sEnd: 215, xStart: 0.0, xEnd: 3.5, yStart: 2.8, yEnd: 3.0, kind: 'rail' }
  ];
  const glassWalls = [
    { id: 0, s: 315, xMin: -4.2, xMax: 4.2, yMin: 0, yMax: 5.5, kind: zones[0].themeId === 'dock' || zones[0].themeId === 'alleys' ? 'fence' : 'glass' }
  ];
  const windTunnels = [
    { id: 0, sStart: 360, sEnd: 415, x: 5.5, y: 4.2, radius: 3.6, boostVs: 22, liftVy: 6.0 }
  ];
  const modules = [];

  // Per-zone multi-route builder:
  // Each zone gets:
  //   (A) Jump-reachable Container / HVAC Deck (height ~3.4m so normal jump or ramp reaches it)
  //   (B) LED Ramp + Upper Flyover Deck (TRACK MODULE B at height ~5.4m)
  //   (C) Vertical Skyscraper Wall-Climb (isVerticalClimb: true, climbTopY: 12.0) feeding into a +12m Skybridge (TRACK MODULE A) + Overhead Wind Tunnel
  //   (D) Mid-air Skyscraper Grind Rails + Destructible Fence/Glass + Themed Environment Landmarks
  const zoneSpecs = [
    { sBase: 425, span: 250, jumpS: 410, flyS: 515, climbS: 445 },
    { sBase: 740, span: 650, jumpS: 760, flyS: 950, climbS: 1090 },
    { sBase: 1475, span: 640, jumpS: 1495, flyS: 1710, climbS: 1860 },
    { sBase: 2170, span: 570, jumpS: 2195, flyS: 2425, climbS: 2535 }
  ];

  for (let zi = 0; zi < 4; zi++) {
    const z = zones[zi];
    const sp = zoneSpecs[zi];
    const sideA = rng() < 0.5 ? -1 : 1;
    const sideB = -sideA;

    // 1. Jump-required low-tier elevated deck (Container / HVAC corridor at 3.35m)
    const jStart = sp.jumpS + Math.round(rng() * 14);
    const jSide = zi === 0 ? -1 : sideA;
    const jXMin = jSide < 0 ? -7.2 : 1.2;
    const jXMax = jSide < 0 ? -1.2 : 7.2;
    elevatedDecks.push({
      id: elevatedDecks.length,
      sStart: jStart,
      sEnd: jStart + 62,
      xMin: jXMin,
      xMax: jXMax,
      height: 3.35,
      kind: zi === 0 || z.themeId === 'dock' ? 'container_deck' : 'upper_flyover',
      zoneIndex: zi
    });
    // Optional optional approach ramp on half of the container decks, other half requires pure jump!
    if (zi % 2 === 1) {
      ramps.push({
        id: ramps.length,
        sStart: jStart - 16,
        sEnd: jStart - 1,
        xMin: jXMin + 0.5,
        xMax: jXMax - 0.5,
        height: 2.9,
        launchVy: 17.5,
        launchVs: 5.5
      });
    }

    // 2. Vertical Skyscraper Wall-Climb -> connected +12m Skybridge (TRACK MODULE A)
    const cStart = sp.climbS + Math.round(rng() * 18);
    const cEnd = cStart + 74;
    const climbSide = zi === 0 ? 1 : sideB;
    walls.push({
      id: walls.length,
      sStart: cStart,
      sEnd: cEnd,
      side: climbSide,
      maxHeight: 14.0,
      climbTopY: 12.0,
      isVerticalClimb: true,
      style: 'skyscraper_climb'
    });
    const skyStart = cStart + 18;
    const skyEnd = cEnd + 74;
    const skyXMin = climbSide > 0 ? -4.5 : -9.0;
    const skyXMax = climbSide > 0 ? 9.0 : 4.5;
    elevatedDecks.push({
      id: elevatedDecks.length,
      sStart: skyStart,
      sEnd: skyEnd,
      xMin: skyXMin,
      xMax: skyXMax,
      height: 12.0,
      kind: 'skybridge',
      zoneIndex: zi
    });
    // High-altitude Wind Tunnel above the Skybridge!
    windTunnels.push({
      id: windTunnels.length,
      sStart: skyEnd - 35,
      sEnd: skyEnd + 22,
      x: climbSide * 2.2,
      y: 14.2,
      radius: 4.0,
      boostVs: 26,
      liftVy: 6.5
    });

    // 3. LED Launch Ramp (RAMP C) + Mid-Tier Flyover (TRACK MODULE B at 5.3m)
    const fStart = sp.flyS + Math.round(rng() * 16);
    const fXMin = sideA < 0 ? -6.8 : 0.4;
    const fXMax = sideA < 0 ? -0.4 : 6.8;
    ramps.push({
      id: ramps.length,
      sStart: fStart - 19,
      sEnd: fStart - 1,
      xMin: fXMin - 0.6,
      xMax: fXMax + 0.6,
      height: 3.4,
      launchVy: 20.2,
      launchVs: 7.2
    });
    elevatedDecks.push({
      id: elevatedDecks.length,
      sStart: fStart + 8,
      sEnd: fStart + 84,
      xMin: fXMin,
      xMax: fXMax,
      height: 5.3,
      kind: 'upper_flyover',
      zoneIndex: zi
    });

    // 4. Extra standard wall-ride walls, mid-air skyscraper rails, lower rails & wind tunnels
    if (zi > 0) {
      walls.push({
        id: walls.length,
        sStart: sp.sBase + 25,
        sEnd: sp.sBase + 135,
        side: sideA,
        maxHeight: 13.5,
        style: z.wallStyle,
        isVerticalClimb: false,
        climbTopY: 12.0
      });
    }

    // Suspended GRIND RAIL along opposite side / bridge
    const railBaseS = sp.sBase + 110 + Math.round(rng() * 30);
    rails.push({
      id: rails.length,
      sStart: railBaseS,
      sEnd: railBaseS + 95,
      xStart: sideB * 4.4,
      xEnd: sideA * 1.8,
      yStart: 3.4 + rng() * 1.2,
      yEnd: 4.0 + rng() * 1.0,
      kind: zi === 2 ? 'crane' : zi === 1 ? 'pipe' : 'rail'
    });
    rails.push({
      id: rails.length,
      sStart: fStart + 20,
      sEnd: fStart + 105,
      xStart: -sideA * 4.5,
      xEnd: -sideA * 2.2,
      yStart: 4.5,
      yEnd: 3.8,
      kind: zi % 2 === 0 ? 'rail' : 'pipe'
    });
    // Skyscraper-to-skyscraper aerial cable rail near skybridge exit
    rails.push({
      id: rails.length,
      sStart: skyEnd - 15,
      sEnd: Math.min(TRACK_LENGTH - 35, skyEnd + 75),
      xStart: climbSide * 3.8,
      xEnd: 0,
      yStart: 12.2,
      yEnd: 6.2,
      kind: 'crane'
    });

    // Extra launch ramps before gaps and final climb
    const gapRampS = sp.sBase + sp.span - 85;
    ramps.push({
      id: ramps.length,
      sStart: gapRampS,
      sEnd: gapRampS + 17,
      xMin: -5.5,
      xMax: 5.5,
      height: 3.2,
      launchVy: 19.6,
      launchVs: 6.8
    });

    // Lower wind tunnel for ground/mid racers
    const wtS = sp.sBase + 210 + Math.round(rng() * 40);
    windTunnels.push({
      id: windTunnels.length,
      sStart: wtS,
      sEnd: wtS + 58,
      x: (rng() - 0.5) * 8.0,
      y: 4.4,
      radius: 3.8,
      boostVs: 25,
      liftVy: 6.4
    });

    // Destructible glass / chain-link fences (fill remaining slots 1..7)
    for (let gSlot = 0; gSlot < 2 && glassWalls.length < 8; gSlot++) {
      const gs = sp.sBase + 165 + gSlot * 215 + Math.round(rng() * 25);
      if (gs > TRACK_LENGTH - 90) continue;
      glassWalls.push({
        id: glassWalls.length,
        s: gs,
        xMin: -6.2,
        xMax: 6.2,
        yMin: 0,
        yMax: 6.0,
        kind: z.themeId === 'dock' || z.themeId === 'alleys' || z.themeId === 'amusement' ? 'fence' : 'glass'
      });
    }

    // 5. Modular Architectural Setpieces matching Image_(39) & Image_(40)
    modules.push({ kind: 'half_pipe', sStart: sp.sBase + 40, sEnd: sp.sBase + 105, zoneIndex: zi });
    modules.push({ kind: 'guardrail_deck', sStart: sp.sBase + 115, sEnd: sp.sBase + 185, zoneIndex: zi });

    if (z.themeId === 'highway' || z.themeId === 'subway' || z.themeId === 'alleys') {
      modules.push({ kind: 'graffiti_arch', s: sp.sBase + 95, zoneIndex: zi });
      modules.push({ kind: 'graffiti_arch', s: sp.sBase + 320, zoneIndex: zi });
    }
    if (z.themeId === 'rooftops' || z.themeId === 'alleys') {
      modules.push({ kind: 'hvac_rooftop', s: sp.sBase + 60, side: sideA, zoneIndex: zi });
      modules.push({ kind: 'steam_pipes', s: sp.sBase + 260, side: sideB, zoneIndex: zi });
    }
    if (z.themeId === 'dock') {
      modules.push({ kind: 'crane_rig', s: sp.sBase + 180, side: sideA, zoneIndex: zi });
      modules.push({ kind: 'crane_rig', s: sp.sBase + 410, side: sideB, zoneIndex: zi });
    }
    if (z.themeId === 'amusement') {
      modules.push({ kind: 'ferris_wheel', s: sp.sBase + 290, side: sideA, zoneIndex: zi });
      modules.push({ kind: 'coaster_loop', s: sp.sBase + 140, zoneIndex: zi });
    }
    if (z.themeId === 'reservoir') {
      modules.push({ kind: 'turbine_fan', s: sp.sBase + 160, zoneIndex: zi });
      modules.push({ kind: 'turbine_fan', s: sp.sBase + 380, zoneIndex: zi });
    }
    if (z.themeId === 'bridge') {
      modules.push({ kind: 'suspension_pylon', s: sp.sBase + 120, zoneIndex: zi });
      modules.push({ kind: 'suspension_pylon', s: sp.sBase + 360, zoneIndex: zi });
    }
    if (z.themeId === 'cyber') {
      modules.push({ kind: 'cyber_cubes', sStart: sp.sBase, sEnd: sp.sBase + sp.span, zoneIndex: zi });
    }
  }

  // Sort walls/ramps/decks/rails cleanly by sStart
  elevatedDecks.sort((a, b) => a.sStart - b.sStart);
  walls.sort((a, b) => a.sStart - b.sStart);
  walls.forEach((w, idx) => { w.id = idx; });
  rails.sort((a, b) => a.sStart - b.sStart);
  rails.forEach((r, idx) => { r.id = idx; });
  ramps.sort((a, b) => a.sStart - b.sStart);
  ramps.forEach((r, idx) => { r.id = idx; });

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

  function getFloorY(s, x = 0, currentY = 0) {
    let yFloor = 0;

    for (let i = 0; i < gaps.length; i++) {
      const g = gaps[i];
      if (s >= g.sStart && s <= g.sEnd) {
        if (g.kind === 'split_bridge') {
          if (Math.abs(x) >= 2.6) {
            yFloor = 0;
          } else {
            const entryEnd = g.sStart + 5;
            const exitStart = g.sEnd - 10;
            if (s < entryEnd) yFloor = lerp(0, g.dropY, (s - g.sStart) / 5);
            else if (s > exitStart) yFloor = lerp(g.dropY, 0, (s - exitStart) / 10);
            else yFloor = g.dropY;
          }
        } else {
          if (Math.abs(x) > 7.8) {
            yFloor = 0;
          } else {
            const entryEnd = g.sStart + 6;
            const exitStart = g.sEnd - 12;
            if (s < entryEnd) yFloor = lerp(0, g.dropY, (s - g.sStart) / 6);
            else if (s > exitStart) yFloor = lerp(g.dropY, 0, (s - exitStart) / 12);
            else yFloor = g.dropY;
          }
        }
        break;
      }
    }

    for (let i = 0; i < elevatedDecks.length; i++) {
      const d = elevatedDecks[i];
      if (s >= d.sStart && s <= d.sEnd && x >= d.xMin && x <= d.xMax) {
        if (currentY >= d.height - 1.15 && d.height > yFloor) {
          yFloor = d.height;
        }
      }
    }

    return yFloor;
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
    seed: numericSeed,
    mapName,
    zones,
    length: TRACK_LENGTH,
    stepM: STEP_M,
    frames,
    gaps,
    ramps,
    elevatedDecks,
    walls,
    rails,
    glassWalls,
    windTunnels,
    modules,
    landmarks: {
      trojanTower: {
        x: trojanCenter.x * worldScale,
        z: trojanCenter.z * worldScale,
        topY: trojanCenter.topY * worldScale
      }
    },
    sampleTrack,
    trackToWorld,
    getFloorY,
    getRampSurface
  };
}
