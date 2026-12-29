import * as THREE from 'three';
import { Easing, ThreeGameEngine } from '@/lib/game-engine/ThreeGameEngine';
import { getFoodMedallionTexture } from '@/lib/game-engine/foodTokenTextures';

export interface TicTacToeTokenVisual {
  id: string;
  emoji: string;
  name: string;
  imageUrl?: string | null;
}

type CellValue = 0 | 1 | null;

const CELL_SPACING = 1.68;

export class TicTacToe3DScene {
  readonly engine: ThreeGameEngine;

  private tiles: THREE.Mesh[] = [];
  private tileMats: THREE.MeshStandardMaterial[] = [];
  private tokenGroup = new THREE.Group();
  private winBeam: THREE.Mesh | null = null;
  private hoveredIdx: number | null = null;
  private currentBoard: CellValue[] = Array(9).fill(null);
  private canPlay = true;
  private winLine: number[] | null = null;
  private placedTokens = new Map<number, THREE.Mesh>();
  private tokenGeo: THREE.CylinderGeometry;
  private removeUpdate: () => void;

  private onCellPick: (index: number) => void;

  constructor(
    container: HTMLElement,
    opts: {
      themeVariant: 'crimson' | 'emerald' | 'warm';
      onCellPick: (index: number) => void;
    }
  ) {
    this.onCellPick = opts.onCellPick;

    this.engine = new ThreeGameEngine(container, {
      fov: 38,
      cameraPosition: [0, 7.6, 6.2],
      cameraLookAt: [0, 0, 0.15],
      alpha: true,
      parallax: true,
    });

    const { scene } = this.engine;

    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x3b2314, 0.9);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(4, 9, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0008;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xffb703, 0.45);
    rim.position.set(-4, 4, -5);
    scene.add(rim);

    // Cafe wooden serving tray base
    const trayColor =
      opts.themeVariant === 'emerald'
        ? 0x164e34
        : opts.themeVariant === 'warm'
          ? 0x5c2d16
          : 0x3e150e;
    const trayGeo = new THREE.BoxGeometry(5.65, 0.36, 5.65);
    const trayMat = new THREE.MeshStandardMaterial({
      color: trayColor,
      roughness: 0.48,
      metalness: 0.12,
    });
    const tray = new THREE.Mesh(trayGeo, trayMat);
    tray.position.y = -0.22;
    tray.receiveShadow = true;
    tray.castShadow = true;
    scene.add(tray);

