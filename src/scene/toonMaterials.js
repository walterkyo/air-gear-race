import * as THREE from 'three';

function makeSteppedGradient(steps) {
  const data = new Uint8Array(steps.length * 4);
  for (let i = 0; i < steps.length; i++) {
    const v = steps[i];
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export const TOON_GRADIENT_3 = makeSteppedGradient([95, 185, 255]);
export const TOON_GRADIENT_4 = makeSteppedGradient([70, 145, 210, 255]);

export function createToonMaterial(options = {}) {
  const {
    color = 0xffffff,
    gradientMap = TOON_GRADIENT_4,
    emissive = 0x000000,
    emissiveIntensity = 0,
    map = null,
    transparent = false,
    opacity = 1,
    side = THREE.FrontSide
  } = options;

  return new THREE.MeshToonMaterial({
    color,
    gradientMap,
    emissive,
    emissiveIntensity,
    map,
    transparent,
    opacity,
    side
  });
}

export function addOutline(mesh, scale = 1.05, color = 0x111318) {
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide
  });
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.scale.setScalar(scale);
  mesh.add(outline);
  return outline;
}

export function createRoadTexture(roadHex = '#323946', curbHex = '#FFD100') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = roadHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain stripes
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 512; y += 32) {
    ctx.fillRect(0, y, 512, 6);
  }

  // Side street curbs
  ctx.fillStyle = curbHex;
  ctx.fillRect(0, 0, 34, 512);
  ctx.fillRect(512 - 34, 0, 34, 512);

  // Black ink border along curbs
  ctx.fillStyle = '#111318';
  ctx.fillRect(34, 0, 8, 512);
  ctx.fillRect(512 - 42, 0, 8, 512);

  // Center directional chevrons pointing forward (-V/up in UV)
  ctx.strokeStyle = 'rgba(246, 243, 234, 0.35)';
  ctx.lineWidth = 10;
  for (let cy = 96; cy < 512; cy += 128) {
    ctx.beginPath();
    ctx.moveTo(196, cy + 36);
    ctx.lineTo(256, cy - 18);
    ctx.lineTo(316, cy + 36);
    ctx.stroke();
  }

  // Lane dash lines
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let y = 20; y < 512; y += 90) {
    ctx.fillRect(140, y, 8, 42);
    ctx.fillRect(364, y, 8, 42);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWallTexture(style = 'billboard', accentHex = '#00D4FF') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (style === 'glass_facade') {
    ctx.fillStyle = '#1d3a52';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#6fe7ff';
    for (let x = 16; x < 512; x += 64) {
      for (let y = 16; y < 256; y += 56) {
        ctx.fillRect(x, y, 48, 38);
      }
    }
  } else if (style === 'parking') {
    ctx.fillStyle = '#383d47';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#FFD100';
    for (let x = 0; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 220);
      ctx.lineTo(x + 28, 220);
      ctx.lineTo(x + 48, 175);
      ctx.lineTo(x + 20, 175);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#181c26';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 18, 512, 26);
    ctx.fillRect(0, 212, 512, 26);
    ctx.fillStyle = '#F6F3EA';
    ctx.font = '900 58px sans-serif';
    ctx.fillText('WALL RIDE >>>', 32, 148);
  }

  ctx.strokeStyle = '#111318';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, 512, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingWindowTexture(accentHex = '#FFD100') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1c2333';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 16; y < 496; y += 32) {
    for (let x = 16; x < 240; x += 36) {
      const lit = ((x * 7 + y * 13) % 11) < 5;
      ctx.fillStyle = lit ? accentHex : '#2a344c';
      ctx.fillRect(x, y, 22, 18);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBannerTexture(text, bg = '#FFD100', fg = '#111318') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#111318';
  ctx.lineWidth = 12;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = fg;
  ctx.font = '900 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
