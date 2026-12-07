import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  CHARACTERS,
  ROADS,
  STATE_AIR,
  STATE_BOOST,
  STATE_GLIDE,
  STATE_GRIND,
  STATE_STAGGER,
  STATE_ULT,
  STATE_WALL_L,
  STATE_WALL_R,
  TRICK_TYPE
} from '../../shared/constants.js';
import { addOutline, createToonMaterial } from './toonMaterials.js';
import { buildRider, FIG } from './characters.js';

let charTemplate = null;
let charLoadPromise = null;

function loadSharedCharTemplate() {
  if (charTemplate) return Promise.resolve(charTemplate);
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (charLoadPromise) return charLoadPromise;

  const loader = new GLTFLoader();
  charLoadPromise = new Promise((resolve) => {
    loader.load(
      '/models/char1.glb',
      (gltf) => {
        const group = gltf.scene || gltf.scenes?.[0];
        if (!group) {
          resolve(null);
          return;
        }
        const meshes = [];
        group.traverse((child) => {
          if (child.isMesh) meshes.push(child);
        });
        for (const child of meshes) {
          const oldMat = child.material;
          const map = oldMat?.map || null;
          if (map) {
            map.colorSpace = THREE.SRGBColorSpace;
            map.flipY = false;
            map.needsUpdate = true;
          }
          const basicMat = new THREE.MeshBasicMaterial({
            map,
            side: THREE.DoubleSide
          });
          child.material = basicMat;
          if (oldMat && oldMat !== basicMat) {
            oldMat.dispose?.();
          }
        }
        charTemplate = group;
        resolve(charTemplate);
      },
      undefined,
      (err) => {
        console.warn('Failed to load /models/char1.glb, keeping procedural fallback:', err);
        resolve(null);
      }
    );
  });
  return charLoadPromise;
}

function createNameplateSprite(name, colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0b0c10';
  ctx.fillRect(14, 14, 234, 42);
  ctx.fillStyle = '#F6F3EA';
  ctx.fillRect(10, 10, 234, 40);
  ctx.fillStyle = colorHex;
  ctx.fillRect(10, 10, 14, 40);
  ctx.strokeStyle = '#0b0c10';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 234, 40);

  ctx.fillStyle = '#0b0c10';
  ctx.font = 'italic 900 22px Impact, Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), 132, 31);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.45, 0.62, 1);
  sprite.position.set(0, 2.75, 0);
  return sprite;
}

