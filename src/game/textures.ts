import * as THREE from 'three';

export interface ProceduralTextureSet {
  toonGradient: THREE.DataTexture;
  stonePathMap: THREE.CanvasTexture;
  woodDeckMap: THREE.CanvasTexture;
  clothInkMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  groundEarthMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. 3-step Cel / Toon gradient map (shadow, mid, lit)
  const gradientData = new Uint8Array([92, 176, 255]);
  const toonGradient = new THREE.DataTexture(gradientData, 3, 1, THREE.RedFormat);
  toonGradient.minFilter = THREE.NearestFilter;
  toonGradient.magFilter = THREE.NearestFilter;
  toonGradient.generateMipmaps = false;
  toonGradient.needsUpdate = true;

  // 2. Hand-inked stone path texture
  const [stoneCanvas, stoneCtx] = makeCanvas(512, 512);
  stoneCtx.fillStyle = '#c8b898';
  stoneCtx.fillRect(0, 0, 512, 512);
  // Subtle organic earth speckles
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 2.5;
    stoneCtx.fillStyle = i % 3 === 0 ? 'rgba(62,48,34,0.12)' : 'rgba(245,238,220,0.18)';
    stoneCtx.beginPath();
    stoneCtx.arc(x, y, r, 0, Math.PI * 2);
    stoneCtx.fill();
  }
  // Stepping stone flagstones
  const rows = 4;
  const cols = 3;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5 + (r % 2 === 0 ? 0.08 : -0.08)) * (512 / cols);
      const cy = (r + 0.5) * (512 / rows);
      const rx = 58 + (Math.random() - 0.5) * 14;
      const ry = 42 + (Math.random() - 0.5) * 10;
      stoneCtx.fillStyle = r % 2 === c % 2 ? '#d7cbb0' : '#cabca0';
      stoneCtx.strokeStyle = '#2e241b';
      stoneCtx.lineWidth = 3.5;
      stoneCtx.beginPath();
      stoneCtx.ellipse(cx, cy, rx, ry, (Math.random() - 0.5) * 0.2, 0, Math.PI * 2);
      stoneCtx.fill();
      stoneCtx.stroke();
    }
  }
  const stonePathMap = new THREE.CanvasTexture(stoneCanvas);
  stonePathMap.wrapS = THREE.RepeatWrapping;
  stonePathMap.wrapT = THREE.RepeatWrapping;
  stonePathMap.repeat.set(1.5, 8);
  stonePathMap.colorSpace = THREE.SRGBColorSpace;
  stonePathMap.anisotropy = maxAnisotropy;

  // 3. Hand-inked wooden plank deck (for bridge / ferry dock)
  const [woodCanvas, woodCtx] = makeCanvas(512, 512);
  woodCtx.fillStyle = '#9c7853';
  woodCtx.fillRect(0, 0, 512, 512);
  const plankCount = 8;
  const plankH = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    woodCtx.fillStyle = i % 2 === 0 ? '#a8835b' : '#96724c';
    woodCtx.fillRect(0, y + 2, 512, plankH - 4);
    woodCtx.strokeStyle = '#261b12';
    woodCtx.lineWidth = 4;
    woodCtx.beginPath();
    woodCtx.moveTo(0, y);
    woodCtx.lineTo(512, y);
    woodCtx.stroke();
    // Wood grain lines
    woodCtx.strokeStyle = 'rgba(38, 27, 18, 0.22)';
    woodCtx.lineWidth = 1.5;
    for (let g = 0; g < 6; g++) {
      const gy = y + 8 + g * 8;
      woodCtx.beginPath();
      woodCtx.moveTo(0, gy);
      woodCtx.bezierCurveTo(170, gy + 4, 340, gy - 4, 512, gy);
      woodCtx.stroke();
    }
  }
  const woodDeckMap = new THREE.CanvasTexture(woodCanvas);
  woodDeckMap.wrapS = THREE.RepeatWrapping;
  woodDeckMap.wrapT = THREE.RepeatWrapping;
  woodDeckMap.repeat.set(1, 7);
  woodDeckMap.colorSpace = THREE.SRGBColorSpace;
  woodDeckMap.anisotropy = maxAnisotropy;

  // 4. Inked shinobi fabric texture
  const [clothCanvas, clothCtx] = makeCanvas(256, 256);
  clothCtx.fillStyle = '#252324';
  clothCtx.fillRect(0, 0, 256, 256);
  clothCtx.strokeStyle = 'rgba(255,255,255,0.06)';
  clothCtx.lineWidth = 1;
  for (let i = 0; i < 256; i += 6) {
    clothCtx.beginPath();
    clothCtx.moveTo(i, 0);
    clothCtx.lineTo(i, 256);
    clothCtx.stroke();
    clothCtx.beginPath();
    clothCtx.moveTo(0, i);
    clothCtx.lineTo(256, i);
    clothCtx.stroke();
  }
  const clothInkMap = new THREE.CanvasTexture(clothCanvas);
  clothInkMap.wrapS = THREE.RepeatWrapping;
  clothInkMap.wrapT = THREE.RepeatWrapping;
  clothInkMap.colorSpace = THREE.SRGBColorSpace;
  clothInkMap.anisotropy = maxAnisotropy;

  // 5. Ground earth / grass ink-wash texture
  const [earthCanvas, earthCtx] = makeCanvas(512, 512);
  earthCtx.fillStyle = '#8b9264';
  earthCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    earthCtx.fillStyle =
      i % 4 === 0
        ? 'rgba(54, 64, 38, 0.16)'
        : i % 4 === 1
          ? 'rgba(218, 206, 170, 0.14)'
          : 'rgba(92, 102, 58, 0.14)';
    earthCtx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 3);
  }
  const groundEarthMap = new THREE.CanvasTexture(earthCanvas);
  groundEarthMap.wrapS = THREE.RepeatWrapping;
  groundEarthMap.wrapT = THREE.RepeatWrapping;
  groundEarthMap.repeat.set(16, 16);
  groundEarthMap.colorSpace = THREE.SRGBColorSpace;
  groundEarthMap.anisotropy = maxAnisotropy;

  // 6. Soft radial contact shadow
  const [shadowCanvas, shadowCtx] = makeCanvas(128, 128);
  const grad = shadowCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(24, 18, 14, 0.55)');
  grad.addColorStop(0.65, 'rgba(24, 18, 14, 0.22)');
  grad.addColorStop(1, 'rgba(24, 18, 14, 0)');
  shadowCtx.fillStyle = grad;
  shadowCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);

  return {
    toonGradient,
    stonePathMap,
    woodDeckMap,
    clothInkMap,
    contactShadowMap,
    groundEarthMap,
    dispose: () => {
      toonGradient.dispose();
      stonePathMap.dispose();
      woodDeckMap.dispose();
      clothInkMap.dispose();
      contactShadowMap.dispose();
      groundEarthMap.dispose();
    },
  };
}
