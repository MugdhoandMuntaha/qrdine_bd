import * as THREE from 'three';
import { Easing, ThreeGameEngine } from '@/lib/game-engine/ThreeGameEngine';
import {
  getTableFeltTexture,
  getUnoCardBackTexture,
  getUnoCardFrontTexture,
} from '@/lib/game-engine/unoCardTextures';
import type { UnoColor, UnoGameState } from './unoEngine';

export type UnoCameraPreset = 'table' | 'overhead' | 'dramatic';

const COLOR_HEX: Record<UnoColor, number> = {
  red: 0xe12d21,
  yellow: 0xf2b90f,
  green: 0x16a34a,
  blue: 0x2563eb,
};

const CAMERA_PRESETS: Record<
  UnoCameraPreset,
  { pos: [number, number, number]; look: [number, number, number] }
> = {
  table: { pos: [0, 6.2, 6.6], look: [0, 0.15, -0.35] },
  overhead: { pos: [0, 9.6, 2.1], look: [0, 0, -0.2] },
  dramatic: { pos: [0, 3.6, 7.2], look: [0, 0.45, -0.6] },
};

const CARD_W = 1.28;
const CARD_H = 1.92;
const CARD_T = 0.032;

export class Uno3DScene {
  readonly engine: ThreeGameEngine;

  private activeColorLight: THREE.PointLight;
  private directionRingGroup = new THREE.Group();
  private directionRingMat: THREE.MeshStandardMaterial;
  private drawPileGroup = new THREE.Group();
  private discardPileGroup = new THREE.Group();
  private opponentsGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private drawPileTopCard: THREE.Mesh | null = null;
  private drawHover = false;

  private cardGeo: THREE.BoxGeometry;
  private cardBackMat: THREE.MeshStandardMaterial;
  private cardEdgeMat: THREE.MeshStandardMaterial;

  private lastMoveSeq = -1;
  private direction: 1 | -1 = 1;
  private drawInteractable = false;
  private onDrawClick: (() => void) | null = null;
  private removeUpdate: () => void;

