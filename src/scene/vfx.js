import * as THREE from 'three';
import {
  STATE_BOOST,
  STATE_FIRE,
  STATE_GRIND,
  STATE_ULT,
  STATE_WALL_L,
  STATE_WALL_R
} from '../../shared/constants.js';

export function createVfxSystem(scene, speedCanvas) {
  // 1. Instanced Sparks + Shards Particle Pool
  const MAX_PARTICLES = 240;
  const particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.45);
  const particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const instanced = new THREE.InstancedMesh(particleGeo, particleMat, MAX_PARTICLES);
  instanced.frustumCulled = false;
  instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(instanced);

  const particles = new Array(MAX_PARTICLES);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles[i] = {
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.5,
      scale: 1,
      rotSpeed: 0
    };
    dummy.position.set(0, -999, 0);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    instanced.setMatrixAt(i, dummy.matrix);
    instanced.setColorAt(i, tmpColor.setHex(0xffd100));
  }

  let cursor = 0;

  function emitBurst(pos, count, colorHex, speed = 10, scale = 1.0, life = 0.5) {
    tmpColor.set(colorHex);
    for (let i = 0; i < count; i++) {
      const p = particles[cursor];
      cursor = (cursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.x = pos.x + (Math.random() - 0.5) * 0.6;
      p.y = pos.y + Math.random() * 0.6;
      p.z = pos.z + (Math.random() - 0.5) * 0.6;
      p.vx = (Math.random() - 0.5) * speed * 1.4;
      p.vy = Math.random() * speed * 0.9 + 2;
      p.vz = (Math.random() - 0.5) * speed * 1.4;
      p.life = life * (0.7 + Math.random() * 0.5);
      p.maxLife = p.life;
      p.scale = scale * (0.7 + Math.random() * 0.7);
      p.rotSpeed = (Math.random() - 0.5) * 14;
      instanced.setColorAt(cursor === 0 ? MAX_PARTICLES - 1 : cursor - 1, tmpColor);
    }
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  }

  function update(dt, speedNorm, isBoosting, extraState = null) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        dummy.position.set(0, -999, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);
        continue;
      }
      p.vy -= 22 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const s = p.scale * (p.life / p.maxLife);
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.life * p.rotSpeed, p.life * p.rotSpeed * 0.7, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);
    }
    instanced.instanceMatrix.needsUpdate = true;

    // 2. Oh! great Manga Concentration Lines (集中線) + Dynamic Katakana SFX Flashes
    if (speedCanvas) {
      const w = speedCanvas.width;
      const h = speedCanvas.height;
      const ctx = speedCanvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      const flags = extraState ? extraState.flags || 0 : 0;
      const intensity = Math.max(0, Math.min(1, (speedNorm - 0.36) * 1.55 + (isBoosting ? 0.32 : 0)));
      if (intensity > 0.04) {
        const cx = w * 0.5;
        const cy = h * 0.5;
        const maxR = Math.hypot(cx, cy);
        const lines = Math.floor(32 + intensity * 46);
        const now = performance.now() * 0.018;

        ctx.save();
        for (let i = 0; i < lines; i++) {
          const angle = (i / lines) * Math.PI * 2 + Math.sin(now + i * 3.1) * 0.05;
          const jitter = ((i * 19 + Math.floor(now)) % 10) * 0.018;
          const inner = maxR * (0.64 - intensity * 0.22 + jitter);
          const outer = maxR * 1.06;

          // Alternating black comic ink strokes and stark white/gold highlight streaks
          const isInk = i % 3 === 0;
          ctx.strokeStyle = isInk
            ? 'rgba(11, 12, 16, 0.72)'
            : isBoosting
              ? 'rgba(255, 224, 72, 0.62)'
              : 'rgba(246, 243, 234, 0.45)';
          ctx.lineWidth = isInk ? 3.2 + (i % 2) * 2.0 : 1.5 + (i % 3) * 1.1;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
          ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
          ctx.stroke();
        }

        // Dynamic peripheral manga katakana onomatopoeia during high-action states
        let sfxText = '';
        let sfxColor = '#FFD100';
        if (flags & STATE_ULT) {
          sfxText = 'ドォォン!!';
          sfxColor = '#FF4500';
        } else if (flags & STATE_FIRE) {
          sfxText = 'FIRE~~~!!';
          sfxColor = '#FF1744';
        } else if (flags & (STATE_WALL_L | STATE_WALL_R | STATE_GRIND)) {
          sfxText = 'ギュン!!';
          sfxColor = '#00D4FF';
        } else if (flags & STATE_BOOST) {
          sfxText = 'ゴゴゴゴ!!';
          sfxColor = '#FFD100';
        }

        if (sfxText) {
          const pulse = 1 + Math.sin(now * 0.9) * 0.06;
          ctx.translate(w * 0.14, h * 0.34);
          ctx.rotate(-0.18);
          ctx.scale(pulse, pulse);
          ctx.font = 'italic 900 32px Impact, Arial Black, sans-serif';
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#0b0c10';
          ctx.strokeText(sfxText, 0, 0);
          ctx.fillStyle = sfxColor;
          ctx.fillText(sfxText, 0, 0);
        }

        ctx.restore();
      }
    }
  }

  return {
    emitBurst,
    update
  };
}
