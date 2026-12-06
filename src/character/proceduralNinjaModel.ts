import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

export interface ProceduralNinjaBundle {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

function quatArr(eulerX: number, eulerY: number, eulerZ: number): number[] {
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(eulerX, eulerY, eulerZ, 'XYZ'),
  );
  return [q.x, q.y, q.z, q.w];
}

function makeQuatTrack(
  nodeName: string,
  times: number[],
  eulers: Array<[number, number, number]>,
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of eulers) {
    values.push(...quatArr(x, y, z));
  }
  return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
}

function makePosTrack(
  nodeName: string,
  times: number[],
  positions: Array<[number, number, number]>,
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, values);
}

function makeScaleTrack(
  nodeName: string,
  times: number[],
  scales: Array<[number, number, number]>,
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of scales) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${nodeName}.scale`, times, values);
}

/**
 * Builds a 1.36 m tall chibi shinobi facing +Z closely matching the reference
 * threejs_check_33d07fc9.png proportions, crossed chest straps, angled eyes,
 * hip-slung Katana scabbard, and real THREE.AnimationClip tracks.
 */
export function createProceduralNinjaBundle(): ProceduralNinjaBundle {
  const root = new THREE.Group();
  root.name = 'NinjaRoot';

  let clothTex: THREE.Texture;
  if (typeof document !== 'undefined') {
    const clothCanvas = document.createElement('canvas');
    clothCanvas.width = 128;
    clothCanvas.height = 128;
    const ctx = clothCanvas.getContext('2d')!;
    ctx.fillStyle = '#312e2d';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(12,10,9,0.06)';
      ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
    }
    clothTex = new THREE.CanvasTexture(clothCanvas);
  } else {
    const data = new Uint8Array(128 * 128 * 4);
    for (let i = 0; i < 128 * 128; i++) {
      const jitter = ((i * 37) % 11) - 5;
      data[i * 4] = 49 + jitter;
      data[i * 4 + 1] = 46 + jitter;
      data[i * 4 + 2] = 45 + jitter;
      data[i * 4 + 3] = 255;
    }
    clothTex = new THREE.DataTexture(data, 128, 128, THREE.RGBAFormat);
    clothTex.needsUpdate = true;
  }
  clothTex.colorSpace = THREE.SRGBColorSpace;
  clothTex.wrapS = THREE.RepeatWrapping;
  clothTex.wrapT = THREE.RepeatWrapping;

  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x353230,
    map: clothTex,
    roughness: 0.88,
    metalness: 0.04,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x22201f,
    roughness: 0.9,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf4dec6,
    roughness: 0.72,
    metalness: 0.0,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xdce2e6,
    roughness: 0.22,
    metalness: 0.85,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0xefe8da,
    roughness: 0.7,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd1a34b,
    roughness: 0.28,
    metalness: 0.8,
  });

  // Pelvis at y = 0.48 m (total height ~1.36 m)
  const pelvis = new THREE.Group();
  pelvis.name = 'Pelvis';
  pelvis.position.set(0, 0.48, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.215, 0.16, 12), clothMat);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  pelvis.add(pelvisMesh);

  const obi = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.065, 12), darkTrimMat);
  obi.position.y = 0.055;
  obi.castShadow = true;
  pelvis.add(obi);

  // Two hanging belt ties in front (+Z)
  const tieL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.2, 0.02), darkTrimMat);
  tieL.position.set(-0.045, -0.06, 0.19);
  tieL.rotation.z = 0.16;
  const tieR = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.2, 0.02), darkTrimMat);
  tieR.position.set(0.045, -0.06, 0.19);
  tieR.rotation.z = -0.16;
  pelvis.add(tieL, tieR);

  // Chest
  const chest = new THREE.Group();
  chest.name = 'Chest';
  chest.position.set(0, 0.09, 0);
  pelvis.add(chest);

  const chestMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.175, 0.31, 12), clothMat);
  chestMesh.position.y = 0.15;
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  chest.add(chestMesh);

  // Crossed kimono lapel straps on front chest matching reference
  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.03), darkTrimMat);
  strapL.position.set(0, 0.16, 0.175);
  strapL.rotation.z = 0.42;
  const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.03), darkTrimMat);
  strapR.position.set(0, 0.16, 0.18);
  strapR.rotation.z = -0.42;
  chest.add(strapL, strapR);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.055, 8, 16), darkTrimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.3;
  collar.castShadow = true;
  chest.add(collar);

  // Two-tailed scarf on back (-Z)
  const scarfA = new THREE.Group();
  scarfA.name = 'ScarfA';
  scarfA.position.set(-0.05, 0.29, -0.18);
  scarfA.rotation.set(0.22, 0.42, 0);
  chest.add(scarfA);
  const scarfAMesh = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.44, 4), clothMat);
  scarfAMesh.rotation.x = -Math.PI / 2;
  scarfAMesh.scale.set(1.3, 1, 0.24);
  scarfAMesh.position.z = -0.21;
  scarfAMesh.castShadow = true;
  scarfA.add(scarfAMesh);

  const scarfB = new THREE.Group();
  scarfB.name = 'ScarfB';
  scarfB.position.set(0.05, 0.25, -0.18);
  scarfB.rotation.set(0.42, -0.35, 0);
  chest.add(scarfB);
  const scarfBMesh = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.39, 4), clothMat);
  scarfBMesh.rotation.x = -Math.PI / 2;
  scarfBMesh.scale.set(1.3, 1, 0.24);
  scarfBMesh.position.z = -0.19;
  scarfBMesh.castShadow = true;
  scarfB.add(scarfBMesh);

  // Hip-mounted Katana scabbard ("Katana") matching reference diagonal angle
  const katanaBack = new THREE.Group();
  katanaBack.name = 'Katana';
  katanaBack.position.set(-0.14, 0.03, -0.15);
  katanaBack.rotation.set(0.85, 0.15, -0.35);
  pelvis.add(katanaBack);

  const scabbard = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.017, 0.62, 8), darkTrimMat);
  scabbard.castShadow = true;
  katanaBack.add(scabbard);

  const backHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.16, 6), gripMat);
  backHilt.position.y = 0.39;
  katanaBack.add(backHilt);

  // Head (top of head reaches ~1.36 m)
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.34, 0);
  chest.add(head);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.275, 18, 16), clothMat);
  headSphere.position.y = 0.24;
  headSphere.scale.set(1.03, 0.98, 1.01);
  headSphere.castShadow = true;
  headSphere.receiveShadow = true;
  head.add(headSphere);

  // Subtle hood peak + side ear folds matching reference
  const hoodTip = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.22, 8), clothMat);
  hoodTip.position.set(0, 0.41, -0.14);
  hoodTip.rotation.x = -0.82;
  hoodTip.castShadow = true;
  head.add(hoodTip);

  const foldL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), clothMat);
  foldL.position.set(-0.26, 0.27, 0.02);
  foldL.scale.set(0.6, 1.1, 0.8);
  const foldR = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), clothMat);
  foldR.position.set(0.26, 0.27, 0.02);
  foldR.scale.set(0.6, 1.1, 0.8);
  head.add(foldL, foldR);

  // Eye band facing +Z with calm neutral brows
  const eyeBand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.105, 0.12), skinMat);
  eyeBand.position.set(0, 0.245, 0.21);
  head.add(eyeBand);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x181311 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), eyeMat);
  eyeL.position.set(-0.072, 0.242, 0.272);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), eyeMat);
  eyeR.position.set(0.072, 0.242, 0.272);
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.011, 0.018), darkTrimMat);
  browL.position.set(-0.072, 0.273, 0.272);
  const browR = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.011, 0.018), darkTrimMat);
  browR.position.set(0.072, 0.273, 0.272);
  head.add(eyeL, eyeR, browL, browR);

  // Arms + HandL / HandR + Sword
  const armL = new THREE.Group();
  armL.name = 'ArmL';
  armL.position.set(-0.24, 0.26, 0);
  chest.add(armL);
  const armLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.056, 0.3, 10), clothMat);
  armLMesh.position.y = -0.14;
  armLMesh.castShadow = true;
  armL.add(armLMesh);

  const handL = new THREE.Group();
  handL.name = 'HandL';
  handL.position.set(0, -0.31, 0);
  armL.add(handL);
  const handLMesh = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), darkTrimMat);
  handLMesh.castShadow = true;
  handL.add(handLMesh);

  const armR = new THREE.Group();
  armR.name = 'ArmR';
  armR.position.set(0.24, 0.26, 0);
  chest.add(armR);
  const armRMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.056, 0.3, 10), clothMat);
  armRMesh.position.y = -0.14;
  armRMesh.castShadow = true;
  armR.add(armRMesh);

  const handR = new THREE.Group();
  handR.name = 'HandR';
  handR.position.set(0, -0.31, 0);
  armR.add(handR);
  const handRMesh = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), darkTrimMat);
  handRMesh.castShadow = true;
  handR.add(handRMesh);

  // Drawn Sword attached to HandR (white diamond grip + gold guard + long blade)
  const sword = new THREE.Group();
  sword.name = 'Sword';
  sword.position.set(0, -0.02, 0.04);
  sword.rotation.set(Math.PI * 0.42, 0, 0);
  sword.scale.setScalar(0.001);
  handR.add(sword);

  const swordGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.19, 6), gripMat);
  swordGrip.position.y = -0.02;
  const swordGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.014, 10), goldMat);
  swordGuard.position.y = 0.085;
  const swordBlade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.68, 0.036), steelMat);
  swordBlade.position.y = 0.43;
  swordBlade.castShadow = true;
  sword.add(swordGrip, swordGuard, swordBlade);

  // Legs with articulated knee pivots (ShinL / ShinR) and wrapped shin guards
  const thighL = new THREE.Group();
  thighL.name = 'ThighL';
  thighL.position.set(-0.11, -0.05, 0);
  pelvis.add(thighL);
  const puffL = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.2, 10), clothMat);
  puffL.position.y = -0.1;
  puffL.castShadow = true;
  thighL.add(puffL);

  const shinL = new THREE.Group();
  shinL.name = 'ShinL';
  shinL.position.set(0, -0.21, 0);
  thighL.add(shinL);
  const shinWrapL = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.18, 10), darkTrimMat);
  shinWrapL.position.y = -0.06;
  shinWrapL.castShadow = true;
  const footL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.19), darkTrimMat);
  footL.position.set(0, -0.18, 0.035);
  footL.castShadow = true;
  shinL.add(shinWrapL, footL);

  const thighR = new THREE.Group();
  thighR.name = 'ThighR';
  thighR.position.set(0.11, -0.05, 0);
  pelvis.add(thighR);
  const puffR = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.2, 10), clothMat);
  puffR.position.y = -0.1;
  puffR.castShadow = true;
  thighR.add(puffR);

  const shinR = new THREE.Group();
  shinR.name = 'ShinR';
  shinR.position.set(0, -0.21, 0);
  thighR.add(shinR);
  const shinWrapR = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.18, 10), darkTrimMat);
  shinWrapR.position.y = -0.06;
  shinWrapR.castShadow = true;
  const footR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.19), darkTrimMat);
  footR.position.set(0, -0.18, 0.035);
  footR.castShadow = true;
  shinR.add(shinWrapR, footR);

  // AnimationClips
  // Nioh 3 shinobi neutral guard: lowered center of gravity, soft bent knees, vigilant forward gaze
  const idleClip = new THREE.AnimationClip('Idle', 2.0, [
    makePosTrack('Pelvis', [0, 1, 2], [[0, 0.455, 0], [0, 0.445, 0], [0, 0.455, 0]]),
    makeQuatTrack('Pelvis', [0, 2], [[0.04, -0.14, 0], [0.04, -0.14, 0]]),
    makeQuatTrack('Chest', [0, 1, 2], [
      [0.12, -0.12, 0], [0.16, -0.12, 0], [0.12, -0.12, 0],
    ]),
    makeQuatTrack('Head', [0, 1, 2], [
      [-0.10, 0.24, 0], [-0.12, 0.24, 0], [-0.10, 0.24, 0],
    ]),
    makeQuatTrack('ArmL', [0, 1, 2], [
      [-0.22, 0.16, -0.24], [-0.26, 0.16, -0.26], [-0.22, 0.16, -0.24],
    ]),
    makeQuatTrack('ArmR', [0, 1, 2], [
      [0.24, -0.12, 0.24], [0.28, -0.12, 0.26], [0.24, -0.12, 0.24],
    ]),
    makeQuatTrack('ThighL', [0, 2], [[-0.20, -0.06, -0.12], [-0.20, -0.06, -0.12]]),
    makeQuatTrack('ShinL', [0, 2], [[0.34, 0, 0], [0.34, 0, 0]]),
    makeQuatTrack('ThighR', [0, 2], [[0.14, 0.06, 0.12], [0.14, 0.06, 0.12]]),
    makeQuatTrack('ShinR', [0, 2], [[0.24, 0, 0], [0.24, 0, 0]]),
    makeScaleTrack('Sword', [0, 2], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  // Nioh 3 prowling shinobi move: light-footed athletic stride, knee articulation, forward torso lean, katana hand trailing ready
  const walkClip = new THREE.AnimationClip('Walk', 0.62, [
    makePosTrack('Pelvis', [0, 0.155, 0.31, 0.465, 0.62], [
      [0, 0.456, 0.01], [0, 0.478, 0.015], [0, 0.456, 0.01], [0, 0.478, 0.015], [0, 0.456, 0.01],
    ]),
    makeQuatTrack('Pelvis', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.08, 0.10, 0], [0.09, 0.03, 0], [0.08, -0.10, 0], [0.09, -0.03, 0], [0.08, 0.10, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.24, -0.12, 0.02], [0.26, -0.04, 0.01], [0.24, 0.12, -0.02], [0.26, 0.04, -0.01], [0.24, -0.12, 0.02],
    ]),
    makeQuatTrack('Head', [0, 0.31, 0.62], [
      [-0.20, 0.08, 0], [-0.20, -0.08, 0], [-0.20, 0.08, 0],
    ]),
    makeQuatTrack('ThighL', [0, 0.155, 0.31, 0.465, 0.62], [
      [-0.66, -0.04, -0.12], [-0.14, -0.04, -0.12], [0.46, -0.04, -0.12], [0.16, -0.04, -0.12], [-0.66, -0.04, -0.12],
    ]),
    makeQuatTrack('ShinL', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.82, 0, 0], [0.22, 0, 0], [0.34, 0, 0], [1.02, 0, 0], [0.82, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.46, 0.04, 0.12], [0.16, 0.04, 0.12], [-0.66, 0.04, 0.12], [-0.14, 0.04, 0.12], [0.46, 0.04, 0.12],
    ]),
    makeQuatTrack('ShinR', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.34, 0, 0], [1.02, 0, 0], [0.82, 0, 0], [0.22, 0, 0], [0.34, 0, 0],
    ]),
    makeQuatTrack('ArmL', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.34, 0.14, -0.24], [0.06, 0.14, -0.22], [-0.36, 0.18, -0.24], [0.08, 0.14, -0.22], [0.34, 0.14, -0.24],
    ]),
    makeQuatTrack('ArmR', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.36, -0.14, 0.24], [0.54, -0.14, 0.26], [0.68, -0.12, 0.26], [0.50, -0.14, 0.24], [0.36, -0.14, 0.24],
    ]),
    makeScaleTrack('Sword', [0, 0.62], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  // Nioh 3 agile shinobi sprint: aggressive forward torso lean, high-knee shin-tuck stride, swept-back katana arm
  const runClip = new THREE.AnimationClip('Run', 0.38, [
    makePosTrack('Pelvis', [0, 0.095, 0.19, 0.285, 0.38], [
      [0, 0.432, 0.02], [0, 0.470, 0.03], [0, 0.432, 0.02], [0, 0.470, 0.03], [0, 0.432, 0.02],
    ]),
    makeQuatTrack('Pelvis', [0, 0.095, 0.19, 0.285, 0.38], [
      [0.16, 0.14, 0], [0.18, 0.04, 0], [0.16, -0.14, 0], [0.18, -0.04, 0], [0.16, 0.14, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.095, 0.19, 0.285, 0.38], [
      [0.56, -0.18, 0.04], [0.59, -0.06, 0.02], [0.56, 0.18, -0.04], [0.59, 0.06, -0.02], [0.56, -0.18, 0.04],
    ]),
    makeQuatTrack('Head', [0, 0.19, 0.38], [
      [-0.45, 0.10, 0], [-0.45, -0.10, 0], [-0.45, 0.10, 0],
    ]),
    makeQuatTrack('ThighL', [0, 0.095, 0.19, 0.285, 0.38], [
      [-1.12, -0.05, -0.14], [-0.24, -0.04, -0.14], [0.86, -0.04, -0.14], [0.28, -0.05, -0.14], [-1.12, -0.05, -0.14],
    ]),
    makeQuatTrack('ShinL', [0, 0.095, 0.19, 0.285, 0.38], [
      [1.28, 0, 0], [0.22, 0, 0], [0.46, 0, 0], [1.58, 0, 0], [1.28, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.095, 0.19, 0.285, 0.38], [
      [0.86, 0.04, 0.14], [0.28, 0.05, 0.14], [-1.12, 0.05, 0.14], [-0.24, 0.04, 0.14], [0.86, 0.04, 0.14],
    ]),
    makeQuatTrack('ShinR', [0, 0.095, 0.19, 0.285, 0.38], [
      [0.46, 0, 0], [1.58, 0, 0], [1.28, 0, 0], [0.22, 0, 0], [0.46, 0, 0],
    ]),
    makeQuatTrack('ArmL', [0, 0.095, 0.19, 0.285, 0.38], [
      [0.82, 0.14, -0.26], [0.20, 0.12, -0.24], [-0.64, 0.18, -0.24], [0.28, 0.14, -0.24], [0.82, 0.14, -0.26],
    ]),
    makeQuatTrack('ArmR', [0, 0.095, 0.19, 0.285, 0.38], [
      [0.72, -0.16, 0.28], [0.96, -0.18, 0.32], [1.10, -0.14, 0.32], [0.86, -0.16, 0.30], [0.72, -0.16, 0.28],
    ]),
    makeScaleTrack('Sword', [0, 0.38], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  // Oni-style deep martial-arts duck: low pelvis, wide splayed knees bent sharply, tucked guard
  const crouchIdleClip = new THREE.AnimationClip('CrouchIdle', 1.6, [
    makePosTrack('Pelvis', [0, 0.8, 1.6], [[0, 0.315, 0], [0, 0.302, 0], [0, 0.315, 0]]),
    makeQuatTrack('Pelvis', [0, 1.6], [[0.08, -0.18, 0], [0.08, -0.18, 0]]),
    makeQuatTrack('Chest', [0, 0.8, 1.6], [
      [0.54, -0.22, 0],
      [0.58, -0.22, 0],
      [0.54, -0.22, 0],
    ]),
    makeQuatTrack('Head', [0, 0.8, 1.6], [
      [-0.48, 0.28, 0],
      [-0.51, 0.28, 0],
      [-0.48, 0.28, 0],
    ]),
    makeQuatTrack('ThighL', [0, 1.6], [[-1.25, -0.18, -0.26], [-1.25, -0.18, -0.26]]),
    makeQuatTrack('ShinL', [0, 1.6], [[1.75, 0, 0], [1.75, 0, 0]]),
    makeQuatTrack('ThighR', [0, 1.6], [[-0.95, 0.24, 0.26], [-0.95, 0.24, 0.26]]),
    makeQuatTrack('ShinR', [0, 1.6], [[1.92, 0, 0], [1.92, 0, 0]]),
    makeQuatTrack('ArmL', [0, 0.8, 1.6], [
      [-0.92, 0.44, -0.28],
      [-0.96, 0.44, -0.31],
      [-0.92, 0.44, -0.28],
    ]),
    makeQuatTrack('ArmR', [0, 0.8, 1.6], [
      [0.52, -0.24, 0.34],
      [0.56, -0.24, 0.36],
      [0.52, -0.24, 0.34],
    ]),
    makeScaleTrack('Sword', [0, 1.6], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  // Oni-style low prowling crouch-walk: stays deep with bent knees and compact forward guard
  const crouchWalkClip = new THREE.AnimationClip('CrouchWalk', 0.68, [
    makePosTrack('Pelvis', [0, 0.17, 0.34, 0.51, 0.68], [
      [0, 0.312, 0], [0, 0.33, 0], [0, 0.312, 0], [0, 0.33, 0], [0, 0.312, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.34, 0.68], [[0.08, -0.1, 0], [0.08, 0.1, 0], [0.08, -0.1, 0]]),
    makeQuatTrack('Chest', [0, 0.34, 0.68], [[0.56, 0.14, 0], [0.56, -0.14, 0], [0.56, 0.14, 0]]),
    makeQuatTrack('Head', [0, 0.34, 0.68], [[-0.5, -0.1, 0], [-0.5, 0.1, 0], [-0.5, -0.1, 0]]),
    makeQuatTrack('ThighL', [0, 0.17, 0.34, 0.51, 0.68], [
      [-1.12, -0.12, -0.22],
      [-1.36, -0.14, -0.22],
      [-1.12, -0.12, -0.22],
      [-0.78, -0.1, -0.22],
      [-1.12, -0.12, -0.22],
    ]),
    makeQuatTrack('ShinL', [0, 0.17, 0.34, 0.51, 0.68], [
      [1.76, 0, 0],
      [1.62, 0, 0],
      [1.76, 0, 0],
      [1.92, 0, 0],
      [1.76, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.17, 0.34, 0.51, 0.68], [
      [-1.12, 0.12, 0.22],
      [-0.78, 0.1, 0.22],
      [-1.12, 0.12, 0.22],
      [-1.36, 0.14, 0.22],
      [-1.12, 0.12, 0.22],
    ]),
    makeQuatTrack('ShinR', [0, 0.17, 0.34, 0.51, 0.68], [
      [1.76, 0, 0],
      [1.92, 0, 0],
      [1.76, 0, 0],
      [1.62, 0, 0],
      [1.76, 0, 0],
    ]),
    makeQuatTrack('ArmL', [0, 0.34, 0.68], [
      [-0.86, 0.38, -0.28],
      [-0.58, 0.26, -0.32],
      [-0.86, 0.38, -0.28],
    ]),
    makeQuatTrack('ArmR', [0, 0.34, 0.68], [
      [0.44, -0.18, 0.32],
      [-0.36, -0.24, 0.32],
      [0.44, -0.18, 0.32],
    ]),
    makeScaleTrack('Sword', [0, 0.68], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  // Nioh Chudan-no-kamae (Mid-Stance Guard): rooted knees, compact hip angle, blade leveled forward
  const stanceClip = new THREE.AnimationClip('Stance', 1.4, [
    makePosTrack('Pelvis', [0, 0.7, 1.4], [[0, 0.415, 0], [0, 0.405, 0], [0, 0.415, 0]]),
    makeQuatTrack('Pelvis', [0, 1.4], [[0.04, -0.18, 0], [0.04, -0.18, 0]]),
    makeQuatTrack('Chest', [0, 0.7, 1.4], [
      [0.18, -0.34, 0],
      [0.20, -0.34, 0],
      [0.18, -0.34, 0],
    ]),
    makeQuatTrack('Head', [0, 1.4], [[-0.14, 0.48, 0], [-0.14, 0.48, 0]]),
    makeQuatTrack('ThighL', [0, 1.4], [[-0.58, -0.1, -0.22], [-0.58, -0.1, -0.22]]),
    makeQuatTrack('ShinL', [0, 1.4], [[0.62, 0, 0], [0.62, 0, 0]]),
    makeQuatTrack('ThighR', [0, 1.4], [[0.14, 0.14, 0.22], [0.14, 0.14, 0.22]]),
    makeQuatTrack('ShinR', [0, 1.4], [[0.52, 0, 0], [0.52, 0, 0]]),
    makeQuatTrack('ArmL', [0, 1.4], [[-1.02, 0.56, -0.18], [-1.02, 0.56, -0.18]]),
    makeQuatTrack('ArmR', [0, 1.4], [[-1.08, -0.28, 0.28], [-1.08, -0.28, 0.28]]),
    makeScaleTrack('Sword', [0, 1.4], [[1, 1, 1], [1, 1, 1]]),
  ]);

  // Hit 1 (Nioh Mid-Stance Draw Cut): crisp coil -> explosive horizontal snap -> taut zanshin follow-through
  const slashClip = new THREE.AnimationClip('Slash', 0.34, [
    makePosTrack('Pelvis', [0, 0.05, 0.14, 0.24, 0.34], [
      [0, 0.415, 0], [0, 0.40, -0.02], [0, 0.385, 0.05], [0, 0.395, 0.04], [0, 0.415, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.05, 0.14, 0.24, 0.34], [
      [0.05, 0.32, 0], [0.06, 0.46, 0], [0.08, -0.44, 0], [0.06, -0.48, 0], [0.04, -0.18, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.05, 0.14, 0.24, 0.34], [
      [0.18, 0.62, 0.06], [0.20, 0.88, 0.08], [0.22, -0.98, -0.06], [0.20, -1.04, -0.06], [0.18, -0.34, 0],
    ]),
    makeQuatTrack('Head', [0, 0.05, 0.14, 0.24, 0.34], [
      [-0.12, -0.78, 0], [-0.14, -1.05, 0], [-0.16, 1.12, 0], [-0.14, 1.15, 0], [-0.14, 0.48, 0],
    ]),
    makeQuatTrack('ArmR', [0, 0.05, 0.14, 0.24, 0.34], [
      [-0.42, 0.34, 0.32], [-0.36, 0.56, 0.42], [-0.34, -0.58, 0.22], [-0.36, -0.68, 0.24], [-1.08, -0.28, 0.28],
    ]),
    makeQuatTrack('ArmL', [0, 0.05, 0.14, 0.24, 0.34], [
      [-0.58, 0.32, -0.36], [-0.46, 0.42, -0.42], [0.38, -0.24, -0.62], [0.46, -0.28, -0.66], [-1.02, 0.56, -0.18],
    ]),
    makeQuatTrack('ThighL', [0, 0.05, 0.14, 0.34], [
      [-0.54, -0.1, -0.22], [-0.48, -0.1, -0.22], [-0.82, -0.12, -0.24], [-0.58, -0.1, -0.22],
    ]),
    makeQuatTrack('ShinL', [0, 0.05, 0.14, 0.34], [
      [0.58, 0, 0], [0.52, 0, 0], [0.92, 0, 0], [0.62, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.05, 0.14, 0.34], [
      [0.12, 0.14, 0.22], [0.22, 0.14, 0.22], [0.34, 0.18, 0.24], [0.14, 0.14, 0.22],
    ]),
    makeQuatTrack('ShinR', [0, 0.05, 0.14, 0.34], [
      [0.48, 0, 0], [0.62, 0, 0], [0.54, 0, 0], [0.52, 0, 0],
    ]),
    makeScaleTrack('Sword', [0, 0.34], [[1, 1, 1], [1, 1, 1]]),
  ]);

  // Hit 2 (Nioh Flowing Shadow): low hip drop -> surging diagonal reverse upcut from Right-Bottom to Left-Top
  const slash2Clip = new THREE.AnimationClip('Slash2', 0.36, [
    makePosTrack('Pelvis', [0, 0.05, 0.15, 0.25, 0.36], [
      [0, 0.40, 0], [0, 0.375, 0.01], [0, 0.455, 0.06], [0, 0.46, 0.05], [0, 0.415, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.05, 0.15, 0.25, 0.36], [
      [0.06, -0.34, 0.16], [0.08, -0.44, 0.24], [0.02, 0.38, 0.26], [0.02, 0.42, 0.22], [0.04, -0.18, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.05, 0.15, 0.25, 0.36], [
      [0.26, -0.68, -0.10], [0.30, -0.96, -0.14], [0.08, 0.94, 0.12], [0.08, 1.02, 0.12], [0.18, -0.34, 0],
    ]),
    makeQuatTrack('Head', [0, 0.05, 0.15, 0.25, 0.36], [
      [-0.14, 0.82, 0], [-0.16, 1.08, 0], [-0.06, -1.04, 0], [-0.06, -1.08, 0], [-0.14, 0.48, 0],
    ]),
    makeQuatTrack('ArmR', [0, 0.05, 0.15, 0.25, 0.36], [
      [0.14, -0.28, 0.18], [0.28, -0.44, 0.14], [-1.05, 0.44, 0.28], [-1.14, 0.50, 0.30], [-1.08, -0.28, 0.28],
    ]),
    makeQuatTrack('ArmL', [0, 0.05, 0.15, 0.25, 0.36], [
      [-0.22, -0.28, -0.48], [-0.12, -0.36, -0.56], [-1.36, 0.38, -0.34], [-1.42, 0.42, -0.36], [-1.02, 0.56, -0.18],
    ]),
    makeQuatTrack('ThighL', [0, 0.05, 0.15, 0.36], [
      [-0.52, -0.1, -0.22], [-0.74, -0.1, -0.24], [-0.34, -0.08, -0.20], [-0.58, -0.1, -0.22],
    ]),
    makeQuatTrack('ShinL', [0, 0.05, 0.15, 0.36], [
      [0.58, 0, 0], [0.96, 0, 0], [0.42, 0, 0], [0.62, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.05, 0.15, 0.36], [
      [0.18, 0.14, 0.22], [0.28, 0.16, 0.24], [-0.72, 0.14, 0.24], [0.14, 0.14, 0.22],
    ]),
    makeQuatTrack('ShinR', [0, 0.05, 0.15, 0.36], [
      [0.54, 0, 0], [0.84, 0, 0], [0.88, 0, 0], [0.52, 0, 0],
    ]),
    makeScaleTrack('Sword', [0, 0.36], [[1, 1, 1], [1, 1, 1]]),
  ]);

  // Hit 3 (Nioh Jodan Morning Moon): high-stance overhead coil -> crushing vertical cleave with deep knee drop
  const slash3Clip = new THREE.AnimationClip('Slash3', 0.46, [
    makePosTrack('Pelvis', [0, 0.10, 0.19, 0.30, 0.46], [
      [0, 0.44, 0], [0, 0.55, 0.03], [0, 0.365, 0.08], [0, 0.36, 0.08], [0, 0.415, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.10, 0.19, 0.30, 0.46], [
      [-0.04, 0, 0], [-0.08, 0.06, 0], [0.14, -0.08, 0], [0.14, -0.08, 0], [0.04, -0.18, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.10, 0.19, 0.30, 0.46], [
      [-0.14, 0, 0], [-0.36, -0.10, 0], [0.58, 0.06, 0], [0.62, 0.06, 0], [0.18, -0.34, 0],
    ]),
    makeQuatTrack('Head', [0, 0.10, 0.19, 0.30, 0.46], [
      [0.10, 0, 0], [0.22, 0.08, 0], [-0.36, -0.04, 0], [-0.38, -0.04, 0], [-0.14, 0.48, 0],
    ]),
    makeQuatTrack('ArmR', [0, 0.10, 0.19, 0.30, 0.46], [
      [-1.78, 0, -0.16], [-2.05, 0, -0.22], [0.88, 0, -0.22], [0.96, 0, -0.22], [-1.08, -0.28, 0.28],
    ]),
    makeQuatTrack('ArmL', [0, 0.10, 0.19, 0.30, 0.46], [
      [-1.62, 0, 0.18], [-1.88, 0, 0.22], [0.46, 0, -0.36], [0.54, 0, -0.38], [-1.02, 0.56, -0.18],
    ]),
    makeQuatTrack('ThighL', [0, 0.10, 0.19, 0.30, 0.46], [
      [-0.44, 0, -0.18], [-0.66, 0, -0.18], [-0.94, -0.08, -0.24], [-0.96, -0.08, -0.24], [-0.58, -0.1, -0.22],
    ]),
    makeQuatTrack('ShinL', [0, 0.10, 0.19, 0.30, 0.46], [
      [0.44, 0, 0], [0.52, 0, 0], [1.18, 0, 0], [1.20, 0, 0], [0.62, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.10, 0.19, 0.30, 0.46], [
      [-0.32, 0, 0.18], [-0.52, 0, 0.18], [0.44, 0.10, 0.24], [0.46, 0.10, 0.24], [0.14, 0.14, 0.22],
    ]),
    makeQuatTrack('ShinR', [0, 0.10, 0.19, 0.30, 0.46], [
      [0.36, 0, 0], [0.46, 0, 0], [0.92, 0, 0], [0.96, 0, 0], [0.52, 0, 0],
    ]),
    makeScaleTrack('Sword', [0, 0.46], [[1, 1, 1], [1, 1, 1]]),
  ]);

  // Midair Flying Swallow Vertical Cleave (Head-to-Ground vertical snap)
  const airSlashClip = new THREE.AnimationClip('AirSlash', 0.36, [
    makePosTrack('Pelvis', [0, 0.08, 0.18, 0.36], [[0, 0.48, 0], [0, 0.51, 0.02], [0, 0.48, 0.04], [0, 0.47, 0]]),
    makeQuatTrack('Pelvis', [0, 0.36], [[0, 0, 0], [0, 0, 0]]),
    makeQuatTrack('Chest', [0, 0.07, 0.17, 0.26, 0.36], [
      [-0.24, 0, 0], [-0.38, 0, 0], [0.48, 0, 0], [0.52, 0, 0], [0.18, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 0.07, 0.26, 0.36], [
      [0.14, 0, 0], [0.22, 0, 0], [-0.28, 0, 0], [-0.08, 0, 0],
    ]),
    makeQuatTrack('ArmR', [0, 0.07, 0.17, 0.26, 0.36], [
      [-1.78, 0, -0.22], [-1.96, 0, -0.24], [0.94, 0, -0.24], [1.02, 0, -0.24], [-1.15, 0, 0.35],
    ]),
    makeQuatTrack('ArmL', [0, 0.07, 0.26, 0.36], [
      [-1.48, 0, 0.18], [-1.68, 0, 0.22], [0.48, 0, -0.38], [-1.15, 0, -0.35],
    ]),
    makeQuatTrack('ThighL', [0, 0.17, 0.36], [[-0.85, -0.06, -0.18], [-1.12, -0.08, -0.18], [-0.75, -0.06, -0.16]]),
    makeQuatTrack('ShinL', [0, 0.17, 0.36], [[1.35, 0, 0], [1.68, 0, 0], [1.18, 0, 0]]),
    makeQuatTrack('ThighR', [0, 0.17, 0.36], [[-0.42, 0.08, 0.18], [-0.66, 0.08, 0.18], [-0.45, 0.06, 0.16]]),
    makeQuatTrack('ShinR', [0, 0.17, 0.36], [[0.92, 0, 0], [1.20, 0, 0], [0.85, 0, 0]]),
    makeScaleTrack('Sword', [0, 0.36], [[1, 1, 1], [1, 1, 1]]),
  ]);

  // Nioh 3 Run Hit 1 (Gale Dash Draw-Cut): forward sprint stride while slicing a wide diagonal arc
  const runSlashClip = new THREE.AnimationClip('RunSlash', 0.32, [
    makePosTrack('Pelvis', [0, 0.08, 0.16, 0.24, 0.32], [
      [0, 0.395, 0.03], [0, 0.425, 0.05], [0, 0.385, 0.06], [0, 0.420, 0.04], [0, 0.435, 0.02],
    ]),
    makeQuatTrack('Pelvis', [0, 0.08, 0.16, 0.32], [
      [0.16, 0.34, 0.08], [0.18, -0.36, -0.06], [0.16, -0.42, -0.06], [0.14, 0.14, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.08, 0.16, 0.32], [
      [0.48, 0.72, 0.10], [0.50, -0.88, -0.10], [0.48, -0.94, -0.10], [0.52, -0.18, 0.04],
    ]),
    makeQuatTrack('Head', [0, 0.08, 0.16, 0.32], [
      [-0.36, -0.88, 0], [-0.38, 0.96, 0], [-0.38, 1.02, 0], [-0.42, 0.10, 0],
    ]),
    makeQuatTrack('ArmR', [0, 0.08, 0.16, 0.32], [
      [-0.44, 0.56, 0.42], [-0.34, -0.68, 0.28], [-0.36, -0.78, 0.28], [0.64, -0.16, 0.28],
    ]),
    makeQuatTrack('ArmL', [0, 0.08, 0.16, 0.32], [
      [-0.42, 0.28, -0.38], [0.46, -0.24, -0.58], [0.52, -0.24, -0.52], [0.78, 0.14, -0.26],
    ]),
    makeQuatTrack('ThighL', [0, 0.16, 0.32], [
      [-1.02, -0.06, -0.18], [0.76, -0.06, -0.16], [-1.08, -0.05, -0.14],
    ]),
    makeQuatTrack('ShinL', [0, 0.16, 0.32], [
      [1.18, 0, 0], [0.64, 0, 0], [1.24, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.16, 0.32], [
      [0.72, 0.06, 0.18], [-1.04, 0.06, 0.16], [0.84, 0.04, 0.14],
    ]),
    makeQuatTrack('ShinR', [0, 0.16, 0.32], [
      [0.58, 0, 0], [1.22, 0, 0], [0.46, 0, 0],
    ]),
    makeScaleTrack('Sword', [0, 0.32], [[1, 1, 1], [1, 1, 1]]),
  ]);

  // Nioh 3 Run Hit 2 (Whirlwind Dash Spin-Cut): agile 360-degree spinning slash while dashing forward
  const runSlash2Clip = new THREE.AnimationClip('RunSlash2', 0.36, [
    makePosTrack('Pelvis', [0, 0.09, 0.18, 0.27, 0.36], [
      [0, 0.40, 0.03], [0, 0.43, 0.04], [0, 0.39, 0.05], [0, 0.42, 0.04], [0, 0.435, 0.02],
    ]),
    makeQuatTrack('Pelvis', [0, 0.09, 0.18, 0.27, 0.36], [
      [0.18, 0, 0], [0.20, Math.PI * 0.5, 0], [0.20, Math.PI, 0], [0.18, Math.PI * 1.5, 0], [0.14, Math.PI * 2, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.09, 0.18, 0.36], [
      [0.44, -0.35, 0.08], [0.42, 0.25, -0.06], [0.46, 0.45, -0.08], [0.52, -0.18, 0.04],
    ]),
    makeQuatTrack('Head', [0, 0.18, 0.36], [
      [-0.32, 0.12, 0], [-0.34, -0.14, 0], [-0.42, 0.10, 0],
    ]),
    makeQuatTrack('ArmR', [0, 0.09, 0.18, 0.27, 0.36], [
      [-0.48, -0.32, 0.92], [-0.42, 0.24, 1.12], [-0.38, 0.42, 1.05], [-0.44, -0.12, 0.84], [0.64, -0.16, 0.28],
    ]),
    makeQuatTrack('ArmL', [0, 0.18, 0.36], [
      [-0.52, 0.38, -0.78], [-0.44, 0.24, -0.84], [0.78, 0.14, -0.26],
    ]),
    makeQuatTrack('ThighL', [0, 0.18, 0.36], [
      [-0.92, -0.08, -0.22], [0.56, -0.08, -0.20], [-1.08, -0.05, -0.14],
    ]),
    makeQuatTrack('ShinL', [0, 0.18, 0.36], [
      [1.15, 0, 0], [0.85, 0, 0], [1.24, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.18, 0.36], [
      [0.64, 0.08, 0.22], [-0.94, 0.08, 0.20], [0.84, 0.04, 0.14],
    ]),
    makeQuatTrack('ShinR', [0, 0.18, 0.36], [
      [0.72, 0, 0], [1.18, 0, 0], [0.46, 0, 0],
    ]),
    makeScaleTrack('Sword', [0, 0.36], [[1, 1, 1], [1, 1, 1]]),
  ]);

  // Oni-style athletic martial jump: high tucked lead knee, angled trail leg, balanced combat arm guard
  const jumpClip = new THREE.AnimationClip('Jump', 0.68, [
    makePosTrack('Pelvis', [0, 0.14, 0.38, 0.68], [
      [0, 0.48, 0], [0, 0.55, 0], [0, 0.52, 0], [0, 0.47, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.26, 0.68], [
      [0.18, -0.14, 0], [0.24, -0.18, 0], [0.20, -0.10, 0],
    ]),
    makeQuatTrack('Head', [0, 0.26, 0.68], [
      [-0.14, 0.14, 0], [-0.18, 0.16, 0], [-0.14, 0.08, 0],
    ]),
    makeQuatTrack('ThighL', [0, 0.26, 0.68], [
      [-0.88, -0.08, -0.18], [-1.18, -0.10, -0.20], [-0.78, -0.06, -0.16],
    ]),
    makeQuatTrack('ShinL', [0, 0.26, 0.68], [
      [1.48, 0, 0], [1.85, 0, 0], [1.28, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.26, 0.68], [
      [0.18, 0.08, 0.18], [-0.22, 0.08, 0.18], [-0.36, 0.06, 0.16],
    ]),
    makeQuatTrack('ShinR', [0, 0.26, 0.68], [
      [0.75, 0, 0], [1.05, 0, 0], [0.85, 0, 0],
    ]),
    makeQuatTrack('ArmL', [0, 0.26, 0.68], [
      [-0.95, 0.35, -0.28], [-1.15, 0.42, -0.32], [-0.85, 0.25, -0.28],
    ]),
    makeQuatTrack('ArmR', [0, 0.26, 0.68], [
      [0.55, -0.20, 0.34], [0.72, -0.24, 0.42], [0.42, -0.15, 0.32],
    ]),
    makeScaleTrack('Sword', [0, 0.68], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  const throwClip = new THREE.AnimationClip('Throw', 0.36, [
    makeQuatTrack('Chest', [0, 0.11, 0.22, 0.36], [
      [0.05, -0.45, 0], [0.18, 0.48, 0], [0.12, 0.28, 0], [0.02, 0, 0],
    ]),
    makeQuatTrack('ArmR', [0, 0.11, 0.22, 0.36], [
      [-2.2, 0, 0.3], [-1.1, 0.2, 0.1], [-0.4, 0.1, 0.18], [0.06, 0, 0.22],
    ]),
    makeQuatTrack('ArmL', [0, 0.11, 0.36], [
      [-0.4, 0, -0.35], [0.45, 0, -0.4], [0.06, 0, -0.22],
    ]),
    makeScaleTrack('Sword', [0, 0.36], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  // Oni-style crouched shuriken throw: keeps pelvis low and knees bent deeply while whipping ArmR
  const crouchThrowClip = new THREE.AnimationClip('CrouchThrow', 0.36, [
    makePosTrack('Pelvis', [0, 0.11, 0.22, 0.36], [
      [0, 0.312, 0], [0, 0.304, 0], [0, 0.308, 0], [0, 0.315, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.36], [[0.08, -0.18, 0], [0.08, -0.18, 0]]),
    makeQuatTrack('Chest', [0, 0.11, 0.22, 0.36], [
      [0.54, -0.48, 0], [0.62, 0.36, 0], [0.58, 0.14, 0], [0.54, -0.22, 0],
    ]),
    makeQuatTrack('Head', [0, 0.11, 0.22, 0.36], [
      [-0.48, 0.42, 0], [-0.54, -0.24, 0], [-0.50, -0.06, 0], [-0.48, 0.28, 0],
    ]),
    makeQuatTrack('ThighL', [0, 0.36], [[-1.25, -0.18, -0.26], [-1.25, -0.18, -0.26]]),
    makeQuatTrack('ShinL', [0, 0.36], [[1.75, 0, 0], [1.75, 0, 0]]),
    makeQuatTrack('ThighR', [0, 0.36], [[-0.95, 0.24, 0.26], [-0.95, 0.24, 0.26]]),
    makeQuatTrack('ShinR', [0, 0.36], [[1.92, 0, 0], [1.92, 0, 0]]),
    makeQuatTrack('ArmR', [0, 0.11, 0.22, 0.36], [
      [-2.1, -0.1, 0.36], [-1.05, 0.22, 0.16], [-0.32, 0.08, 0.24], [0.52, -0.24, 0.34],
    ]),
    makeQuatTrack('ArmL', [0, 0.11, 0.36], [
      [-0.96, 0.44, -0.32], [-0.52, 0.24, -0.38], [-0.92, 0.44, -0.28],
    ]),
    makeScaleTrack('Sword', [0, 0.36], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  // Nioh 3 sprint shuriken whip: keeps forward lean and high-knee running stride without breaking momentum
  const runThrowClip = new THREE.AnimationClip('RunThrow', 0.32, [
    makePosTrack('Pelvis', [0, 0.08, 0.16, 0.24, 0.32], [
      [0, 0.435, 0.02], [0, 0.468, 0.03], [0, 0.435, 0.02], [0, 0.468, 0.03], [0, 0.435, 0.02],
    ]),
    makeQuatTrack('Pelvis', [0, 0.16, 0.32], [
      [0.14, 0.14, 0], [0.14, -0.14, 0], [0.14, 0.14, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.09, 0.18, 0.32], [
      [0.46, -0.42, 0.04], [0.54, 0.44, -0.04], [0.52, 0.24, -0.02], [0.52, -0.18, 0.04],
    ]),
    makeQuatTrack('Head', [0, 0.09, 0.18, 0.32], [
      [-0.38, 0.36, 0], [-0.44, -0.34, 0], [-0.42, -0.18, 0], [-0.42, 0.10, 0],
    ]),
    makeQuatTrack('ThighL', [0, 0.08, 0.16, 0.24, 0.32], [
      [-1.08, -0.05, -0.14], [-0.22, -0.04, -0.14], [0.84, -0.04, -0.14], [0.28, -0.05, -0.14], [-1.08, -0.05, -0.14],
    ]),
    makeQuatTrack('ShinL', [0, 0.08, 0.16, 0.24, 0.32], [
      [1.24, 0, 0], [0.22, 0, 0], [0.46, 0, 0], [1.56, 0, 0], [1.24, 0, 0],
    ]),
    makeQuatTrack('ThighR', [0, 0.08, 0.16, 0.24, 0.32], [
      [0.84, 0.04, 0.14], [0.28, 0.05, 0.14], [-1.08, 0.05, 0.14], [-0.22, 0.04, 0.14], [0.84, 0.04, 0.14],
    ]),
    makeQuatTrack('ShinR', [0, 0.08, 0.16, 0.24, 0.32], [
      [0.46, 0, 0], [1.56, 0, 0], [1.24, 0, 0], [0.22, 0, 0], [0.46, 0, 0],
    ]),
    makeQuatTrack('ArmR', [0, 0.09, 0.18, 0.32], [
      [-2.15, -0.1, 0.34], [-0.88, 0.24, 0.16], [-0.24, 0.08, 0.24], [0.64, -0.16, 0.28],
    ]),
    makeQuatTrack('ArmL', [0, 0.09, 0.32], [
      [-0.36, 0.12, -0.34], [0.44, 0.14, -0.38], [0.78, 0.14, -0.26],
    ]),
    makeScaleTrack('Sword', [0, 0.32], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  // Oni-style tucked aerial somersault double-jump: tight folded knees and compact tuck (360° spin driven cleanly on pivot)
  const somersaultClip = new THREE.AnimationClip('Somersault', 0.46, [
    makePosTrack('Pelvis', [0, 0.12, 0.23, 0.35, 0.46], [
      [0, 0.48, 0], [0, 0.56, 0], [0, 0.58, 0], [0, 0.54, 0], [0, 0.48, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.23, 0.46], [
      [0.24, 0, 0], [0.36, 0, 0], [0.12, 0, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.23, 0.46], [[0.68, 0, 0], [0.88, 0, 0], [0.24, 0, 0]]),
    makeQuatTrack('Head', [0, 0.23, 0.46], [[0.44, 0, 0], [0.56, 0, 0], [-0.12, 0, 0]]),
    makeQuatTrack('ThighL', [0, 0.23, 0.46], [[-1.25, 0, -0.18], [-1.48, 0, -0.18], [-0.72, 0, -0.16]]),
    makeQuatTrack('ShinL', [0, 0.23, 0.46], [[1.85, 0, 0], [2.05, 0, 0], [1.22, 0, 0]]),
    makeQuatTrack('ThighR', [0, 0.23, 0.46], [[-1.25, 0, 0.18], [-1.48, 0, 0.18], [-0.52, 0, 0.16]]),
    makeQuatTrack('ShinR', [0, 0.23, 0.46], [[1.85, 0, 0], [2.05, 0, 0], [1.02, 0, 0]]),
    makeQuatTrack('ArmL', [0, 0.23, 0.46], [[-1.15, 0.3, -0.25], [-1.38, 0.34, -0.22], [-0.88, 0.22, -0.28]]),
    makeQuatTrack('ArmR', [0, 0.23, 0.46], [[-1.15, -0.3, 0.25], [-1.38, -0.34, 0.22], [0.38, -0.15, 0.30]]),
    makeScaleTrack('Sword', [0, 0.46], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  const tackleClip = new THREE.AnimationClip('Tackle', 0.36, [
    makePosTrack('Pelvis', [0, 0.07, 0.24, 0.36], [
      [0, 0.21, 0.04], [0, 0.19, 0.06], [0, 0.23, 0.04], [0, 0.47, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.07, 0.24, 0.36], [
      [-0.78, 0.24, -0.12], [-0.94, 0.32, -0.16], [-0.72, 0.22, -0.10], [0, 0, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.12, 0.24, 0.36], [
      [0.34, -0.28, 0.10], [0.42, -0.34, 0.14], [0.30, -0.24, 0.08], [0.02, 0, 0],
    ]),
    makeQuatTrack('Head', [0, 0.12, 0.24, 0.36], [
      [0.38, 0.12, 0], [0.48, 0.16, 0], [0.34, 0.10, 0], [0, 0, 0],
    ]),
    makeQuatTrack('ArmR', [0, 0.12, 0.24, 0.36], [
      [-0.75, 0.35, 0.48], [-0.92, 0.44, 0.56], [-0.65, 0.28, 0.40], [0.06, 0, 0.22],
    ]),
    makeQuatTrack('ArmL', [0, 0.12, 0.24, 0.36], [
      [0.48, 0, -0.52], [0.64, 0, -0.62], [0.42, 0, -0.44], [0.06, 0, -0.22],
    ]),
    makeQuatTrack('ThighL', [0, 0.12, 0.24, 0.36], [
      [-1.18, 0, -0.10], [-1.36, 0, -0.12], [-1.05, 0, -0.10], [0, 0, -0.08],
    ]),
    makeQuatTrack('ThighR', [0, 0.12, 0.24, 0.36], [
      [0.42, 0, 0.24], [0.54, 0, 0.28], [0.36, 0, 0.22], [0, 0, 0.08],
    ]),
    makeScaleTrack('Sword', [0, 0.36], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  const ukemiClip = new THREE.AnimationClip('Ukemi', 0.42, [
    makePosTrack('Pelvis', [0, 0.11, 0.21, 0.32, 0.42], [
      [0, 0.34, 0], [0, 0.42, 0], [0, 0.46, 0], [0, 0.36, 0], [0, 0.42, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.105, 0.21, 0.315, 0.42], [
      [0.45, 0, 0], [Math.PI * 0.65, 0, 0], [Math.PI, 0, 0], [Math.PI * 1.55, 0, 0], [Math.PI * 2, 0, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.21, 0.42], [[0.68, 0, 0], [0.85, 0, 0], [0.35, 0, 0]]),
    makeQuatTrack('Head', [0, 0.21, 0.42], [[0.45, 0, 0], [0.55, 0, 0], [-0.15, 0, 0]]),
    makeQuatTrack('ThighL', [0, 0.21, 0.42], [[-1.1, 0, -0.15], [-1.35, 0, -0.15], [-0.55, 0, -0.12]]),
    makeQuatTrack('ThighR', [0, 0.21, 0.42], [[-1.1, 0, 0.15], [-1.35, 0, 0.15], [-0.55, 0, 0.12]]),
    makeQuatTrack('ArmL', [0, 0.21, 0.42], [[-1.1, 0.3, -0.1], [-1.3, 0.3, -0.1], [-0.3, 0, -0.25]]),
    makeQuatTrack('ArmR', [0, 0.21, 0.42], [[-1.1, -0.3, 0.1], [-1.3, -0.3, 0.1], [-0.3, 0, 0.25]]),
    makeScaleTrack('Sword', [0, 0.42], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  const ukemiBackClip = new THREE.AnimationClip('UkemiBack', 0.42, [
    makePosTrack('Pelvis', [0, 0.11, 0.21, 0.32, 0.42], [
      [0, 0.34, 0], [0, 0.44, 0], [0, 0.48, 0], [0, 0.38, 0], [0, 0.44, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.105, 0.21, 0.315, 0.42], [
      [-0.45, 0, 0], [-Math.PI * 0.65, 0, 0], [-Math.PI, 0, 0], [-Math.PI * 1.55, 0, 0], [-Math.PI * 2, 0, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.21, 0.42], [[0.45, 0, 0], [0.65, 0, 0], [0.22, 0, 0]]),
    makeQuatTrack('ThighL', [0, 0.21, 0.42], [[-0.95, 0, -0.15], [-1.25, 0, -0.15], [-0.45, 0, -0.12]]),
    makeQuatTrack('ThighR', [0, 0.21, 0.42], [[-0.95, 0, 0.15], [-1.25, 0, 0.15], [-0.45, 0, 0.12]]),
    makeQuatTrack('ArmL', [0, 0.21, 0.42], [[-1.0, 0.2, -0.2], [-1.2, 0.2, -0.2], [-0.2, 0, -0.25]]),
    makeQuatTrack('ArmR', [0, 0.21, 0.42], [[-1.0, -0.2, 0.2], [-1.2, -0.2, 0.2], [-0.2, 0, 0.25]]),
    makeScaleTrack('Sword', [0, 0.42], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  const ukemiLeftClip = new THREE.AnimationClip('UkemiLeft', 0.42, [
    makePosTrack('Pelvis', [0, 0.11, 0.21, 0.32, 0.42], [
      [0, 0.34, 0], [0, 0.44, 0], [0, 0.46, 0], [0, 0.36, 0], [0, 0.44, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.105, 0.21, 0.315, 0.42], [
      [0, 0, -0.45], [0, 0, -Math.PI * 0.65], [0, 0, -Math.PI], [0, 0, -Math.PI * 1.55], [0, 0, -Math.PI * 2],
    ]),
    makeQuatTrack('Chest', [0, 0.21, 0.42], [[0.55, 0, 0], [0.72, 0, 0], [0.22, 0, 0]]),
    makeQuatTrack('ThighL', [0, 0.21, 0.42], [[-1.0, 0, -0.15], [-1.3, 0, -0.15], [-0.45, 0, -0.12]]),
    makeQuatTrack('ThighR', [0, 0.21, 0.42], [[-1.0, 0, 0.15], [-1.3, 0, 0.15], [-0.45, 0, 0.12]]),
    makeQuatTrack('ArmL', [0, 0.21, 0.42], [[-1.0, 0.25, -0.15], [-1.25, 0.25, -0.15], [-0.25, 0, -0.25]]),
    makeQuatTrack('ArmR', [0, 0.21, 0.42], [[-1.0, -0.25, 0.15], [-1.25, -0.25, 0.15], [-0.25, 0, 0.25]]),
    makeScaleTrack('Sword', [0, 0.42], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  const ukemiRightClip = new THREE.AnimationClip('UkemiRight', 0.42, [
    makePosTrack('Pelvis', [0, 0.11, 0.21, 0.32, 0.42], [
      [0, 0.34, 0], [0, 0.44, 0], [0, 0.46, 0], [0, 0.36, 0], [0, 0.44, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 0.105, 0.21, 0.315, 0.42], [
      [0, 0, 0.45], [0, 0, Math.PI * 0.65], [0, 0, Math.PI], [0, 0, Math.PI * 1.55], [0, 0, Math.PI * 2],
    ]),
    makeQuatTrack('Chest', [0, 0.21, 0.42], [[0.55, 0, 0], [0.72, 0, 0], [0.22, 0, 0]]),
    makeQuatTrack('ThighL', [0, 0.21, 0.42], [[-1.0, 0, -0.15], [-1.3, 0, -0.15], [-0.45, 0, -0.12]]),
    makeQuatTrack('ThighR', [0, 0.21, 0.42], [[-1.0, 0, 0.15], [-1.3, 0, 0.15], [-0.45, 0, 0.12]]),
    makeQuatTrack('ArmL', [0, 0.21, 0.42], [[-1.0, 0.25, -0.15], [-1.25, 0.25, -0.15], [-0.25, 0, -0.25]]),
    makeQuatTrack('ArmR', [0, 0.21, 0.42], [[-1.0, -0.25, 0.15], [-1.25, -0.25, 0.15], [-0.25, 0, 0.25]]),
    makeScaleTrack('Sword', [0, 0.42], [[0.001, 0.001, 0.001], [0.001, 0.001, 0.001]]),
  ]);

  // Enemy defeat collapse face-down onto ground (clampWhenFinished = true keeps shinobi face-down on road)
  const deathClip = new THREE.AnimationClip('Death', 0.58, [
    makePosTrack('Pelvis', [0, 0.16, 0.36, 0.58], [
      [0, 0.46, 0],
      [0, 0.34, -0.04],
      [0, 0.18, 0.04],
      [0, 0.13, 0.08],
    ]),
    makeQuatTrack('Pelvis', [0, 0.16, 0.36, 0.58], [
      [-0.18, 0, 0],
      [0.32, 0.08, 0.05],
      [Math.PI * 0.36, 0.12, 0.08],
      [Math.PI * 0.48, 0.14, 0.1],
    ]),
    makeQuatTrack('Chest', [0, 0.2, 0.58], [
      [-0.2, 0, 0],
      [0.14, 0.08, 0],
      [0.06, 0.08, 0.04],
    ]),
    makeQuatTrack('Head', [0, 0.22, 0.58], [
      [-0.18, 0, 0],
      [0.18, -0.22, 0.12],
      [-0.08, -0.35, 0.22],
    ]),
    makeQuatTrack('ThighL', [0, 0.22, 0.58], [
      [-0.25, 0, -0.14],
      [-0.55, 0, -0.22],
      [0.08, 0, -0.22],
    ]),
    makeQuatTrack('ThighR', [0, 0.22, 0.58], [
      [0.2, 0, 0.14],
      [-0.35, 0, 0.22],
      [0.05, 0, 0.2],
    ]),
    makeQuatTrack('ArmL', [0, 0.22, 0.58], [
      [-0.3, 0, -0.4],
      [-0.5, 0.2, -0.75],
      [-0.22, 0.25, -0.95],
    ]),
    makeQuatTrack('ArmR', [0, 0.22, 0.58], [
      [-0.3, 0, 0.4],
      [-0.45, -0.2, 0.75],
      [-0.18, -0.25, 0.95],
    ]),
    makeScaleTrack('Sword', [0, 0.25, 0.58], [
      [0.001, 0.001, 0.001],
      [0.001, 0.001, 0.001],
      [0.001, 0.001, 0.001],
    ]),
  ]);

  // Torii depletion collapse onto back (clampWhenFinished = true keeps shinobi lying flat on back)
  const deathBackClip = new THREE.AnimationClip('DeathBack', 0.62, [
    makePosTrack('Pelvis', [0, 0.16, 0.38, 0.62], [
      [0, 0.46, 0],
      [0, 0.36, -0.05],
      [0, 0.21, -0.10],
      [0, 0.16, -0.14],
    ]),
    makeQuatTrack('Pelvis', [0, 0.16, 0.38, 0.62], [
      [0.14, 0, 0],
      [-0.36, -0.06, -0.04],
      [-Math.PI * 0.36, -0.09, -0.06],
      [-Math.PI * 0.48, -0.10, -0.08],
    ]),
    makeQuatTrack('Chest', [0, 0.22, 0.62], [
      [0.16, 0, 0],
      [-0.10, -0.05, 0],
      [-0.04, -0.06, -0.03],
    ]),
    makeQuatTrack('Head', [0, 0.24, 0.62], [
      [0.18, 0, 0],
      [-0.14, 0.18, -0.08],
      [0.06, 0.24, -0.12],
    ]),
    makeQuatTrack('ThighL', [0, 0.24, 0.62], [
      [-0.25, 0, -0.14],
      [-0.55, 0, -0.22],
      [-0.12, 0, -0.22],
    ]),
    makeQuatTrack('ThighR', [0, 0.24, 0.62], [
      [-0.2, 0, 0.14],
      [-0.42, 0, 0.22],
      [-0.08, 0, 0.20],
    ]),
    makeQuatTrack('ArmL', [0, 0.24, 0.62], [
      [-0.4, 0, -0.4],
      [-0.65, -0.15, -0.85],
      [-0.18, -0.2, -1.05],
    ]),
    makeQuatTrack('ArmR', [0, 0.24, 0.62], [
      [-0.4, 0, 0.4],
      [-0.6, 0.15, 0.85],
      [-0.15, 0.2, 1.05],
    ]),
    makeScaleTrack('Sword', [0, 0.25, 0.62], [
      [0.001, 0.001, 0.001],
      [0.001, 0.001, 0.001],
      [0.001, 0.001, 0.001],
    ]),
  ]);

  // Victory standing guard / katana salute facing camera
  const victoryClip = new THREE.AnimationClip('Victory', 1.6, [
    makePosTrack('Pelvis', [0, 0.8, 1.6], [
      [0, 0.46, 0],
      [0, 0.45, 0],
      [0, 0.46, 0],
    ]),
    makeQuatTrack('Pelvis', [0, 1.6], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('Chest', [0, 0.8, 1.6], [
      [0.04, -0.18, 0],
      [0.07, -0.18, 0],
      [0.04, -0.18, 0],
    ]),
    makeQuatTrack('Head', [0, 0.8, 1.6], [
      [-0.04, 0.18, 0],
      [-0.06, 0.18, 0],
      [-0.04, 0.18, 0],
    ]),
    makeQuatTrack('ThighL', [0, 1.6], [
      [-0.12, 0, -0.14],
      [-0.12, 0, -0.14],
    ]),
    makeQuatTrack('ThighR', [0, 1.6], [
      [0.1, 0, 0.14],
      [0.1, 0, 0.14],
    ]),
    makeQuatTrack('ArmL', [0, 0.8, 1.6], [
      [-0.42, 0.28, -0.28],
      [-0.46, 0.28, -0.28],
      [-0.42, 0.28, -0.28],
    ]),
    makeQuatTrack('ArmR', [0, 0.8, 1.6], [
      [-1.08, 0.12, 0.24],
      [-1.02, 0.12, 0.24],
      [-1.08, 0.12, 0.24],
    ]),
    makeScaleTrack('Sword', [0, 1.6], [
      [1, 1, 1],
      [1, 1, 1],
    ]),
  ]);

  const animations = [
    idleClip,
    walkClip,
    runClip,
    crouchIdleClip,
    crouchWalkClip,
    stanceClip,
    slashClip,
    slash2Clip,
    slash3Clip,
    airSlashClip,
    runSlashClip,
    runSlash2Clip,
    jumpClip,
    somersaultClip,
    tackleClip,
    throwClip,
    crouchThrowClip,
    runThrowClip,
    ukemiClip,
    ukemiBackClip,
    ukemiLeftClip,
    ukemiRightClip,
    deathClip,
    deathBackClip,
    victoryClip,
  ];

  // Ensure non-crouch clips explicitly reset knee flexion back to 0 when blending out of crouch
  for (const clip of animations) {
    const dur = Math.max(0.01, clip.duration);
    if (!clip.tracks.some((t) => t.name === 'ShinL.quaternion')) {
      clip.tracks.push(makeQuatTrack('ShinL', [0, dur], [[0, 0, 0], [0, 0, 0]]));
    }
    if (!clip.tracks.some((t) => t.name === 'ShinR.quaternion')) {
      clip.tracks.push(makeQuatTrack('ShinR', [0, dur], [[0, 0, 0], [0, 0, 0]]));
    }
  }

  return {
    scene: root,
    animations,
  };
}

export async function exportProceduralNinjaGlb(): Promise<ArrayBuffer> {
  const bundle = createProceduralNinjaBundle();
  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(bundle.scene, {
    binary: true,
    animations: bundle.animations,
  });
  if (result instanceof ArrayBuffer) {
    return result;
  }
  throw new Error('Expected binary GLB ArrayBuffer from GLTFExporter');
}
