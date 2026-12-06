import * as THREE from 'three';

export const INK_COLOR = 0x1e1814;
export const ORIGAMI_WHITE = 0xf4efe4;
export const ORIGAMI_RED = 0xc9402b;

/**
 * Adds a dark brown-black inverted-hull ink outline around a mesh (matching Build Doc shader plan).
 */
export function addInkOutline(
  mesh: THREE.Mesh,
  thicknessScale = 1.055,
  color = INK_COLOR,
): THREE.Mesh {
  const outlineMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(thicknessScale);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.isOutline = true;
  mesh.add(outline);
  return outline;
}

/**
 * Adds crisp dark ink crease lines using EdgesGeometry(threshold 20°) onto origami meshes.
 */
export function addOrigamiCreases(
  mesh: THREE.Mesh,
  thresholdAngle = 20,
  color = 0x3b312a,
): THREE.LineSegments {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lineMat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.78,
  });
  const segments = new THREE.LineSegments(edges, lineMat);
  segments.userData.isCrease = true;
  mesh.add(segments);
  return segments;
}

export function createToonMaterial(
  gradientMap: THREE.DataTexture,
  params: THREE.MeshToonMaterialParameters,
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    gradientMap,
    ...params,
  });
}

export function createOrigamiPaperMaterial(
  color = ORIGAMI_WHITE,
  emissive = 0x000000,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.85,
    metalness: 0.02,
    flatShading: true,
    emissive,
    emissiveIntensity,
  });
}

export function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const anyObj = obj as THREE.Mesh | THREE.LineSegments;
    if (anyObj.geometry) {
      geometries.add(anyObj.geometry);
    }
    if (anyObj.material) {
      if (Array.isArray(anyObj.material)) {
        anyObj.material.forEach((m) => materials.add(m));
      } else {
        materials.add(anyObj.material);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}