    // Outer gold/cream rim rail
    const railMat = new THREE.MeshStandardMaterial({
      color: opts.themeVariant === 'emerald' ? 0xa3e635 : 0xff943b,
      roughness: 0.32,
      metalness: 0.55,
    });
    for (const cfg of [
      { pos: [0, 0.02, -2.76], size: [5.72, 0.16, 0.18] },
      { pos: [0, 0.02, 2.76], size: [5.72, 0.16, 0.18] },
      { pos: [-2.76, 0.02, 0], size: [0.18, 0.16, 5.72] },
      { pos: [2.76, 0.02, 0], size: [0.18, 0.16, 5.72] },
    ]) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.size[0], cfg.size[1], cfg.size[2]),
        railMat
      );
      m.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      m.castShadow = true;
      scene.add(m);
    }

    // 9 interactive beveled board tiles
    const tileGeo = new THREE.BoxGeometry(1.48, 0.16, 1.48);
    const tileBaseColor = opts.themeVariant === 'warm' ? 0xfdf9f5 : opts.themeVariant === 'emerald' ? 0xf0fdf4 : 0x7f2a20;

    for (let idx = 0; idx < 9; idx += 1) {
      const row = Math.floor(idx / 3);
      const col = idx % 3;
      const mat = new THREE.MeshStandardMaterial({
        color: tileBaseColor,
        roughness: 0.42,
        metalness: 0.08,
        emissive: 0x000000,
        emissiveIntensity: 0,
      });
      const tile = new THREE.Mesh(tileGeo, mat);
      tile.position.set((col - 1) * CELL_SPACING, -0.02, (row - 1) * CELL_SPACING);
      tile.receiveShadow = true;
      tile.castShadow = true;
      tile.userData.cellIndex = idx;
      scene.add(tile);
      this.tiles.push(tile);
      this.tileMats.push(mat);
    }

    this.tokenGeo = new THREE.CylinderGeometry(0.58, 0.62, 0.24, 36);
    scene.add(this.tokenGroup);

    this.engine.setInteractiveObjects(this.tiles);
    this.engine.onHover((obj) => {
      const idx = obj ? (obj.userData.cellIndex as number) : null;
      this.hoveredIdx = idx;
    });
    this.engine.onPick((obj) => {
      const idx = obj.userData.cellIndex as number;
      if (this.canPlay && this.currentBoard[idx] === null) {
        this.onCellPick(idx);
      }
    });

    this.removeUpdate = this.engine.onUpdate((dt, elapsed) => {
      this.tiles.forEach((tile, idx) => {
        const isWin = this.winLine?.includes(idx) ?? false;
        const isHover =
          this.canPlay && this.hoveredIdx === idx && this.currentBoard[idx] === null;
        const mat = this.tileMats[idx];
        if (isWin) {
          mat.emissive.setHex(0xfde047);
          mat.emissiveIntensity = 0.35 + Math.sin(elapsed * 6) * 0.14;
        } else if (isHover) {
          mat.emissive.setHex(0xff943b);
          mat.emissiveIntensity = 0.28;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
        const targetY = isHover ? 0.08 : -0.02;
        tile.position.y += (targetY - tile.position.y) * Math.min(1, dt * 14);
      });

      // Levitate & spin winning tokens
      if (this.winLine) {
        for (const idx of this.winLine) {
          const tok = this.placedTokens.get(idx);
          if (tok) {
            tok.position.y = 0.36 + Math.sin(elapsed * 4.5 + idx) * 0.09;
            tok.rotation.y += dt * 1.4;
          }
        }
      }
    });
  }

  private getCellPos(idx: number): THREE.Vector3 {
    const row = Math.floor(idx / 3);
    const col = idx % 3;
    return new THREE.Vector3((col - 1) * CELL_SPACING, 0.2, (row - 1) * CELL_SPACING);
  }

  private spawnToken(
    idx: number,
    player: 0 | 1,
    visual: TicTacToeTokenVisual
  ): void {
    const ringColor = player === 0 ? '#FF943B' : '#0C8FDE';
    const bgColor = player === 0 ? '#FFF7ED' : '#EFF6FF';
    const sideColor = player === 0 ? 0xea580c : 0x0284c7;

    const topTex = getFoodMedallionTexture({
      id: `${player}-${visual.id}`,
      emoji: visual.emoji,
      label: visual.name,
      ringColor,
      bgColor,
      imageUrl: visual.imageUrl,
    });

    const sideMat = new THREE.MeshStandardMaterial({
      color: sideColor,
      roughness: 0.32,
      metalness: 0.3,
    });
    const capMat = new THREE.MeshStandardMaterial({
      map: topTex,
      roughness: 0.28,
      metalness: 0.08,
    });

    const mesh = new THREE.Mesh(this.tokenGeo, [sideMat, capMat, sideMat]);
    const dest = this.getCellPos(idx);
    mesh.position.set(dest.x, 3.2, dest.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.player = player;
    this.tokenGroup.add(mesh);
    this.placedTokens.set(idx, mesh);

    this.engine.addTween({
      duration: 0.48,
      ease: Easing.easeOutBack,
      onUpdate: (p) => {
        mesh.position.y = THREE.MathUtils.lerp(3.2, dest.y, p);
        mesh.scale.setScalar(THREE.MathUtils.lerp(0.65, 1, p));
      },
    });
  }

  private removeWinBeam(): void {
    if (this.winBeam) {
      this.engine.scene.remove(this.winBeam);
      this.winBeam.geometry.dispose();
      (this.winBeam.material as THREE.Material).dispose();
      this.winBeam = null;
    }
  }

  syncBoard(opts: {
    board: CellValue[];
    tokens: [TicTacToeTokenVisual, TicTacToeTokenVisual];
    winLine: number[] | null;
    canPlay: boolean;
  }): void {
    this.canPlay = opts.canPlay;
    const isEmpty = opts.board.every((c) => c === null);

    if (isEmpty && this.placedTokens.size > 0) {
      for (const [, tok] of this.placedTokens) {
        this.tokenGroup.remove(tok);
        const mats = Array.isArray(tok.material) ? tok.material : [tok.material];
        mats.forEach((m) => m.dispose());
      }
      this.placedTokens.clear();
      this.removeWinBeam();
    }

    opts.board.forEach((val, idx) => {
      if (val !== null && !this.placedTokens.has(idx)) {
        this.spawnToken(idx, val, opts.tokens[val]);
      }
    });

    if (opts.winLine && !this.winLine) {
      const a = this.getCellPos(opts.winLine[0]);
      const c = this.getCellPos(opts.winLine[2]);
      const mid = new THREE.Vector3().addVectors(a, c).multiplyScalar(0.5);
      const len = a.distanceTo(c) + 0.9;
      const beamGeo = new THREE.BoxGeometry(len, 0.12, 0.2);
      const beamMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xfde047,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      });
      this.winBeam = new THREE.Mesh(beamGeo, beamMat);
      this.winBeam.position.set(mid.x, 0.62, mid.z);
      this.winBeam.rotation.y = -Math.atan2(c.z - a.z, c.x - a.x);
      this.engine.scene.add(this.winBeam);

      this.engine.spawnBurst(new THREE.Vector3(mid.x, 1.0, mid.z), undefined, 36, 4.8);
      this.engine.shake(0.14, 0.28);
    } else if (!opts.winLine && this.winLine) {
      this.removeWinBeam();
    }

    this.winLine = opts.winLine;
    this.currentBoard = [...opts.board];
  }

  dispose(): void {
    this.removeUpdate();
    this.removeWinBeam();
    for (const [, tok] of this.placedTokens) {
      const mats = Array.isArray(tok.material) ? tok.material : [tok.material];
      mats.forEach((m) => m.dispose());
    }
    this.placedTokens.clear();
    this.tokenGeo.dispose();
    this.engine.dispose();
  }
}