export function createSkaterMesh(options = {}) {
  const { name = 'RIDER', road = 'wind', char = 'jin', showNameplate = false } = options;

  const root = new THREE.Group();
  const visualPivot = new THREE.Group();
  root.add(visualPivot);

  let currentRoadInfo = ROADS[road] || ROADS.wind;
  const charId = CHARACTERS[char] ? char : 'jin';

  // Procedural 8.5-head rider created only in non-browser tests or if GLB load fails
  let rider = null;
  let bones = null;
  function ensureProceduralRider() {
    if (rider || disposed) return;
    rider = buildRider(charId, currentRoadInfo);
    visualPivot.add(rider.body);
    bones = rider.bones;
  }

  const modelHolder = new THREE.Group();
  visualPivot.add(modelHolder);
  let glbLoaded = false;
  let disposed = false;

  function attachTemplate(template) {
    if (disposed || glbLoaded) return;
    if (!template) {
      ensureProceduralRider();
      return;
    }
    const instance = template.clone();
    modelHolder.add(instance);
    if (rider) rider.body.visible = false;
    glbLoaded = true;
  }

  if (typeof window === 'undefined') {
    ensureProceduralRider();
  } else if (charTemplate) {
    attachTemplate(charTemplate);
  } else {
    loadSharedCharTemplate().then(attachTemplate);
  }

  const goggleMat = createToonMaterial({ color: currentRoadInfo.accent, emissive: currentRoadInfo.color, emissiveIntensity: 0.78 });

  // Road-colored neon under-glow ring beneath the skates
  const underGlowGeo = new THREE.RingGeometry(0.32, 0.56, 28);
  const underGlowMat = new THREE.MeshBasicMaterial({
    color: currentRoadInfo.color,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const underGlow = new THREE.Mesh(underGlowGeo, underGlowMat);
  underGlow.rotation.x = -Math.PI / 2;
  underGlow.position.set(0, 0.03, -0.05);
  visualPivot.add(underGlow);

  // Regalia Aura (wings / ring visible during Ultimate or Glide)
  const regaliaGroup = new THREE.Group();
  regaliaGroup.position.set(0, 1.62, 0.22);
  const wingGeo = new THREE.BoxGeometry(1.55, 0.3, 0.06);
  const leftWing = new THREE.Mesh(wingGeo, goggleMat);
  leftWing.position.set(-0.9, 0.18, 0);
  leftWing.rotation.z = 0.28;
  addOutline(leftWing, 1.06);
  const rightWing = new THREE.Mesh(wingGeo, goggleMat);
  rightWing.position.set(0.9, 0.18, 0);
  rightWing.rotation.z = -0.28;
  addOutline(rightWing, 1.06);
  const auraRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.08, 6, 18), goggleMat);
  auraRing.rotation.x = Math.PI / 2;
  auraRing.position.set(0, -1.45, -0.2);
  regaliaGroup.add(leftWing, rightWing, auraRing);
  regaliaGroup.visible = false;
  visualPivot.add(regaliaGroup);

  if (showNameplate) {
    root.add(createNameplateSprite(name, currentRoadInfo.color));
  }

  // Twin skate light-ribbon trail in world space
  const TRAIL_POINTS = 18;
  const trailPos = new Float32Array(TRAIL_POINTS * 3 * 2);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trailIdx = [];
  for (let i = 0; i < TRAIL_POINTS - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    trailIdx.push(a, b, c, b, d, c);
  }
  trailGeo.setIndex(trailIdx);
  const trailMat = new THREE.MeshBasicMaterial({
    color: currentRoadInfo.color,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.frustumCulled = false;
  const history = [];

  function setLoadout(newRoadId) {
    const r = ROADS[newRoadId] || ROADS.wind;
    currentRoadInfo = r;
    goggleMat.color.set(r.accent);
    goggleMat.emissive.set(r.color);
    underGlowMat.color.set(r.color);
    if (rider) rider.setRoadColors(r.color);
    trailMat.color.set(r.color);
  }

  // Smoothed pose parameters so state flips (air / boost / grind) blend instead of snapping
  const pose = { crouch: 0.42, lean: 0.32, armOut: 0, tuck: 0 };
  let lastPoseTime = null;
  const approach = (cur, target, k) => cur + (target - cur) * k;

  function updatePose(state, timeSec) {
    const speed = state.vs || 0;
    const flags = state.flags || 0;
    const dt = lastPoseTime === null ? 0.016 : Math.min(0.1, Math.max(0, timeSec - lastPoseTime));
    lastPoseTime = timeSec;
    const k = 1 - Math.exp(-dt * 10);

    const airborne = (flags & STATE_AIR) !== 0;
    const grinding = (flags & STATE_GRIND) !== 0;
    const walling = (flags & (STATE_WALL_L | STATE_WALL_R)) !== 0;
    const boosting = (flags & STATE_BOOST) !== 0;

    // Whole-body orientation (unchanged gameplay readability)
    let leanZ = 0;
    let yawY = 0;
    let pitchX = 0;

    if (glbLoaded) {
      modelHolder.position.y = 0;
      modelHolder.rotation.set(0, 0, 0);

      if (flags & STATE_WALL_L) {
        leanZ = -1.31; // ~75° tilt: feet on left wall, head inward (+X)
      } else if (flags & STATE_WALL_R) {
        leanZ = 1.31; // ~75° tilt: feet on right wall, head inward (-X)
      } else if (grinding) {
        yawY = Math.PI * 0.42;
        leanZ = Math.sin(timeSec * 14) * 0.08;
      } else if (state.isLobby || speed < 1) {
        modelHolder.position.y = Math.sin(timeSec * 2.8) * 0.025;
      } else {
        leanZ = Math.max(-0.34, Math.min(0.34, -(state.vx || 0) * 0.022));
        pitchX = boosting ? -0.26 : airborne ? -0.18 : -0.1;
        if (!airborne) {
          const strideFreq = 4.5 + speed * 0.16;
          const sway = Math.sin(timeSec * strideFreq) * 0.045 * Math.min(1, speed / 18);
          leanZ += sway;
          modelHolder.rotation.y = -sway * 0.85;
          modelHolder.position.y = Math.abs(Math.cos(timeSec * strideFreq)) * 0.028 * Math.min(1, speed / 22);
        }
      }

      if ((state.trickTimer || 0) > 0) {
        const p = 1 - Math.min(1, state.trickTimer / 0.45);
        if (state.trickType === TRICK_TYPE.CORKSCREW) {
          yawY += p * Math.PI * 2;
          pitchX += p * Math.PI * 2;
        } else {
          yawY += p * Math.PI * 2;
        }
      }
      if (flags & STATE_STAGGER) {
        leanZ += Math.sin(timeSec * 36) * 0.35;
      }
      visualPivot.rotation.set(pitchX, yawY, leanZ);

      const ultOn = (flags & (STATE_ULT | STATE_GLIDE)) !== 0;
      underGlow.scale.setScalar(boosting || ultOn ? 1.18 + Math.sin(timeSec * 14) * 0.06 : 1.0);
      regaliaGroup.visible = ultOn;
      if (ultOn) {
        auraRing.rotation.z += 0.12;
        leftWing.rotation.z = 0.24 + Math.sin(timeSec * 12) * 0.1;
        rightWing.rotation.z = -0.24 - Math.sin(timeSec * 12) * 0.1;
      }
      return;
    }

    if (flags & STATE_WALL_L) {
      leanZ = -1.32; // feet on left wall, head inward (+X)
    } else if (flags & STATE_WALL_R) {
      leanZ = 1.32; // feet on right wall, head inward (-X)
    } else if (grinding) {
      yawY = Math.PI * 0.42; // sideways stance on rail
      leanZ = Math.sin(timeSec * 14) * 0.08;
    } else if (!state.isLobby) {
      leanZ = Math.max(-0.32, Math.min(0.32, -(state.vx || 0) * 0.022));
      pitchX = boosting ? -0.2 : -0.06;
    }

    if ((state.trickTimer || 0) > 0) {
      const p = 1 - Math.min(1, state.trickTimer / 0.45);
      if (state.trickType === TRICK_TYPE.CORKSCREW) {
        yawY += p * Math.PI * 2;
        pitchX += p * Math.PI * 2;
      } else {
        yawY += p * Math.PI * 2;
      }
    }
    if (flags & STATE_STAGGER) {
      leanZ += Math.sin(timeSec * 36) * 0.35;
    }
    visualPivot.rotation.set(pitchX, yawY, leanZ);

    // Regalia aura visibility
    const ultOn = (flags & (STATE_ULT | STATE_GLIDE)) !== 0;
    underGlow.scale.setScalar(boosting || ultOn ? 1.18 + Math.sin(timeSec * 14) * 0.06 : 1.0);
    regaliaGroup.visible = ultOn;
    if (ultOn) {
      auraRing.rotation.z += 0.12;
      leftWing.rotation.z = 0.24 + Math.sin(timeSec * 12) * 0.1;
      rightWing.rotation.z = -0.24 - Math.sin(timeSec * 12) * 0.1;
    }

    if (!rider || !bones) return;
    const { pelvis, spine, head, arms, legs, coat, tail, scarf } = bones;

    // Targets for the articulated body
    const tCrouch = airborne ? 0.85 : grinding ? 0.55 : boosting ? 0.62 : 0.42;
    const tLean = state.isLobby ? 0.05 : airborne ? 0.45 : boosting ? 0.62 : grinding ? 0.2 : 0.34;
    const tArmOut = airborne || walling ? 1.0 : grinding ? 1.2 : 0;
    const tTuck = boosting && !airborne && !grinding ? 1 : 0;
    pose.crouch = approach(pose.crouch, tCrouch, k);
    pose.lean = approach(pose.lean, tLean, k);
    pose.armOut = approach(pose.armOut, tArmOut, k);
    pose.tuck = approach(pose.tuck, tTuck, k);

    // Speed-skater stride: alternating push out-and-back
    const onGround = !airborne && !grinding && !walling;
    const strideFreq = 4.5 + speed * 0.16;
    const push = onGround ? Math.min(0.62, 0.12 + speed * 0.012) : 0.08;
    const wave = Math.sin(timeSec * strideFreq);

    let dropSum = 0;
    for (const leg of legs) {
      const w = leg.side < 0 ? wave : -wave;
      const thighX = pose.crouch + w * push * 0.55;
      const shinX = -pose.crouch * 1.7 - Math.max(0, w) * push * 0.3;
      leg.thigh.rotation.x = thighX;
      leg.thigh.rotation.z = leg.side * (0.05 + Math.max(0, -w) * push * 0.38 + (airborne ? 0.08 : 0));
      leg.shin.rotation.x = shinX;
      // keep the skate flat to the riding surface
      leg.ankle.rotation.x = -(thighX + shinX) - pitchX;
      leg.ankle.rotation.z = -leg.thigh.rotation.z;
      dropSum += FIG.thighLen * (1 - Math.cos(thighX)) + FIG.shinLen * (1 - Math.cos(thighX + shinX));
    }
    pelvis.position.y = FIG.hipY - dropSum / legs.length;

    spine.rotation.x = -pose.lean;
    spine.rotation.y = wave * push * 0.14;
    head.rotation.x = pose.lean * 0.75 - pitchX * 0.5;
    head.rotation.y = -spine.rotation.y * 0.8;

    for (const arm of arms) {
      const w = arm.side < 0 ? wave : -wave;
      const swing = -w * push * 1.25;
      const out = pose.armOut;
      // boost: rear arm tucked behind back (speed-skater style)
      const tuckThis = arm.side > 0 ? pose.tuck : pose.tuck * 0.35;
      arm.upper.rotation.x = swing * (1 - out * 0.7) * (1 - tuckThis) + out * 0.25 - tuckThis * 0.9;
      arm.upper.rotation.z = arm.side * (0.14 + out * 1.15 + tuckThis * 0.1);
      arm.fore.rotation.x = 0.35 + Math.max(0, arm.upper.rotation.x) * 0.7 + tuckThis * 0.5 - out * 0.15;
      if (flags & STATE_STAGGER) {
        arm.upper.rotation.z += arm.side * Math.abs(Math.sin(timeSec * 24)) * 0.9;
      }
    }

    // Secondary motion: ponytail, coat panels, scarf
    const flow = Math.min(1, speed / 55);
    if (tail) {
      tail.rotation.x = -(0.35 + flow * 0.9) + Math.sin(timeSec * 9) * 0.08 + pose.lean * 0.6;
      tail.rotation.z = Math.sin(timeSec * 6.5) * 0.12;
    }
    for (let i = 0; i < coat.length; i++) {
      const c = coat[i];
      const flutter = Math.sin(timeSec * 15 + i * 1.7) * 0.08;
      if (c.back) {
        c.g.rotation.x = -(0.12 + flow * 0.85) + flutter;
        c.g.rotation.z = c.side * (0.05 + flow * 0.08);
      } else {
        c.g.rotation.x = -(0.04 + flow * 0.32) + flutter * 0.5;
        c.g.rotation.z = c.side * (0.08 + flow * 0.12);
      }
    }
    if (scarf) {
      scarf.rotation.x = 0.95 - flow * 0.85 + Math.sin(timeSec * 18) * 0.12;
      scarf.rotation.y = Math.cos(timeSec * 13) * 0.16;
    }
  }

  function updateTrail(worldPos, rightVec, active) {
    if (!active) {
      if (history.length > 0) history.length = 0;
      trailMesh.visible = false;
      return;
    }
    trailMesh.visible = true;
    const hw = 0.34;
    history.unshift({
      lx: worldPos.x - rightVec.x * hw,
      ly: worldPos.y + 0.18 - rightVec.y * hw,
      lz: worldPos.z - rightVec.z * hw,
      rx: worldPos.x + rightVec.x * hw,
      ry: worldPos.y + 0.18 + rightVec.y * hw,
      rz: worldPos.z + rightVec.z * hw
    });
    if (history.length > TRAIL_POINTS) history.length = TRAIL_POINTS;

    const attr = trailGeo.getAttribute('position');
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const sample = history[Math.min(i, history.length - 1)];
      const base = i * 6;
      trailPos[base + 0] = sample.lx;
      trailPos[base + 1] = sample.ly;
      trailPos[base + 2] = sample.lz;
      trailPos[base + 3] = sample.rx;
      trailPos[base + 4] = sample.ry;
      trailPos[base + 5] = sample.rz;
    }
    attr.needsUpdate = true;
  }

  function dispose() {
    disposed = true;
    modelHolder.clear();
    trailMesh.parent?.remove(trailMesh);
    trailGeo.dispose();
    trailMat.dispose();
    underGlowGeo.dispose();
    underGlowMat.dispose();
    if (rider) rider.dispose();
    goggleMat.dispose();
    wingGeo.dispose();
    auraRing.geometry.dispose();
  }

  return {
    root,
    visualPivot,
    charId,
    trailMesh,
    setLoadout,
    updatePose,
    updateTrail,
    dispose
  };
}
