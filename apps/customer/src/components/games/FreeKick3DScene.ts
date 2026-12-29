import * as THREE from 'three';
import { Easing, ThreeGameEngine } from '@/lib/game-engine/ThreeGameEngine';
import {
  getGoalNetTexture,
  getPitchBumpTexture,
  getSoccerBallBumpTexture,
  getSoccerBallTexture,
  getStadiumLedTexture,
  getStadiumPitchTexture,
  type FootballTeamId,
} from '@/lib/game-engine/footballJerseyTextures';
import {
  applyRealisticKit,
  buildRealisticPlayerRig,
  type RealisticPlayerRig,
} from './footballPlayerRig';
import {
  GOAL_H,
  GOAL_HALF_W,
  GOAL_Z,
  type FreeKickOutcome,
  type FreeKickShotResult,
  type FreeKickStageConfig,
} from './freeKickEngine';

export type StadiumTimeOfDay = 'day' | 'night';

const GOAL_DEPTH = 1.9;
const BALL_R = 0.21;
const GRAVITY = 15.2;

interface TrailDot {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface WallDefender {
  rig: RealisticPlayerRig;
  shadow: THREE.Mesh;
  baseX: number;
  baseZ: number;
  jumpDelay: number;
  jumpPhase: number;
}

export interface FreeKickSceneCallbacks {
  onShotStart?: () => void;
  onWallBlock?: () => void;
  onKeeperSave?: () => void;
  onPostHit?: () => void;
  onBullseyeHit?: () => void;
  onGoalNet?: () => void;
  onAfterTouch?: (dir: -1 | 0 | 1) => void;
  onShotComplete?: (result: FreeKickShotResult) => void;
}

function createSkyTexture(mode: StadiumTimeOfDay): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  if (mode === 'day') {
    g.addColorStop(0, '#1D74D1');
    g.addColorStop(0.45, '#59B8FF');
    g.addColorStop(0.8, '#CBEBFF');
    g.addColorStop(1, '#E6F5E8');
  } else {
    g.addColorStop(0, '#020617');
    g.addColorStop(0.55, '#07142A');
    g.addColorStop(1, '#0F2744');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  if (mode === 'day') {
    // Soft painted daylight clouds
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    for (const [cx, cy, rx, ry] of [
      [110, 150, 82, 24],
      [165, 138, 56, 22],
      [360, 120, 96, 26],
      [410, 108, 58, 22],
      [250, 220, 74, 18],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class FreeKick3DScene {
  readonly engine: ThreeGameEngine;

  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private skyTex: THREE.CanvasTexture | null = null;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private floodL: THREE.PointLight;
  private floodR: THREE.PointLight;
  private floodBeams: THREE.Mesh[] = [];
  private fasciaMat: THREE.MeshStandardMaterial;

  private striker: RealisticPlayerRig;
  private keeper: RealisticPlayerRig;
  private wallGroup = new THREE.Group();
  private wallDefenders: WallDefender[] = [];
  private bullseyeGroup = new THREE.Group();
  private bullseyeActive = false;
  private bullseyeHitThisShot = false;

  private ball: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private strikerShadow: THREE.Mesh;
  private keeperShadow: THREE.Mesh;
  private spotDisc: THREE.Mesh;

  private aimOrbs: THREE.Mesh[] = [];
  private aimGroup = new THREE.Group();
  private backNetGeo!: THREE.PlaneGeometry;
  private backNetBasePos!: Float32Array;
  private ledTex: THREE.CanvasTexture;

  private spectatorsBody: THREE.InstancedMesh;
  private spectatorsHead: THREE.InstancedMesh;
  private spectatorBasePositions: Array<{ x: number; y: number; z: number; phase: number }> = [];
  private crowdExcitement = 1;
  private dummy = new THREE.Object3D();

  private cornerFlags: Array<{ geo: THREE.PlaneGeometry; base: Float32Array; phase: number }> = [];
  private trailDots: TrailDot[] = [];
  private trailGeo: THREE.SphereGeometry;
  private trailTimer = 0;

  // Game & Physics state
  private phase: 'ready' | 'windup' | 'flight' | 'resolved' = 'ready';
  private stage: FreeKickStageConfig;
  private playerTeamId: FootballTeamId;
  private opponentTeamId: FootballTeamId;
  private callbacks: FreeKickSceneCallbacks;

  private ballVel = new THREE.Vector3();
  private baseSpin = 0;
  private afterTouchSpin = 0;
  private afterTouchPointerStartX: number | null = null;
  private flightTime = 0;
  private resolvedTimer = 0;
  private wallJumpTime = 0;
  private hitPostThisShot = false;
  private hitCrossbarThisShot = false;
  private activeOutcome: FreeKickOutcome | null = null;
  private keeperDiveTargetX = 0;
  private keeperDiveTargetY = 0.6;
  private keeperDiveActive = false;
  private keeperReacted = false;
  private rippleTime = 0;
  private rippleCenter = new THREE.Vector3(0, 1.2, GOAL_Z - GOAL_DEPTH);

  // Swipe tracking
  private swiping = false;
  private swipePoints: Array<{ x: number; y: number; t: number }> = [];

  private boundDown: (e: PointerEvent) => void;
  private boundMove: (e: PointerEvent) => void;
  private boundUp: (e: PointerEvent) => void;
  private removeUpdate: () => void;

  constructor(
    container: HTMLElement,
    opts: {
      playerTeamId: FootballTeamId;
      opponentTeamId: FootballTeamId;
      stage: FreeKickStageConfig;
      timeOfDay?: StadiumTimeOfDay;
      callbacks: FreeKickSceneCallbacks;
    }
  ) {
    this.playerTeamId = opts.playerTeamId;
    this.opponentTeamId = opts.opponentTeamId;
    this.stage = opts.stage;
    this.callbacks = opts.callbacks;

    this.engine = new ThreeGameEngine(container, {
      fov: 46,
      cameraPosition: [0, 2.75, 8.2],
      cameraLookAt: [0, 1.05, GOAL_Z],
      alpha: false,
      background: 0x59b8ff,
      parallax: false,
    });

    const { scene, renderer } = this.engine;

    // PMREM Reflections
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x59b8ff);
    const envLampGeo = new THREE.BoxGeometry(10, 3, 3);
    const envLampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const sunEnv = new THREE.Mesh(envLampGeo, envLampMat);
    sunEnv.position.set(10, 16, 10);
    envScene.add(sunEnv);
    this.envRT = this.pmremGenerator.fromScene(envScene, 0.04);
    scene.environment = this.envRT.texture;
    envLampGeo.dispose();
    envLampMat.dispose();

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x1e6b34, 1.15);
    this.sunLight = new THREE.DirectionalLight(0xfffbe8, 2.05);
    this.sunLight.position.set(11, 20, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 16;
    this.sunLight.shadow.camera.bottom = -16;
    this.sunLight.shadow.bias = -0.0005;
    this.floodL = new THREE.PointLight(0xe0f2fe, 0.4, 48);
    this.floodL.position.set(-14, 13, -10);
    this.floodR = new THREE.PointLight(0xe0f2fe, 0.4, 48);
    this.floodR.position.set(14, 13, -10);
    scene.add(this.hemiLight, this.sunLight, this.floodL, this.floodR);

    // Apron & Striped Grass Pitch
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshStandardMaterial({ color: 0x16532c, roughness: 0.94 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, -0.02, -3);
    apron.receiveShadow = true;
    scene.add(apron);

    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({
        map: getStadiumPitchTexture(),
        bumpMap: getPitchBumpTexture(),
        bumpScale: 0.045,
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0, -2.5);
    pitch.receiveShadow = true;
    scene.add(pitch);

    this.spotDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.012, 20),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 })
    );
    scene.add(this.spotDisc);

    // Soft contact shadows
    const makeShadow = (r: number) => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(r, 24),
        new THREE.MeshBasicMaterial({
          color: 0x000000,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.014;
      scene.add(m);
      return m;
    };
    this.ballShadow = makeShadow(0.28);
    this.strikerShadow = makeShadow(0.45);
    this.keeperShadow = makeShadow(0.48);

    // Goal + Knotted Ripple Net
    this.buildGoal(scene);

    // Architectural Stadium Bowl + Instanced Spectators
    this.fasciaMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const { bodyInst, headInst } = this.buildStadium(scene);
    this.spectatorsBody = bodyInst;
    this.spectatorsHead = headInst;

    // LED Perimeter Boards
    this.ledTex = getStadiumLedTexture();
    const ledMat = new THREE.MeshStandardMaterial({
      map: this.ledTex,
      emissiveMap: this.ledTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const ledBackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
    const addLed = (w: number, x: number, z: number, ry: number) => {
      const g = new THREE.Group();
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.88), ledMat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.92, 0.16), ledBackMat);
      back.position.z = -0.09;
      g.add(face, back);
      g.position.set(x, 0.46, z);
      g.rotation.y = ry;
      scene.add(g);
    };
    addLed(28, 0, GOAL_Z - 3.6, 0);
    addLed(20, -14.2, -2.5, Math.PI / 2);
    addLed(20, 14.2, -2.5, -Math.PI / 2);

    this.buildCornerFlag(scene, -12.4, GOAL_Z + 0.05, 0);
    this.buildCornerFlag(scene, 12.4, GOAL_Z + 0.05, 1.8);

    // Bullseye 3D Target Ring inside Goal
    this.buildBullseyeTarget(scene);

    // Aim trajectory dots ribbon
    const orbGeo = new THREE.SphereGeometry(0.11, 12, 10);
    for (let i = 0; i < 9; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: i >= 6 ? 0xfde047 : 0xffffff,
        transparent: true,
        opacity: 0.88 - i * 0.06,
      });
      const orb = new THREE.Mesh(orbGeo, mat);
      this.aimGroup.add(orb);
      this.aimOrbs.push(orb);
    }
    this.aimGroup.visible = false;
    scene.add(this.aimGroup);

    // Match Football
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 40, 32),
      new THREE.MeshStandardMaterial({
        map: getSoccerBallTexture(),
        bumpMap: getSoccerBallBumpTexture(),
        bumpScale: 0.018,
        roughness: 0.24,
        metalness: 0.08,
      })
    );
    this.ball.castShadow = true;
    scene.add(this.ball);
    this.trailGeo = new THREE.SphereGeometry(BALL_R * 0.56, 10, 8);

    // Striker & Goalkeeper Rigs + Wall Group
    this.striker = buildRealisticPlayerRig();
    this.keeper = buildRealisticPlayerRig();
    scene.add(this.striker.root, this.keeper.root, this.wallGroup);

    this.setTimeOfDay(opts.timeOfDay ?? 'day');
    this.loadStage(opts.stage, opts.playerTeamId, opts.opponentTeamId);

    // Swipe / Drag-to-Shoot & Mid-Air After-Touch Curve Listeners
    const canvas = this.engine.renderer.domElement;
    canvas.style.touchAction = 'none';

    this.boundDown = (e: PointerEvent) => {
      if (this.phase === 'ready') {
        this.swiping = true;
        this.swipePoints = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
      } else if (this.phase === 'flight') {
        this.afterTouchPointerStartX = e.clientX;
      }
    };

    this.boundMove = (e: PointerEvent) => {
      if (this.phase === 'ready' && this.swiping) {
        this.swipePoints.push({ x: e.clientX, y: e.clientY, t: performance.now() });
        if (this.swipePoints.length > 18) this.swipePoints.shift();
        this.updateAimPreview();
      } else if (this.phase === 'flight' && (e.buttons === 1 || e.pointerType === 'touch')) {
        if (this.afterTouchPointerStartX === null) {
          this.afterTouchPointerStartX = e.clientX;
        }
        const deltaX = e.clientX - this.afterTouchPointerStartX;
        const rect = canvas.getBoundingClientRect();
        const norm = THREE.MathUtils.clamp(deltaX / Math.max(80, rect.width * 0.25), -1, 1);
        this.afterTouchSpin = norm * 9.5;
        this.callbacks.onAfterTouch?.(Math.abs(norm) > 0.12 ? (norm > 0 ? 1 : -1) : 0);
      }
    };

    this.boundUp = () => {
      if (this.phase === 'flight') {
        this.afterTouchPointerStartX = null;
        return;
      }
      if (!this.swiping || this.phase !== 'ready') return;
      this.swiping = false;
      this.aimGroup.visible = false;

      const shot = this.computeSwipeShot();
      if (!shot) return;
      this.fireShot(shot.vel, shot.spin);
    };

    canvas.addEventListener('pointerdown', this.boundDown);
    canvas.addEventListener('pointermove', this.boundMove);
    window.addEventListener('pointerup', this.boundUp);
    window.addEventListener('pointercancel', this.boundUp);

    // Main Update & Physics Loop
    this.removeUpdate = this.engine.onUpdate((dt, elapsed) => {
      this.ledTex.offset.x = (elapsed * 0.045) % 1;

      // Corner flags flutter
      for (const cf of this.cornerFlags) {
        const attr = cf.geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < attr.count; i += 1) {
          const bx = cf.base[i * 3];
          attr.setZ(i, Math.sin(elapsed * 7 + bx * 5 + cf.phase) * 0.08 * Math.max(0, bx + 0.25));
        }
        attr.needsUpdate = true;
      }

      // Bullseye rotation & pulse
      if (this.bullseyeActive && !this.bullseyeHitThisShot) {
        this.bullseyeGroup.visible = true;
        const s = 1 + Math.sin(elapsed * 5.2) * 0.07;
        this.bullseyeGroup.scale.setScalar(s);
        this.bullseyeGroup.rotation.z += dt * 0.9;
      } else {
        this.bullseyeGroup.visible = false;
      }

      // Shadows follow bodies & ball altitude
      const alt = Math.max(0, this.ball.position.y - BALL_R);
      this.ballShadow.position.set(this.ball.position.x, 0.014, this.ball.position.z);
      this.ballShadow.scale.setScalar(Math.max(0.35, 1 - alt * 0.2));
      (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.1, 0.38 - alt * 0.09);
      this.strikerShadow.position.set(this.striker.root.position.x, 0.014, this.striker.root.position.z);
      this.keeperShadow.position.set(this.keeper.root.position.x, 0.014, this.keeper.root.position.z);

      // Goalkeeper idle sway
      if (this.phase === 'ready' || this.phase === 'windup') {
        this.keeper.root.position.x = Math.sin(elapsed * 2.2) * 0.35;
        this.keeper.body.position.y = 0.01 + Math.abs(Math.sin(elapsed * 5.4)) * 0.045;
      }

      // Jumping 3D Defensive Wall
      if (this.phase === 'flight' || this.phase === 'resolved') {
        this.wallJumpTime += dt;
        for (const wd of this.wallDefenders) {
          const jt = this.wallJumpTime - wd.jumpDelay;
          if (jt > 0 && jt < 0.72) {
            const p = jt / 0.72;
            const y = Math.sin(p * Math.PI) * 0.68;
            wd.rig.root.position.y = y;
            wd.shadow.scale.setScalar(Math.max(0.55, 1 - y * 0.35));
          } else {
            wd.rig.root.position.y = 0;
            wd.shadow.scale.setScalar(1);
          }
        }
      }

      // Physics step during ball flight
      if (this.phase === 'flight' || this.phase === 'resolved') {
        this.stepPhysics(dt);
      }

      // Ripple net wave
      if (this.rippleTime > 0) {
        this.rippleTime = Math.max(0, this.rippleTime - dt);
        const amp = (this.rippleTime / 0.9) * 0.64;
        const posAttr = this.backNetGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i += 1) {
          const wx = this.backNetBasePos[i * 3];
          const wy = this.backNetBasePos[i * 3 + 1] + GOAL_H / 2;
          const d = Math.hypot(wx - this.rippleCenter.x, wy - this.rippleCenter.y);
          const wave = Math.exp(-d * 0.78) * Math.sin(elapsed * 26 - d * 4.5) * amp;
          posAttr.setZ(i, -Math.abs(wave) * 1.25 - wave * 0.35);
        }
        posAttr.needsUpdate = true;
      }

      // Spectators cheer wave
      this.crowdExcitement = Math.max(1, this.crowdExcitement - dt * 0.42);
      for (let i = 0; i < this.spectatorBasePositions.length; i += 1) {
        const sp = this.spectatorBasePositions[i];
        const hop =
          Math.abs(Math.sin(elapsed * (2.5 * this.crowdExcitement) + sp.phase)) *
          (0.05 + (this.crowdExcitement - 1) * 0.16);
        this.dummy.position.set(sp.x, sp.y + hop, sp.z);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.spectatorsBody.setMatrixAt(i, this.dummy.matrix);
        this.dummy.position.set(sp.x, sp.y + 0.34 + hop, sp.z);
        this.dummy.updateMatrix();
        this.spectatorsHead.setMatrixAt(i, this.dummy.matrix);
      }
      this.spectatorsBody.instanceMatrix.needsUpdate = true;
      this.spectatorsHead.instanceMatrix.needsUpdate = true;

      // Trail fade
      for (let i = this.trailDots.length - 1; i >= 0; i -= 1) {
        const td = this.trailDots[i];
        td.life += dt;
        if (td.life >= td.maxLife) {
          scene.remove(td.mesh);
          (td.mesh.material as THREE.Material).dispose();
          this.trailDots.splice(i, 1);
          continue;
        }
        const f = 1 - td.life / td.maxLife;
        td.mesh.scale.setScalar(0.32 + f * 0.68);
        (td.mesh.material as THREE.MeshBasicMaterial).opacity = f * 0.45;
      }
    });
  }

  private buildGoal(scene: THREE.Scene): void {
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.16, metalness: 0.38 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.55 });
    const postGeo = new THREE.CylinderGeometry(0.085, 0.085, GOAL_H, 20);
    for (const sx of [-GOAL_HALF_W, GOAL_HALF_W]) {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(sx, GOAL_H / 2, GOAL_Z);
      p.castShadow = true;
      const el = new THREE.Mesh(new THREE.SphereGeometry(0.096, 16, 12), jointMat);
      el.position.set(sx, GOAL_H, GOAL_Z);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, GOAL_DEPTH, 10), jointMat);
      top.rotation.x = Math.PI / 2;
      top.position.set(sx, GOAL_H, GOAL_Z - GOAL_DEPTH / 2);
      const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, GOAL_DEPTH, 10), jointMat);
      bot.rotation.x = Math.PI / 2;
      bot.position.set(sx, 0.045, GOAL_Z - GOAL_DEPTH / 2);
      const rear = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, GOAL_H, 10), jointMat);
      rear.position.set(sx, GOAL_H / 2, GOAL_Z - GOAL_DEPTH);
      scene.add(p, el, top, bot, rear);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, GOAL_HALF_W * 2, 20), postMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, GOAL_H, GOAL_Z);
    bar.castShadow = true;
    scene.add(bar);

    const netMat = new THREE.MeshStandardMaterial({
      map: getGoalNetTexture(),
      transparent: true,
      alphaTest: 0.16,
      side: THREE.DoubleSide,
      roughness: 0.72,
      color: 0xf8fafc,
    });
    this.backNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_H, 20, 12);
    this.backNetBasePos = new Float32Array(this.backNetGeo.attributes.position.array);
    const backNet = new THREE.Mesh(this.backNetGeo, netMat);
    backNet.position.set(0, GOAL_H / 2, GOAL_Z - GOAL_DEPTH);
    const sGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_H, 10, 10);
    const lNet = new THREE.Mesh(sGeo, netMat);
    lNet.rotation.y = Math.PI / 2;
    lNet.position.set(-GOAL_HALF_W, GOAL_H / 2, GOAL_Z - GOAL_DEPTH / 2);
    const rNet = new THREE.Mesh(sGeo, netMat);
    rNet.rotation.y = -Math.PI / 2;
    rNet.position.set(GOAL_HALF_W, GOAL_H / 2, GOAL_Z - GOAL_DEPTH / 2);
    const tNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH, 16, 6), netMat);
    tNet.rotation.x = Math.PI / 2;
    tNet.position.set(0, GOAL_H, GOAL_Z - GOAL_DEPTH / 2);
    scene.add(backNet, lNet, rNet, tNet);
  }

  private buildStadium(scene: THREE.Scene): {
    bodyInst: THREE.InstancedMesh;
    headInst: THREE.InstancedMesh;
  } {
    const cMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
    const tMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    for (let t = 0; t < 6; t += 1) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(38, 0.85, 1.35), t % 2 === 0 ? cMat : tMat);
      step.position.set(0, 0.55 + t * 0.92, GOAL_Z - 5.4 - t * 1.15);
      step.receiveShadow = true;
      scene.add(step);
    }
    for (const side of [-1, 1]) {
      for (let t = 0; t < 4; t += 1) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 24), t % 2 === 0 ? cMat : tMat);
        w.position.set(side * (16 + t * 1.1), 0.55 + t * 0.9, -2.5);
        scene.add(w);
      }
    }
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(40, 0.55, 10),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 })
    );
    canopy.position.set(0, 9.6, GOAL_Z - 9.2);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(40, 0.24, 0.22), this.fasciaMat);
    fascia.position.set(0, 9.28, GOAL_Z - 4.2);
    scene.add(canopy, fascia);

    // Floodlight towers
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.35 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffef0 });
    for (const [tx, tz] of [
      [-14.5, -13.5],
      [14.5, -13.5],
    ]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 13.5, 10), pylonMat);
      mast.position.set(tx, 6.75, tz);
      const bank = new THREE.Group();
      bank.position.set(tx, 13.5, tz);
      bank.lookAt(0, 0, -2.5);
      bank.add(new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.35, 0.28), pylonMat));
      for (let r = -0.5; r <= 0.5; r += 1) {
        for (let c = -1; c <= 1; c += 1) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.36, 0.14), lampMat);
          b.position.set(c * 0.85, r * 0.46, 0.18);
          bank.add(b);
        }
      }
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(5.6, 17.5, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.045,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, 0, 8.8);
      bank.add(beam);
      this.floodBeams.push(beam);
      scene.add(mast, bank);
    }

    // Instanced 3D Spectators
    const count = 420;
    const bodyInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.32, 0.46, 0.22),
      new THREE.MeshStandardMaterial({ roughness: 0.78 }),
      count
    );
    const headInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.11, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.65 }),
      count
    );
    const palette = [0xf8fafc, 0x38bdf8, 0xfacc15, 0xe11d48, 0x16a34a, 0xff943b, 0x2563eb];
    const tmp = new THREE.Color();
    for (let i = 0; i < count; i += 1) {
      const tier = Math.floor(Math.random() * 6);
      const x = (Math.random() - 0.5) * 34;
      const y = 1.2 + tier * 0.92;
      const z = GOAL_Z - 5.2 - tier * 1.15 + (Math.random() - 0.5) * 0.4;
      this.spectatorBasePositions.push({ x, y, z, phase: Math.random() * Math.PI * 2 });
      tmp.setHex(palette[i % palette.length]);
      bodyInst.setColorAt(i, tmp);
      this.dummy.position.set(x, y, z);
      this.dummy.updateMatrix();
      bodyInst.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.set(x, y + 0.34, z);
      this.dummy.updateMatrix();
      headInst.setMatrixAt(i, this.dummy.matrix);
    }
    if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
    scene.add(bodyInst, headInst);
    return { bodyInst, headInst };
  }

  private buildCornerFlag(scene: THREE.Scene, x: number, z: number, phase: number): void {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.028, 1.35, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.4 })
    );
    pole.position.set(x, 0.675, z);
    const flagGeo = new THREE.PlaneGeometry(0.52, 0.34, 8, 4);
    const flag = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide, roughness: 0.55 })
    );
    flag.position.set(x + 0.26, 1.16, z);
    scene.add(pole, flag);
    this.cornerFlags.push({ geo: flagGeo, base: new Float32Array(flagGeo.attributes.position.array), phase });
  }

  private buildBullseyeTarget(scene: THREE.Scene): void {
    const rings: Array<{ rOut: number; rIn: number; col: number }> = [
      { rOut: 0.48, rIn: 0.34, col: 0xef4444 },
      { rOut: 0.34, rIn: 0.21, col: 0xffffff },
      { rOut: 0.21, rIn: 0.09, col: 0xef4444 },
      { rOut: 0.09, rIn: 0, col: 0xfde047 },
    ];
    for (const r of rings) {
      const geo = r.rIn === 0 ? new THREE.CircleGeometry(r.rOut, 24) : new THREE.RingGeometry(r.rIn, r.rOut, 28);
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: r.col, side: THREE.DoubleSide })
      );
      this.bullseyeGroup.add(m);
    }
    this.bullseyeGroup.visible = false;
    scene.add(this.bullseyeGroup);
  }

  setTimeOfDay(mode: StadiumTimeOfDay): void {
    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyTexture(mode);
    this.engine.scene.background = this.skyTex;

    if (mode === 'day') {
      this.engine.scene.fog = new THREE.FogExp2(0xcbe8ff, 0.009);
      this.hemiLight.intensity = 1.2;
      this.sunLight.intensity = 2.05;
      this.floodL.intensity = 0.25;
      this.floodR.intensity = 0.25;
      this.fasciaMat.emissiveIntensity = 0.35;
      this.floodBeams.forEach((b) => { b.visible = false; });
    } else {
      this.engine.scene.fog = new THREE.FogExp2(0x061021, 0.0155);
      this.hemiLight.intensity = 0.72;
      this.sunLight.intensity = 1.25;
      this.floodL.intensity = 2.8;
      this.floodR.intensity = 2.8;
      this.fasciaMat.emissiveIntensity = 0.9;
      this.floodBeams.forEach((b) => { b.visible = true; });
    }
  }

  private clearWall(): void {
    for (const wd of this.wallDefenders) {
      this.wallGroup.remove(wd.rig.root);
      this.engine.scene.remove(wd.shadow);
      wd.shadow.geometry.dispose();
      (wd.shadow.material as THREE.Material).dispose();
    }
    this.wallDefenders = [];
  }

  loadStage(
    stage: FreeKickStageConfig,
    playerTeamId = this.playerTeamId,
    opponentTeamId = this.opponentTeamId
  ): void {
    this.stage = stage;
    this.playerTeamId = playerTeamId;
    this.opponentTeamId = opponentTeamId;

    this.phase = 'ready';
    this.swiping = false;
    this.aimGroup.visible = false;
    this.activeOutcome = null;
    this.hitPostThisShot = false;
    this.hitCrossbarThisShot = false;
    this.bullseyeHitThisShot = false;
    this.keeperReacted = false;
    this.keeperDiveActive = false;
    this.afterTouchSpin = 0;
    this.baseSpin = 0;
    this.wallJumpTime = 0;
    this.flightTime = 0;
    this.resolvedTimer = 0;

    // Position ball & penalty marker
    this.ball.position.set(stage.ballX, BALL_R, stage.ballZ);
    this.ball.rotation.set(0, 0, 0);
    this.ballVel.set(0, 0, 0);
    this.spotDisc.position.set(stage.ballX, 0.006, stage.ballZ);

    // Direction vector from ball toward goal center
    const toGoalX = 0 - stage.ballX;
    const toGoalZ = GOAL_Z - stage.ballZ;
    const dist = Math.hypot(toGoalX, toGoalZ) || 1;
    const fwdX = toGoalX / dist;
    const fwdZ = toGoalZ / dist;
    const angleToGoal = Math.atan2(fwdX, fwdZ);

    // Position camera directly behind the ball looking over it toward the goal
    const camDist = 5.4;
    this.engine.moveCameraTo(
      [stage.ballX - fwdX * camDist, 2.55, stage.ballZ - fwdZ * camDist],
      [stage.ballX * 0.25, 1.1, GOAL_Z + 0.6],
      0.55
    );

    // Position striker slightly angled behind the ball
    applyRealisticKit(this.striker, playerTeamId, false);
    this.striker.root.position.set(stage.ballX - fwdX * 1.45 - 0.55, 0, stage.ballZ - fwdZ * 1.45);
    this.striker.root.rotation.set(0, angleToGoal, 0);
    this.striker.body.position.set(0, 0, 0);
    this.striker.body.rotation.set(0, 0, 0);
    this.striker.leftLeg.rotation.set(0, 0, 0);
    this.striker.rightLeg.rotation.set(0, 0, 0);
    this.striker.leftKnee.rotation.set(0, 0, 0);
    this.striker.rightKnee.rotation.set(0, 0, 0);
    this.striker.leftArm.rotation.set(0, 0, -0.2);
    this.striker.rightArm.rotation.set(0, 0, 0.2);

    // Position goalkeeper
    applyRealisticKit(this.keeper, opponentTeamId, true);
    this.keeper.root.position.set(0, 0, GOAL_Z + 0.35);
    this.keeper.root.rotation.set(0, 0, 0);
    this.keeper.body.position.set(0, 0, 0);
    this.keeper.body.rotation.set(0, 0, 0);
    this.keeper.leftArm.rotation.set(0, 0, -0.68);
    this.keeper.rightArm.rotation.set(0, 0, 0.68);
    this.keeper.leftForearm.rotation.set(-0.7, 0, 0);
    this.keeper.rightForearm.rotation.set(-0.7, 0, 0);
    this.keeper.leftLeg.rotation.set(-0.16, 0, 0);
    this.keeper.rightLeg.rotation.set(-0.16, 0, 0);
    this.keeper.leftKnee.rotation.set(0.22, 0, 0);
    this.keeper.rightKnee.rotation.set(0.22, 0, 0);

    // Build 3D Defensive Wall in opponent's real 2025-2026 jersey!
    this.clearWall();
    if (stage.wallCount > 0) {
      const spacing = 0.68;
      const rightX = -fwdZ;
      const rightZ = fwdX;
      for (let i = 0; i < stage.wallCount; i += 1) {
        const offset = (i - (stage.wallCount - 1) / 2) * spacing;
        const wx = stage.wallCenterX + rightX * offset;
        const wz = stage.wallZ + rightZ * offset;
        const rig = buildRealisticPlayerRig();
        applyRealisticKit(rig, opponentTeamId, false);
        rig.root.position.set(wx, 0, wz);
        rig.root.rotation.set(0, Math.atan2(stage.ballX - wx, stage.ballZ - wz), 0);
        // Classic defensive wall pose (arms protecting front)
        rig.leftArm.rotation.set(-0.95, 0, 0.25);
        rig.rightArm.rotation.set(-0.95, 0, -0.25);
        rig.leftForearm.rotation.set(-0.85, 0, 0);
        rig.rightForearm.rotation.set(-0.85, 0, 0);
        this.wallGroup.add(rig.root);

        const sh = new THREE.Mesh(
          new THREE.CircleGeometry(0.4, 16),
          new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
        );
        sh.rotation.x = -Math.PI / 2;
        sh.position.set(wx, 0.014, wz);
        this.engine.scene.add(sh);

        this.wallDefenders.push({
          rig,
          shadow: sh,
          baseX: wx,
          baseZ: wz,
          jumpDelay: Math.random() * 0.08,
          jumpPhase: 0,
        });
      }
    }

    // Bullseye Target placement
    if (stage.bullseye) {
      this.bullseyeActive = true;
      this.bullseyeGroup.position.set(
        stage.bullseye.normX * GOAL_HALF_W,
        stage.bullseye.normY * GOAL_H,
        GOAL_Z + 0.14
      );
      this.bullseyeGroup.visible = true;
    } else {
      this.bullseyeActive = false;
      this.bullseyeGroup.visible = false;
    }
  }

  private computeSwipeShot(): { vel: THREE.Vector3; spin: number } | null {
    if (this.swipePoints.length < 2) return null;
    const first = this.swipePoints[0];
    const last = this.swipePoints[this.swipePoints.length - 1];
    const dx = last.x - first.x;
    const dy = first.y - last.y; // positive = upward swipe toward goal
    const len = Math.hypot(dx, dy);
    if (dy < 26 || len < 30) return null;

    const rect = this.engine.renderer.domElement.getBoundingClientRect();
    const normUp = THREE.MathUtils.clamp(dy / Math.max(120, rect.height * 0.42), 0.35, 1.15);
    const normSide = THREE.MathUtils.clamp(dx / Math.max(110, rect.width * 0.32), -1.15, 1.15);

    // Measure swipe curvature from midpoint deviation
    const mid = this.swipePoints[Math.floor(this.swipePoints.length / 2)];
    const expectedMidX = (first.x + last.x) / 2;
    const curveDev = (last.x - mid.x) - (mid.x - first.x);
    const spinRaw = THREE.MathUtils.clamp((curveDev * 0.085 + (mid.x - expectedMidX) * -0.05), -1, 1);

    const toGoalX = 0 - this.stage.ballX;
    const toGoalZ = GOAL_Z - this.stage.ballZ;
    const dist = Math.hypot(toGoalX, toGoalZ) || 1;
    const fwdX = toGoalX / dist;
    const fwdZ = toGoalZ / dist;
    const rightX = -fwdZ;
    const rightZ = fwdX;

    // Tuned arcade physics speeds so ball reaches goal cleanly in ~0.68s - 0.95s
    const speed = 15.2 + normUp * 7.8;
    const lateral = normSide * 6.8;
    const lift = 4.4 + normUp * 5.2;

    const vel = new THREE.Vector3(
      fwdX * speed + rightX * lateral,
      lift,
      fwdZ * speed + rightZ * lateral
    );
    const spin = spinRaw * 8.2;
    return { vel, spin };
  }

  private updateAimPreview(): void {
    const shot = this.computeSwipeShot();
    if (!shot) {
      this.aimGroup.visible = false;
      return;
    }
    this.aimGroup.visible = true;
    const p = this.ball.position.clone();
    const v = shot.vel.clone();
    const stepDt = 0.072;
    for (let i = 0; i < this.aimOrbs.length; i += 1) {
      v.x += shot.spin * stepDt;
      v.y -= GRAVITY * stepDt;
      p.addScaledVector(v, stepDt);
      this.aimOrbs[i].position.copy(p);
    }
  }

  private fireShot(vel: THREE.Vector3, spin: number): void {
    this.phase = 'windup';
    this.ballVel.copy(vel);
    this.baseSpin = spin;
    this.afterTouchSpin = 0;
    this.callbacks.onShotStart?.();

    const startSX = this.striker.root.position.x;
    const startSZ = this.striker.root.position.z;
    const toGoalX = 0 - this.stage.ballX;
    const toGoalZ = GOAL_Z - this.stage.ballZ;
    const d = Math.hypot(toGoalX, toGoalZ) || 1;
    const fwdX = toGoalX / d;
    const fwdZ = toGoalZ / d;

    // Fast snappy run-up & kick!
    this.engine.addTween({
      duration: 0.22,
      ease: Easing.easeOutCubic,
      onUpdate: (p) => {
        this.striker.root.position.x = THREE.MathUtils.lerp(startSX, this.stage.ballX - fwdX * 0.45, p);
        this.striker.root.position.z = THREE.MathUtils.lerp(startSZ, this.stage.ballZ - fwdZ * 0.45, p);
        this.striker.rightLeg.rotation.x = THREE.MathUtils.lerp(-0.8, 1.1, p);
        this.striker.leftArm.rotation.x = -0.55 * p;
      },
      onComplete: () => {
        this.phase = 'flight';
        this.flightTime = 0;
        this.wallJumpTime = 0;
        this.engine.shake(0.08, 0.14);
      },
    });
  }

  private finishShot(outcome: FreeKickOutcome, normX: number, normY: number): void {
    if (this.activeOutcome) return;
    this.activeOutcome = outcome;
    this.phase = 'resolved';
    this.resolvedTimer = 0;

    if (outcome === 'goal') {
      this.crowdExcitement = 3.0;
      this.callbacks.onGoalNet?.();
      this.engine.spawnBurst(
        new THREE.Vector3(normX * GOAL_HALF_W, Math.max(0.5, normY * GOAL_H), GOAL_Z + 0.25),
        this.bullseyeHitThisShot
          ? [0xfde047, 0xef4444, 0xffffff, 0x22c55e]
          : [0xfde047, 0x22c55e, 0xffffff, 0x38bdf8],
        this.bullseyeHitThisShot ? 52 : 36,
        5.5
      );
      this.engine.shake(0.16, 0.28);
    } else if (outcome === 'saved') {
      this.callbacks.onKeeperSave?.();
      this.engine.shake(0.14, 0.22);
    } else if (outcome === 'wall') {
      this.callbacks.onWallBlock?.();
      this.engine.shake(0.18, 0.25);
    } else if (outcome === 'post') {
      this.callbacks.onPostHit?.();
      this.engine.shake(0.24, 0.34);
    }

    const result: FreeKickShotResult = {
      outcome,
      normX,
      normY,
      hitPost: this.hitPostThisShot,
      hitCrossbar: this.hitCrossbarThisShot,
      hitBullseye: this.bullseyeHitThisShot,
    };

    window.setTimeout(() => {
      this.callbacks.onShotComplete?.(result);
    }, 950);
  }

  private stepPhysics(dt: number): void {
    this.flightTime += dt;
    if (this.phase === 'resolved') {
      this.resolvedTimer += dt;
    }

    // Trigger keeper AI prediction dive 0.14s after kick
    if (this.phase === 'flight' && !this.keeperReacted && this.flightTime >= 0.14) {
      this.keeperReacted = true;
      this.keeperDiveActive = true;
      // Predict approximate ball X/Y when reaching GOAL_Z
      const vz = this.ballVel.z;
      const tHit = vz < -0.5 ? Math.max(0.05, Math.min(1.2, (GOAL_Z - this.ball.position.z) / vz)) : 0.5;
      const totalSpin = this.baseSpin + this.afterTouchSpin * 0.3;
      const predX = this.ball.position.x + this.ballVel.x * tHit + 0.5 * totalSpin * tHit * tHit;
      const predY = this.ball.position.y + this.ballVel.y * tHit - 0.5 * GRAVITY * tHit * tHit;

      const skill = this.stage.keeperSkill;
      const missError = (1 - skill) * 1.45 * (Math.random() - 0.5) * 2;
      this.keeperDiveTargetX = THREE.MathUtils.clamp(predX + missError, -GOAL_HALF_W * 0.85, GOAL_HALF_W * 0.85);
      this.keeperDiveTargetY = THREE.MathUtils.clamp(predY, 0.25, GOAL_H * 0.82);

      const startKX = this.keeper.root.position.x;
      const tilt = this.keeperDiveTargetX < startKX - 0.2 ? 1.2 : this.keeperDiveTargetX > startKX + 0.2 ? -1.2 : 0;
      const jumpY = Math.max(0.08, Math.min(0.68, (this.keeperDiveTargetY - 0.85) * 0.65));

      this.engine.addTween({
        duration: 0.44,
        ease: Easing.easeOutCubic,
        onUpdate: (kp) => {
          this.keeper.root.position.x = THREE.MathUtils.lerp(startKX, this.keeperDiveTargetX, kp);
          this.keeper.body.position.y = Math.sin(kp * Math.PI * 0.86) * jumpY;
          this.keeper.body.rotation.z = THREE.MathUtils.lerp(0, tilt, kp);
          this.keeper.leftArm.rotation.z = THREE.MathUtils.lerp(-0.68, -2.3, kp);
          this.keeper.rightArm.rotation.z = THREE.MathUtils.lerp(0.68, 2.3, kp);
          this.keeper.leftForearm.rotation.x = 0;
          this.keeper.rightForearm.rotation.x = 0;
        },
      });
    }

    // 3 substeps to prevent high-speed tunneling
    const subDt = dt / 3;
    for (let s = 0; s < 3; s += 1) {
      const totalSpin = this.baseSpin + this.afterTouchSpin;
      if (this.phase === 'flight') {
        this.ballVel.x += totalSpin * subDt;
      }
      this.ballVel.y -= GRAVITY * subDt;
      this.ball.position.addScaledVector(this.ballVel, subDt);

      // Spin visuals
      this.ball.rotation.x += this.ballVel.z * subDt * 1.4;
      this.ball.rotation.z -= (this.ballVel.x + totalSpin * 0.2) * subDt * 1.2;

      // Ground bounce
      if (this.ball.position.y < BALL_R) {
        this.ball.position.y = BALL_R;
        this.ballVel.y = Math.abs(this.ballVel.y) * 0.48;
        this.ballVel.x *= 0.86;
        this.ballVel.z *= 0.86;
      }

      if (this.phase !== 'flight') continue;

      // 1. Check 3D Jumping Wall collision
      for (const wd of this.wallDefenders) {
        const dx = Math.abs(this.ball.position.x - wd.rig.root.position.x);
        const dz = Math.abs(this.ball.position.z - wd.rig.root.position.z);
        const minY = wd.rig.root.position.y;
        const maxY = wd.rig.root.position.y + 1.98;
        if (dx < 0.46 && dz < 0.4 && this.ball.position.y >= minY && this.ball.position.y <= maxY) {
          this.ballVel.z = Math.abs(this.ballVel.z) * 0.45;
          this.ballVel.y = Math.max(2.2, Math.abs(this.ballVel.y) * 0.5);
          this.ballVel.x += (Math.random() - 0.5) * 3;
          this.finishShot('wall', this.ball.position.x / GOAL_HALF_W, this.ball.position.y / GOAL_H);
          return;
        }
      }

      // 2. Check Goalpost / Crossbar collisions
      if (Math.abs(this.ball.position.z - GOAL_Z) <= BALL_R + 0.14) {
        for (const px of [-GOAL_HALF_W, GOAL_HALF_W]) {
          if (this.ball.position.y <= GOAL_H + 0.1) {
            const distP = Math.hypot(this.ball.position.x - px, this.ball.position.z - GOAL_Z);
            if (distP < BALL_R + 0.088) {
              this.hitPostThisShot = true;
              const goingIn = Math.abs(this.ball.position.x) > GOAL_HALF_W - 0.12 && this.ballVel.x * Math.sign(px) < 0;
              if (!goingIn) {
                this.ballVel.z = Math.abs(this.ballVel.z) * 0.55;
                this.ballVel.x = -this.ballVel.x * 0.65;
                this.finishShot('post', this.ball.position.x / GOAL_HALF_W, this.ball.position.y / GOAL_H);
                return;
              }
            }
          }
        }
        const distBar = Math.hypot(this.ball.position.y - GOAL_H, this.ball.position.z - GOAL_Z);
        if (Math.abs(this.ball.position.x) <= GOAL_HALF_W + 0.1 && distBar < BALL_R + 0.088) {
          this.hitCrossbarThisShot = true;
          if (this.ball.position.y >= GOAL_H - 0.02) {
            this.ballVel.z = Math.abs(this.ballVel.z) * 0.55;
            this.ballVel.y = Math.abs(this.ballVel.y) * 0.5;
            this.finishShot('post', this.ball.position.x / GOAL_HALF_W, 1.0);
            return;
          }
        }
      }

      // 3. Check Goalkeeper Save Reach
      if (this.ball.position.z <= GOAL_Z + 0.65 && this.ball.position.z >= GOAL_Z - 0.1) {
        const kx = this.keeper.root.position.x;
        const ky = 0.95 + this.keeper.body.position.y;
        const reachX = this.keeperDiveActive ? 0.92 : 0.62;
        const reachY = 0.98;
        if (
          Math.abs(this.ball.position.x - kx) < reachX &&
          Math.abs(this.ball.position.y - ky) < reachY
        ) {
          this.ballVel.z = Math.abs(this.ballVel.z) * 0.42;
          this.ballVel.x = (this.ball.position.x >= kx ? 1 : -1) * 3.8;
          this.ballVel.y = 2.6;
          this.finishShot('saved', this.ball.position.x / GOAL_HALF_W, this.ball.position.y / GOAL_H);
          return;
        }
      }

      // 4. Check Goal Line Crossing (inside frame!)
      if (this.ball.position.z <= GOAL_Z) {
        const insideX = Math.abs(this.ball.position.x) < GOAL_HALF_W - BALL_R * 0.3;
        const insideY = this.ball.position.y < GOAL_H - BALL_R * 0.25 && this.ball.position.y >= 0;
        const normX = this.ball.position.x / GOAL_HALF_W;
        const normY = this.ball.position.y / GOAL_H;

        if (insideX && insideY) {
          // Check Bullseye target hit
          if (this.bullseyeActive && this.stage.bullseye) {
            const tx = this.stage.bullseye.normX * GOAL_HALF_W;
            const ty = this.stage.bullseye.normY * GOAL_H;
            if (Math.hypot(this.ball.position.x - tx, this.ball.position.y - ty) <= this.stage.bullseye.radius + BALL_R) {
              this.bullseyeHitThisShot = true;
              this.callbacks.onBullseyeHit?.();
            }
          }

          this.rippleCenter.set(this.ball.position.x, this.ball.position.y, GOAL_Z - GOAL_DEPTH);
          this.rippleTime = 0.9;
          // Soften ball into the back net
          this.ballVel.multiplyScalar(0.28);
          this.finishShot('goal', normX, normY);
          return;
        }

        // Missed wide or over crossbar
        this.finishShot('miss', normX, normY);
        return;
      }

      // Safety timeout (very weak ground shot)
      if (this.flightTime > 2.6) {
        this.finishShot('miss', this.ball.position.x / GOAL_HALF_W, this.ball.position.y / GOAL_H);
        return;
      }
    }

    // Spawn luminous trail dots during active flight
    if (this.phase === 'flight' && this.flightTime > this.trailTimer + 0.032) {
      this.trailTimer = this.flightTime;
      const mat = new THREE.MeshBasicMaterial({
        color: Math.abs(this.afterTouchSpin) > 1.2 ? 0x38bdf8 : 0xfde047,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const dot = new THREE.Mesh(this.trailGeo, mat);
      dot.position.copy(this.ball.position);
      this.engine.scene.add(dot);
      this.trailDots.push({ mesh: dot, life: 0, maxLife: 0.34 });
    }
  }

  dispose(): void {
    this.removeUpdate();
    const canvas = this.engine.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.boundDown);
    canvas.removeEventListener('pointermove', this.boundMove);
    window.removeEventListener('pointerup', this.boundUp);
    window.removeEventListener('pointercancel', this.boundUp);
    this.clearWall();
    for (const td of this.trailDots) {
      (td.mesh.material as THREE.Material).dispose();
    }
    this.trailDots = [];
    this.trailGeo.dispose();
    this.skyTex?.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.engine.dispose();
  }
}
