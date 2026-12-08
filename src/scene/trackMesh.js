import * as THREE from 'three';
import { TRACK_LENGTH } from '../../shared/constants.js';
import {
  addOutline,
  createBannerTexture,
  createBuildingWindowTexture,
  createChainLinkFenceTexture,
  createContainerTexture,
  createLedRampTexture,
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

function buildSkyDome(zones) {
  const geo = new THREE.SphereGeometry(2800, 28, 18);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const z0 = zones?.[0];
  const zLast = zones?.[3];
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, z0?.skyTop || '#090e24');
  grad.addColorStop(0.32, '#172554');
  grad.addColorStop(0.55, zLast?.skyBottom || '#c83e4d');
  grad.addColorStop(0.72, z0?.skyBottom || '#ff8c42');
  grad.addColorStop(0.82, '#ffd166');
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
  // Build thick ribbon deck (top surface + side skirts) respecting rooftop gap catch-decks & split bridges
  const positions = [];
  const uvs = [];
  const indices = [];

  const step = 2;
  const iStart = Math.max(0, Math.floor(sStart / step));
  const iEnd = Math.min(track.frames.length - 1, Math.ceil(sEnd / step));
  const cols = [-1.0, -0.78, -0.28, 0.0, 0.28, 0.78, 1.0];

  let vertRow = 0;
  for (let i = iStart; i <= iEnd; i++) {
    const f = track.frames[i];
    const v = f.s / 14;
    for (let c = 0; c < cols.length; c++) {
      const x = cols[c] * f.halfWidth;
      const y = track.getFloorY(f.s, x, 0);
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

  // Side structural girders under road edges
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
      indices.push(pb + 0, pb + 1, cb + 0, pb + 1, cb + 1, cb + 0);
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

function buildElevatedDeckGeometry(track, deck) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const step = 4;
  let row = 0;

  for (let s = deck.sStart; s <= deck.sEnd; s += step) {
    const cs = Math.min(deck.sEnd, s);
    const v = (cs - deck.sStart) / 10;
    const pL = track.trackToWorld(cs, deck.xMin, deck.height);
    const pR = track.trackToWorld(cs, deck.xMax, deck.height);
    const pBotL = track.trackToWorld(cs, deck.xMin, deck.height - 0.85);
    const pBotR = track.trackToWorld(cs, deck.xMax, deck.height - 0.85);
    positions.push(
      pL.x, pL.y, pL.z,
      pR.x, pR.y, pR.z,
      pBotL.x, pBotL.y, pBotL.z,
      pBotR.x, pBotR.y, pBotR.z
    );
    uvs.push(0, v, 1, v, 0.04, v, 0.96, v);
    if (row > 0) {
      const pb = (row - 1) * 4;
      const cb = row * 4;
      // Top surface
      indices.push(pb + 0, pb + 1, cb + 0, pb + 1, cb + 1, cb + 0);
      // Left & right girders
      indices.push(pb + 0, cb + 0, pb + 2, pb + 2, cb + 0, cb + 2);
      indices.push(pb + 1, pb + 3, cb + 1, pb + 3, cb + 3, cb + 1);
    }
    row++;
    if (cs >= deck.sEnd) break;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildHalfPipeGeometry(track, sStart, sEnd) {
  // Curved U-channel side ramps along the outer borders matching HALF-PIPE in Image_(39).jpeg
  const positions = [];
  const uvs = [];
  const indices = [];
  const step = 4;
  const profile = [
    [-1.08, 2.8], [-1.02, 1.5], [-0.90, 0.4], [-0.76, 0.05],
    [0.76, 0.05], [0.90, 0.4], [1.02, 1.5], [1.08, 2.8]
  ];
  let row = 0;
  for (let s = sStart; s <= sEnd; s += step) {
    const cs = Math.min(sEnd, s);
    const f = track.sampleTrack(cs);
    const v = (cs - sStart) / 10;
    for (let p = 0; p < profile.length; p++) {
      const x = profile[p][0] * f.halfWidth;
      const y = profile[p][1];
      const wp = track.trackToWorld(cs, x, y);
      positions.push(wp.x, wp.y, wp.z);
      uvs.push(p < 4 ? p / 3 : (p - 4) / 3, v);
    }
    if (row > 0) {
      const pb = (row - 1) * profile.length;
      const cb = row * profile.length;
      // Left curved bank (indices 0..3)
      for (let k = 0; k < 3; k++) {
        indices.push(pb + k, pb + k + 1, cb + k, pb + k + 1, cb + k + 1, cb + k);
      }
      // Right curved bank (indices 4..7)
      for (let k = 4; k < 7; k++) {
        indices.push(pb + k, pb + k + 1, cb + k, pb + k + 1, cb + k + 1, cb + k);
      }
    }
    row++;
    if (cs >= sEnd) break;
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
  const zones = track.zones;
  const rotatingGears = [];
  const windRings = [];
  const floatingCubes = [];

  // 1. Sky Dome tinted to randomized zones
  root.add(buildSkyDome(zones));

  // 2. Zone Road Decks (themed per seed)
  for (let z = 0; z < zones.length; z++) {
    const zone = zones[z];
    const tex = createRoadTexture(zone.roadColor, zone.curbColor, z, zone.themeId);
    const mat = createToonMaterial({ map: tex, side: THREE.DoubleSide });
    const geo = buildZoneRoadGeometry(track, zone.sStart, zone.sEnd);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 3. Elevated Multi-Route Decks (Jump-reachable Container Decks, Upper Flyovers, & Skyscraper Skybridges)
  const containerColors = ['#1f6f8b', '#2b7a58', '#d45d1f'];
  const containerMats = containerColors.map((hex) => createToonMaterial({ map: createContainerTexture(hex) }));
  const flyoverMat = createToonMaterial({
    map: createRoadTexture('#1f293b', '#00F0FF', 1, 'highway'),
    side: THREE.DoubleSide
  });
  const skybridgeMat = createToonMaterial({
    map: createRoadTexture('#251b38', '#FFD100', 2, 'cyber'),
    side: THREE.DoubleSide
  });
  const pylonMat = createToonMaterial({ color: 0x171d29 });

  if (track.elevatedDecks) {
    for (let i = 0; i < track.elevatedDecks.length; i++) {
      const deck = track.elevatedDecks[i];
      const deckMat = deck.kind === 'skybridge' ? skybridgeMat : flyoverMat;
      const deckMesh = new THREE.Mesh(buildElevatedDeckGeometry(track, deck), deckMat);
      root.add(deckMesh);

      if (deck.kind === 'container_deck') {
        // Stacked shipping containers underneath the runway (Image_39 / Image_40 dock look)
        const midX = (deck.xMin + deck.xMax) * 0.5;
        const w = Math.max(2.6, deck.xMax - deck.xMin - 0.4);
        const h = deck.height - 0.85;
        for (let s = deck.sStart + 7; s <= deck.sEnd - 7; s += 14) {
          const f = track.sampleTrack(s);
          const wp = track.trackToWorld(s, midX, h * 0.5);
          const cMesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, 11.5),
            containerMats[(i + Math.floor(s)) % containerMats.length]
          );
          cMesh.position.set(wp.x, wp.y, wp.z);
          cMesh.quaternion.setFromRotationMatrix(buildBasisMatrix(f));
          addOutline(cMesh, 1.03);
          root.add(cMesh);
        }
      } else {
        // Outer edge support pillars so ground lane stays clear
        for (const u of [0.08, 0.5, 0.92]) {
          const s = deck.sStart + (deck.sEnd - deck.sStart) * u;
          const f = track.sampleTrack(s);
          const q = buildBasisMatrix(f);
          const px = Math.abs(deck.xMax) > Math.abs(deck.xMin) ? deck.xMax - 0.5 : deck.xMin + 0.5;
          const wp = track.trackToWorld(s, px, deck.height * 0.5);
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, deck.height, 0.75), pylonMat);
          pillar.position.set(wp.x, wp.y, wp.z);
          pillar.quaternion.setFromRotationMatrix(q);
          addOutline(pillar, 1.04);
          root.add(pillar);
        }
      }

      // Entry visual banner on elevated route
      const fEntry = track.sampleTrack(deck.sStart + 2);
      const midX = (deck.xMin + deck.xMax) * 0.5;
      const wpEntry = track.trackToWorld(deck.sStart + 2, midX, deck.height + 3.2);
      const signTex = createBannerTexture(
        deck.kind === 'skybridge' ? 'SKYBRIDGE >>>' : deck.kind === 'container_deck' ? 'JUMP ROUTE ^' : 'HIGH ROUTE >>>',
        deck.kind === 'skybridge' ? '#FFD100' : '#00F0FF',
        '#0b0c10'
      );
      const sign = new THREE.Mesh(new THREE.BoxGeometry(Math.min(7, deck.xMax - deck.xMin), 1.35, 0.4), createToonMaterial({ map: signTex }));
      sign.position.set(wpEntry.x, wpEntry.y, wpEntry.z);
      sign.quaternion.setFromRotationMatrix(buildBasisMatrix(fEntry));
      addOutline(sign, 1.03);
      root.add(sign);
    }
  }

  // 4. Vertical Wall-Ride Facades & Tall Vertical-Climb Skyscrapers
  const wallTexCache = new Map();
  const towerGlassMat = createToonMaterial({ map: createBuildingWindowTexture('#00D4FF'), color: 0x26354d });
  const climbBeaconMat = createToonMaterial({ color: 0x00f0ff, emissive: 0x00d4ff, emissiveIntensity: 0.75 });

  for (let i = 0; i < track.walls.length; i++) {
    const w = track.walls[i];
    const zone = zones[track.sampleTrack(w.sStart).zoneIndex];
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

    if (w.isVerticalClimb) {
      // Colossal step-back skyscraper behind vertical-climb wall (Image_(39) Skyscraper Module)
      const sMid = (w.sStart + w.sEnd) * 0.5;
      const f = track.sampleTrack(sMid);
      const wp = track.trackToWorld(sMid, w.side * (f.halfWidth + 11.5), 18);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(19, 64, 34), towerGlassMat);
      tower.position.set(wp.x, wp.y, wp.z);
      tower.quaternion.setFromRotationMatrix(buildBasisMatrix(f));
      addOutline(tower, 1.025);
      const spire = new THREE.Mesh(new THREE.BoxGeometry(11, 22, 18), towerGlassMat);
      spire.position.set(0, 42, 0);
      addOutline(spire, 1.03);
      tower.add(spire);
      // Glowing vertical strip guiding players up onto skybridge
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 26, 2.2), climbBeaconMat);
      strip.position.set(-w.side * 9.8, -8, 0);
      tower.add(strip);
      root.add(tower);
    }
  }

  // 5. Grind Rails, Giant Pipes, Steel Crane Booms & Suspended Cables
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

    if (r.yStart < 8.5) {
      for (const u of [0.08, 0.5, 0.92]) {
        const s = r.sStart + (r.sEnd - r.sStart) * u;
        const x = r.xStart + (r.xEnd - r.xStart) * u;
        const y = r.yStart + (r.yEnd - r.yStart) * u;
        const baseFloor = track.getFloorY(s, x, 0);
        const h = Math.max(0.5, y - baseFloor);
        const frame = track.sampleTrack(s);
        const pMid = track.trackToWorld(s, x, baseFloor + h * 0.5);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.28), postMat);
        post.position.set(pMid.x, pMid.y, pMid.z);
        post.quaternion.setFromRotationMatrix(buildBasisMatrix(frame));
        root.add(post);
      }
    }
  }

  // 6. RAMP C LED Launch Ramps
  const ledRampTex = createLedRampTexture();
  const rampMat = createToonMaterial({
    map: ledRampTex,
    emissive: 0x004455,
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide
  });
  const ledHeaderMat = createToonMaterial({
    map: createBannerTexture('LED // JUMP', '#111318', '#FF1744'),
    emissive: 0xff1744,
    emissiveIntensity: 0.35
  });
  for (let i = 0; i < track.ramps.length; i++) {
    const r = track.ramps[i];
    const mesh = new THREE.Mesh(buildRampGeometry(track, r), rampMat);
    addOutline(mesh, 1.015);
    root.add(mesh);

    if (i % 2 === 1) {
      const fEnd = track.sampleTrack(r.sEnd);
      const wpTop = track.trackToWorld(r.sEnd, (r.xMin + r.xMax) * 0.5, r.height + 1.0);
      const hdr = new THREE.Mesh(new THREE.BoxGeometry(Math.min(6, r.xMax - r.xMin), 0.9, 0.35), ledHeaderMat);
      hdr.position.set(wpTop.x, wpTop.y, wpTop.z);
      hdr.quaternion.setFromRotationMatrix(buildBasisMatrix(fEnd));
      addOutline(hdr, 1.04);
      root.add(hdr);
    }
  }

  // 7. Destructible Glass Curtain Walls & Chain-Link Fences
  const glassMeshes = new Map();
  const glassMat = new THREE.MeshToonMaterial({
    color: 0x80f0ff,
    emissive: 0x00a8cc,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide
  });
  const fenceMat = new THREE.MeshBasicMaterial({
    map: createChainLinkFenceTexture(),
    transparent: true,
    alphaTest: 0.15,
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

    const pillarGeo = new THREE.BoxGeometry(0.45, h, 0.55);
    const pL = new THREE.Mesh(pillarGeo, glassFrameMat);
    pL.position.set(g.xMin, h * 0.5, 0);
    const pR = new THREE.Mesh(pillarGeo, glassFrameMat);
    pR.position.set(g.xMax, h * 0.5, 0);
    holder.add(pL, pR);

    const isFence = g.kind === 'fence';
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.3, h - 0.2, isFence ? 0.14 : 0.25),
      isFence ? fenceMat : glassMat
    );
    pane.position.set((g.xMin + g.xMax) * 0.5, g.yMin + h * 0.5, 0);
    holder.add(pane);

    root.add(holder);
    glassMeshes.set(g.id, { pane, s: g.s, x: (g.xMin + g.xMax) * 0.5, y: (g.yMin + g.yMax) * 0.5 });
  }

  // 8. Wind Tunnel Vortex Rings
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

  // 9. Start Gate with 3 Rotating Orange Gears + Dynamic Zone Gates + TROPAEUM Finish Arch
  const accentGoldMat = createToonMaterial({ color: 0xffd100, emissive: 0x664400, emissiveIntensity: 0.25 });
  const gearOrangeMat = createToonMaterial({ color: 0xff5e1a, emissive: 0x551800, emissiveIntensity: 0.3 });
  const startArch = buildGateArch(track, 22, 'PARTS WAR // START', '#FFD100', '#111318', 11.5);
  for (const [gx, gy, gr] of [[-4.2, 13.8, 2.0], [0, 14.5, 2.7], [4.2, 13.8, 2.0]]) {
    const gear = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.52, 6, 12), gearOrangeMat);
    gear.position.set(gx, gy, 0.1);
    addOutline(gear, 1.06);
    startArch.add(gear);
    rotatingGears.push(gear);
  }
  root.add(startArch);

  for (let zi = 1; zi < zones.length; zi++) {
    const z = zones[zi];
    root.add(buildGateArch(track, z.sStart, `${z.shortName} // ${z.enName}`, z.curbColor, '#0b0c10', 11.5));
  }

  const finishArch = buildGateArch(track, TRACK_LENGTH, 'GOAL // TROPAEUM SUMMIT', '#FFD100', '#FF1744', 15);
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

  // 10. Modular Setpieces matching Image_(39).jpeg & Image_(40).jpeg
  const steelMat = createToonMaterial({ color: 0x1c2333 });
  const rustCraneMat = createToonMaterial({ color: 0xb85226 });
  const pinkNeonMat = createToonMaterial({ map: createBannerTexture('AT // NEON', '#FF2BD6', '#0b0c10'), emissive: 0xff2bd6, emissiveIntensity: 0.45 });
  const pipeGreyMat = createToonMaterial({ color: 0x5c6678 });
  const hvacMat = createToonMaterial({ color: 0x455066 });
  const halfPipeMat = createToonMaterial({ color: 0x394356, side: THREE.DoubleSide });
  const guardrailMat = createToonMaterial({ color: 0xd8b247 });
  const ferrisCyanMat = createToonMaterial({ color: 0x00ffe0, emissive: 0x00bfa5, emissiveIntensity: 0.55 });
  const cyberCyanWire = new THREE.MeshBasicMaterial({ color: 0x00f0ff, wireframe: true });
  const cyberPinkWire = new THREE.MeshBasicMaterial({ color: 0xff00a0, wireframe: true });
  const accentRedMat = createToonMaterial({ color: 0xff1744, emissive: 0x800018, emissiveIntensity: 0.35 });

  for (let i = 0; i < (track.modules?.length || 0); i++) {
    const m = track.modules[i];

    if (m.kind === 'half_pipe') {
      const hpMesh = new THREE.Mesh(buildHalfPipeGeometry(track, m.sStart, m.sEnd), halfPipeMat);
      root.add(hpMesh);
    } else if (m.kind === 'guardrail_deck') {
      for (const side of [-1, 1]) {
        const pts = [];
        for (let k = 0; k <= 6; k++) {
          const s = m.sStart + ((m.sEnd - m.sStart) * k) / 6;
          const f = track.sampleTrack(s);
          const wp = track.trackToWorld(s, side * (f.halfWidth - 0.15), 1.35);
          pts.push(new THREE.Vector3(wp.x, wp.y, wp.z));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.14, 6, false), guardrailMat);
        addOutline(rail, 1.1);
        root.add(rail);
      }
    } else if (m.kind === 'graffiti_arch') {
      root.add(buildGateArch(track, m.s, 'ROP // OVERPASS', '#FF2BD6', '#FFD100', 10.5));
    } else if (m.kind === 'hvac_rooftop') {
      const f = track.sampleTrack(m.s);
      const wp = track.trackToWorld(m.s, m.side * (f.halfWidth + 5.2), 3.0);
      const box = new THREE.Mesh(new THREE.BoxGeometry(5.5, 5.2, 6.5), hvacMat);
      box.position.set(wp.x, wp.y, wp.z);
      box.quaternion.setFromRotationMatrix(buildBasisMatrix(f));
      addOutline(box, 1.04);
      const fanRing = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.25, 6, 12), steelMat);
      fanRing.position.set(-m.side * 2.8, 0.5, 0);
      fanRing.rotation.y = Math.PI / 2;
      box.add(fanRing);
      root.add(box);
    } else if (m.kind === 'steam_pipes') {
      const f = track.sampleTrack(m.s);
      const wp = track.trackToWorld(m.s, m.side * (f.halfWidth + 4.8), 4.0);
      const grp = new THREE.Group();
      grp.position.set(wp.x, wp.y, wp.z);
      grp.quaternion.setFromRotationMatrix(buildBasisMatrix(f));
      const pTube = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 22, 10), pipeGreyMat);
      pTube.rotation.x = Math.PI / 2;
      addOutline(pTube, 1.04);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 14, 10), pipeGreyMat);
      stack.position.set(0, 6, 0);
      addOutline(stack, 1.04);
      const neon = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.8, 7.5), pinkNeonMat);
      neon.position.set(-m.side * 1.4, 5.5, 0);
      addOutline(neon, 1.04);
      grp.add(pTube, stack, neon);
      root.add(grp);
    } else if (m.kind === 'crane_rig') {
      const f = track.sampleTrack(m.s);
      const wp = track.trackToWorld(m.s, m.side * (f.halfWidth + 14), 0);
      const grp = new THREE.Group();
      grp.position.set(wp.x, wp.y, wp.z);
      grp.quaternion.setFromRotationMatrix(buildBasisMatrix(f));
      const mast = new THREE.Mesh(new THREE.BoxGeometry(3.5, 38, 3.5), rustCraneMat);
      mast.position.set(0, 17, 0);
      addOutline(mast, 1.03);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(34, 2.2, 2.2), rustCraneMat);
      boom.position.set(-m.side * 10, 34, 0);
      boom.rotation.z = m.side * -0.22;
      addOutline(boom, 1.03);
      grp.add(mast, boom);
      root.add(grp);
    } else if (m.kind === 'ferris_wheel') {
      const f = track.sampleTrack(m.s);
      const wp = track.trackToWorld(m.s, m.side * (f.halfWidth + 24), 16);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(22, 1.2, 8, 28), ferrisCyanMat);
      wheel.position.set(wp.x, wp.y, wp.z);
      wheel.quaternion.setFromRotationMatrix(buildBasisMatrix(f));
      wheel.rotateY(Math.PI * 0.45);
      addOutline(wheel, 1.02);
      for (let sp = 0; sp < 4; sp++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(43, 0.5, 0.5), steelMat);
        spoke.rotation.z = (sp * Math.PI) / 4;
        wheel.add(spoke);
      }
      root.add(wheel);
      rotatingGears.push(wheel);
    } else if (m.kind === 'coaster_loop') {
      const f = track.sampleTrack(m.s);
      const wp = track.trackToWorld(m.s, 0, 14);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(16, 0.9, 8, 28), accentGoldMat);
      loop.position.set(wp.x, wp.y, wp.z);
      loop.quaternion.setFromRotationMatrix(buildBasisMatrix(f));
      addOutline(loop, 1.03);
      root.add(loop);
    } else if (m.kind === 'turbine_fan') {
      const f = track.sampleTrack(m.s);
      const wp = track.trackToWorld(m.s, 0, 10);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(13.5, 1.2, 8, 24), steelMat);
      ring.position.set(wp.x, wp.y, wp.z);
      ring.quaternion.setFromRotationMatrix(buildBasisMatrix(f));
      addOutline(ring, 1.03);
      const hub = new THREE.Group();
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(24, 2.2, 0.4), pipeGreyMat);
        blade.rotation.z = (b * Math.PI) / 3;
        hub.add(blade);
      }
      ring.add(hub);
      root.add(ring);
      rotatingGears.push(hub);
    } else if (m.kind === 'suspension_pylon') {
      const f = track.sampleTrack(m.s);
      const q = buildBasisMatrix(f);
      for (const side of [-1, 1]) {
        const wp = track.trackToWorld(m.s, side * (f.halfWidth + 2.4), 16);
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 42, 1.8), steelMat);
        pylon.position.set(wp.x, wp.y, wp.z);
        pylon.quaternion.setFromRotationMatrix(q);
        addOutline(pylon, 1.05);
        root.add(pylon);
      }
    } else if (m.kind === 'cyber_cubes') {
      for (let k = 0; k < 10; k++) {
        const s = m.sStart + ((m.sEnd - m.sStart) * (k + 0.5)) / 10;
        const f = track.sampleTrack(s);
        const side = k % 2 === 0 ? -1 : 1;
        const wp = track.trackToWorld(s, side * (f.halfWidth + 8 + (k % 3) * 5), 6 + (k % 4) * 4);
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(4.5 + (k % 3) * 1.5, 4.5 + (k % 3) * 1.5, 4.5 + (k % 3) * 1.5),
          k % 2 === 0 ? cyberCyanWire : cyberPinkWire
        );
        cube.position.set(wp.x, wp.y, wp.z);
        cube.rotation.set(k * 0.4, k * 0.7, 0);
        root.add(cube);
        floatingCubes.push(cube);
      }
    }
  }

  // Zone 3: Grand Finale TROPAEUM Tower with floating neon screens & dark steel cables
  if (track.landmarks?.trojanTower) {
    const tt = track.landmarks.trojanTower;
    const towerHeight = tt.topY + 45;
    const towerGroup = new THREE.Group();
    towerGroup.position.set(tt.x, towerHeight * 0.5 - 20, tt.z);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(20, 27, towerHeight, 12), steelMat);
    addOutline(core, 1.03);
    towerGroup.add(core);

    const beacon = new THREE.Mesh(new THREE.ConeGeometry(24, 34, 8), accentRedMat);
    beacon.position.set(0, towerHeight * 0.5 + 16, 0);
    addOutline(beacon, 1.04);
    towerGroup.add(beacon);

    // Floating illuminated screens wrapped around TROPAEUM core
    const screenColors = [pinkNeonMat, ledHeaderMat, climbBeaconMat];
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      const scr = new THREE.Mesh(new THREE.BoxGeometry(10, 6.5, 1.2), screenColors[k % screenColors.length]);
      scr.position.set(Math.cos(ang) * 26, -55 + k * 18, Math.sin(ang) * 26);
      scr.rotation.y = -ang + Math.PI / 2;
      addOutline(scr, 1.04);
      towerGroup.add(scr);
    }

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

  // 11. Stylized Skyline Instanced Buildings (guaranteed >= 28m clearance from 3D spline)
  const buildingCount = 260;
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const winTex = createBuildingWindowTexture(zones[0].curbColor || '#ffd100');
  const bldgMat = createToonMaterial({ map: winTex, color: 0x2e3952 });
  const instancedBuildings = new THREE.InstancedMesh(boxGeo, bldgMat, buildingCount);
  const dummy = new THREE.Object3D();

  const splineCheckPts = [];
  for (let s = 0; s <= TRACK_LENGTH; s += 20) {
    splineCheckPts.push(track.sampleTrack(s).pos);
  }

  let placed = 0;
  for (let i = 0; i < 520 && placed < buildingCount; i++) {
    const s = ((i * 73 + track.seed * 17) % TRACK_LENGTH);
    const f = track.sampleTrack(s);
    const side = i % 2 === 0 ? 1 : -1;
    const distOut = 34 + ((i * 29 + track.seed * 7) % 95);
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
      rotatingGears[i].rotation.z += dt * (i % 2 === 0 ? 0.45 : -0.55);
    }
    for (let i = 0; i < floatingCubes.length; i++) {
      floatingCubes[i].rotation.x += dt * 0.6;
      floatingCubes[i].rotation.y += dt * 0.85;
    }
  }

  function dispose() {
    const geos = new Set();
    const mats = new Set();
    const texs = new Set();
    root.traverse((obj) => {
      if (obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          mats.add(m);
          if (m.map) texs.add(m.map);
        }
      }
    });
    for (const g of geos) g.dispose();
    for (const t of texs) t.dispose();
    for (const m of mats) m.dispose();
  }

  return {
    group: root,
    syncGlassMask,
    update,
    dispose
  };
}
