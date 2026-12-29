import * as THREE from 'three';
import { Easing, ThreeGameEngine } from '@/lib/game-engine/ThreeGameEngine';
import {
  getGoalkeeperJerseyTexture,
  getJerseySleeveTexture,
  getJerseyTorsoTexture,
  getSoccerBallTexture,
  getStadiumPitchTexture,
  getTeamKit,
  type FootballTeamId,
} from '@/lib/game-engine/footballJerseyTextures';
import { DIVE_ZONE_COORDS, type DiveZone, type EvaluatedShot } from './penaltyEngine';

export type PenaltyCameraMode = 'broadcast' | 'striker_low' | 'keeper_pov';

const GOAL_Z = -8.5;
const GOAL_HALF_W = 2.8;
const GOAL_H = 2.35;
const GOAL_DEPTH = 1.85;
const BALL_SPOT_Z = 2.0;
const BALL_R = 0.21;

interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  torsoMat: THREE.MeshStandardMaterial;
  sleeveMat: THREE.MeshStandardMaterial;
  shortsMat: THREE.MeshStandardMaterial;
  socksMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  cleatsMat: THREE.MeshStandardMaterial;
}

const CAMERA_MODES: Record<
  PenaltyCameraMode,
  { pos: [number, number, number]; look: [number, number, number] }
> = {
  broadcast: { pos: [0, 2.75, 7.2], look: [0, 1.05, GOAL_Z + 1.5] },
  striker_low: { pos: [0.35, 1.7, 6.2], look: [0, 1.25, GOAL_Z] },
  keeper_pov: { pos: [0, 2.45, -11.4], look: [0, 1.0, 2.4] },
};

export class PenaltyShootout3DScene {
  readonly engine: ThreeGameEngine;

  private striker: PlayerRig;
  private keeper: PlayerRig;
  private ball: THREE.Mesh;
  private aimPlane: THREE.Mesh;
  private aimRing: THREE.Group;
  private backNetGeo: THREE.PlaneGeometry;
  private backNetBasePos: Float32Array;
  private crowdPoints: THREE.Points;

  private cameraMode: PenaltyCameraMode = 'broadcast';
  private animating = false;
  private aimTarget = { x: 0, y: 0.48 };
  private showAim = true;
  private rippleTime = 0;
  private rippleCenter = new THREE.Vector3(0, 1.2, GOAL_Z - GOAL_DEPTH);
  private removeUpdate: () => void;
  private onAimChange: ((aimX: number, aimY: number) => void) | null = null;
  private goalHitBound = false;
  private boundMove: (e: PointerEvent) => void;
  private boundDown: (e: PointerEvent) => void;

  constructor(
    container: HTMLElement,
    opts: {
      playerTeamId: FootballTeamId;
      opponentTeamId: FootballTeamId;
      onAimChange?: (aimX: number, aimY: number) => void;
    }
  ) {
    this.onAimChange = opts.onAimChange ?? null;

    this.engine = new ThreeGameEngine(container, {
      fov: 44,
      cameraPosition: CAMERA_MODES.broadcast.pos,
      cameraLookAt: CAMERA_MODES.broadcast.look,
      alpha: false,
      background: 0x071226,
      parallax: false,
    });

    const { scene } = this.engine;
    scene.fog = new THREE.FogExp2(0x071226, 0.017);

    // Night Stadium Lighting
    const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x0e3b1e, 0.78);
    scene.add(hemi);

    const sun1 = new THREE.DirectionalLight(0xfffbeb, 1.45);
    sun1.position.set(10, 18, 9);
    sun1.castShadow = true;
    sun1.shadow.mapSize.set(1024, 1024);
    sun1.shadow.camera.left = -12;
    sun1.shadow.camera.right = 12;
    sun1.shadow.camera.top = 12;
    sun1.shadow.camera.bottom = -12;
    sun1.shadow.bias = -0.0008;
    scene.add(sun1);

