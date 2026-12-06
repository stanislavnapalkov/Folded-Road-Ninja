import * as THREE from 'three';
import { ORIGAMI_RED, ORIGAMI_WHITE } from './materials';

interface ParticleItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
  orientToVelocity?: boolean;
  stretchX?: number;
  stretchY?: number;
  stretchZ?: number;
  endStretchX?: number;
  endStretchY?: number;
  endStretchZ?: number;
}

const _sparkLook = new THREE.Vector3();

export class ParticleSystem {
  public readonly group = new THREE.Group();
  private readonly items: ParticleItem[] = [];
  private readonly shardGeo: THREE.BufferGeometry;
  private readonly sphereGeo: THREE.BufferGeometry;
  private readonly ringGeo: THREE.BufferGeometry;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly flashGeo: THREE.BufferGeometry;

  constructor() {
    // Crisp triangular origami paper shard geometry
    const verts = new Float32Array([
      0, 0.16, 0,
      -0.14, -0.1, 0.02,
      0.14, -0.08, -0.02,
    ]);
    this.shardGeo = new THREE.BufferGeometry();
    this.shardGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    this.shardGeo.computeVertexNormals();

    this.sphereGeo = new THREE.SphereGeometry(0.14, 6, 5);
    this.ringGeo = new THREE.RingGeometry(0.35, 0.5, 20);
    // Tapered steel spark needle aligned along +Z for lookAt velocity streaking
    this.sparkGeo = new THREE.BoxGeometry(0.024, 0.024, 0.34);
    // Razor diamond slash contact flash plane
    const flashVerts = new Float32Array([
      -1.0, 0, 0,
      0, 0.11, 0,
      1.0, 0, 0,
      0, -0.11, 0,
    ]);
    this.flashGeo = new THREE.BufferGeometry();
    this.flashGeo.setAttribute('position', new THREE.BufferAttribute(flashVerts, 3));
    this.flashGeo.setIndex([0, 2, 1, 0, 3, 2]);
  }

  public spawnSwordSparks(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    count = 14,
    heavy = false,
    kiBreak = false,
  ): void {
    const palette = kiBreak
      ? [0xffffff, 0xffe066, 0xff6b35, 0xffb703]
      : heavy
        ? [0xffffff, 0xffe48f, 0xffa630, 0xff7b29]
        : [0xffffff, 0xfff1b8, 0xffc857, 0xff9e3d];

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.25,
        y + (Math.random() - 0.5) * 0.25,
        z + (Math.random() - 0.5) * 0.25,
      );
      this.group.add(mesh);

      const spreadAngle = Math.atan2(dirZ, dirX) + (Math.random() - 0.5) * 2.2;
      const spd = (heavy ? 7.5 : 5.5) + Math.random() * (heavy ? 8.5 : 6.0);
      const vx = Math.cos(spreadAngle) * spd + (Math.random() - 0.5) * 2.4;
      const vy = 1.8 + Math.random() * (heavy ? 6.8 : 4.8);
      const vz = Math.sin(spreadAngle) * spd + (Math.random() - 0.5) * 2.4;

      _sparkLook.set(mesh.position.x + vx, mesh.position.y + vy, mesh.position.z + vz);
      mesh.lookAt(_sparkLook);

