import * as THREE from 'three';
import { addInkOutline, createToonMaterial } from '../materials';
import { StageConfig } from '../types';
import { ProceduralTextureSet } from '../textures';

export interface ObstacleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface BuiltEnvironment {
  group: THREE.Group;
  obstacles: ObstacleCollider[];
  update: (dt: number, time: number, shrineHp: number, shrineMaxHp: number) => void;
}

export function buildStageEnvironment(
  stage: StageConfig,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): BuiltEnvironment {
  const group = new THREE.Group();
  const obstacles: ObstacleCollider[] = [];

  const pal = stage.palette;

  // 1. Extended Terrain Floor (no floating box void)
  const terrainMat = createToonMaterial(textures.toonGradient, {
    color: new THREE.Color(pal.groundHex),
    map: textures.groundEarthMap,
  });
  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  group.add(terrain);

  const isNight = stage.timeOfDay === 'Night';

  // 2. River / Water Plane for Lantern Ferry & Rain Bridge
  let waterMesh: THREE.Mesh | null = null;
  if (stage.hasWater) {
    const waterMat = new THREE.MeshStandardMaterial({
      color: isNight ? 0x111a2c : stage.id === 2 ? 0x2a3b59 : 0x3b484c,
      roughness: isNight ? 0.14 : 0.2,
      metalness: isNight ? 0.52 : 0.35,
    });
    waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(150, 32), waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(0, 0.025, -4);
    waterMesh.receiveShadow = true;
    group.add(waterMesh);
  }

  // 3. Folded Road / Bridge / Dock Defense Lane (z = -24 to z = +14)
  const roadWidth = stage.hasBridge ? 7.6 : 9.4;
  const roadLen = 40;
  const roadMat = createToonMaterial(textures.toonGradient, {
    color: new THREE.Color(pal.pathHex),
    map: stage.hasWater ? textures.woodDeckMap : textures.stonePathMap,
  });
  const road = new THREE.Mesh(new THREE.BoxGeometry(roadWidth, 0.12, roadLen), roadMat);
  road.position.set(0, 0.06, -5);
  road.receiveShadow = true;
  group.add(road);

  // Bridge railings for Stage 2 (dock) & Stage 3 (vermilion rain bridge)
  if (stage.hasWater) {
    const railColor = stage.hasBridge ? 0xb53c2a : 0x6f533a;
    const railMat = createToonMaterial(textures.toonGradient, { color: railColor });
    const postGeo = new THREE.BoxGeometry(0.24, 0.95, 0.24);
    const beamGeo = new THREE.BoxGeometry(0.14, 0.14, roadLen);

    [-1, 1].forEach((side) => {
      const rx = side * (roadWidth * 0.5 - 0.22);
      const topBeam = new THREE.Mesh(beamGeo, railMat);
      topBeam.position.set(rx, 0.88, -5);
      topBeam.castShadow = !isSoftwareGl;
      addInkOutline(topBeam, 1.05);
      group.add(topBeam);

      for (let z = -23; z <= 13; z += 4.5) {
        const post = new THREE.Mesh(postGeo, railMat);
        post.position.set(rx, 0.5, z);
        post.castShadow = !isSoftwareGl;
        addInkOutline(post, 1.06);
        group.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), railMat);
        cap.position.set(rx, 1.04, z);
        group.add(cap);
      }
    });
  }

  // 4. Sacred Vermilion Torii Shrine Gate (The Defense Line at z = +11.5)
  const toriiGroup = new THREE.Group();
  toriiGroup.position.set(0, 0, 11.5);
  group.add(toriiGroup);

  const vermilionMat = createToonMaterial(textures.toonGradient, {
    color: 0xc23c28,
  });
  const darkRoofMat = createToonMaterial(textures.toonGradient, {
    color: 0x2a2420,
  });
  const stoneMat = createToonMaterial(textures.toonGradient, {
    color: 0x9c9486,
  });

  // Stone pillar bases
  [-3.8, 3.8].forEach((px) => {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 0.65, 8), stoneMat);
    plinth.position.set(px, 0.32, 0);
    plinth.castShadow = true;
    addInkOutline(plinth, 1.05);
    toriiGroup.add(plinth);

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.1, 10), vermilionMat);
    pillar.position.set(px, 2.8, 0);
    pillar.castShadow = true;
    addInkOutline(pillar, 1.05);
    toriiGroup.add(pillar);

    obstacles.push({ x: px, z: 11.5, radius: 0.65 });
  });

  // Torii crossbeams (Nuki & Kasagi)
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.34, 0.32), vermilionMat);
  nuki.position.set(0, 4.15, 0);
  addInkOutline(nuki, 1.04);
  toriiGroup.add(nuki);

  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.42, 0.64), darkRoofMat);
  kasagi.position.set(0, 5.35, 0);
  kasagi.castShadow = true;
  addInkOutline(kasagi, 1.04);
  toriiGroup.add(kasagi);

  const gakuzuka = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.9, 0.24), darkRoofMat);
  gakuzuka.position.set(0, 4.72, 0);
  toriiGroup.add(gakuzuka);

  // Sacred Defense Barrier Line glowing subtly across the gate
  const barrierLine = new THREE.Mesh(
    new THREE.PlaneGeometry(roadWidth + 1.5, 0.26),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.accentHex),
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  barrierLine.rotation.x = -Math.PI / 2;
  barrierLine.position.set(0, 0.14, 11.1);
  group.add(barrierLine);

  // Floating Sacred Paper Talismans above the Torii (1 per shrine HP)
  const talismanMeshes: THREE.Mesh[] = [];
  const talismanMat = new THREE.MeshStandardMaterial({
    color: 0xf7eed8,
    emissive: 0xffb84d,
    emissiveIntensity: 0.65,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < stage.shrineMaxHp; i++) {
    const tMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.04), talismanMat);
    const offset = (i - (stage.shrineMaxHp - 1) / 2) * 1.15;
    tMesh.position.set(offset, 3.65, 0.25);
    addInkOutline(tMesh, 1.1);
    toriiGroup.add(tMesh);
    talismanMeshes.push(tMesh);
  }

  // 5. Stone Lanterns (Toro) along the road with light pools
  const lanternPositions: Array<[number, number]> = [
    [-5.3, 6.5],
    [5.3, 6.5],
    [-5.3, -4.5],
    [5.3, -4.5],
    [-5.3, -15.5],
    [5.3, -15.5],
  ];
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xffa630,
    emissiveIntensity: isNight ? 2.3 : 1.4,
    roughness: 0.4,
  });
  const poolMat = new THREE.MeshBasicMaterial({
    color: isNight ? 0xffbe55 : 0xffcf70,
    transparent: true,
    opacity: isNight ? 0.34 : 0.18,
    depthWrite: false,
  });

  lanternPositions.forEach(([lx, lz], idx) => {
    const lGroup = new THREE.Group();
    lGroup.position.set(lx, 0, lz);
    group.add(lGroup);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.4, 6), stoneMat);
    base.position.y = 0.2;
    addInkOutline(base, 1.06);
    lGroup.add(base);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.05, 6), stoneMat);
    post.position.y = 0.92;
    post.castShadow = !isSoftwareGl;
    addInkOutline(post, 1.06);
    lGroup.add(post);

    const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.46), lanternGlowMat);
    firebox.position.y = 1.68;
    addInkOutline(firebox, 1.06);
    lGroup.add(firebox);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.36, 4), stoneMat);
    roof.position.y = 2.1;
    roof.rotation.y = Math.PI / 4;
    addInkOutline(roof, 1.06);
    lGroup.add(roof);

    // Ground light pool
    const pool = new THREE.Mesh(new THREE.CircleGeometry(isNight ? 2.8 : 2.3, 20), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(lx, 0.04, lz);
    group.add(pool);

    // Add real warm point lights to nearest 2 lanterns (or 4 at night) to keep shader cost low
    if (idx < (isNight ? 4 : 2)) {
      const pLight = new THREE.PointLight(0xffb552, isNight ? 4.8 : 2.8, isNight ? 15 : 12, 1.5);
      pLight.position.set(lx, 1.85, lz);
      group.add(pLight);
    }

    obstacles.push({ x: lx, z: lz, radius: 0.62 });
  });

  // 6. Instanced Bamboo Groves & Perimeter Rocks (Natural outdoor framing)
  const bambooCount = stage.id === 1 ? 150 : 75;
  const bambooGeo = new THREE.CylinderGeometry(0.13, 0.17, 9.5, 6);
  const bambooMat = createToonMaterial(textures.toonGradient, { color: 0x7e8a52 });
  const bambooInst = new THREE.InstancedMesh(bambooGeo, bambooMat, bambooCount);
  bambooInst.castShadow = !isSoftwareGl;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < bambooCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bx = side * (7.2 + Math.random() * 18);
    const bz = -28 + Math.random() * 44;
    const hScale = 0.75 + Math.random() * 0.65;
    const rScale = 0.85 + Math.random() * 0.4;
    dummy.position.set(bx, (9.5 * hScale) / 2 - 0.2, bz);
    dummy.rotation.set((Math.random() - 0.5) * 0.08, Math.random() * Math.PI, (Math.random() - 0.5) * 0.1);
    dummy.scale.set(rScale, hScale, rScale);
    dummy.updateMatrix();
    bambooInst.setMatrixAt(i, dummy.matrix);

    color.setHex(0x7c874f).offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.12);
    bambooInst.setColorAt(i, color);
  }
  bambooInst.instanceMatrix.needsUpdate = true;
  if (bambooInst.instanceColor) bambooInst.instanceColor.needsUpdate = true;
  bambooInst.computeBoundingSphere();
  group.add(bambooInst);

  // Decorative Perimeter Boulders & Japanese Maple Trees
  const mapleCoords: Array<[number, number]> = [
    [-8.8, 9.2],
    [8.8, 8.8],
    [-9.5, -10.5],
    [9.8, -12.0],
  ];
  const trunkMat = createToonMaterial(textures.toonGradient, { color: 0x4b3b2e });
  const foliageMat = createToonMaterial(textures.toonGradient, {
    color: stage.id === 4 ? 0xc84b2e : stage.id === 2 ? 0xb54b35 : 0xc96c38,
  });

  mapleCoords.forEach(([tx, tz]) => {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    group.add(tree);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 3.4, 7), trunkMat);
    trunk.position.y = 1.65;
    trunk.rotation.z = tx < 0 ? -0.18 : 0.18;
    addInkOutline(trunk, 1.06);
    tree.add(trunk);

    [
      [0, 3.6, 0, 1.75],
      [tx < 0 ? 1.1 : -1.1, 3.3, 0.4, 1.35],
      [tx < 0 ? -0.7 : 0.7, 3.1, -0.5, 1.25],
    ].forEach(([cx, cy, cz, rad]) => {
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), foliageMat);
      canopy.position.set(cx, cy, cz);
      canopy.scale.set(1.2, 0.7, 1.1);
      canopy.castShadow = !isSoftwareGl;
      addInkOutline(canopy, 1.05);
      tree.add(canopy);
    });
  });

  // 7. Curved Painted Concept-Art Horizon Backdrop behind the spawning horizon (z = -38)
  const backdropGeo = new THREE.CylinderGeometry(42, 42, 22, 32, 1, true, Math.PI * 0.7, Math.PI * 0.6);
  const backdropMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(pal.skyHex),
    side: THREE.BackSide,
    fog: false,
  });
  const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
  backdropMesh.position.set(0, 8.5, -2);
  group.add(backdropMesh);

  const texLoader = new THREE.TextureLoader();
  texLoader.load(
    stage.backdropImage,
    (loadedTex) => {
      loadedTex.colorSpace = THREE.SRGBColorSpace;
      backdropMat.map = loadedTex;
      backdropMat.color.setHex(isNight ? 0x5c6a94 : 0xffffff);
      backdropMat.needsUpdate = true;
    },
    undefined,
    () => {
      // Graceful fallback keeps tinted sky backdrop
    },
  );

  // Night Sky Moon & Starfield for Lantern Ferry
  let starPoints: THREE.Points | null = null;
  if (isNight) {
    const moon = new THREE.Mesh(
      new THREE.CircleGeometry(2.4, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf7eed8,
        fog: false,
      }),
    );
    moon.position.set(8.5, 16.5, -35);
    group.add(moon);

    const moonHalo = new THREE.Mesh(
      new THREE.CircleGeometry(4.6, 24),
      new THREE.MeshBasicMaterial({
        color: 0x9eb8e8,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        fog: false,
      }),
    );
    moonHalo.position.set(8.5, 16.5, -35.2);
    group.add(moonHalo);

    const starCount = 120;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 68;
      starPositions[i * 3 + 1] = 10.5 + Math.random() * 18;
      starPositions[i * 3 + 2] = -38 + Math.random() * 24;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xf4efe4,
      size: 0.22,
      transparent: true,
      opacity: 0.82,
      fog: false,
    });
    starPoints = new THREE.Points(starGeo, starMat);
    group.add(starPoints);
  }

  // Diagonal Golden Sun Rays for Bamboo Mile (no leaves)
  const sunRays: Array<{ mesh: THREE.Mesh; baseOpacity: number; phase: number }> = [];
  if (stage.hasSunRays) {
    const rayCanvas = document.createElement('canvas');
    rayCanvas.width = 64;
    rayCanvas.height = 256;
    const rCtx = rayCanvas.getContext('2d')!;
    const vGrad = rCtx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0.0, 'rgba(255, 244, 204, 0)');
    vGrad.addColorStop(0.18, 'rgba(255, 241, 194, 0.85)');
    vGrad.addColorStop(0.72, 'rgba(255, 232, 174, 0.55)');
    vGrad.addColorStop(1.0, 'rgba(255, 226, 160, 0)');
    rCtx.fillStyle = vGrad;
    rCtx.fillRect(0, 0, 64, 256);

    // Soft horizontal feather mask across beam width
    rCtx.globalCompositeOperation = 'destination-in';
    const hGrad = rCtx.createLinearGradient(0, 0, 64, 0);
    hGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
    hGrad.addColorStop(0.35, 'rgba(0,0,0,1)');
    hGrad.addColorStop(0.65, 'rgba(0,0,0,1)');
    hGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
    rCtx.fillStyle = hGrad;
    rCtx.fillRect(0, 0, 64, 256);

    const rayTex = new THREE.CanvasTexture(rayCanvas);
    rayTex.colorSpace = THREE.SRGBColorSpace;

    const rayConfigs = [
      { x: -5.8, y: 7.4, z: 3.2, w: 3.1, h: 20, ry: 0.25, op: 0.22 },
      { x: -3.2, y: 7.8, z: -1.5, w: 3.6, h: 22, ry: -0.2, op: 0.24 },
      { x: -4.6, y: 7.6, z: -6.8, w: 2.8, h: 21, ry: 0.35, op: 0.20 },
      { x: -1.6, y: 8.2, z: -11.5, w: 3.8, h: 23, ry: -0.15, op: 0.22 },
      { x: -5.2, y: 7.5, z: -16.5, w: 3.0, h: 21, ry: 0.28, op: 0.18 },
      { x: 0.8, y: 8.0, z: -4.0, w: 2.7, h: 20, ry: 0.42, op: 0.16 },
      { x: -2.2, y: 7.8, z: 6.2, w: 2.6, h: 19, ry: -0.32, op: 0.18 },
    ];

    rayConfigs.forEach((cfg, idx) => {
      const mat = new THREE.MeshBasicMaterial({
        map: rayTex,
        color: 0xfff3cb,
        transparent: true,
        opacity: cfg.op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });
      const rayGroup = new THREE.Group();
      rayGroup.position.set(cfg.x, cfg.y, cfg.z);
      rayGroup.rotation.set(0.12, cfg.ry, -0.56);

      const planeA = new THREE.Mesh(new THREE.PlaneGeometry(cfg.w, cfg.h), mat);
      const planeB = new THREE.Mesh(new THREE.PlaneGeometry(cfg.w, cfg.h), mat);
      planeB.rotation.y = Math.PI * 0.5;
      rayGroup.add(planeA, planeB);
      group.add(rayGroup);

      sunRays.push({ mesh: planeA, baseOpacity: cfg.op, phase: idx * 0.9 });
    });
  }

  // 8. Ambient Rain + Splash Ripples (Storm) OR Falling Autumn Leaves (Stage 4 only — none on Bamboo Mile)
  const ambientCount = stage.hasRain
    ? isSoftwareGl
      ? 140
      : 240
    : stage.hasLeaves
      ? 96
      : 0;

  let ambientInst: THREE.InstancedMesh | null = null;
  const ambientSeeds: Array<{
    x: number;
    y: number;
    z: number;
    speed: number;
    swayAmp: number;
    phase: number;
    scale: number;
  }> = [];

  if (ambientCount > 0) {
    const ambientGeo = stage.hasRain
      ? new THREE.BoxGeometry(0.025, 1.15, 0.025)
      : new THREE.PlaneGeometry(0.28, 0.2);
    const ambientMat = new THREE.MeshBasicMaterial({
      color: stage.hasRain ? 0xd9e6ec : 0xffffff,
      transparent: true,
      opacity: stage.hasRain ? 0.62 : 0.9,
      side: THREE.DoubleSide,
    });
    ambientInst = new THREE.InstancedMesh(ambientGeo, ambientMat, ambientCount);
    ambientInst.frustumCulled = false;

    const leafPalette = [0xc9402b, 0xd85c30, 0xe59c3c, 0xa83224, 0xd44b2c];

    for (let idx = 0; idx < ambientCount; idx++) {
      if (!stage.hasRain) {
        color.setHex(leafPalette[idx % leafPalette.length]);
        ambientInst.setColorAt(idx, color);
      } else {
        color.setHex(0xd9e6ec);
        ambientInst.setColorAt(idx, color);
      }
      ambientSeeds.push({
        x: (Math.random() - 0.5) * 26,
        y: 0.5 + Math.random() * 12.5,
        z: -22 + Math.random() * 34,
        speed: stage.hasRain ? 18 + Math.random() * 7 : 1.05 + Math.random() * 1.15,
        swayAmp: stage.hasLeaves ? 1.35 + Math.random() * 0.9 : 0.85,
        phase: Math.random() * Math.PI * 2,
        scale: stage.hasRain ? 0.85 + Math.random() * 0.45 : 0.75 + Math.random() * 0.65,
      });
    }
    if (ambientInst.instanceColor) ambientInst.instanceColor.needsUpdate = true;
    group.add(ambientInst);
  }

  // Rain ground splash ripples when storming
  const splashCount = stage.hasRain ? (isSoftwareGl ? 24 : 44) : 0;
  let splashInst: THREE.InstancedMesh | null = null;
  const splashSeeds: Array<{ x: number; z: number; phase: number; speed: number }> = [];
  if (splashCount > 0) {
    const splashGeo = new THREE.RingGeometry(0.06, 0.14, 10);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xdce8ee,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    splashInst = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
    splashInst.frustumCulled = false;
    for (let i = 0; i < splashCount; i++) {
      splashSeeds.push({
        x: (Math.random() - 0.5) * 18,
        z: -20 + Math.random() * 30,
        phase: Math.random(),
        speed: 1.4 + Math.random() * 1.1,
      });
    }
    group.add(splashInst);
  }

  const update = (_dt: number, time: number, shrineHp: number, shrineMaxHp: number) => {
    // Update floating shrine talismans
    talismanMeshes.forEach((m, idx) => {
      const alive = idx < shrineHp;
      m.visible = alive;
      if (alive) {
        m.position.y = 3.65 + Math.sin(time * 2.4 + idx * 0.8) * 0.09;
        m.rotation.y = Math.sin(time * 1.4 + idx) * 0.2;
      }
    });

    // Pulse barrier line gently
    (barrierLine.material as THREE.MeshBasicMaterial).opacity =
      0.32 + (shrineHp / Math.max(1, shrineMaxHp)) * 0.3 + Math.sin(time * 3) * 0.06;

    // Gentle shimmer on Bamboo Mile sun rays
    for (const ray of sunRays) {
      const mat = ray.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = ray.baseOpacity * (0.85 + Math.sin(time * 0.9 + ray.phase) * 0.15);
    }

    if (starPoints) {
      (starPoints.material as THREE.PointsMaterial).opacity = 0.72 + Math.sin(time * 1.2) * 0.14;
    }

    // Animate drifting leaves or rain
    if (ambientInst) {
      for (let i = 0; i < ambientCount; i++) {
        const s = ambientSeeds[i];
        if (stage.hasRain) {
          const y = (((s.y - time * s.speed) % 13) + 13) % 13;
          dummy.position.set(s.x - (13 - y) * 0.09, y, s.z);
          dummy.rotation.set(0, 0, 0.14);
          dummy.scale.set(1, s.scale, 1);
        } else {
          const y = (((s.y - time * s.speed) % 11) + 11) % 11 + 0.08;
          dummy.position.set(
            s.x + Math.sin(time * 1.25 + s.phase) * s.swayAmp,
            y,
            s.z + Math.cos(time * 0.9 + s.phase) * 0.75,
          );
          dummy.rotation.set(
            time * 1.6 + s.phase,
            time * 2.1 + s.phase * 0.5,
            time * 1.1,
          );
          dummy.scale.setScalar(s.scale);
        }
        dummy.updateMatrix();
        ambientInst.setMatrixAt(i, dummy.matrix);
      }
      ambientInst.instanceMatrix.needsUpdate = true;
    }

    if (splashInst) {
      for (let i = 0; i < splashCount; i++) {
        const sp = splashSeeds[i];
        const cycle = (time * sp.speed + sp.phase) % 1;
        const sc = 0.5 + cycle * 2.1;
        dummy.position.set(sp.x, 0.14, sp.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(sc * (1 - cycle * 0.3), sc * (1 - cycle * 0.3), 1);
        dummy.updateMatrix();
        splashInst.setMatrixAt(i, dummy.matrix);
      }
      splashInst.instanceMatrix.needsUpdate = true;
    }
  };

  return { group, obstacles, update };
}