    const floodL = new THREE.PointLight(0xdbeafe, 2.2, 40);
    floodL.position.set(-14, 12, -10);
    scene.add(floodL);

    const floodR = new THREE.PointLight(0xdbeafe, 2.2, 40);
    floodR.position.set(14, 12, -10);
    scene.add(floodR);

    // Striped Stadium Grass Pitch
    const pitchGeo = new THREE.PlaneGeometry(34, 34);
    const pitchMat = new THREE.MeshStandardMaterial({
      map: getStadiumPitchTexture(),
      roughness: 0.9,
      metalness: 0.02,
    });
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0, -2.5);
    pitch.receiveShadow = true;
    scene.add(pitch);

    // Goal Frame (posts, crossbar, back supports)
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.25,
    });
    const postGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_H, 16);
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-GOAL_HALF_W, GOAL_H / 2, GOAL_Z);
    leftPost.castShadow = true;
    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(GOAL_HALF_W, GOAL_H / 2, GOAL_Z);
    rightPost.castShadow = true;

    const barGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_HALF_W * 2 + 0.16, 16);
    const crossbar = new THREE.Mesh(barGeo, postMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, GOAL_H, GOAL_Z);
    crossbar.castShadow = true;
    scene.add(leftPost, rightPost, crossbar);

    // Back stanchions
    const stanchionGeo = new THREE.CylinderGeometry(0.05, 0.05, GOAL_DEPTH, 8);
    for (const sx of [-GOAL_HALF_W, GOAL_HALF_W]) {
      const topBar = new THREE.Mesh(stanchionGeo, postMat);
      topBar.rotation.x = Math.PI / 2;
      topBar.position.set(sx, GOAL_H, GOAL_Z - GOAL_DEPTH / 2);
      const backLeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, GOAL_H, 8),
        postMat
      );
      backLeg.position.set(sx, GOAL_H / 2, GOAL_Z - GOAL_DEPTH);
      scene.add(topBar, backLeg);
    }

    // Translucent 3D Ripple Net
    const netMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });
    this.backNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_H, 16, 10);
    this.backNetBasePos = new Float32Array(this.backNetGeo.attributes.position.array);
    const backNet = new THREE.Mesh(this.backNetGeo, netMat);
    backNet.position.set(0, GOAL_H / 2, GOAL_Z - GOAL_DEPTH);
    scene.add(backNet);

    const sideNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_H, 8, 8);
    const leftNet = new THREE.Mesh(sideNetGeo, netMat);
    leftNet.rotation.y = Math.PI / 2;
    leftNet.position.set(-GOAL_HALF_W, GOAL_H / 2, GOAL_Z - GOAL_DEPTH / 2);
    const rightNet = new THREE.Mesh(sideNetGeo, netMat);
    rightNet.rotation.y = -Math.PI / 2;
    rightNet.position.set(GOAL_HALF_W, GOAL_H / 2, GOAL_Z - GOAL_DEPTH / 2);
    const topNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH, 14, 6);
    const topNet = new THREE.Mesh(topNetGeo, netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, GOAL_H, GOAL_Z - GOAL_DEPTH / 2);
    scene.add(leftNet, rightNet, topNet);

    // Glowing LED Perimeter Boards
    const adGeo = new THREE.PlaneGeometry(24, 0.9);
    const adMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    });
    const adBoard = new THREE.Mesh(adGeo, adMat);
    adBoard.position.set(0, 0.45, GOAL_Z - 3.6);
    scene.add(adBoard);

    // Stadium Tiered Backdrop + Animated Cheering Crowd
    const standMat = new THREE.MeshStandardMaterial({ color: 0x0b152b, roughness: 0.9 });
    const stand = new THREE.Mesh(new THREE.BoxGeometry(30, 8, 4), standMat);
    stand.position.set(0, 4, GOAL_Z - 7.5);
    scene.add(stand);

    const crowdCount = 480;
    const crowdPos = new Float32Array(crowdCount * 3);
    const crowdCol = new Float32Array(crowdCount * 3);
    const palette = [0xf8fafc, 0x38bdf8, 0xfacc15, 0xef4444, 0x22c55e, 0xff943b];
    const tmpCol = new THREE.Color();
    for (let i = 0; i < crowdCount; i += 1) {
      crowdPos[i * 3] = (Math.random() - 0.5) * 26;
      crowdPos[i * 3 + 1] = 1.2 + Math.random() * 5.8;
      crowdPos[i * 3 + 2] = GOAL_Z - 5.2 - Math.random() * 0.6;
      tmpCol.setHex(palette[i % palette.length]);
      crowdCol[i * 3] = tmpCol.r;
      crowdCol[i * 3 + 1] = tmpCol.g;
      crowdCol[i * 3 + 2] = tmpCol.b;
    }
    const crowdGeo = new THREE.BufferGeometry();
    crowdGeo.setAttribute('position', new THREE.BufferAttribute(crowdPos, 3));
    crowdGeo.setAttribute('color', new THREE.BufferAttribute(crowdCol, 3));
    const crowdMat = new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
    });
    this.crowdPoints = new THREE.Points(crowdGeo, crowdMat);
    scene.add(this.crowdPoints);

    // 4 Stadium Floodlight Towers
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    for (const [tx, tz] of [
      [-12, -13],
      [12, -13],
      [-13, 8],
      [13, 8],
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 12, 8), towerMat);
      pole.position.set(tx, 6, tz);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.7, 0.25), lampMat);
      lamp.position.set(tx, 12, tz);
      lamp.lookAt(0, 0, -2);
      scene.add(pole, lamp);
    }

    // Invisible Aiming Plane across goal mouth for raycasting
    this.aimPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(GOAL_HALF_W * 2.3, GOAL_H * 1.3),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.aimPlane.position.set(0, GOAL_H * 0.56, GOAL_Z + 0.08);
    scene.add(this.aimPlane);

    // Glowing 3D Aim Reticle Ring
    this.aimRing = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide });
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.34, 28), ringMat);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), ringMat);
    this.aimRing.add(outer, inner);
    this.aimRing.position.set(0, GOAL_H * 0.48, GOAL_Z + 0.14);
    scene.add(this.aimRing);

    // Match Ball
    const ballGeo = new THREE.SphereGeometry(BALL_R, 24, 20);
    const ballMat = new THREE.MeshStandardMaterial({
      map: getSoccerBallTexture(),
      roughness: 0.28,
      metalness: 0.05,
    });
    this.ball = new THREE.Mesh(ballGeo, ballMat);
    this.ball.position.set(0, BALL_R, BALL_SPOT_Z);
    this.ball.castShadow = true;
    scene.add(this.ball);

    // Articulated Striker & Goalkeeper Rigs
    this.striker = this.buildPlayerRig();
    this.keeper = this.buildPlayerRig();
    scene.add(this.striker.root, this.keeper.root);

    this.applyKits(opts.playerTeamId, opts.opponentTeamId, true);
    this.resetPositions();

    // Goal-mouth raycast aiming listener
    const handleAimPointer = (e: PointerEvent) => {
      if (!this.showAim || this.animating) return;
      const rect = this.engine.renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.engine.raycaster.setFromCamera(ndc, this.engine.camera);
      const hits = this.engine.raycaster.intersectObject(this.aimPlane, false);
      if (hits.length > 0) {
        const pt = hits[0].point;
        const normX = THREE.MathUtils.clamp(pt.x / GOAL_HALF_W, -1.04, 1.04);
        const normY = THREE.MathUtils.clamp(pt.y / GOAL_H, 0.08, 1.06);
        this.setAim(normX, normY);
        this.onAimChange?.(normX, normY);
      }
    };

    this.boundMove = (e: PointerEvent) => {
      if (e.buttons === 1 || e.pointerType === 'mouse') handleAimPointer(e);
    };
    this.boundDown = (e: PointerEvent) => handleAimPointer(e);

    const canvas = this.engine.renderer.domElement;
    canvas.addEventListener('pointermove', this.boundMove, { passive: true });
    canvas.addEventListener('pointerdown', this.boundDown, { passive: true });
    this.goalHitBound = true;

    // Continuous scene update (idle sway, net ripple, crowd cheer)
    this.removeUpdate = this.engine.onUpdate((dt, elapsed) => {
      this.aimRing.visible = this.showAim && !this.animating;
      if (this.aimRing.visible) {
        const pulse = 1 + Math.sin(elapsed * 6.5) * 0.08;
        this.aimRing.scale.setScalar(pulse);
      }

      // Keeper ready bounce when not mid-animation
      if (!this.animating) {
        this.keeper.root.position.x = Math.sin(elapsed * 2.4) * 0.18;
        this.keeper.body.position.y = 0.02 + Math.abs(Math.sin(elapsed * 5.2)) * 0.05;
      }

      // Back net ripple deformation
      if (this.rippleTime > 0) {
        this.rippleTime = Math.max(0, this.rippleTime - dt);
        const amp = (this.rippleTime / 0.85) * 0.55;
        const posAttr = this.backNetGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i += 1) {
          const bx = this.backNetBasePos[i * 3];
          const by = this.backNetBasePos[i * 3 + 1];
          const wx = bx;
          const wy = by + GOAL_H / 2;
          const dist = Math.hypot(wx - this.rippleCenter.x, wy - this.rippleCenter.y);
          const wave = Math.exp(-dist * 0.85) * Math.sin(elapsed * 24 - dist * 4) * amp;
          posAttr.setZ(i, -Math.abs(wave) * 1.15 - wave * 0.35);
        }
        posAttr.needsUpdate = true;
      }

      // Gentle cheering crowd bounce
      this.crowdPoints.position.y = Math.sin(elapsed * 3.1) * 0.06;
    });
  }

  private buildPlayerRig(): PlayerRig {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05 });
    const sleeveMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05 });
    const shortsMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.04 });
    const socksMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.02 });
    const skinMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.02 });
    const hairMat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.02 });
    const cleatsMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.25 });

    // Torso (CylinderGeometry rotated so UV seam aligns cleanly: front faces -Z towards goal for striker)
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.23, 0.68, 20),
      torsoMat
    );
    torso.position.y = 1.24;
    torso.castShadow = true;
    body.add(torso);

    // Head & Hair
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), skinMat);
    head.position.y = 1.78;
    head.castShadow = true;
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.176, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    hair.position.y = 1.8;
    body.add(head, hair);

    // Arms with realistic sleeves
    const makeArm = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.33, 1.5, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.26, 10), sleeveMat);
      sleeve.position.y = -0.11;
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.32, 10), skinMat);
      forearm.position.y = -0.38;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), skinMat);
      hand.name = 'glove';
      hand.position.y = -0.56;
      g.add(sleeve, forearm, hand);
      return g;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    body.add(leftArm, rightArm);

    // Shorts & Legs
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.245, 0.24, 16), shortsMat);
    pelvis.position.y = 0.82;
    body.add(pelvis);

    const makeLeg = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.13, 0.78, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.36, 10), shortsMat);
      thigh.position.y = -0.16;
      const knee = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.066, 0.14, 10), skinMat);
      knee.position.y = -0.38;
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.34, 10), socksMat);
      sock.position.y = -0.58;
      const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.24), cleatsMat);
      cleat.position.set(0, -0.76, 0.05);
      cleat.castShadow = true;
      g.add(thigh, knee, sock, cleat);
      return g;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    body.add(leftLeg, rightLeg);

    return {
      root,
      body,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      torsoMat,
      sleeveMat,
      shortsMat,
      socksMat,
      skinMat,
      hairMat,
      cleatsMat,
    };
  }

  private applyRigKit(rig: PlayerRig, teamId: FootballTeamId, asKeeper: boolean): void {
    const kit = getTeamKit(teamId);
    if (asKeeper) {
      rig.torsoMat.map = getGoalkeeperJerseyTexture(kit.gkVariant);
      rig.torsoMat.needsUpdate = true;
      const gkColor =
        kit.gkVariant === 'neon_lime'
          ? 0xa3e635
          : kit.gkVariant === 'electric_orange'
            ? 0xf97316
            : 0x06b6d4;
      rig.sleeveMat.map = null;
      rig.sleeveMat.color.setHex(gkColor);
      rig.shortsMat.color.setHex(0x111827);
      rig.socksMat.color.setHex(gkColor);
      const glL = rig.leftArm.getObjectByName('glove') as THREE.Mesh;
      const glR = rig.rightArm.getObjectByName('glove') as THREE.Mesh;
      if (glL) {
        glL.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
        glL.scale.setScalar(1.35);
      }
      if (glR) {
        glR.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
        glR.scale.setScalar(1.35);
      }
    } else {
      rig.torsoMat.map = getJerseyTorsoTexture(teamId);
      rig.torsoMat.color.setHex(0xffffff);
      rig.torsoMat.needsUpdate = true;
      rig.sleeveMat.map = getJerseySleeveTexture(teamId);
      rig.sleeveMat.color.setHex(0xffffff);
      rig.sleeveMat.needsUpdate = true;
      rig.shortsMat.color.set(kit.shortsHex);
      rig.socksMat.color.set(kit.socksHex);
      const glL = rig.leftArm.getObjectByName('glove') as THREE.Mesh;
      const glR = rig.rightArm.getObjectByName('glove') as THREE.Mesh;
      if (glL) glL.scale.setScalar(1);
      if (glR) glR.scale.setScalar(1);
    }
    rig.skinMat.color.set(kit.skinHex);
    rig.hairMat.color.set(kit.hairHex);
    rig.cleatsMat.color.set(kit.cleatsHex);
  }

  applyKits(
    playerTeamId: FootballTeamId,
    opponentTeamId: FootballTeamId,
    playerIsShooting: boolean
  ): void {
    const shooterId = playerIsShooting ? playerTeamId : opponentTeamId;
    const keeperId = playerIsShooting ? opponentTeamId : playerTeamId;
    this.applyRigKit(this.striker, shooterId, false);
    this.applyRigKit(this.keeper, keeperId, true);
  }

  setCameraMode(mode: PenaltyCameraMode): void {
    this.cameraMode = mode;
    const cfg = CAMERA_MODES[mode];
    this.engine.moveCameraTo(cfg.pos, cfg.look, 0.55);
  }

  setShowAim(show: boolean): void {
    this.showAim = show;
  }

  setAim(normX: number, normY: number): void {
    this.aimTarget = { x: normX, y: normY };
    this.aimRing.position.set(normX * GOAL_HALF_W, normY * GOAL_H, GOAL_Z + 0.14);
  }

  resetPositions(): void {
    this.animating = false;
    this.ball.position.set(0, BALL_R, BALL_SPOT_Z);
    this.ball.rotation.set(0, 0, 0);

    // Striker stands angled behind penalty spot facing goal (-Z)
    this.striker.root.position.set(-0.75, 0, BALL_SPOT_Z + 2.15);
    this.striker.root.rotation.set(0, Math.PI, 0);
    this.striker.body.position.set(0, 0, 0);
    this.striker.body.rotation.set(0, 0, 0);
    this.striker.leftLeg.rotation.set(0, 0, 0);
    this.striker.rightLeg.rotation.set(0, 0, 0);
    this.striker.leftArm.rotation.set(0, 0, -0.25);
    this.striker.rightArm.rotation.set(0, 0, 0.25);

    // Keeper stands on goal line facing striker (+Z)
    this.keeper.root.position.set(0, 0, GOAL_Z + 0.35);
    this.keeper.root.rotation.set(0, 0, 0);
    this.keeper.body.position.set(0, 0, 0);
    this.keeper.body.rotation.set(0, 0, 0);
    this.keeper.leftArm.rotation.set(0, 0, -0.65);
    this.keeper.rightArm.rotation.set(0, 0, 0.65);
    this.keeper.leftLeg.rotation.set(0, 0, 0);
    this.keeper.rightLeg.rotation.set(0, 0, 0);

    this.setCameraMode(this.cameraMode);
  }

  /**
   * Executes the full 3D animated penalty sequence:
   * 1. Striker sprints up & kicks
   * 2. Ball flies with curve & rapid spin while Goalkeeper dives
   * 3. Outcome FX (net ripple + confetti, keeper save deflection, post clang ricochet, or over)
   */
  playKickAnimation(
    shot: EvaluatedShot,
    onKickMoment: () => void,
    onComplete: () => void
  ): void {
    this.animating = true;
    const destX = shot.targetX * GOAL_HALF_W;
    const destY = Math.max(BALL_R, shot.targetY * GOAL_H);
    const destZ = shot.outcome === 'over' ? GOAL_Z - 4.5 : shot.outcome === 'goal' ? GOAL_Z - GOAL_DEPTH + 0.22 : GOAL_Z + 0.12;

    const divePt = DIVE_ZONE_COORDS[shot.keeperDiveZone];
    const diveX = divePt.x * GOAL_HALF_W * 0.85;
    const diveTilt = shot.keeperDiveZone.includes('left') ? 1.15 : shot.keeperDiveZone.includes('right') ? -1.15 : 0;
    const diveJumpY = shot.keeperDiveZone.includes('top') || shot.keeperDiveZone === 'center_high' ? 0.58 : 0.16;

    // 1. Run-up (0.48s)
    const startSX = this.striker.root.position.x;
    const startSZ = this.striker.root.position.z;
    this.engine.addTween({
      duration: 0.48,
      ease: Easing.easeInOutQuad,
      onUpdate: (p) => {
        this.striker.root.position.x = THREE.MathUtils.lerp(startSX, -0.25, p);
        this.striker.root.position.z = THREE.MathUtils.lerp(startSZ, BALL_SPOT_Z + 0.55, p);
        this.striker.leftLeg.rotation.x = Math.sin(p * Math.PI * 3) * 0.55;
        this.striker.rightLeg.rotation.x = -Math.sin(p * Math.PI * 3) * 0.65;
        this.striker.leftArm.rotation.x = -Math.sin(p * Math.PI * 3) * 0.4;
        this.striker.rightArm.rotation.x = Math.sin(p * Math.PI * 3) * 0.4;
      },
      onComplete: () => {
        onKickMoment();
        // Striker kick follow-through
        this.striker.rightLeg.rotation.x = 1.05;
        this.striker.leftArm.rotation.x = -0.6;
        this.engine.shake(0.1, 0.16);

        // Goalkeeper 3D Dive
        const kStartX = this.keeper.root.position.x;
        this.engine.addTween({
          duration: 0.46,
          ease: Easing.easeOutCubic,
          onUpdate: (kp) => {
            this.keeper.root.position.x = THREE.MathUtils.lerp(kStartX, diveX, kp);
            this.keeper.body.position.y = Math.sin(kp * Math.PI * 0.85) * diveJumpY;
            this.keeper.body.rotation.z = THREE.MathUtils.lerp(0, diveTilt, kp);
            this.keeper.leftArm.rotation.z = THREE.MathUtils.lerp(-0.65, -2.15, kp);
            this.keeper.rightArm.rotation.z = THREE.MathUtils.lerp(0.65, 2.15, kp);
          },
        });

        // Ball flight with Magnus curve & spin
        const startPos = new THREE.Vector3(0, BALL_R, BALL_SPOT_Z);
        const endPos = new THREE.Vector3(destX, destY, destZ);
        const arcPeak = shot.outcome === 'over' ? destY + 1.8 : Math.max(destY, 1.35) + 0.55;
        this.engine.addTween({
          duration: 0.54,
          ease: Easing.linear,
          onUpdate: (bp) => {
            this.ball.position.x =
              THREE.MathUtils.lerp(startPos.x, endPos.x, bp) +
              Math.sin(bp * Math.PI) * shot.curveX;
            const linY = THREE.MathUtils.lerp(startPos.y, endPos.y, bp);
            this.ball.position.y = linY + Math.sin(bp * Math.PI) * (arcPeak - linY) * 0.45;
            this.ball.position.z = THREE.MathUtils.lerp(startPos.z, endPos.z, bp);
            this.ball.rotation.x -= 0.48;
            this.ball.rotation.z += shot.curveX * 0.14;
          },
          onComplete: () => {
            if (shot.outcome === 'goal') {
              this.rippleCenter.set(destX, destY, GOAL_Z - GOAL_DEPTH);
              this.rippleTime = 0.85;
              this.engine.spawnBurst(
                new THREE.Vector3(destX, destY, GOAL_Z + 0.2),
                [0xfde047, 0x22c55e, 0xffffff, 0xff943b],
                36,
                5.2
              );
              this.engine.shake(0.16, 0.3);
              // Striker celebration jump
              this.engine.addTween({
                duration: 0.45,
                ease: Easing.easeOutBack,
                onUpdate: (cp) => {
                  this.striker.body.position.y = Math.sin(cp * Math.PI) * 0.55;
                  this.striker.leftArm.rotation.z = -2.4;
                  this.striker.rightArm.rotation.z = 2.4;
                },
              });
            } else if (shot.outcome === 'saved') {
              // Deflect away from keeper
              const outX = destX + (destX >= 0 ? 1.8 : -1.8);
              const sPos = this.ball.position.clone();
              this.engine.addTween({
                duration: 0.42,
                ease: Easing.easeOutCubic,
                onUpdate: (rp) => {
                  this.ball.position.x = THREE.MathUtils.lerp(sPos.x, outX, rp);
                  this.ball.position.y = Math.max(BALL_R, sPos.y * (1 - rp) + Math.sin(rp * Math.PI) * 0.6);
                  this.ball.position.z = THREE.MathUtils.lerp(sPos.z, GOAL_Z + 3.2, rp);
                },
              });
              this.engine.shake(0.14, 0.22);
            } else if (shot.outcome === 'post') {
              const bounceX = destX > 0 ? destX + 2.4 : destX - 2.4;
              const sPos = this.ball.position.clone();
              this.engine.addTween({
                duration: 0.48,
                ease: Easing.easeOutCubic,
                onUpdate: (rp) => {
                  this.ball.position.x = THREE.MathUtils.lerp(sPos.x, bounceX, rp);
                  this.ball.position.y = Math.max(BALL_R, sPos.y * (1 - rp) + Math.sin(rp * Math.PI) * 0.9);
                  this.ball.position.z = THREE.MathUtils.lerp(sPos.z, GOAL_Z + 2.8, rp);
                },
              });
              this.engine.shake(0.22, 0.3);
            }

            window.setTimeout(() => {
              onComplete();
            }, 680);
          },
        });
      },
    });
  }

  dispose(): void {
    this.removeUpdate();
    if (this.goalHitBound) {
      const canvas = this.engine.renderer.domElement;
      canvas.removeEventListener('pointermove', this.boundMove);
      canvas.removeEventListener('pointerdown', this.boundDown);
    }
    this.engine.dispose();
  }
}
