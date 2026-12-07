import * as THREE from 'three';
import { TRACK_LENGTH, ZONES } from '../../shared/constants.js';
import {
  addOutline,
  createBannerTexture,
  createBuildingWindowTexture,
  createRoadTexture,
  createToonMaterial,
  createWallTexture
} from './toonMaterials.js';

function buildBasisMatrix(frame, m = new THREE.Matrix4()) {
  // Basis columns: +X = R, +Y = U, +Z = -T (so local -Z is forward +T)
  m.makeBasis(
    new THREE.Vector3(frame.R.x, frame.R.y, frame.R.z),
    new THREE.Vector3(frame.U.x, frame.U.y, frame.U.z),
    new THREE.Vector3(-frame.T.x, -frame.T.y, -frame.T.z)
  );
  return m;
}

function buildSkyDome() {
  const geo = new THREE.SphereGeometry(2800, 28, 18);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#090e24');
  grad.addColorStop(0.32, '#172554');
  grad.addColorStop(0.55, '#c83e4d');
  grad.addColorStop(0.70, '#ff8c42');
  grad.addColorStop(0.78, '#ffd166');
  grad.addColorStop(1.0, '#111520');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Oh! great manga ink horizon cloud bands + halftone dot clouds
  ctx.fillStyle = 'rgba(11, 12, 16, 0.28)';
  for (let y = 260; y < 370; y += 22) {
    ctx.fillRect(0, y, 512, 6);
  }
  ctx.fillStyle = '#FFD100';
  ctx.beginPath();
  ctx.arc(256, 315, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0b0c10';
  ctx.lineWidth = 6;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
  const dome = new THREE.Mesh(geo, mat);
  dome.position.set(0, 110, -850);
  return dome;
}

function buildZoneRoadGeometry(track, sStart, sEnd) {
  // Build thick ribbon deck (top surface + side skirts) respecting rooftop gap catch-decks
  const positions = [];
  const uvs = [];
  const indices = [];

  const step = 2;
  const iStart = Math.max(0, Math.floor(sStart / step));
  const iEnd = Math.min(track.frames.length - 1, Math.ceil(sEnd / step));
  const cols = [-1.0, -0.78, 0.0, 0.78, 1.0]; // outer catwalk / main deck

  let vertRow = 0;
  for (let i = iStart; i <= iEnd; i++) {
    const f = track.frames[i];
    const v = f.s / 14;
    for (let c = 0; c < cols.length; c++) {
      const x = cols[c] * f.halfWidth;
      const y = track.getFloorY(f.s, x);
      const wx = f.pos.x + f.R.x * x + f.U.x * y;
      const wy = f.pos.y + f.R.y * x + f.U.y * y;
      const wz = f.pos.z + f.R.z * x + f.U.z * y;
      positions.push(wx, wy, wz);
      uvs.push(c / (cols.length - 1), v);
    }
    if (vertRow > 0) {
      const prevBase = (vertRow - 1) * cols.length;
      const currBase = vertRow * cols.length;
      for (let c = 0; c < cols.length - 1; c++) {
        const a = prevBase + c;
        const b = prevBase + c + 1;
        const d = currBase + c;
        const e = currBase + c + 1;
        indices.push(a, b, d, b, e, d);
      }
    }
    vertRow++;
  }

  // Add side structural girders under road edges so tracks read with solid architectural depth
  const skirtBase = positions.length / 3;
  let sRow = 0;
  for (let i = iStart; i <= iEnd; i++) {
    const f = track.frames[i];
    const v = f.s / 14;
    const edgeCoords = [
      [-f.halfWidth, 0],
      [-f.halfWidth, -2.4],
      [f.halfWidth, 0],
      [f.halfWidth, -2.4]
    ];
    for (let e = 0; e < edgeCoords.length; e++) {
      const [ex, ey] = edgeCoords[e];
      positions.push(
        f.pos.x + f.R.x * ex + f.U.x * ey,
        f.pos.y + f.R.y * ex + f.U.y * ey,
        f.pos.z + f.R.z * ex + f.U.z * ey
      );
      uvs.push(e % 2 === 0 ? 0.02 : 0.08, v);
    }
    if (sRow > 0) {
      const pb = skirtBase + (sRow - 1) * 4;
      const cb = skirtBase + sRow * 4;
      // Left skirt outward
      indices.push(pb + 0, pb + 1, cb + 0, pb + 1, cb + 1, cb + 0);
      // Right skirt outward
      indices.push(pb + 2, cb + 2, pb + 3, pb + 3, cb + 2, cb + 3);
    }
    sRow++;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWallGeometry(track, wall) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const step = 4;
  let row = 0;

  for (let s = wall.sStart; s <= wall.sEnd; s += step) {
    const clampedS = Math.min(wall.sEnd, s);
    const f = track.sampleTrack(clampedS);
    const x = wall.side * (f.halfWidth + 0.12);
    const u = (wall.side < 0 ? 1 : -1) * ((clampedS - wall.sStart) / 18);

    const pBot = track.trackToWorld(clampedS, x, 0);
    const pTop = track.trackToWorld(clampedS, x, wall.maxHeight);
    positions.push(pBot.x, pBot.y, pBot.z, pTop.x, pTop.y, pTop.z);
    uvs.push(u, 0, u, 1);

    if (row > 0) {
      const a = (row - 1) * 2;
      const b = a + 1;
      const c = row * 2;
      const d = c + 1;
      if (wall.side < 0) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
    row++;
    if (clampedS >= wall.sEnd) break;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildRampGeometry(track, ramp) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const s = ramp.sStart + (ramp.sEnd - ramp.sStart) * u;
    const y = u * ramp.height;
    const pL = track.trackToWorld(s, ramp.xMin, y);
    const pR = track.trackToWorld(s, ramp.xMax, y);
    positions.push(pL.x, pL.y + 0.06, pL.z, pR.x, pR.y + 0.06, pR.z);
    uvs.push(0, u, 1, u);
    if (i > 0) {
      const pb = (i - 1) * 2;
      const cb = i * 2;
      indices.push(pb, pb + 1, cb, pb + 1, cb + 1, cb);
    }
  }
  // Ramp front vertical backing plate
  const endL = track.trackToWorld(ramp.sEnd, ramp.xMin, 0);
  const endR = track.trackToWorld(ramp.sEnd, ramp.xMax, 0);
  const endTopL = track.trackToWorld(ramp.sEnd, ramp.xMin, ramp.height);
  const endTopR = track.trackToWorld(ramp.sEnd, ramp.xMax, ramp.height);
  const b = positions.length / 3;
  positions.push(
    endL.x, endL.y, endL.z,
    endR.x, endR.y, endR.z,
    endTopL.x, endTopL.y + 0.06, endTopL.z,
    endTopR.x, endTopR.y + 0.06, endTopR.z
  );
  uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
  indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildGateArch(track, s, text, bgColor, fgColor, scaleHeight = 12) {
  const group = new THREE.Group();
  const frame = track.sampleTrack(s);
  group.position.set(frame.pos.x, frame.pos.y, frame.pos.z);
  group.quaternion.setFromRotationMatrix(buildBasisMatrix(frame));

  const pillarMat = createToonMaterial({ color: 0x1c2230 });
  const accentMat = createToonMaterial({ color: bgColor, emissive: bgColor, emissiveIntensity: 0.25 });
  const pillarGeo = new THREE.BoxGeometry(1.1, scaleHeight, 1.4);

  const leftP = new THREE.Mesh(pillarGeo, pillarMat);
  leftP.position.set(-frame.halfWidth - 0.5, scaleHeight / 2, 0);
  addOutline(leftP, 1.05);
  group.add(leftP);

  const rightP = new THREE.Mesh(pillarGeo, pillarMat);
  rightP.position.set(frame.halfWidth + 0.5, scaleHeight / 2, 0);
  addOutline(rightP, 1.05);
  group.add(rightP);

  const crossGeo = new THREE.BoxGeometry(frame.halfWidth * 2 + 2.4, 2.5, 1.1);
  const bannerTex = createBannerTexture(text, bgColor, fgColor);
  const bannerMat = createToonMaterial({ map: bannerTex, emissive: bgColor, emissiveIntensity: 0.14 });
  const cross = new THREE.Mesh(crossGeo, [accentMat, accentMat, accentMat, accentMat, bannerMat, bannerMat]);
  cross.position.set(0, scaleHeight - 0.8, 0);
  addOutline(cross, 1.03);
  group.add(cross);

  return group;
}

export function createTrackVisuals(track) {
  const root = new THREE.Group();

  // 1. Sky Dome
  root.add(buildSkyDome());

  // 2. Zone Road Decks
  for (let z = 0; z < ZONES.length; z++) {
    const zone = ZONES[z];
    const tex = createRoadTexture(zone.roadColor, zone.curbColor, z);
    const mat = createToonMaterial({ map: tex, side: THREE.DoubleSide });
    const geo = buildZoneRoadGeometry(track, zone.sStart, zone.sEnd);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 3. Vertical Wall-Ride Facades
  const wallTexCache = new Map();
  for (let i = 0; i < track.walls.length; i++) {
    const w = track.walls[i];
    const zone = ZONES[track.sampleTrack(w.sStart).zoneIndex];
    const cacheKey = `${w.style}_${zone.curbColor}_${i % 4}`;
    if (!wallTexCache.has(cacheKey)) {
      wallTexCache.set(cacheKey, createWallTexture(w.style, zone.curbColor, i));
    }
    const mat = createToonMaterial({
      map: wallTexCache.get(cacheKey),
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(buildWallGeometry(track, w), mat);
    root.add(mesh);
  }

  // 4. Grind Rails, Giant Pipes, Steel Crane Booms
  const railMats = {
    rail: createToonMaterial({ color: 0xffd100, emissive: 0x553b00, emissiveIntensity: 0.25 }),
    pipe: createToonMaterial({ color: 0x00d4ff, emissive: 0x004b66, emissiveIntensity: 0.2 }),
    crane: createToonMaterial({ color: 0xff3d57, emissive: 0x4b0b18, emissiveIntensity: 0.25 })
  };
  const postMat = createToonMaterial({ color: 0x11141c });

  for (let i = 0; i < track.rails.length; i++) {
    const r = track.rails[i];
    const pts = [];
    const segs = 12;
    for (let k = 0; k <= segs; k++) {
      const u = k / segs;
      const s = r.sStart + (r.sEnd - r.sStart) * u;
      const x = r.xStart + (r.xEnd - r.xStart) * u;
      const y = r.yStart + (r.yEnd - r.yStart) * u;
      const wp = track.trackToWorld(s, x, y);
      pts.push(new THREE.Vector3(wp.x, wp.y, wp.z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const radius = r.kind === 'pipe' ? 0.62 : r.kind === 'crane' ? 0.34 : 0.22;
    const tubeGeo = new THREE.TubeGeometry(curve, 24, radius, 8, false);
    const tubeMesh = new THREE.Mesh(tubeGeo, railMats[r.kind] || railMats.rail);
    addOutline(tubeMesh, 1.1);
    root.add(tubeMesh);

    // Support pylons at start, mid, end
    for (const u of [0.08, 0.5, 0.92]) {
      const s = r.sStart + (r.sEnd - r.sStart) * u;
      const x = r.xStart + (r.xEnd - r.xStart) * u;
      const y = r.yStart + (r.yEnd - r.yStart) * u;
      const baseFloor = track.getFloorY(s, x);
      const h = Math.max(0.5, y - baseFloor);
      const frame = track.sampleTrack(s);
      const pMid = track.trackToWorld(s, x, baseFloor + h * 0.5);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.28), postMat);
      post.position.set(pMid.x, pMid.y, pMid.z);
      post.quaternion.setFromRotationMatrix(buildBasisMatrix(frame));
      root.add(post);
    }
  }

  // 5. Launch Ramps with heavy manga ink outline
  const rampTex = createBannerTexture('JUMP >>>', '#FF6B00', '#111318');
  const rampMat = createToonMaterial({
    map: rampTex,
    emissive: 0xff5500,
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide
  });
  for (let i = 0; i < track.ramps.length; i++) {
    const mesh = new THREE.Mesh(buildRampGeometry(track, track.ramps[i]), rampMat);
    addOutline(mesh, 1.015);
    root.add(mesh);
  }

  // 6. Destructible Glass Curtain Walls
  const glassMeshes = new Map();
  const glassMat = new THREE.MeshToonMaterial({
    color: 0x80f0ff,
    emissive: 0x00a8cc,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide
  });
  const glassFrameMat = createToonMaterial({ color: 0x161b26 });

  for (let i = 0; i < track.glassWalls.length; i++) {
    const g = track.glassWalls[i];
    const frame = track.sampleTrack(g.s);
    const w = g.xMax - g.xMin;
    const h = g.yMax - g.yMin;
    const holder = new THREE.Group();
    holder.position.set(frame.pos.x, frame.pos.y, frame.pos.z);
    holder.quaternion.setFromRotationMatrix(buildBasisMatrix(frame));

    // Side structural frames stay visible after shatter
    const pillarGeo = new THREE.BoxGeometry(0.45, h, 0.55);
    const pL = new THREE.Mesh(pillarGeo, glassFrameMat);
    pL.position.set(g.xMin, h * 0.5, 0);
    const pR = new THREE.Mesh(pillarGeo, glassFrameMat);
    pR.position.set(g.xMax, h * 0.5, 0);
    holder.add(pL, pR);

    // Breakable glass pane
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, h - 0.2, 0.25), glassMat);
    pane.position.set((g.xMin + g.xMax) * 0.5, g.yMin + h * 0.5, 0);
    holder.add(pane);

    root.add(holder);
    glassMeshes.set(g.id, { pane, s: g.s, x: (g.xMin + g.xMax) * 0.5, y: (g.yMin + g.yMax) * 0.5 });
  }

  // 7. Wind Tunnel Vortex Rings
  const windRings = [];
  const ringMat = createToonMaterial({
    color: 0x6bffea,
    emissive: 0x00ffd5,
    emissiveIntensity: 0.7
  });
  for (let i = 0; i < track.windTunnels.length; i++) {
    const wt = track.windTunnels[i];
    const ringCount = 5;
    for (let k = 0; k < ringCount; k++) {
      const s = wt.sStart + ((wt.sEnd - wt.sStart) * k) / (ringCount - 1);
      const f = track.sampleTrack(s);
      const wp = track.trackToWorld(s, wt.x, wt.y);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(wt.radius * 0.72, 0.22, 8, 20), ringMat);
      ring.position.set(wp.x, wp.y, wp.z);
      ring.quaternion.setFromRotationMatrix(buildBasisMatrix(f));
      addOutline(ring, 1.07);
      root.add(ring);
      windRings.push(ring);
    }
  }

  // 8. Start Gantry, Zone Gates, and Trojan Horse Summit Finish
  root.add(buildGateArch(track, 22, 'PARTS WAR // START', '#FFD100', '#111318', 11));
  root.add(buildGateArch(track, 700, 'OLD METRO SKY-HELIX', '#00D4FF', '#111318', 11));
  root.add(buildGateArch(track, 1450, 'SKYLINE PIPES & CRANES', '#FF5E1A', '#FFFFFF', 11));
  root.add(buildGateArch(track, 2150, 'TROJAN TOWER // FIRE~~~!', '#FF1744', '#FFD100', 13));

  // Trojan Horse Summit Finish Monument
  const finishArch = buildGateArch(track, TRACK_LENGTH, 'GOAL // TROJAN SUMMIT', '#FFD100', '#FF1744', 15);
  const wingMat = createToonMaterial({ color: 0xffd100, emissive: 0xff4500, emissiveIntensity: 0.35 });
  const wingGeo = new THREE.ConeGeometry(2.6, 11, 4);
  const wL = new THREE.Mesh(wingGeo, wingMat);
  wL.position.set(-12, 16, 0);
  wL.rotation.z = 0.45;
  addOutline(wL, 1.06);
  const wR = new THREE.Mesh(wingGeo, wingMat);
  wR.position.set(12, 16, 0);
  wR.rotation.z = -0.45;
  addOutline(wR, 1.06);
  finishArch.add(wL, wR);
  root.add(finishArch);

  // 9. Iconic Manga Setpieces (Rooftop Water Towers, Parking Ribs, Suspension Pylons, Central Trojan Tower)
  const rotatingGears = [];
  const steelMat = createToonMaterial({ color: 0x1c2333 });
  const accentRedMat = createToonMaterial({ color: 0xff1744, emissive: 0x800018, emissiveIntensity: 0.35 });
  const accentGoldMat = createToonMaterial({ color: 0xffd100, emissive: 0x664400, emissiveIntensity: 0.25 });

  // Zone 0: Rooftop water towers flanking Shinonome roofs
  for (const sWT of [190, 440, 610]) {
    const f = track.sampleTrack(sWT);
    const side = sWT % 400 < 200 ? -1 : 1;
    const wp = track.trackToWorld(sWT, side * (f.halfWidth + 14), 10);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 8.5, 10), createToonMaterial({ color: 0x90a4ae }));
    tank.position.set(wp.x, wp.y, wp.z);
    addOutline(tank, 1.05);
    const roofCone = new THREE.Mesh(new THREE.ConeGeometry(4.6, 3.2, 10), accentGoldMat);
    roofCone.position.set(0, 5.8, 0);
    addOutline(roofCone, 1.05);
    tank.add(roofCone);
    root.add(tank);
  }

  // Zone 1: Overhead neon spiral ribs framing the 360-degree parking helix
  for (let s = 760; s <= 1360; s += 150) {
    root.add(buildGateArch(track, s, 'HELIX // 360°', '#00D4FF', '#111318', 11));
  }

  // Zone 2: Suspension bridge pylons & diagonal cables over pipes/cranes
  for (const sBridge of [1560, 1880, 2060]) {
    const f = track.sampleTrack(sBridge);
    const q = buildBasisMatrix(f);
    for (const side of [-1, 1]) {
      const wp = track.trackToWorld(sBridge, side * (f.halfWidth + 2.4), 16);
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 42, 1.8), steelMat);
      pylon.position.set(wp.x, wp.y, wp.z);
      pylon.quaternion.setFromRotationMatrix(q);
      addOutline(pylon, 1.05);
      root.add(pylon);
    }
  }

  // Zone 3: Colossal Central Trojan Horse Tower rising through the center of the spiral ascent
  if (track.landmarks?.trojanTower) {
    const tt = track.landmarks.trojanTower;
    const towerHeight = tt.topY + 40;
    const towerGroup = new THREE.Group();
    towerGroup.position.set(tt.x, towerHeight * 0.5 - 20, tt.z);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(20, 26, towerHeight, 12), steelMat);
    addOutline(core, 1.03);
    towerGroup.add(core);

    const beacon = new THREE.Mesh(new THREE.ConeGeometry(24, 34, 8), accentRedMat);
    beacon.position.set(0, towerHeight * 0.5 + 16, 0);
    addOutline(beacon, 1.04);
    towerGroup.add(beacon);

    // Giant rotating A-T mechanical gears around the Trojan Tower
    for (const gearY of [-45, 5, 55]) {
      const gear = new THREE.Mesh(new THREE.TorusGeometry(32, 2.8, 6, 16), accentGoldMat);
      gear.rotation.x = Math.PI / 2;
      gear.position.set(0, gearY, 0);
      addOutline(gear, 1.04);
      towerGroup.add(gear);
      rotatingGears.push(gear);
    }
    root.add(towerGroup);
  }

  // 10. Stylized Tokyo Skyline Instanced Buildings (guaranteed >= 28m clearance from 3D spline)
  const buildingCount = 260;
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const winTex = createBuildingWindowTexture('#ffd100');
  const bldgMat = createToonMaterial({ map: winTex, color: 0x2e3952 });
  const instancedBuildings = new THREE.InstancedMesh(boxGeo, bldgMat, buildingCount);
  const dummy = new THREE.Object3D();

  const splineCheckPts = [];
  for (let s = 0; s <= TRACK_LENGTH; s += 20) {
    splineCheckPts.push(track.sampleTrack(s).pos);
  }

  let placed = 0;
  for (let i = 0; i < 520 && placed < buildingCount; i++) {
    const s = ((i * 73) % TRACK_LENGTH);
    const f = track.sampleTrack(s);
    const side = i % 2 === 0 ? 1 : -1;
    const distOut = 34 + ((i * 29) % 95);
    const bx = f.pos.x + f.R.x * side * distOut;
    const bz = f.pos.z + f.R.z * side * distOut;

    let safe = true;
    for (let k = 0; k < splineCheckPts.length; k++) {
      const sp = splineCheckPts[k];
      const dx = bx - sp.x;
      const dz = bz - sp.z;
      if (dx * dx + dz * dz < 28 * 28) {
        safe = false;
        break;
      }
    }
    if (!safe) continue;

    const width = 14 + ((i * 19) % 24);
    const depth = 14 + ((i * 31) % 24);
    const topY = f.pos.y - 6 + ((i * 41) % 62);
    const height = Math.max(55, topY + 60);

    dummy.position.set(bx, topY - height * 0.5, bz);
    dummy.scale.set(width, height, depth);
    dummy.rotation.set(0, ((i * 17) % 10) * 0.05, 0);
    dummy.updateMatrix();
    instancedBuildings.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  instancedBuildings.count = placed;
  instancedBuildings.instanceMatrix.needsUpdate = true;
  root.add(instancedBuildings);

  let lastBrokenMask = 0;

  function syncGlassMask(mask) {
    const newlyBroken = [];
    for (const [id, item] of glassMeshes.entries()) {
      const broken = (mask & (1 << id)) !== 0;
      item.pane.visible = !broken;
      if (broken && (lastBrokenMask & (1 << id)) === 0) {
        newlyBroken.push(track.trackToWorld(item.s, item.x, item.y));
      }
    }
    lastBrokenMask = mask;
    return newlyBroken;
  }

  function update(dt) {
    for (let i = 0; i < windRings.length; i++) {
      windRings[i].rotation.z += dt * (2.6 + (i % 3) * 0.6);
    }
    for (let i = 0; i < rotatingGears.length; i++) {
      rotatingGears[i].rotation.z += dt * (i % 2 === 0 ? 0.38 : -0.46);
    }
  }

  return {
    group: root,
    syncGlassMask,
    update
  };
}
