import * as THREE from 'three';

export function createVfxSystem(scene, speedCanvas) {
  // 1. Instanced Sparks + Shards Particle Pool
  const MAX_PARTICLES = 220;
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

  function update(dt, speedNorm, isBoosting) {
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

    // 2. Manga Speed Lines on 2D Overlay Canvas
    if (speedCanvas) {
      const w = speedCanvas.width;
      const h = speedCanvas.height;
      const ctx = speedCanvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      const intensity = Math.max(0, Math.min(1, (speedNorm - 0.48) * 1.65 + (isBoosting ? 0.28 : 0)));
      if (intensity > 0.04) {
        const cx = w * 0.5;
        const cy = h * 0.5;
        const maxR = Math.hypot(cx, cy);
        const lines = Math.floor(26 + intensity * 38);
        const now = performance.now() * 0.015;

        ctx.save();
        ctx.strokeStyle = isBoosting ? 'rgba(255, 225, 90, 0.55)' : 'rgba(246, 243, 234, 0.42)';
        for (let i = 0; i < lines; i++) {
          const angle = (i / lines) * Math.PI * 2 + Math.sin(now + i * 3.1) * 0.06;
          const inner = maxR * (0.64 - intensity * 0.2 + ((i * 19 + Math.floor(now)) % 10) * 0.018);
          const outer = maxR * 1.05;
          ctx.lineWidth = 1.5 + (i % 3) * 1.1;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
          ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
          ctx.stroke();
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
