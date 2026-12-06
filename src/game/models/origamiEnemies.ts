import * as THREE from 'three';
import {
  addInkOutline,
  addOrigamiCreases,
  createOrigamiPaperMaterial,
  ORIGAMI_WHITE,
} from '../materials';
import { EnemyType } from '../types';
import { ProceduralTextureSet } from '../textures';

export interface OrigamiEnemyVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paperMat: THREE.MeshStandardMaterial;
  seamMeshes: THREE.Mesh[];
  wingL?: THREE.Group;
  wingR?: THREE.Group;
  tailGroup?: THREE.Group;
  lanternMesh?: THREE.Mesh;
  contactShadow: THREE.Mesh;
  stunRing: THREE.Mesh;
  animate: (dt: number, time: number, isStunned: boolean, hpRatio: number) => void;
}

export function createOrigamiEnemyVisual(
  type: EnemyType,
  textures: ProceduralTextureSet,
): OrigamiEnemyVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paperMat = createOrigamiPaperMaterial(ORIGAMI_WHITE);
  const goldSeamMat = createOrigamiPaperMaterial(0xe5a93c, 0xb87b22, 0.25);
  const darkEyeMat = new THREE.MeshBasicMaterial({ color: 0x1b1512 });

  const seamMeshes: THREE.Mesh[] = [];
  let wingL: THREE.Group | undefined;
  let wingR: THREE.Group | undefined;
  let tailGroup: THREE.Group | undefined;
  let lanternMesh: THREE.Mesh | undefined;

  // Ground contact shadow
  const shadowSize = type === EnemyType.Oni ? 2.6 : 1.05;
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowSize, shadowSize),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // Stunned / Unfold-ready golden-vermilion ring on ground
  const ringRadius = type === EnemyType.Oni ? 1.45 : 0.68;
  const stunRing = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius * 0.78, ringRadius, 24),
    new THREE.MeshBasicMaterial({
      color: 0xe9a338,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    }),
  );
  stunRing.rotation.x = -Math.PI / 2;
  stunRing.position.y = 0.04;
  stunRing.visible = false;
  root.add(stunRing);

  const addFacetedPart = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
    outlineScale = 1.06,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    addOrigamiCreases(mesh, 18);
    addInkOutline(mesh, outlineScale);
    parent.add(mesh);
    return mesh;
  };

  if (type === EnemyType.Crane) {
    bodyGroup.position.y = 1.25;
    // Diamond origami torso
    addFacetedPart(bodyGroup, new THREE.OctahedronGeometry(0.32, 0), paperMat, [0, 0, 0], [0, 0, 0], [0.85, 0.72, 1.45]);
    // Long neck + pointed beak (+Z forward)
    addFacetedPart(bodyGroup, new THREE.ConeGeometry(0.11, 0.52, 4), paperMat, [0, 0.24, 0.42], [0.65, 0, 0]);
    addFacetedPart(bodyGroup, new THREE.ConeGeometry(0.06, 0.34, 4), paperMat, [0, 0.43, 0.68], [1.45, 0, 0]);
    // Tail fold
    addFacetedPart(bodyGroup, new THREE.ConeGeometry(0.13, 0.54, 4), paperMat, [0, 0.22, -0.46], [-0.85, 0, 0]);

    // Articulated Origami Wings
    const wingGeo = new THREE.ConeGeometry(0.38, 0.88, 3);
    wingL = new THREE.Group();
    wingL.position.set(-0.2, 0.05, 0.05);
    addFacetedPart(wingL, wingGeo, paperMat, [-0.36, 0, 0], [0.2, 0, Math.PI / 2], [0.22, 1, 0.9]);
    bodyGroup.add(wingL);

    wingR = new THREE.Group();
    wingR.position.set(0.2, 0.05, 0.05);
    addFacetedPart(wingR, wingGeo, paperMat, [0.36, 0, 0], [0.2, 0, -Math.PI / 2], [0.22, 1, 0.9]);
    bodyGroup.add(wingR);

    // Hanging warm paper lantern
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xff9d2e,
      emissiveIntensity: 1.2,
      roughness: 0.6,
      flatShading: true,
    });
    lanternMesh = addFacetedPart(
      bodyGroup,
      new THREE.CylinderGeometry(0.14, 0.14, 0.24, 6),
      lanternMat,
      [0, -0.36, 0.18],
      [0, 0, 0],
      [1, 1, 1],
      1.08,
    );
  } else if (type === EnemyType.Fox) {
    bodyGroup.position.y = 0.54;
    // Angular origami fox torso
    addFacetedPart(bodyGroup, new THREE.OctahedronGeometry(0.34, 0), paperMat, [0, 0, 0], [0, 0, 0], [0.85, 0.78, 1.45]);
    // Angular head + snout
    const headG = new THREE.Group();
    headG.position.set(0, 0.24, 0.42);
    bodyGroup.add(headG);
    addFacetedPart(headG, new THREE.OctahedronGeometry(0.24, 0), paperMat, [0, 0, 0], [0, 0, 0], [1.05, 0.9, 1.25]);
    addFacetedPart(headG, new THREE.ConeGeometry(0.11, 0.26, 4), paperMat, [0, -0.03, 0.28], [Math.PI / 2, 0, 0]);
    // Tall triangular ears
    addFacetedPart(headG, new THREE.ConeGeometry(0.085, 0.28, 3), paperMat, [-0.14, 0.24, -0.02], [0.1, 0, 0.22]);
    addFacetedPart(headG, new THREE.ConeGeometry(0.085, 0.28, 3), paperMat, [0.14, 0.24, -0.02], [0.1, 0, -0.22]);
    // Sharp eyes
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.04), darkEyeMat);
    eyeL.position.set(-0.11, 0.04, 0.2);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.04), darkEyeMat);
    eyeR.position.set(0.11, 0.04, 0.2);
    headG.add(eyeL, eyeR);

    // 4 pointed origami legs
    const legGeo = new THREE.ConeGeometry(0.075, 0.44, 4);
    addFacetedPart(bodyGroup, legGeo, paperMat, [-0.17, -0.32, 0.28], [Math.PI, 0, 0]);
    addFacetedPart(bodyGroup, legGeo, paperMat, [0.17, -0.32, 0.28], [Math.PI, 0, 0]);
    addFacetedPart(bodyGroup, legGeo, paperMat, [-0.17, -0.32, -0.28], [Math.PI, 0, 0]);
    addFacetedPart(bodyGroup, legGeo, paperMat, [0.17, -0.32, -0.28], [Math.PI, 0, 0]);

    // Bushy folded tail
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.1, -0.44);
    addFacetedPart(tailGroup, new THREE.OctahedronGeometry(0.22, 0), paperMat, [0, 0.14, -0.22], [0.65, 0, 0], [0.75, 0.75, 1.7]);
    bodyGroup.add(tailGroup);
  } else if (type === EnemyType.Koi) {
    bodyGroup.position.y = 0.65;
    const koiGoldMat = createOrigamiPaperMaterial(0xf2e8d5);
    const koiAccentMat = createOrigamiPaperMaterial(0xd9613a);
    addFacetedPart(bodyGroup, new THREE.OctahedronGeometry(0.32, 0), koiGoldMat, [0, 0, 0], [0, 0, 0], [0.75, 0.9, 1.65]);
    addFacetedPart(bodyGroup, new THREE.OctahedronGeometry(0.21, 0), koiAccentMat, [0, 0.12, 0.12], [0, 0, 0], [0.85, 0.65, 1.1]);
    // Side fins
    wingL = new THREE.Group();
    wingL.position.set(-0.2, -0.05, 0.1);
    addFacetedPart(wingL, new THREE.ConeGeometry(0.16, 0.36, 3), koiAccentMat, [-0.16, 0, -0.05], [0, 0, Math.PI / 2], [0.3, 1, 0.8]);
    bodyGroup.add(wingL);

    wingR = new THREE.Group();
    wingR.position.set(0.2, -0.05, 0.1);
    addFacetedPart(wingR, new THREE.ConeGeometry(0.16, 0.36, 3), koiAccentMat, [0.16, 0, -0.05], [0, 0, -Math.PI / 2], [0.3, 1, 0.8]);
    bodyGroup.add(wingR);

    // Fanned tail
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0, -0.48);
    addFacetedPart(tailGroup, new THREE.ConeGeometry(0.26, 0.44, 3), koiAccentMat, [0, 0, -0.22], [-Math.PI / 2, 0, 0], [0.35, 1, 1.1]);
    bodyGroup.add(tailGroup);
  } else if (type === EnemyType.Bat) {
    bodyGroup.position.y = 1.45;
    const batPaperMat = createOrigamiPaperMaterial(0xe5dfd2);
    addFacetedPart(bodyGroup, new THREE.OctahedronGeometry(0.22, 0), batPaperMat, [0, 0, 0], [0, 0, 0], [0.85, 1.1, 0.9]);
    // Ear horns
    addFacetedPart(bodyGroup, new THREE.ConeGeometry(0.06, 0.22, 3), batPaperMat, [-0.1, 0.24, 0.05], [0.1, 0, 0.25]);
    addFacetedPart(bodyGroup, new THREE.ConeGeometry(0.06, 0.22, 3), batPaperMat, [0.1, 0.24, 0.05], [0.1, 0, -0.25]);
    // Sharp angular bat wings
    const batWingGeo = new THREE.ConeGeometry(0.45, 0.95, 3);
    wingL = new THREE.Group();
    wingL.position.set(-0.15, 0.05, 0);
    addFacetedPart(wingL, batWingGeo, batPaperMat, [-0.42, 0.05, -0.05], [0.15, 0, Math.PI / 2], [0.18, 1, 1.1]);
    bodyGroup.add(wingL);

    wingR = new THREE.Group();
    wingR.position.set(0.15, 0.05, 0);
    addFacetedPart(wingR, batWingGeo, batPaperMat, [0.42, 0.05, -0.05], [0.15, 0, -Math.PI / 2], [0.18, 1, 1.1]);
    bodyGroup.add(wingR);
  } else {
    // ONI BOSS: Towering origami titan with 3 glowing red inner-paper seams (shoulder, chest, back)
    bodyGroup.position.y = 1.65;
    // Lower armored waist & legs
    addFacetedPart(bodyGroup, new THREE.OctahedronGeometry(0.75, 0), paperMat, [0, -0.2, 0], [0, 0, 0], [1.15, 1.0, 0.9]);
    addFacetedPart(bodyGroup, new THREE.ConeGeometry(0.32, 1.05, 4), paperMat, [-0.52, -1.08, 0.05], [Math.PI, 0, 0.1]);
    addFacetedPart(bodyGroup, new THREE.ConeGeometry(0.32, 1.05, 4), paperMat, [0.52, -1.08, 0.05], [Math.PI, 0, -0.1]);

    // Broad armored chest
    addFacetedPart(bodyGroup, new THREE.OctahedronGeometry(0.95, 0), paperMat, [0, 0.65, 0], [0, 0, 0], [1.25, 1.05, 0.95]);
    // Horned Oni head
    addFacetedPart(bodyGroup, new THREE.OctahedronGeometry(0.52, 0), paperMat, [0, 1.55, 0.18], [0, 0, 0], [1.05, 0.95, 1.05]);
    addFacetedPart(bodyGroup, new THREE.ConeGeometry(0.15, 0.68, 4), paperMat, [-0.34, 2.08, 0.22], [0.22, 0, 0.34]);
    addFacetedPart(bodyGroup, new THREE.ConeGeometry(0.15, 0.68, 4), paperMat, [0.34, 2.08, 0.22], [0.22, 0, -0.34]);

    // Glowing inner eyes
    const oniEyeMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.08), oniEyeMat);
    eyeL.position.set(-0.19, 1.55, 0.66);
    eyeL.rotation.z = -0.2;
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.08), oniEyeMat);
    eyeR.position.set(0.19, 1.55, 0.66);
    eyeR.rotation.z = 0.2;
    bodyGroup.add(eyeL, eyeR);

    // Massive origami arms
    wingL = new THREE.Group();
    wingL.position.set(-1.12, 0.92, 0);
    addFacetedPart(wingL, new THREE.OctahedronGeometry(0.48, 0), paperMat, [0, -0.38, 0.1], [0.25, 0, 0.2], [0.85, 1.5, 0.85]);
    bodyGroup.add(wingL);

    wingR = new THREE.Group();
    wingR.position.set(1.12, 0.92, 0);
    addFacetedPart(wingR, new THREE.OctahedronGeometry(0.48, 0), paperMat, [0, -0.38, 0.1], [0.25, 0, -0.2], [0.85, 1.5, 0.85]);
    bodyGroup.add(wingR);

    // 3 Glowing Golden Fold Seams (Chest, Shoulder, Back) — no red stripes
    const seamChest = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.96), goldSeamMat);
    seamChest.position.set(0, 0.62, 0.12);
    seamChest.rotation.z = 0.28;
    const seamShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.72), goldSeamMat);
    seamShoulder.position.set(-0.68, 1.1, 0.05);
    seamShoulder.rotation.z = -0.45;
    const seamBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.4), goldSeamMat);
    seamBack.position.set(0, 0.78, -0.68);
    bodyGroup.add(seamChest, seamShoulder, seamBack);
    seamMeshes.push(seamChest, seamShoulder, seamBack);
  }

  const animate = (dt: number, time: number, isStunned: boolean, hpRatio: number) => {
    stunRing.visible = isStunned;
    if (isStunned) {
      stunRing.rotation.z += dt * 3.2;
      const pulse = 1 + Math.sin(time * 8) * 0.08;
      stunRing.scale.setScalar(pulse);
    }

    if (type === EnemyType.Crane) {
      const flap = Math.sin(time * 9.5) * 0.52;
      if (wingL) wingL.rotation.z = flap;
      if (wingR) wingR.rotation.z = -flap;
      bodyGroup.position.y = 1.25 + Math.sin(time * 4.2) * 0.16;
      if (lanternMesh) {
        lanternMesh.rotation.z = Math.sin(time * 3.8) * 0.14;
      }
    } else if (type === EnemyType.Bat) {
      const flap = Math.sin(time * 15) * 0.65;
      if (wingL) wingL.rotation.z = flap;
      if (wingR) wingR.rotation.z = -flap;
      bodyGroup.position.y = 1.42 + Math.sin(time * 6.5) * 0.22;
    } else if (type === EnemyType.Koi) {
      // Leaping arcs
      const leap = Math.abs(Math.sin(time * 3.8));
      bodyGroup.position.y = 0.36 + leap * 1.1;
      bodyGroup.rotation.x = -Math.cos(time * 3.8) * 0.45;
      if (tailGroup) tailGroup.rotation.y = Math.sin(time * 14) * 0.45;
    } else if (type === EnemyType.Fox) {
      const gallop = Math.abs(Math.sin(time * 10));
      bodyGroup.position.y = 0.5 + gallop * 0.15;
      bodyGroup.rotation.x = Math.cos(time * 10) * 0.12;
      if (tailGroup) tailGroup.rotation.y = Math.sin(time * 8) * 0.3;
    } else if (type === EnemyType.Oni) {
      const stomp = Math.sin(time * 3.4);
      bodyGroup.position.y = 1.62 + Math.abs(stomp) * 0.12;
      if (wingL) wingL.rotation.x = stomp * 0.28;
      if (wingR) wingR.rotation.x = -stomp * 0.28;
      // Tear open seams visually as HP drops
      const brokenCount = hpRatio < 0.34 ? 3 : hpRatio < 0.67 ? 2 : 1;
      seamMeshes.forEach((seam, idx) => {
        const active = idx < brokenCount;
        seam.scale.setScalar(active ? 1.15 + Math.sin(time * 7 + idx) * 0.08 : 0.72);
      });
    }
  };

  return {
    root,
    bodyGroup,
    paperMat,
    seamMeshes,
    wingL,
    wingR,
    tailGroup,
    lanternMesh,
    contactShadow,
    stunRing,
    animate,
  };
}
