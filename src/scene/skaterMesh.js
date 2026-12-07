import * as THREE from 'three';
import {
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
  sprite.position.set(0, 2.65, 0);
  return sprite;
}

export function createSkaterMesh(options = {}) {
  const { name = 'RIDER', road = 'wind', showNameplate = false } = options;

  const root = new THREE.Group();
  const visualPivot = new THREE.Group();
  root.add(visualPivot);

  const roadInfo = ROADS[road] || ROADS.wind;

  const hoodieMat = createToonMaterial({ color: roadInfo.color });
  const pantsMat = createToonMaterial({ color: 0x161922 });
  const skinMat = createToonMaterial({ color: 0xf7cbb2 });
  const hairMat = createToonMaterial({ color: 0x0b0c10 });
  const frameMat = createToonMaterial({ color: 0x262c38 });
  const goggleMat = createToonMaterial({ color: roadInfo.accent, emissive: roadInfo.color, emissiveIntensity: 0.78 });
  const scarfMat = createToonMaterial({ color: roadInfo.accent, emissive: roadInfo.color, emissiveIntensity: 0.25, side: THREE.DoubleSide });
  const wheelGlowMat = createToonMaterial({ color: roadInfo.color, emissive: roadInfo.color, emissiveIntensity: 0.9 });

  // Torso (street hoodie) + back Air Treck emblem stripe
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.38), hoodieMat);
  torso.position.set(0, 1.15, 0);
  addOutline(torso, 1.08);
  visualPivot.add(torso);

  const backStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.05), goggleMat);
  backStripe.position.set(0, 1.16, 0.2);
  visualPivot.add(backStripe);

  // Oh! great signature split coat-tails flaring behind waist
  const tailGeo = new THREE.BoxGeometry(0.26, 0.62, 0.06);
  const leftTailPivot = new THREE.Group();
  leftTailPivot.position.set(-0.18, 0.86, 0.17);
  const leftTail = new THREE.Mesh(tailGeo, hoodieMat);
  leftTail.position.set(0, -0.28, 0);
  addOutline(leftTail, 1.08);
  leftTailPivot.add(leftTail);
  visualPivot.add(leftTailPivot);

  const rightTailPivot = new THREE.Group();
  rightTailPivot.position.set(0.18, 0.86, 0.17);
  const rightTail = new THREE.Mesh(tailGeo, hoodieMat);
  rightTail.position.set(0, -0.28, 0);
  addOutline(rightTail, 1.08);
  rightTailPivot.add(rightTail);
  visualPivot.add(rightTailPivot);

  // Head + Spiky Air Gear Hair + Goggles (facing -Z)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
  head.position.set(0, 1.8, 0);
  addOutline(head, 1.08);
  visualPivot.add(head);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.44, 0.3), hairMat);
  hairBack.position.set(0, 1.85, 0.11);
  addOutline(hairBack, 1.07);
  visualPivot.add(hairBack);

  const hairCrown = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), hairMat);
  hairCrown.position.set(0, 2.02, 0.01);
  addOutline(hairCrown, 1.07);
  visualPivot.add(hairCrown);

  const spike1 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 5), hairMat);
  spike1.position.set(0, 2.19, 0.08);
  spike1.rotation.x = 0.48;
  addOutline(spike1, 1.08);
  const spike2 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 5), hairMat);
  spike2.position.set(-0.14, 2.13, 0.14);
  spike2.rotation.set(0.55, 0, 0.35);
  addOutline(spike2, 1.08);
  const spike3 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 5), hairMat);
  spike3.position.set(0.14, 2.13, 0.14);
  spike3.rotation.set(0.55, 0, -0.35);
  addOutline(spike3, 1.08);
  visualPivot.add(spike1, spike2, spike3);

  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.18), goggleMat);
  goggles.position.set(0, 1.86, -0.2);
  addOutline(goggles, 1.07);
  visualPivot.add(goggles);

  // Flowing Scarf
  const scarfGroup = new THREE.Group();
  scarfGroup.position.set(0, 1.52, 0.16);
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 1.2), scarfMat);
  scarf.position.set(0, 0, 0.58);
  addOutline(scarf, 1.08);
  scarfGroup.add(scarf);
  visualPivot.add(scarfGroup);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.2, 0.64, 0.2);
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.45, 1.45, 0);
  const leftArm = new THREE.Mesh(armGeo, hoodieMat);
  leftArm.position.set(0, -0.26, 0);
  addOutline(leftArm, 1.08);
  leftArmPivot.add(leftArm);
  visualPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.45, 1.45, 0);
  const rightArm = new THREE.Mesh(armGeo, hoodieMat);
  rightArm.position.set(0, -0.26, 0);
  addOutline(rightArm, 1.08);
  rightArmPivot.add(rightArm);
  visualPivot.add(rightArmPivot);

  // Legs + Chunky Mechanical A-T Rollerblades with Shock Coils
  const legGeo = new THREE.BoxGeometry(0.26, 0.62, 0.28);
  const bootGeo = new THREE.BoxGeometry(0.32, 0.24, 0.72);
  const chassisGeo = new THREE.BoxGeometry(0.24, 0.12, 0.76);
  const coilGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8);
  const wheelGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.34, 12);
  wheelGeo.rotateZ(Math.PI / 2);

  function buildLeg(xPos) {
    const pivot = new THREE.Group();
    pivot.position.set(xPos, 0.78, 0);

    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.set(0, -0.32, 0);
    addOutline(leg, 1.08);
    pivot.add(leg);

    const boot = new THREE.Mesh(bootGeo, hoodieMat);
    boot.position.set(0, -0.64, -0.06);
    addOutline(boot, 1.08);
    pivot.add(boot);

    const chassis = new THREE.Mesh(chassisGeo, frameMat);
    chassis.position.set(0, -0.76, -0.06);
    addOutline(chassis, 1.08);
    pivot.add(chassis);

    const coil = new THREE.Mesh(coilGeo, goggleMat);
    coil.position.set(0, -0.68, 0.28);
    coil.rotation.x = 0.35;
    pivot.add(coil);

    const w1 = new THREE.Mesh(wheelGeo, wheelGlowMat);
    w1.position.set(0, -0.82, -0.28);
    addOutline(w1, 1.09);
    const w2 = new THREE.Mesh(wheelGeo, wheelGlowMat);
    w2.position.set(0, -0.82, 0.18);
    addOutline(w2, 1.09);
    pivot.add(w1, w2);

    visualPivot.add(pivot);
    return pivot;
  }

  const leftLegPivot = buildLeg(-0.2);
  const rightLegPivot = buildLeg(0.2);

  // Regalia Aura (wings / ring visible during Ultimate or Glide)
  const regaliaGroup = new THREE.Group();
  regaliaGroup.position.set(0, 1.25, 0.22);
  const wingGeo = new THREE.BoxGeometry(1.55, 0.34, 0.08);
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
  auraRing.position.set(0, -0.8, -0.2);
  regaliaGroup.add(leftWing, rightWing, auraRing);
  regaliaGroup.visible = false;
  visualPivot.add(regaliaGroup);

  if (showNameplate) {
    root.add(createNameplateSprite(name, roadInfo.color));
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
    color: roadInfo.color,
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
    hoodieMat.color.set(r.color);
    goggleMat.color.set(r.accent);
    goggleMat.emissive.set(r.color);
    scarfMat.color.set(r.accent);
    scarfMat.emissive.set(r.color);
    wheelGlowMat.color.set(r.color);
    wheelGlowMat.emissive.set(r.color);
    trailMat.color.set(r.color);
  }

  function updatePose(state, timeSec) {
    const speed = state.vs || 0;
    const flags = state.flags || 0;

    // Reset local pose smoothly
    let leanZ = 0;
    let yawY = 0;
    let pitchX = 0;

    if (flags & STATE_WALL_L) {
      leanZ = -1.32; // feet on left wall, head inward (+X)
    } else if (flags & STATE_WALL_R) {
      leanZ = 1.32; // feet on right wall, head inward (-X)
    } else if (flags & STATE_GRIND) {
      yawY = Math.PI * 0.42; // sideways stance on rail
      leanZ = Math.sin(timeSec * 14) * 0.08;
    } else {
      // Lean into steering & boost tuck
      leanZ = Math.max(-0.32, Math.min(0.32, -(state.vx || 0) * 0.022));
      pitchX = flags & STATE_BOOST ? -0.34 : -0.14;
    }

    // Aerial / Grind trick spin animations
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

    // Skating stride animation
    const strideFreq = 4.5 + speed * 0.16;
    const strideAmp = (flags & (STATE_AIR | STATE_GRIND | STATE_WALL_L | STATE_WALL_R)) ? 0.18 : Math.min(0.65, speed * 0.014);
    const wave = Math.sin(timeSec * strideFreq);

    leftLegPivot.rotation.x = wave * strideAmp;
    rightLegPivot.rotation.x = -wave * strideAmp;
    leftArmPivot.rotation.x = -wave * strideAmp * 0.85;
    rightArmPivot.rotation.x = wave * strideAmp * 0.85;

    // Scarf & coat-tail flare
    scarfGroup.rotation.x = 0.25 + Math.sin(timeSec * 18) * 0.18 + Math.min(0.4, speed * 0.006);
    scarfGroup.rotation.y = Math.cos(timeSec * 13) * 0.16;
    const tailFlare = 0.24 + Math.min(0.75, speed * 0.011);
    leftTailPivot.rotation.x = tailFlare + Math.sin(timeSec * 15) * 0.12;
    rightTailPivot.rotation.x = tailFlare + Math.cos(timeSec * 15) * 0.12;
    leftTailPivot.rotation.z = -0.14;
    rightTailPivot.rotation.z = 0.14;

    // Regalia aura visibility
    const ultOn = (flags & (STATE_ULT | STATE_GLIDE)) !== 0;
    regaliaGroup.visible = ultOn;
    if (ultOn) {
      auraRing.rotation.z += 0.12;
      leftWing.rotation.z = 0.24 + Math.sin(timeSec * 12) * 0.1;
      rightWing.rotation.z = -0.24 - Math.sin(timeSec * 12) * 0.1;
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
    trailMesh.parent?.remove(trailMesh);
    trailGeo.dispose();
    trailMat.dispose();
  }

  return {
    root,
    visualPivot,
    trailMesh,
    setLoadout,
    updatePose,
    updateTrail,
    dispose
  };
}
