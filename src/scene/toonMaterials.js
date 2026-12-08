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

export const TOON_GRADIENT_3 = makeSteppedGradient([42, 148, 255]);
export const TOON_GRADIENT_4 = makeSteppedGradient([28, 105, 195, 255]);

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

export function addOutline(mesh, scale = 1.055, color = 0x0b0c10) {
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide
  });
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.scale.setScalar(scale);
  mesh.add(outline);
  return outline;
}

function drawHalftoneStrip(ctx, x0, y0, w, h, step = 12, radius = 2.4, color = 'rgba(11,12,16,0.38)') {
  ctx.fillStyle = color;
  for (let y = y0; y < y0 + h; y += step) {
    const rowOffset = ((Math.floor(y / step) % 2) * step) / 2;
    for (let x = x0 + rowOffset; x < x0 + w; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function createRoadTexture(roadHex = '#2a303c', curbHex = '#FFD100', zoneIndex = 0, themeId = '') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = roadHex;
  ctx.fillRect(0, 0, 512, 512);

  if (themeId === 'cyber') {
    // 09. Virtual Cyber World neon grid
    ctx.strokeStyle = curbHex;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.35;
    for (let x = 48; x < 464; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y < 512; y += 48) {
      ctx.beginPath();
      ctx.moveTo(45, y);
      ctx.lineTo(467, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else {
    // Oh! great manga halftone screentone strips along outer lanes
    drawHalftoneStrip(ctx, 44, 0, 88, 512, 14, 2.5, 'rgba(11,12,16,0.34)');
    drawHalftoneStrip(ctx, 380, 0, 88, 512, 14, 2.5, 'rgba(11,12,16,0.34)');

    // Hand-inked speed hatching lines near edges
    ctx.strokeStyle = 'rgba(11, 12, 16, 0.52)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 24) {
      ctx.beginPath();
      ctx.moveTo(46, y);
      ctx.lineTo(74, y - 10);
      ctx.moveTo(466, y);
      ctx.lineTo(438, y - 10);
      ctx.stroke();
    }
  }

  // Bold hazard curbs + heavy ink border
  ctx.fillStyle = curbHex;
  ctx.fillRect(0, 0, 36, 512);
  ctx.fillRect(512 - 36, 0, 36, 512);
  ctx.fillStyle = '#0b0c10';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 36, 22);
    ctx.fillRect(512 - 36, y + 32, 36, 22);
  }
  ctx.fillRect(36, 0, 9, 512);
  ctx.fillRect(512 - 45, 0, 9, 512);

  // Sharp manga chevrons pointing forward
  ctx.strokeStyle = curbHex;
  ctx.lineWidth = 10;
  for (let cy = 96; cy < 512; cy += 128) {
    ctx.beginPath();
    ctx.moveTo(190, cy + 36);
    ctx.lineTo(256, cy - 18);
    ctx.lineTo(322, cy + 36);
    ctx.stroke();
  }

  // Stenciled street-graffito tags on asphalt
  const tags = ['AT // ROAD', 'PARTS WAR', 'KOGARASU', 'FIRE~~~!!'];
  const label = themeId ? themeId.toUpperCase() : tags[zoneIndex % tags.length];
  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(-0.08);
  ctx.font = 'italic 900 34px Impact, Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = themeId === 'cyber' ? 'rgba(0, 240, 255, 0.28)' : 'rgba(246, 243, 234, 0.16)';
  ctx.fillText(label, 0, 0);
  ctx.restore();

  // Crisp lane dashes
  ctx.fillStyle = themeId === 'cyber' ? curbHex : 'rgba(246,243,234,0.3)';
  for (let y = 16; y < 512; y += 85) {
    ctx.fillRect(142, y, 8, 44);
    ctx.fillRect(362, y, 8, 44);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const GANG_STENCILS = [
  'KOGARASUMARU // 小烏丸',
  'SLEEPING FOREST',
  'BEHEMOTH // 巨獸',
  'GENESIS // 創世神'
];

export function createWallTexture(style = 'billboard', accentHex = '#00D4FF', index = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (style === 'skyscraper_climb') {
    ctx.fillStyle = '#0e1d30';
    ctx.fillRect(0, 0, 512, 256);
    drawHalftoneStrip(ctx, 0, 0, 512, 256, 14, 2.2, 'rgba(0,212,255,0.16)');
    // Skyscraper glass window grid + glowing vertical climb chevrons
    for (let x = 14; x < 512; x += 64) {
      for (let y = 16; y < 248; y += 44) {
        ctx.fillStyle = ((x + y) % 128 === 0) ? '#38bdf8' : '#1b3b5c';
        ctx.fillRect(x, y, 48, 30);
        ctx.strokeStyle = '#0b0c10';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, 48, 30);
      }
    }
    // Bright upward climb stripes (note v=0 bottom, v=1 top in WebGL)
    for (let x = 64; x < 512; x += 128) {
      ctx.strokeStyle = '#FFD100';
      ctx.lineWidth = 8;
      for (let cy = 44; cy <= 220; cy += 58) {
        ctx.beginPath();
        ctx.moveTo(x - 26, cy + 16);
        ctx.lineTo(x, cy - 12);
        ctx.lineTo(x + 26, cy + 16);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#00F0FF';
    ctx.font = 'italic 900 28px Impact, Arial Black, sans-serif';
    ctx.fillText('VERTICAL CLIMB ^^^', 22, 34);
  } else if (style === 'cyber') {
    ctx.fillStyle = '#070b1a';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#00F0FF';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#FF00A0';
    ctx.lineWidth = 5;
    ctx.strokeRect(24, 34, 464, 188);
    ctx.fillStyle = '#00F0FF';
    ctx.font = 'italic 900 34px Impact, Arial Black, sans-serif';
    ctx.fillText('CYBER STREAM // DATA WALL', 36, 138);
  } else if (style === 'graffiti_arch') {
    ctx.fillStyle = '#1f1d28';
    ctx.fillRect(0, 0, 512, 256);
    drawHalftoneStrip(ctx, 0, 0, 512, 256, 14, 2.2, 'rgba(11,12,16,0.38)');
    // Colorful manga street graffiti blocks & tags
    ctx.fillStyle = '#FF2BD6';
    ctx.beginPath();
    ctx.arc(140, 128, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#00D4FF';
    ctx.fillRect(240, 56, 220, 74);
    ctx.strokeStyle = '#0b0c10';
    ctx.lineWidth = 6;
    ctx.strokeRect(240, 56, 220, 74);
    ctx.fillStyle = '#FFD100';
    ctx.font = 'italic 900 44px Impact, Arial Black, sans-serif';
    ctx.fillText(GANG_STENCILS[index % GANG_STENCILS.length], 24, 140);
    ctx.fillStyle = '#A3FF12';
    ctx.font = 'italic 900 28px Impact, Arial Black, sans-serif';
    ctx.fillText('ROP // WALL RIDE >>>', 26, 204);
  } else if (style === 'glass_facade') {
    ctx.fillStyle = '#142a3d';
    ctx.fillRect(0, 0, 512, 256);
    drawHalftoneStrip(ctx, 0, 0, 512, 256, 16, 2.2, 'rgba(0,212,255,0.16)');
    ctx.fillStyle = '#79efff';
    for (let x = 16; x < 512; x += 64) {
      for (let y = 16; y < 256; y += 56) {
        ctx.fillRect(x, y, 48, 38);
        ctx.strokeStyle = '#0b0c10';
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y, 48, 38);
      }
    }
  } else if (style === 'parking') {
    ctx.fillStyle = '#2d323d';
    ctx.fillRect(0, 0, 512, 256);
    drawHalftoneStrip(ctx, 0, 0, 512, 160, 14, 2.4, 'rgba(11,12,16,0.42)');
    ctx.fillStyle = '#FFD100';
    for (let x = 0; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 224);
      ctx.lineTo(x + 30, 224);
      ctx.lineTo(x + 52, 172);
      ctx.lineTo(x + 22, 172);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(246, 243, 234, 0.25)';
    ctx.font = 'italic 900 34px Impact, Arial Black, sans-serif';
    ctx.fillText(GANG_STENCILS[index % GANG_STENCILS.length], 24, 112);
  } else {
    ctx.fillStyle = '#13161f';
    ctx.fillRect(0, 0, 512, 256);
    drawHalftoneStrip(ctx, 0, 42, 512, 172, 12, 2.4, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 14, 512, 26);
    ctx.fillRect(0, 216, 512, 26);
    ctx.fillStyle = '#F6F3EA';
    ctx.font = 'italic 900 42px Impact, Arial Black, sans-serif';
    ctx.fillText(GANG_STENCILS[index % GANG_STENCILS.length], 24, 126);
    ctx.fillStyle = accentHex;
    ctx.font = 'italic 900 28px Impact, Arial Black, sans-serif';
    ctx.fillText('WALL RIDE >>> >>>', 28, 178);
  }

  ctx.strokeStyle = '#0b0c10';
  ctx.lineWidth = 12;
  ctx.strokeRect(0, 0, 512, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createChainLinkFenceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);

  // Subtle dark tint
  ctx.fillStyle = 'rgba(20, 24, 34, 0.28)';
  ctx.fillRect(0, 0, 512, 256);

  // Diamond wire lattice
  ctx.strokeStyle = '#d4dce8';
  ctx.lineWidth = 4;
  for (let d = -256; d < 768; d += 26) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + 256, 256);
    ctx.moveTo(d + 256, 0);
    ctx.lineTo(d, 256);
    ctx.stroke();
  }

  // Torn jagged hole silhouette in center like Image_(39).jpeg fence
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(210, 82);
  ctx.lineTo(256, 58);
  ctx.lineTo(304, 92);
  ctx.lineTo(288, 152);
  ctx.lineTo(246, 178);
  ctx.lineTo(202, 138);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Heavy border frame + warning stripe
  ctx.strokeStyle = '#0b0c10';
  ctx.lineWidth = 14;
  ctx.strokeRect(4, 4, 504, 248);
  ctx.fillStyle = '#FFD100';
  ctx.fillRect(16, 12, 480, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContainerTexture(colorHex = '#1f6f8b') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 128);

  // Corrugated vertical steel ribs + ink shading
  for (let x = 8; x < 248; x += 16) {
    ctx.fillStyle = 'rgba(11, 12, 16, 0.28)';
    ctx.fillRect(x, 8, 5, 112);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(x + 5, 8, 3, 112);
  }

  ctx.strokeStyle = '#0b0c10';
  ctx.lineWidth = 8;
  ctx.strokeRect(2, 2, 252, 124);

  ctx.fillStyle = '#F6F3EA';
  ctx.font = 'italic 900 22px Impact, Arial Black, sans-serif';
  ctx.fillText('AT-CARGO // 04', 20, 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLedRampTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#141923';
  ctx.fillRect(0, 0, 256, 512);
  drawHalftoneStrip(ctx, 16, 0, 224, 512, 14, 2.2, 'rgba(0,212,255,0.12)');

  // Side orange/ink borders
  ctx.fillStyle = '#FF5E1A';
  ctx.fillRect(0, 0, 20, 512);
  ctx.fillRect(236, 0, 20, 512);
  ctx.strokeStyle = '#0b0c10';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 504);

  // Glowing cyan launch chevrons pointing up
  ctx.strokeStyle = '#00F0FF';
  ctx.lineWidth = 14;
  for (let y = 130; y < 480; y += 92) {
    ctx.beginPath();
    ctx.moveTo(56, y + 36);
    ctx.lineTo(128, y - 16);
    ctx.lineTo(200, y + 36);
    ctx.stroke();
  }

  // Top LED header bar matching RAMP C in Image_(39).jpeg
  ctx.fillStyle = '#0b0c10';
  ctx.fillRect(20, 12, 216, 58);
  ctx.fillStyle = '#FF1744';
  ctx.font = 'italic 900 36px Impact, Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LED JUMP', 128, 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingWindowTexture(accentHex = '#FFD100') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#141926';
  ctx.fillRect(0, 0, 256, 512);
  drawHalftoneStrip(ctx, 0, 0, 256, 512, 16, 2.2, 'rgba(255,255,255,0.06)');

  // Manga ink cross-hatching lines
  ctx.strokeStyle = '#090b10';
  ctx.lineWidth = 3;
  for (let y = 0; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  for (let y = 16; y < 496; y += 32) {
    for (let x = 16; x < 240; x += 36) {
      const lit = ((x * 7 + y * 13) % 11) < 5;
      ctx.fillStyle = lit ? accentHex : '#232c42';
      ctx.fillRect(x, y, 22, 18);
      if (lit) {
        ctx.strokeStyle = '#0b0c10';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 22, 18);
      }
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
  drawHalftoneStrip(ctx, 0, 0, 512, 128, 12, 2.2, 'rgba(11,12,16,0.14)');

  ctx.strokeStyle = '#0b0c10';
  ctx.lineWidth = 14;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = fg;
  ctx.font = 'italic 900 50px Impact, Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
