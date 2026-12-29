import * as THREE from 'three';
import { ThreeGameEngine } from '@/lib/game-engine/ThreeGameEngine';

interface LayerStyle {
  name: string;
  color: number;
  height: number;
  roughness: number;
}

const BURGER_LAYERS: LayerStyle[] = [
  { name: 'Grilled Patty', color: 0x5c2c16, height: 0.34, roughness: 0.85 },
  { name: 'Melted Cheddar', color: 0xf59e0b, height: 0.14, roughness: 0.35 },
  { name: 'Crisp Lettuce', color: 0x22c55e, height: 0.18, roughness: 0.72 },
  { name: 'Fresh Tomato', color: 0xef4444, height: 0.2, roughness: 0.28 },
  { name: 'Crispy Chicken', color: 0xd97706, height: 0.3, roughness: 0.78 },
  { name: 'Creamy Mayo', color: 0xfef3c7, height: 0.14, roughness: 0.3 },
  { name: 'Onion Crunch', color: 0xe9d5ff, height: 0.18, roughness: 0.5 },
  { name: 'Brioche Bun', color: 0xc27834, height: 0.34, roughness: 0.62 },
];

interface StackedSlab {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  h: number;
}

interface FallingSlice {
  mesh: THREE.Mesh;
  vy: number;
  vx: number;
  vz: number;
  rx: number;
  rz: number;
  life: number;
}

export interface BurgerStackEvent {
  type: 'score' | 'perfect' | 'miss' | 'reset';
  score: number;
  streak: number;
  layerName: string;
}

export class BurgerStack3DScene {
  readonly engine: ThreeGameEngine;

  private stackGroup = new THREE.Group();
  private sliceGroup = new THREE.Group();
  private stack: StackedSlab[] = [];
  private slices: FallingSlice[] = [];
  private mover: THREE.Mesh | null = null;

  private axis: 'x' | 'z' = 'x';
  private moveDir = 1;
  private moveSpeed = 3.2;
  private moveRange = 3.35;
  private currentY = 0;
  private currentW = 2.6;
  private currentD = 2.6;

  private playing = false;
  private score = 0;
  private streak = 0;
  private removeUpdate: () => void;
  private onEvent: (ev: BurgerStackEvent) => void;