      const scaleBase = heavy ? 1.15 : 0.9;
      this.items.push({
        mesh,
        vx,
        vy,
        vz,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.2,
        gravity: 13.5,
        drag: 3.4,
        startScale: scaleBase + Math.random() * 0.45,
        endScale: 0.2,
        baseOpacity: 1,
        orientToVelocity: true,
        stretchX: 0.8,
        stretchY: 0.8,
        stretchZ: 1.5,
        endStretchX: 0.4,
        endStretchY: 0.4,
        endStretchZ: 0.35,
      });
    }
  }

  public spawnSlashFlashCut(
    x: number,
    y: number,
    z: number,
    tiltRad: number,
    facingYaw: number,
    heavy = false,
    kiBreak = false,
  ): void {
    const coreColor = 0xffffff;
    const haloColor = kiBreak ? 0xff5e36 : heavy ? 0xffbf47 : 0xffe49e;

    const layers = [
      { color: coreColor, sx: heavy ? 1.25 : 0.95, sy: heavy ? 0.95 : 0.72, maxLife: 0.13, opacity: 1.0 },
      { color: haloColor, sx: heavy ? 1.65 : 1.25, sy: heavy ? 1.45 : 1.05, maxLife: 0.17, opacity: 0.88 },
    ];

    for (const layer of layers) {
      const mat = new THREE.MeshBasicMaterial({
        color: layer.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: layer.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.flashGeo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.set(0, facingYaw, tiltRad);
      this.group.add(mesh);

      this.items.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
        maxLife: layer.maxLife,
        gravity: 0,
        drag: 0,
        startScale: 1,
        endScale: 1,
        baseOpacity: layer.opacity,
        stretchX: layer.sx * 0.45,
        stretchY: layer.sy * 1.15,
        stretchZ: 1,
        endStretchX: layer.sx * 1.45,
        endStretchY: layer.sy * 0.12,
        endStretchZ: 1,
      });
    }
  }

  public spawnOrigamiBurst(
    x: number,
    y: number,
    z: number,
    count = 14,
    includeRed = true,
  ): void {
    for (let i = 0; i < count; i++) {
      const isRed = includeRed && i % 3 === 0;
      const mat = new THREE.MeshStandardMaterial({
        color: isRed ? ORIGAMI_RED : ORIGAMI_WHITE,
        roughness: 0.85,
        side: THREE.DoubleSide,
        flatShading: true,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.group.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 5.5;
      this.items.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 3.2 + Math.random() * 5.2,
        vz: Math.sin(angle) * speed,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.5,
        gravity: 11.5,
        drag: 2.2,
        startScale: 0.85 + Math.random() * 0.75,
        endScale: 0.15,
        baseOpacity: 1,
      });
    }
  }

  public spawnUnfoldBlossom(x: number, y: number, z: number): void {
    // Golden-white expanding paper ring + floating square origami sheets
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf4c95d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(x, 0.16, z);
    ring.rotation.x = -Math.PI / 2;
    this.group.add(ring);

    this.items.push({
      mesh: ring,
      vx: 0,
      vy: 0.4,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 2.5,
      life: 0,
      maxLife: 0.55,
      gravity: 0,
      drag: 0,
      startScale: 0.7,
      endScale: 3.1,
      baseOpacity: 0.95,
    });

    this.spawnOrigamiBurst(x, y, z, 18, false);
  }

  public spawnSmokePuff(x: number, y: number, z: number, count = 14, colorHex = 0x2f2b28): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 4 === 0 ? 0xe6dfd0 : colorHex,
        transparent: true,
        opacity: 0.72,
      });
      const mesh = new THREE.Mesh(this.sphereGeo, mat);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.8,
        y + Math.random() * 0.4,
        z + (Math.random() - 0.5) * 0.8,
      );
      this.group.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 3.8;
      this.items.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 1.0 + Math.random() * 2.2,
        vz: Math.sin(angle) * spd,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
        gravity: -0.6,
        drag: 2.5,
        startScale: 1.1 + Math.random() * 1.4,
        endScale: 2.8,
        baseOpacity: 0.72,
      });
    }
  }

  public spawnSmokeZoneWisps(cx: number, y: number, cz: number, radius = 5.0, count = 4): void {
    const palette = [0x1f1c1a, 0x2d2824, 0x3b3531, 0x4c453f];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sphereGeo, mat);
      const r = Math.sqrt(Math.random()) * radius * 0.92;
      const theta = Math.random() * Math.PI * 2;
      mesh.position.set(
        cx + Math.cos(theta) * r,
        y + 0.15 + Math.random() * 0.55,
        cz + Math.sin(theta) * r,
      );
      this.group.add(mesh);

      const swirlAngle = theta + Math.PI * 0.5;
      const swirlSpd = 0.6 + Math.random() * 1.1;
      this.items.push({
        mesh,
        vx: Math.cos(swirlAngle) * swirlSpd,
        vy: 0.55 + Math.random() * 0.75,
        vz: Math.sin(swirlAngle) * swirlSpd,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.55,
        gravity: -0.18,
        drag: 1.4,
        startScale: 2.1 + Math.random() * 1.4,
        endScale: 4.4 + Math.random() * 1.2,
        baseOpacity: 0.56,
      });
    }
  }

  public spawnShockRing(x: number, y: number, z: number, colorHex = 0xc9402b): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const ring = new THREE.Mesh(this.ringGeo, mat);
    ring.position.set(x, y, z);
    ring.rotation.x = -Math.PI / 2;
    this.group.add(ring);

    this.items.push({
      mesh: ring,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      life: 0,
      maxLife: 0.42,
      gravity: 0,
      drag: 0,
      startScale: 0.6,
      endScale: 3.4,
      baseOpacity: 0.9,
    });
  }

  public update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.items.splice(i, 1);
        continue;
      }

      const t = p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vz *= damp;

      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.14, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;

      if (p.orientToVelocity) {
        _sparkLook.set(
          p.mesh.position.x + p.vx,
          p.mesh.position.y + p.vy,
          p.mesh.position.z + p.vz,
        );
        p.mesh.lookAt(_sparkLook);
      } else {
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.y += p.ry * dt;
        p.mesh.rotation.z += p.rz * dt;
      }

      const s = THREE.MathUtils.lerp(p.startScale, p.endScale, t);
      if (p.stretchX !== undefined || p.stretchY !== undefined || p.stretchZ !== undefined) {
        const sx = THREE.MathUtils.lerp(p.stretchX ?? 1, p.endStretchX ?? p.stretchX ?? 1, t);
        const sy = THREE.MathUtils.lerp(p.stretchY ?? 1, p.endStretchY ?? p.stretchY ?? 1, t);
        const sz = THREE.MathUtils.lerp(p.stretchZ ?? 1, p.endStretchZ ?? p.stretchZ ?? 1, t);
        p.mesh.scale.set(s * sx, s * sy, s * sz);
      } else {
        p.mesh.scale.setScalar(s);
      }

      const mat = p.mesh.material as THREE.Material & { opacity: number };
      mat.opacity = p.baseOpacity * (1 - t * t);
    }
  }

  public clear(): void {
    for (const p of this.items) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.items.length = 0;
  }

  public dispose(): void {
    this.clear();
    this.shardGeo.dispose();
    this.sphereGeo.dispose();
    this.ringGeo.dispose();
    this.sparkGeo.dispose();
    this.flashGeo.dispose();
  }
}