  constructor(
    container: HTMLElement,
    opts: {
      tableVariant: 'crimson' | 'emerald' | 'warm';
      onDrawClick?: () => void;
    }
  ) {
    this.onDrawClick = opts.onDrawClick ?? null;

    this.engine = new ThreeGameEngine(container, {
      fov: 40,
      cameraPosition: CAMERA_PRESETS.table.pos,
      cameraLookAt: CAMERA_PRESETS.table.look,
      alpha: true,
      parallax: true,
    });

    const { scene } = this.engine;

    // Shared card geometry & cached-texture back material
    this.cardGeo = new THREE.BoxGeometry(CARD_W, CARD_T, CARD_H);
    this.cardEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xf4f4f5,
      roughness: 0.45,
      metalness: 0.05,
    });
    this.cardBackMat = new THREE.MeshStandardMaterial({
      map: getUnoCardBackTexture(),
      roughness: 0.32,
      metalness: 0.08,
    });

    // Lighting rig
    const hemi = new THREE.HemisphereLight(0xfff7ed, 0x2a120d, 0.85);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(4.5, 10, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 25;
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.bias = -0.0008;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xffd6a5, 0.42);
    fill.position.set(-5, 4, -4);
    scene.add(fill);

    this.activeColorLight = new THREE.PointLight(0xe12d21, 1.6, 11);
    this.activeColorLight.position.set(0, 1.75, 0);
    scene.add(this.activeColorLight);

    // Round tabletop felt
    const feltGeo = new THREE.CylinderGeometry(4.35, 4.45, 0.28, 56);
    const feltMat = new THREE.MeshStandardMaterial({
      map: getTableFeltTexture(opts.tableVariant),
      roughness: 0.92,
      metalness: 0.02,
    });
    const felt = new THREE.Mesh(feltGeo, feltMat);
    felt.position.y = -0.14;
    felt.receiveShadow = true;
    scene.add(felt);

    // Walnut wood outer rail
    const railGeo = new THREE.TorusGeometry(4.42, 0.28, 18, 64);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x3f2314,
      roughness: 0.42,
      metalness: 0.14,
    });
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 0.06;
    rail.castShadow = true;
    rail.receiveShadow = true;
    scene.add(rail);

    // Brass inlay trim ring
    const trimGeo = new THREE.TorusGeometry(4.12, 0.035, 10, 64);
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xf6b93b,
      roughness: 0.3,
      metalness: 0.78,
    });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.02;
    scene.add(trim);

    // Floating directional turn ring
    this.directionRingMat = new THREE.MeshStandardMaterial({
      color: 0xe12d21,
      emissive: 0xe12d21,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.45,
      transparent: true,
      opacity: 0.85,
    });
    const torusGeo = new THREE.TorusGeometry(2.68, 0.032, 10, 64);
    const torus = new THREE.Mesh(torusGeo, this.directionRingMat);
    torus.rotation.x = Math.PI / 2;
    this.directionRingGroup.add(torus);

    // 4 directional orbiting arrow cones
    const arrowGeo = new THREE.ConeGeometry(0.11, 0.26, 8);
    for (let i = 0; i < 4; i += 1) {
      const angle = (i * Math.PI) / 2;
      const cone = new THREE.Mesh(arrowGeo, this.directionRingMat);
      cone.position.set(Math.cos(angle) * 2.68, 0, Math.sin(angle) * 2.68);
      cone.rotation.z = Math.PI / 2;
      cone.rotation.y = -angle;
      cone.userData.arrowAngle = angle;
      this.directionRingGroup.add(cone);
    }
    this.directionRingGroup.position.y = 0.06;
    scene.add(this.directionRingGroup);

    // Card groups
    this.drawPileGroup.position.set(-1.12, 0, -0.05);
    this.drawPileGroup.name = 'draw_pile';
    this.discardPileGroup.position.set(1.12, 0, -0.05);
    scene.add(this.drawPileGroup, this.discardPileGroup, this.opponentsGroup, this.fxGroup);

    this.engine.onHover((obj) => {
      this.drawHover = Boolean(obj && obj.name === 'draw_pile' && this.drawInteractable);
    });

    this.engine.onPick((obj) => {
      if (obj.name === 'draw_pile' && this.drawInteractable) {
        this.onDrawClick?.();
      }
    });

    this.removeUpdate = this.engine.onUpdate((dt, elapsed) => {
      this.directionRingGroup.rotation.y += dt * (this.direction === 1 ? -0.58 : 0.58);
      this.directionRingGroup.position.y = 0.06 + Math.sin(elapsed * 2.2) * 0.025;

      // Subtle floating hover on draw pile top card
      if (this.drawPileTopCard) {
        const baseY = (this.drawPileTopCard.userData.baseY as number) || 0.2;
        const targetY = baseY + (this.drawHover ? 0.22 + Math.sin(elapsed * 6) * 0.04 : 0);
        this.drawPileTopCard.position.y +=
          (targetY - this.drawPileTopCard.position.y) * Math.min(1, dt * 12);
      }

      // Gentle bob on active opponent highlight ring
      this.opponentsGroup.children.forEach((child) => {
        const halo = child.getObjectByName('turn_halo');
        if (halo) {
          halo.rotation.z += dt * 1.4;
          const s = 1 + Math.sin(elapsed * 5.2) * 0.06;
          halo.scale.set(s, s, 1);
        }
      });
    });
  }

  setCameraPreset(preset: UnoCameraPreset): void {
    const cfg = CAMERA_PRESETS[preset];
    this.engine.moveCameraTo(cfg.pos, cfg.look, 0.55);
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children.pop()!;
      if (child instanceof THREE.Mesh) {
        // Keep shared cardGeo / cached materials alive
        if (child.geometry !== this.cardGeo) {
          child.geometry?.dispose();
        }
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m !== this.cardBackMat && m !== this.cardEdgeMat && m !== this.directionRingMat) {
            m.dispose();
          }
        }
      } else if (child instanceof THREE.Group) {
        this.clearGroup(child);
      }
    }
  }

  private createFrontCardMesh(color: UnoColor | 'wild', value: UnoGameState['discardPile'][number]['value']): THREE.Mesh {
    const frontMat = new THREE.MeshStandardMaterial({
      map: getUnoCardFrontTexture(color, value),
      roughness: 0.28,
      metalness: 0.06,
    });
    const mats = [
      this.cardEdgeMat,
      this.cardEdgeMat,
      frontMat,
      this.cardBackMat,
      this.cardEdgeMat,
      this.cardEdgeMat,
    ];
    const mesh = new THREE.Mesh(this.cardGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private createBackCardMesh(): THREE.Mesh {
    const mats = [
      this.cardEdgeMat,
      this.cardEdgeMat,
      this.cardBackMat,
      this.cardBackMat,
      this.cardEdgeMat,
      this.cardEdgeMat,
    ];
    const mesh = new THREE.Mesh(this.cardGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private getSeatWorldPos(seatIndex: number, viewerIndex: number, playerCount: number): THREE.Vector3 {
    const rel = (seatIndex - viewerIndex + playerCount) % playerCount;
    if (rel === 0) return new THREE.Vector3(0, 0.55, 3.85);
    if (playerCount === 2) return new THREE.Vector3(0, 0.45, -3.15);
    if (playerCount === 3) {
      return rel === 1
        ? new THREE.Vector3(-2.65, 0.45, -2.1)
        : new THREE.Vector3(2.65, 0.45, -2.1);
    }
    if (rel === 1) return new THREE.Vector3(-3.35, 0.45, -0.35);
    if (rel === 2) return new THREE.Vector3(0, 0.45, -3.15);
    return new THREE.Vector3(3.35, 0.45, -0.35);
  }

  private spawnFlyingCard(
    from: THREE.Vector3,
    to: THREE.Vector3,
    card: UnoGameState['discardPile'][number] | null
  ): void {
    const mesh = card
      ? this.createFrontCardMesh(card.color, card.value)
      : this.createBackCardMesh();
    mesh.position.copy(from);
    mesh.scale.setScalar(0.92);
    this.fxGroup.add(mesh);

    const midY = Math.max(from.y, to.y) + 1.8;
    const targetRotY = (Math.random() - 0.5) * 0.42;

    this.engine.addTween({
      duration: 0.42,
      ease: Easing.easeOutCubic,
      onUpdate: (p) => {
        mesh.position.x = THREE.MathUtils.lerp(from.x, to.x, p);
        mesh.position.z = THREE.MathUtils.lerp(from.z, to.z, p);
        // Parabolic arc
        const linearY = THREE.MathUtils.lerp(from.y, to.y, p);
        mesh.position.y = linearY + Math.sin(p * Math.PI) * (midY - linearY);
        mesh.rotation.y = targetRotY * p + (1 - p) * 0.6;
        mesh.rotation.x = Math.sin(p * Math.PI) * 0.35;
        mesh.scale.setScalar(THREE.MathUtils.lerp(0.88, 1, p));
      },
      onComplete: () => {
        this.fxGroup.remove(mesh);
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m !== this.cardBackMat && m !== this.cardEdgeMat) m.dispose();
        }
      },
    });
  }

  syncState(state: UnoGameState, viewerIndex: number, canDrawNow: boolean): void {
    this.direction = state.direction;
    this.drawInteractable = canDrawNow;

    // Update active color rim lighting & ring
    const hex = COLOR_HEX[state.activeColor];
    this.activeColorLight.color.setHex(hex);
    this.directionRingMat.color.setHex(hex);
    this.directionRingMat.emissive.setHex(hex);

    // Orient arrows to match direction
    this.directionRingGroup.children.forEach((child) => {
      if (child.userData.arrowAngle !== undefined) {
        const angle = child.userData.arrowAngle as number;
        child.rotation.z = this.direction === 1 ? -Math.PI / 2 : Math.PI / 2;
        child.rotation.y = -angle;
      }
    });

    // Rebuild 3D Draw Pile height proportional to deck count
    this.clearGroup(this.drawPileGroup);
    const layers = Math.max(1, Math.min(14, Math.ceil(state.drawPile.length / 7)));
    let topMesh: THREE.Mesh | null = null;
    for (let i = 0; i < layers; i += 1) {
      const m = this.createBackCardMesh();
      const y = i * (CARD_T + 0.008) + CARD_T / 2;
      m.position.set(0, y, 0);
      m.rotation.y = (i % 3 - 1) * 0.015;
      m.userData.baseY = y;
      this.drawPileGroup.add(m);
      topMesh = m;
    }
    this.drawPileTopCard = topMesh;
    this.engine.setInteractiveObjects(canDrawNow ? [this.drawPileGroup] : []);

    // Rebuild 3D Discard Pile (up to top 6 cards)
    this.clearGroup(this.discardPileGroup);
    const slice = state.discardPile.slice(-6);
    slice.forEach((card, idx) => {
      const m = this.createFrontCardMesh(card.color, card.value);
      const y = idx * (CARD_T + 0.012) + CARD_T / 2;
      // Deterministic slight angle scatter so each card looks naturally tossed
      const seed = (card.id.charCodeAt(card.id.length - 1) + idx * 17) % 11;
      const angle = ((seed - 5) / 5) * 0.24;
      m.position.set((seed - 5) * 0.008, y, ((seed * 3) % 7 - 3) * 0.008);
      m.rotation.y = idx === slice.length - 1 ? angle * 0.6 : angle;
      this.discardPileGroup.add(m);
    });

    // Rebuild 3D Opponent card fans around table
    this.clearGroup(this.opponentsGroup);
    const totalPlayers = state.players.length;
    for (let offset = 1; offset < totalPlayers; offset += 1) {
      const seatIdx = (viewerIndex + offset) % totalPlayers;
      const p = state.players[seatIdx];
      const seatPos = this.getSeatWorldPos(seatIdx, viewerIndex, totalPlayers);
      const seatGroup = new THREE.Group();
      seatGroup.position.set(seatPos.x, 0.05, seatPos.z);
      // Face toward table center
      seatGroup.lookAt(0, 0.05, 0);

      // Turn spotlight halo ring
      if (state.currentPlayerIndex === seatIdx && state.phase === 'playing') {
        const haloGeo = new THREE.RingGeometry(0.9, 1.05, 32);
        const haloMat = new THREE.MeshBasicMaterial({
          color: 0xfde047,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        });
        const halo = new THREE.Mesh(haloGeo, haloMat);
        halo.name = 'turn_halo';
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.02;
        seatGroup.add(halo);
      }

      // Fanned 3D card backs (up to 7 visual cards)
      const shown = Math.min(7, p.hand.length);
      for (let i = 0; i < shown; i += 1) {
        const cm = this.createBackCardMesh();
        const t = shown === 1 ? 0 : i / (shown - 1) - 0.5;
        cm.scale.setScalar(0.56);
        cm.position.set(t * 0.85, 0.36 + i * 0.008, -Math.abs(t) * 0.14);
        cm.rotation.x = Math.PI * 0.44;
        cm.rotation.z = -t * 0.55;
        seatGroup.add(cm);
      }

      this.opponentsGroup.add(seatGroup);
    }

    // Trigger flying card & FX on moveSeq changes
    if (this.lastMoveSeq !== -1 && state.moveSeq !== this.lastMoveSeq) {
      const topCard = state.discardPile[state.discardPile.length - 1];
      if (state.lastActionTone === 'win') {
        this.engine.spawnBurst(new THREE.Vector3(0, 1.4, 0), undefined, 46, 5.6);
        this.engine.shake(0.18, 0.35);
      } else if (state.lastActionTone === 'uno') {
        this.engine.spawnBurst(
          new THREE.Vector3(1.12, 0.9, -0.05),
          [0xfde047, 0xe12d21, 0xffffff],
          26,
          4.2
        );
      } else if (state.lastActionTone === 'penalty') {
        this.engine.shake(0.15, 0.28);
        this.engine.spawnBurst(
          new THREE.Vector3(1.12, 0.65, -0.05),
          [0xe12d21, 0xff943b, 0xfde047],
          18,
          3.4
        );
      }

      if (state.statusMessage.includes('drew')) {
        const to = this.getSeatWorldPos(state.currentPlayerIndex, viewerIndex, totalPlayers);
        this.spawnFlyingCard(new THREE.Vector3(-1.12, 0.5, -0.05), to, null);
      } else if (topCard) {
        const approxFrom = this.getSeatWorldPos(
          (state.currentPlayerIndex - state.direction + totalPlayers) % totalPlayers,
          viewerIndex,
          totalPlayers
        );
        this.spawnFlyingCard(approxFrom, new THREE.Vector3(1.12, 0.38, -0.05), topCard);
      }
    }
    this.lastMoveSeq = state.moveSeq;
  }

  dispose(): void {
    this.removeUpdate();
    this.clearGroup(this.drawPileGroup);
    this.clearGroup(this.discardPileGroup);
    this.clearGroup(this.opponentsGroup);
    this.clearGroup(this.fxGroup);
    this.cardGeo.dispose();
    this.cardBackMat.dispose();
    this.cardEdgeMat.dispose();
    this.directionRingMat.dispose();
    this.engine.dispose();
  }
}