  constructor(container: HTMLElement, onEvent: (ev: BurgerStackEvent) => void) {
    this.onEvent = onEvent;

    this.engine = new ThreeGameEngine(container, {
      fov: 42,
      cameraPosition: [5.4, 4.6, 5.4],
      cameraLookAt: [0, 1.0, 0],
      alpha: true,
      parallax: false,
    });

    const { scene } = this.engine;

    const hemi = new THREE.HemisphereLight(0xfff7ed, 0x3b1f10, 0.92);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(6, 12, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xff943b, 0.5);
    rim.position.set(-5, 4, -5);
    scene.add(rim);

    // Cafe wooden serving board
    const boardGeo = new THREE.CylinderGeometry(3.2, 3.3, 0.24, 42);
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x4b2615,
      roughness: 0.58,
      metalness: 0.08,
    });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.y = -0.12;
    board.receiveShadow = true;
    scene.add(board);

    scene.add(this.stackGroup, this.sliceGroup);

    this.buildBaseBun();

    this.removeUpdate = this.engine.onUpdate((dt) => {
      // Animate moving layer
      if (this.playing && this.mover) {
        if (this.axis === 'x') {
          this.mover.position.x += this.moveDir * this.moveSpeed * dt;
          if (this.mover.position.x > this.moveRange) {
            this.mover.position.x = this.moveRange;
            this.moveDir = -1;
          } else if (this.mover.position.x < -this.moveRange) {
            this.mover.position.x = -this.moveRange;
            this.moveDir = 1;
          }
        } else {
          this.mover.position.z += this.moveDir * this.moveSpeed * dt;
          if (this.mover.position.z > this.moveRange) {
            this.mover.position.z = this.moveRange;
            this.moveDir = -1;
          } else if (this.mover.position.z < -this.moveRange) {
            this.mover.position.z = -this.moveRange;
            this.moveDir = 1;
          }
        }
      }

      // Animate falling sliced overhang chunks
      for (let i = this.slices.length - 1; i >= 0; i -= 1) {
        const s = this.slices[i];
        s.life += dt;
        s.vy -= 14 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += s.rx * dt;
        s.mesh.rotation.z += s.rz * dt;
        if (s.life > 2.2) {
          this.sliceGroup.remove(s.mesh);
          s.mesh.geometry.dispose();
          (s.mesh.material as THREE.Material).dispose();
          this.slices.splice(i, 1);
        }
      }
    });
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }

  private buildBaseBun(): void {
    this.clearGroup(this.stackGroup);
    this.clearGroup(this.sliceGroup);
    this.stack = [];
    this.slices = [];
    this.mover = null;

    const baseH = 0.48;
    const baseW = 2.6;
    const baseD = 2.6;
    const geo = new THREE.BoxGeometry(baseW, baseH, baseD);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xc27834,
      roughness: 0.65,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, baseH / 2, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.stackGroup.add(mesh);

    this.stack.push({ mesh, x: 0, z: 0, w: baseW, d: baseD, y: baseH / 2, h: baseH });
    this.currentY = baseH;
    this.currentW = baseW;
    this.currentD = baseD;
    this.engine.moveCameraTo([5.4, 4.4, 5.4], [0, 0.85, 0], 0.45);
  }

  private spawnNextMover(): void {
    const style = BURGER_LAYERS[this.score % BURGER_LAYERS.length];
    const geo = new THREE.BoxGeometry(this.currentW, style.height, this.currentD);
    const mat = new THREE.MeshStandardMaterial({
      color: style.color,
      roughness: style.roughness,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const top = this.stack[this.stack.length - 1];
    this.axis = this.score % 2 === 0 ? 'x' : 'z';
    this.moveDir = this.score % 4 < 2 ? 1 : -1;
    const spawnOffset = this.moveDir === 1 ? -this.moveRange : this.moveRange;
    const y = this.currentY + style.height / 2;

    mesh.position.set(
      this.axis === 'x' ? spawnOffset : top.x,
      y,
      this.axis === 'z' ? spawnOffset : top.z
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.layerStyle = style;
    this.stackGroup.add(mesh);
    this.mover = mesh;

    this.moveSpeed = Math.min(6.4, 3.1 + this.score * 0.14);
    this.engine.moveCameraTo(
      [5.4, this.currentY + 4.1, 5.4],
      [top.x, Math.max(0.7, this.currentY - 0.15), top.z],
      0.4
    );
  }

  startGame(): void {
    this.buildBaseBun();
    this.score = 0;
    this.streak = 0;
    this.playing = true;
    this.onEvent({ type: 'reset', score: 0, streak: 0, layerName: 'Sesame Bun' });
    this.spawnNextMover();
  }

  dropLayer(): void {
    if (!this.playing || !this.mover) return;

    const top = this.stack[this.stack.length - 1];
    const mover = this.mover;
    const style = mover.userData.layerStyle as LayerStyle;

    const delta =
      this.axis === 'x' ? mover.position.x - top.x : mover.position.z - top.z;
    const absDelta = Math.abs(delta);
    const maxSize = this.axis === 'x' ? this.currentW : this.currentD;
    const overlap = maxSize - absDelta;

    // Complete miss -> Game Over
    if (overlap <= 0.05) {
      this.stackGroup.remove(mover);
      this.sliceGroup.add(mover);
      this.slices.push({
        mesh: mover,
        vy: -1,
        vx: this.axis === 'x' ? Math.sign(delta) * 1.4 : 0,
        vz: this.axis === 'z' ? Math.sign(delta) * 1.4 : 0,
        rx: (Math.random() - 0.5) * 4,
        rz: (Math.random() - 0.5) * 4,
        life: 0,
      });
      this.mover = null;
      this.playing = false;
      this.engine.shake(0.22, 0.36);
      this.onEvent({
        type: 'miss',
        score: this.score,
        streak: this.streak,
        layerName: style.name,
      });
      return;
    }

    const isPerfect = absDelta <= 0.14;
    let nextX = top.x;
    let nextZ = top.z;
    let nextW = this.currentW;
    let nextD = this.currentD;

    // Replace mover geometry with trimmed overlap slab
    this.stackGroup.remove(mover);
    mover.geometry.dispose();
    const mat = mover.material as THREE.MeshStandardMaterial;

    if (isPerfect) {
      this.streak += 1;
      const bonus = Math.min(0.18, 0.06);
      if (this.streak >= 3) {
        nextW = Math.min(2.6, nextW + bonus);
        nextD = Math.min(2.6, nextD + bonus);
      }
      this.engine.spawnBurst(
        new THREE.Vector3(top.x, this.currentY + style.height, top.z),
        [0xfde047, 0xff943b, 0x4ade80, 0xffffff],
        22,
        4.2
      );
    } else {
      this.streak = 0;
      const sliceSize = absDelta;
      if (this.axis === 'x') {
        nextW = overlap;
        nextX = top.x + delta / 2;
      } else {
        nextD = overlap;
        nextZ = top.z + delta / 2;
      }

      // Spawn falling overhang chunk
      const sliceGeo = new THREE.BoxGeometry(
        this.axis === 'x' ? sliceSize : this.currentW,
        style.height,
        this.axis === 'z' ? sliceSize : this.currentD
      );
      const sliceMat = mat.clone();
      const sliceMesh = new THREE.Mesh(sliceGeo, sliceMat);
      const sliceCenterOffset = Math.sign(delta) * (overlap / 2 + sliceSize / 2);
      sliceMesh.position.set(
        this.axis === 'x' ? nextX + sliceCenterOffset : top.x,
        this.currentY + style.height / 2,
        this.axis === 'z' ? nextZ + sliceCenterOffset : top.z
      );
      sliceMesh.castShadow = true;
      this.sliceGroup.add(sliceMesh);
      this.slices.push({
        mesh: sliceMesh,
        vy: 0.4,
        vx: this.axis === 'x' ? Math.sign(delta) * 1.9 : 0,
        vz: this.axis === 'z' ? Math.sign(delta) * 1.9 : 0,
        rx: this.axis === 'z' ? Math.sign(delta) * 4.5 : 0.6,
        rz: this.axis === 'x' ? -Math.sign(delta) * 4.5 : 0.6,
        life: 0,
      });
    }

    const placedGeo = new THREE.BoxGeometry(nextW, style.height, nextD);
    const placedMesh = new THREE.Mesh(placedGeo, mat);
    const placedY = this.currentY + style.height / 2;
    placedMesh.position.set(nextX, placedY, nextZ);
    placedMesh.castShadow = true;
    placedMesh.receiveShadow = true;
    this.stackGroup.add(placedMesh);

    this.stack.push({
      mesh: placedMesh,
      x: nextX,
      z: nextZ,
      w: nextW,
      d: nextD,
      y: placedY,
      h: style.height,
    });
    this.currentY += style.height;
    this.currentW = nextW;
    this.currentD = nextD;
    this.score += isPerfect ? 1 + Math.min(3, Math.floor(this.streak / 2)) : 1;
    this.mover = null;

    this.onEvent({
      type: isPerfect ? 'perfect' : 'score',
      score: this.score,
      streak: this.streak,
      layerName: style.name,
    });

    this.spawnNextMover();
  }

  dispose(): void {
    this.removeUpdate();
    this.clearGroup(this.stackGroup);
    this.clearGroup(this.sliceGroup);
    this.engine.dispose();
  }
}
