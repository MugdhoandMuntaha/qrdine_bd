import * as THREE from 'three';
import { Easing, ThreeGameEngine } from '@/lib/game-engine/ThreeGameEngine';
import {
  getPitchBumpTexture,
  getSoccerBallBumpTexture,
  getSoccerBallTexture,
  getStadiumPitchTexture,
  type FootballTeamId,
} from '@/lib/game-engine/footballJerseyTextures';
import { loadGlbClone } from '@/lib/game-engine/glbAssetLoader';
import {
  applyRealisticKit,
  buildRealisticPlayerRig,
  type RealisticPlayerRig,
} from './footballPlayerRig';
import { buildCurvedStadiumBowl, type CurvedStadiumHandle } from './stadiumBuilder';
import {
  GOAL_H,
  GOAL_HALF_W,
  GOAL_Z,
  type FreeKickOutcome,
  type FreeKickShotResult,
  type FreeKickStageConfig,
} from './freeKickEngine';
import type { RaceTarget } from './shootingRaceEngine';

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
  jumpDelay: number;
}

interface ActiveRaceTargetMesh {
  data: RaceTarget;
  group: THREE.Group;
  currentX: number;
  currentY: number;
}

export interface FreeKickSceneCallbacks {
  onShotStart?: () => void;
  onWallBlock?: () => void;
  onKeeperSave?: () => void;
  onPostHit?: () => void;
  onBullseyeHit?: () => void;
  onGoalNet?: () => void;
  onAfterTouch?: (dir: -1 | 0 | 1) => void;
  onShotComplete?: (result: FreeKickShotResult & { hitRaceTargetId?: string | null }) => void;
}

function createSkyTexture(mode: StadiumTimeOfDay): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  if (mode === 'day') {
    g.addColorStop(0, '#1B6FD1');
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

function buildFallbackTargetDisc(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const rings: Array<{ rOut: number; rIn: number; col: number }> = [
    { rOut: 0.48, rIn: 0.34, col: colorHex },
    { rOut: 0.34, rIn: 0.21, col: 0xffffff },
    { rOut: 0.21, rIn: 0.09, col: colorHex },
    { rOut: 0.09, rIn: 0, col: 0xfde047 },
  ];
  for (const r of rings) {
    const geo = r.rIn === 0 ? new THREE.CircleGeometry(r.rOut, 24) : new THREE.RingGeometry(r.rIn, r.rOut, 28);
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: r.col, side: THREE.DoubleSide })));
  }
  return g;
}

function tintTargetGroup(group: THREE.Group, colorHex: number): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && (obj.name === 'OuterRing' || obj.name === 'InnerRing')) {
      const m = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.2,
      });
      obj.material = m;
    }
  });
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
  private stadium: CurvedStadiumHandle;

  private striker: RealisticPlayerRig;
  private keeper: RealisticPlayerRig;
  private wallGroup = new THREE.Group();
  private wallDefenders: WallDefender[] = [];

  private bullseyeGroup = new THREE.Group();
  private bullseyeActive = false;
  private bullseyeHitThisShot = false;

  private raceTargetsGroup = new THREE.Group();
  private raceTargetMeshes: ActiveRaceTargetMesh[] = [];
  private raceMode = false;
  private onFire = false;
  private hitRaceTargetId: string | null = null;

  private ballGroup = new THREE.Group();
  private ballShadow: THREE.Mesh;
  private strikerShadow: THREE.Mesh;
  private keeperShadow: THREE.Mesh;
  private spotDisc: THREE.Mesh;

  private aimOrbs: THREE.Mesh[] = [];
  private aimGroup = new THREE.Group();
  private crowdExcitement = 1;
  private dummy = new THREE.Object3D();

  private trailDots: TrailDot[] = [];
  private trailGeo: THREE.SphereGeometry;
  private trailTimer = 0;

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
  private resetDelayMs = 900;

  private swiping = false;
  private swipePoints: Array<{ x: number; y: number; t: number }> = [];
  private boundDown: (e: PointerEvent) => void;
  private boundMove: (e: PointerEvent) => void;
  private boundUp: () => void;
  private removeUpdate: () => void;

  constructor(
    container: HTMLElement,
    opts: {
      playerTeamId: FootballTeamId;
      opponentTeamId: FootballTeamId;
      stage: FreeKickStageConfig;
      timeOfDay?: StadiumTimeOfDay;
      raceMode?: boolean;
      callbacks: FreeKickSceneCallbacks;
    }
  ) {
    this.playerTeamId = opts.playerTeamId;
    this.opponentTeamId = opts.opponentTeamId;
    this.stage = opts.stage;
    this.raceMode = Boolean(opts.raceMode);
    this.resetDelayMs = this.raceMode ? 420 : 900;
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

    // PMREM Environment Map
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
    this.hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x1e6b34, 1.18);
    this.sunLight = new THREE.DirectionalLight(0xfffbe8, 2.1);
    this.sunLight.position.set(11, 20, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 16;
    this.sunLight.shadow.camera.bottom = -16;
    this.sunLight.shadow.bias = -0.0005;
    this.floodL = new THREE.PointLight(0xe0f2fe, 0.3, 48);
    this.floodL.position.set(-14, 13, -10);
    this.floodR = new THREE.PointLight(0xe0f2fe, 0.3, 48);
    this.floodR.position.set(14, 13, -10);
    scene.add(this.hemiLight, this.sunLight, this.floodL, this.floodR);

    // Apron & Striped Grass Pitch
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(66, 66),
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

    // Soft Contact Shadows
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

    // 270° Curved Architectural European Stadium Bowl + stadium-goal.glb + ripple net
    this.stadium = buildCurvedStadiumBowl(scene, {
      goalZ: GOAL_Z,
      goalHalfW: GOAL_HALF_W,
      goalH: GOAL_H,
      goalDepth: GOAL_DEPTH,
    });

    // Free Kick Bullseye Target (loads sculpted bullseye-target.glb!)
    const fbBull = buildFallbackTargetDisc(0xef4444);
    this.bullseyeGroup.add(fbBull);
    this.bullseyeGroup.visible = false;
    scene.add(this.bullseyeGroup);
    void loadGlbClone('/models/bullseye-target.glb')
      .then((glb) => {
        this.bullseyeGroup.remove(fbBull);
        this.bullseyeGroup.add(glb);
      })
      .catch(() => {});

    scene.add(this.raceTargetsGroup);

    // Aim trajectory dots ribbon
    const orbGeo = new THREE.SphereGeometry(0.11, 12, 10);
    for (let i = 0; i < 9; i += 1) {
      this.aimGroup.add(
        new THREE.Mesh(
          orbGeo,
          new THREE.MeshBasicMaterial({
            color: i >= 6 ? 0xfde047 : 0xffffff,
            transparent: true,
            opacity: 0.88 - i * 0.06,
          })
        )
      );
    }
    this.aimGroup.visible = false;
    scene.add(this.aimGroup);
    this.aimOrbs = this.aimGroup.children as THREE.Mesh[];

    // Match Football (instant procedural sphere swapped to 32-panel match-ball.glb!)
    const fallbackBall = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 36, 28),
      new THREE.MeshStandardMaterial({
        map: getSoccerBallTexture(),
        bumpMap: getSoccerBallBumpTexture(),
        bumpScale: 0.018,
        roughness: 0.24,
        metalness: 0.08,
      })
    );
    fallbackBall.castShadow = true;
    this.ballGroup.add(fallbackBall);
    scene.add(this.ballGroup);

    void loadGlbClone('/models/match-ball.glb')
      .then((glbBall) => {
        this.ballGroup.remove(fallbackBall);
        this.ballGroup.add(glbBall);
      })
      .catch(() => {});

    this.trailGeo = new THREE.SphereGeometry(BALL_R * 0.56, 10, 8);

    // Anatomical Player & Keeper Rigs
    this.striker = buildRealisticPlayerRig();
    this.keeper = buildRealisticPlayerRig();
    scene.add(this.striker.root, this.keeper.root, this.wallGroup);

    this.setTimeOfDay(opts.timeOfDay ?? 'day');
    this.loadStage(opts.stage, opts.playerTeamId, opts.opponentTeamId);

    // Direct Swipe / Drag-to-Kick + Mid-Air After-Touch Curve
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
        if (this.afterTouchPointerStartX === null) this.afterTouchPointerStartX = e.clientX;
        const deltaX = e.clientX - this.afterTouchPointerStartX;
        const rect = canvas.getBoundingClientRect();
        const norm = THREE.MathUtils.clamp(deltaX / Math.max(80, rect.width * 0.25), -1, 1);
        this.afterTouchSpin = norm * 9.8;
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

    // Update & Physics Loop
    this.removeUpdate = this.engine.onUpdate((dt, elapsed) => {
      this.stadium.ledTex.offset.x = (elapsed * 0.045) % 1;

      for (const cf of this.stadium.cornerFlags) {
        const attr = cf.geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < attr.count; i += 1) {
          const bx = cf.base[i * 3];
          attr.setZ(i, Math.sin(elapsed * 7 + bx * 5 + cf.phase) * 0.08 * Math.max(0, bx + 0.25));
        }
        attr.needsUpdate = true;
      }

      if (this.bullseyeActive && !this.bullseyeHitThisShot && !this.raceMode) {
        this.bullseyeGroup.visible = true;
        this.bullseyeGroup.scale.setScalar(1 + Math.sin(elapsed * 5.2) * 0.06);
        this.bullseyeGroup.rotation.z += dt * 0.8;
      } else {
        this.bullseyeGroup.visible = false;
      }

      // Animate Shooting Race Targets (moving gold target glides horizontally!)
      for (const rt of this.raceTargetMeshes) {
        if (rt.data.moving) {
          const xNorm =
            Math.sin(elapsed * (rt.data.moveSpeed || 1.5) + (rt.data.movePhase || 0)) * 0.68;
          rt.currentX = xNorm * GOAL_HALF_W;
        }
        rt.group.position.set(rt.currentX, rt.currentY, GOAL_Z + 0.14);
        rt.group.scale.setScalar(1 + Math.sin(elapsed * 5 + (rt.data.movePhase || 0)) * 0.05);
      }

      // Contact shadows
      const alt = Math.max(0, this.ballGroup.position.y - BALL_R);
      this.ballShadow.position.set(this.ballGroup.position.x, 0.014, this.ballGroup.position.z);
      this.ballShadow.scale.setScalar(Math.max(0.35, 1 - alt * 0.2));
      (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.1, 0.38 - alt * 0.09);
      this.strikerShadow.position.set(this.striker.root.position.x, 0.014, this.striker.root.position.z);
      this.keeperShadow.position.set(this.keeper.root.position.x, 0.014, this.keeper.root.position.z);

      if (this.phase === 'ready' || this.phase === 'windup') {
        this.keeper.root.position.x = Math.sin(elapsed * 2.2) * 0.35;
        this.keeper.body.position.y = 0.01 + Math.abs(Math.sin(elapsed * 5.4)) * 0.045;
      }

      if (this.phase === 'flight' || this.phase === 'resolved') {
        this.wallJumpTime += dt;
        for (const wd of this.wallDefenders) {
          const jt = this.wallJumpTime - wd.jumpDelay;
          if (jt > 0 && jt < 0.72) {
            const y = Math.sin((jt / 0.72) * Math.PI) * 0.68;
            wd.rig.root.position.y = y;
            wd.shadow.scale.setScalar(Math.max(0.55, 1 - y * 0.35));
          } else {
            wd.rig.root.position.y = 0;
            wd.shadow.scale.setScalar(1);
          }
        }
        this.stepPhysics(dt);
      }

      // Net ripple
      if (this.rippleTime > 0) {
        this.rippleTime = Math.max(0, this.rippleTime - dt);
        const amp = (this.rippleTime / 0.9) * 0.64;
        const posAttr = this.stadium.backNetGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i += 1) {
          const wx = this.stadium.backNetBasePos[i * 3];
          const wy = this.stadium.backNetBasePos[i * 3 + 1] + GOAL_H / 2;
          const d = Math.hypot(wx - this.rippleCenter.x, wy - this.rippleCenter.y);
          const wave = Math.exp(-d * 0.78) * Math.sin(elapsed * 26 - d * 4.5) * amp;
          posAttr.setZ(i, -Math.abs(wave) * 1.25 - wave * 0.35);
        }
        posAttr.needsUpdate = true;
      }

      // Animated curved-bowl spectators
      this.crowdExcitement = Math.max(1, this.crowdExcitement - dt * 0.42);
      for (let i = 0; i < this.stadium.spectatorBasePositions.length; i += 1) {
        const sp = this.stadium.spectatorBasePositions[i];
        const hop =
          Math.abs(Math.sin(elapsed * (2.5 * this.crowdExcitement) + sp.phase)) *
          (0.05 + (this.crowdExcitement - 1) * 0.16);
        this.dummy.position.set(sp.x, sp.y + hop, sp.z);
        this.dummy.lookAt(0, sp.y + hop, -2);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.stadium.spectatorsBody.setMatrixAt(i, this.dummy.matrix);
        this.dummy.position.set(sp.x, sp.y + 0.36 + hop, sp.z);
        this.dummy.updateMatrix();
        this.stadium.spectatorsHead.setMatrixAt(i, this.dummy.matrix);
      }
      this.stadium.spectatorsBody.instanceMatrix.needsUpdate = true;
      this.stadium.spectatorsHead.instanceMatrix.needsUpdate = true;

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
        (td.mesh.material as THREE.MeshBasicMaterial).opacity = f * (this.onFire ? 0.65 : 0.45);
      }
    });
  }

  setRaceTargets(targets: RaceTarget[], onFire: boolean): void {
    this.onFire = onFire;
    while (this.raceTargetsGroup.children.length > 0) {
      this.raceTargetsGroup.remove(this.raceTargetsGroup.children[0]);
    }
    this.raceTargetMeshes = [];

    if (!this.raceMode) return;

    for (const rt of targets) {
      const colHex = rt.kind === 'gold_moving' ? 0xf59e0b : rt.kind === 'red' ? 0xef4444 : 0x2563eb;
      const g = new THREE.Group();
      const fb = buildFallbackTargetDisc(colHex);
      g.add(fb);
      const scale = rt.radius / 0.46;
      g.scale.setScalar(scale);

      const cx = rt.normX * GOAL_HALF_W;
      const cy = rt.normY * GOAL_H;
      g.position.set(cx, cy, GOAL_Z + 0.14);
      this.raceTargetsGroup.add(g);
      this.raceTargetMeshes.push({ data: rt, group: g, currentX: cx, currentY: cy });

      void loadGlbClone('/models/bullseye-target.glb')
        .then((glb) => {
          tintTargetGroup(glb, colHex);
          g.remove(fb);
          g.add(glb);
        })
        .catch(() => {});
    }
  }

  setTimeOfDay(mode: StadiumTimeOfDay): void {
    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyTexture(mode);
    this.engine.scene.background = this.skyTex;

    if (mode === 'day') {
      this.engine.scene.fog = new THREE.FogExp2(0xcbe8ff, 0.0082);
      this.hemiLight.intensity = 1.2;
      this.sunLight.intensity = 2.1;
      this.floodL.intensity = 0.25;
      this.floodR.intensity = 0.25;
      this.stadium.fasciaMat.emissiveIntensity = 0.35;
      this.stadium.floodBeams.forEach((b) => { b.visible = false; });
    } else {
      this.engine.scene.fog = new THREE.FogExp2(0x061021, 0.0145);
      this.hemiLight.intensity = 0.72;
      this.sunLight.intensity = 1.25;
      this.floodL.intensity = 2.8;
      this.floodR.intensity = 2.8;
      this.stadium.fasciaMat.emissiveIntensity = 0.9;
      this.stadium.floodBeams.forEach((b) => { b.visible = true; });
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
    this.hitRaceTargetId = null;
    this.keeperReacted = false;
    this.keeperDiveActive = false;
    this.afterTouchSpin = 0;
    this.baseSpin = 0;
    this.wallJumpTime = 0;
    this.flightTime = 0;

    this.ballGroup.position.set(stage.ballX, BALL_R, stage.ballZ);
    this.ballGroup.rotation.set(0, 0, 0);
    this.ballVel.set(0, 0, 0);
    this.spotDisc.position.set(stage.ballX, 0.006, stage.ballZ);

    const toGoalX = 0 - stage.ballX;
    const toGoalZ = GOAL_Z - stage.ballZ;
    const dist = Math.hypot(toGoalX, toGoalZ) || 1;
    const fwdX = toGoalX / dist;
    const fwdZ = toGoalZ / dist;
    const angleToGoal = Math.atan2(fwdX, fwdZ);

    this.engine.moveCameraTo(
      [stage.ballX - fwdX * 5.4, 2.55, stage.ballZ - fwdZ * 5.4],
      [stage.ballX * 0.25, 1.1, GOAL_Z + 0.6],
      this.raceMode ? 0.25 : 0.52
    );

    applyRealisticKit(this.striker, playerTeamId, false);
    this.striker.root.position.set(stage.ballX - fwdX * 1.45 - 0.55, 0, stage.ballZ - fwdZ * 1.45);
    this.striker.root.rotation.set(0, angleToGoal, 0);
    this.striker.body.position.set(0, 0, 0);
    this.striker.body.rotation.set(0, 0, 0);
    this.striker.leftLeg.rotation.set(0, 0, 0);
    this.striker.rightLeg.rotation.set(0, 0, 0);
    this.striker.leftKnee.rotation.set(0, 0, 0);
    this.striker.rightKnee.rotation.set(0, 0, 0);

    applyRealisticKit(this.keeper, opponentTeamId, true);
    this.keeper.root.position.set(0, 0, GOAL_Z + 0.35);
    this.keeper.root.rotation.set(0, 0, 0);
    this.keeper.body.position.set(0, 0, 0);
    this.keeper.body.rotation.set(0, 0, 0);
    this.keeper.leftArm.rotation.set(0, 0, -0.68);
    this.keeper.rightArm.rotation.set(0, 0, 0.68);
    this.keeper.leftForearm.rotation.set(-0.7, 0, 0);
    this.keeper.rightForearm.rotation.set(-0.7, 0, 0);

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
        this.wallDefenders.push({ rig, shadow: sh, jumpDelay: Math.random() * 0.08 });
      }
    }

    if (stage.bullseye && !this.raceMode) {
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
    const dy = first.y - last.y;
    if (dy < 26 || Math.hypot(dx, dy) < 30) return null;

    const rect = this.engine.renderer.domElement.getBoundingClientRect();
    const normUp = THREE.MathUtils.clamp(dy / Math.max(120, rect.height * 0.42), 0.35, 1.15);
    const normSide = THREE.MathUtils.clamp(dx / Math.max(110, rect.width * 0.32), -1.15, 1.15);

    const mid = this.swipePoints[Math.floor(this.swipePoints.length / 2)];
    const expectedMidX = (first.x + last.x) / 2;
    const curveDev = (last.x - mid.x) - (mid.x - first.x);
    const spinRaw = THREE.MathUtils.clamp(curveDev * 0.085 + (mid.x - expectedMidX) * -0.05, -1, 1);

    const toGoalX = 0 - this.stage.ballX;
    const toGoalZ = GOAL_Z - this.stage.ballZ;
    const dist = Math.hypot(toGoalX, toGoalZ) || 1;
    const fwdX = toGoalX / dist;
    const fwdZ = toGoalZ / dist;
    const rightX = -fwdZ;
    const rightZ = fwdX;

    const speed = 15.5 + normUp * 7.9;
    const lateral = normSide * 6.8;
    const lift = 4.4 + normUp * 5.2;

    return {
      vel: new THREE.Vector3(fwdX * speed + rightX * lateral, lift, fwdZ * speed + rightZ * lateral),
      spin: spinRaw * 8.4,
    };
  }

  private updateAimPreview(): void {
    const shot = this.computeSwipeShot();
    if (!shot) {
      this.aimGroup.visible = false;
      return;
    }
    this.aimGroup.visible = true;
    const p = this.ballGroup.position.clone();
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

    this.engine.addTween({
      duration: 0.19,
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

    if (outcome === 'goal') {
      this.crowdExcitement = 3.0;
      this.callbacks.onGoalNet?.();
      this.engine.spawnBurst(
        new THREE.Vector3(normX * GOAL_HALF_W, Math.max(0.5, normY * GOAL_H), GOAL_Z + 0.25),
        this.onFire || this.bullseyeHitThisShot || this.hitRaceTargetId
          ? [0xf97316, 0xfde047, 0xef4444, 0xffffff]
          : [0xfde047, 0x22c55e, 0xffffff, 0x38bdf8],
        this.onFire ? 56 : 36,
        5.6
      );
      this.engine.shake(0.16, 0.26);
    } else if (outcome === 'saved') {
      this.callbacks.onKeeperSave?.();
      this.engine.shake(0.14, 0.2);
    } else if (outcome === 'wall') {
      this.callbacks.onWallBlock?.();
      this.engine.shake(0.18, 0.24);
    } else if (outcome === 'post') {
      this.callbacks.onPostHit?.();
      this.engine.shake(0.24, 0.3);
    }

    const result = {
      outcome,
      normX,
      normY,
      hitPost: this.hitPostThisShot,
      hitCrossbar: this.hitCrossbarThisShot,
      hitBullseye: this.bullseyeHitThisShot,
      hitRaceTargetId: this.hitRaceTargetId,
    };

    window.setTimeout(() => {
      this.callbacks.onShotComplete?.(result);
    }, this.resetDelayMs);
  }

  private stepPhysics(dt: number): void {
    this.flightTime += dt;

    if (this.phase === 'flight' && !this.keeperReacted && this.flightTime >= 0.15) {
      this.keeperReacted = true;
      this.keeperDiveActive = true;
      const vz = this.ballVel.z;
      const tHit = vz < -0.5 ? Math.max(0.05, Math.min(1.2, (GOAL_Z - this.ballGroup.position.z) / vz)) : 0.5;
      const totalSpin = this.baseSpin + this.afterTouchSpin * 0.3;
      const predX = this.ballGroup.position.x + this.ballVel.x * tHit + 0.5 * totalSpin * tHit * tHit;
      const predY = this.ballGroup.position.y + this.ballVel.y * tHit - 0.5 * GRAVITY * tHit * tHit;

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
        },
      });
    }

    const subDt = dt / 3;
    for (let s = 0; s < 3; s += 1) {
      const totalSpin = this.baseSpin + this.afterTouchSpin;
      if (this.phase === 'flight') {
        this.ballVel.x += totalSpin * subDt;
      }
      this.ballVel.y -= GRAVITY * subDt;
      this.ballGroup.position.addScaledVector(this.ballVel, subDt);

      this.ballGroup.rotation.x += this.ballVel.z * subDt * 1.45;
      this.ballGroup.rotation.z -= (this.ballVel.x + totalSpin * 0.2) * subDt * 1.2;

      if (this.ballGroup.position.y < BALL_R) {
        this.ballGroup.position.y = BALL_R;
        this.ballVel.y = Math.abs(this.ballVel.y) * 0.48;
        this.ballVel.x *= 0.86;
        this.ballVel.z *= 0.86;
      }

      if (this.phase !== 'flight') continue;

      // Wall collision
      for (const wd of this.wallDefenders) {
        const dx = Math.abs(this.ballGroup.position.x - wd.rig.root.position.x);
        const dz = Math.abs(this.ballGroup.position.z - wd.rig.root.position.z);
        const minY = wd.rig.root.position.y;
        if (dx < 0.46 && dz < 0.4 && this.ballGroup.position.y >= minY && this.ballGroup.position.y <= minY + 1.98) {
          this.ballVel.z = Math.abs(this.ballVel.z) * 0.45;
          this.ballVel.y = Math.max(2.2, Math.abs(this.ballVel.y) * 0.5);
          this.finishShot('wall', this.ballGroup.position.x / GOAL_HALF_W, this.ballGroup.position.y / GOAL_H);
          return;
        }
      }

      // Post & crossbar collision
      if (Math.abs(this.ballGroup.position.z - GOAL_Z) <= BALL_R + 0.14) {
        for (const px of [-GOAL_HALF_W, GOAL_HALF_W]) {
          if (this.ballGroup.position.y <= GOAL_H + 0.1 && Math.hypot(this.ballGroup.position.x - px, this.ballGroup.position.z - GOAL_Z) < BALL_R + 0.088) {
            this.hitPostThisShot = true;
            const goingIn = Math.abs(this.ballGroup.position.x) > GOAL_HALF_W - 0.12 && this.ballVel.x * Math.sign(px) < 0;
            if (!goingIn) {
              this.ballVel.z = Math.abs(this.ballVel.z) * 0.55;
              this.ballVel.x = -this.ballVel.x * 0.65;
              this.finishShot('post', this.ballGroup.position.x / GOAL_HALF_W, this.ballGroup.position.y / GOAL_H);
              return;
            }
          }
        }
        if (Math.abs(this.ballGroup.position.x) <= GOAL_HALF_W + 0.1 && Math.hypot(this.ballGroup.position.y - GOAL_H, this.ballGroup.position.z - GOAL_Z) < BALL_R + 0.088) {
          this.hitCrossbarThisShot = true;
          if (this.ballGroup.position.y >= GOAL_H - 0.02) {
            this.ballVel.z = Math.abs(this.ballVel.z) * 0.55;
            this.ballVel.y = Math.abs(this.ballVel.y) * 0.5;
            this.finishShot('post', this.ballGroup.position.x / GOAL_HALF_W, 1.0);
            return;
          }
        }
      }

      // Keeper save
      if (this.ballGroup.position.z <= GOAL_Z + 0.65 && this.ballGroup.position.z >= GOAL_Z - 0.1) {
        const kx = this.keeper.root.position.x;
        const ky = 0.95 + this.keeper.body.position.y;
        const reachX = this.keeperDiveActive ? 0.88 : 0.6;
        if (Math.abs(this.ballGroup.position.x - kx) < reachX && Math.abs(this.ballGroup.position.y - ky) < 0.96) {
          this.ballVel.z = Math.abs(this.ballVel.z) * 0.42;
          this.ballVel.x = (this.ballGroup.position.x >= kx ? 1 : -1) * 3.8;
          this.ballVel.y = 2.6;
          this.finishShot('saved', this.ballGroup.position.x / GOAL_HALF_W, this.ballGroup.position.y / GOAL_H);
          return;
        }
      }

      // Goal line crossing
      if (this.ballGroup.position.z <= GOAL_Z) {
        const insideX = Math.abs(this.ballGroup.position.x) < GOAL_HALF_W - BALL_R * 0.3;
        const insideY = this.ballGroup.position.y < GOAL_H - BALL_R * 0.25 && this.ballGroup.position.y >= 0;
        const normX = this.ballGroup.position.x / GOAL_HALF_W;
        const normY = this.ballGroup.position.y / GOAL_H;

        if (insideX && insideY) {
          if (this.raceMode) {
            for (const rt of this.raceTargetMeshes) {
              if (Math.hypot(this.ballGroup.position.x - rt.currentX, this.ballGroup.position.y - rt.currentY) <= rt.data.radius + BALL_R) {
                this.hitRaceTargetId = rt.data.id;
                this.callbacks.onBullseyeHit?.();
                break;
              }
            }
          } else if (this.bullseyeActive && this.stage.bullseye) {
            const tx = this.stage.bullseye.normX * GOAL_HALF_W;
            const ty = this.stage.bullseye.normY * GOAL_H;
            if (Math.hypot(this.ballGroup.position.x - tx, this.ballGroup.position.y - ty) <= this.stage.bullseye.radius + BALL_R) {
              this.bullseyeHitThisShot = true;
              this.callbacks.onBullseyeHit?.();
            }
          }

          this.rippleCenter.set(this.ballGroup.position.x, this.ballGroup.position.y, GOAL_Z - GOAL_DEPTH);
          this.rippleTime = 0.9;
          this.ballVel.multiplyScalar(0.28);
          this.finishShot('goal', normX, normY);
          return;
        }
        this.finishShot('miss', normX, normY);
        return;
      }

      if (this.flightTime > 2.4) {
        this.finishShot('miss', this.ballGroup.position.x / GOAL_HALF_W, this.ballGroup.position.y / GOAL_H);
        return;
      }
    }

    // Luminous or 🔥 Fireball trail
    if (this.phase === 'flight' && this.flightTime > this.trailTimer + 0.03) {
      this.trailTimer = this.flightTime;
      const dotColor = this.onFire
        ? 0xf97316
        : Math.abs(this.afterTouchSpin) > 1.2
          ? 0x38bdf8
          : 0xfde047;
      const dot = new THREE.Mesh(
        this.trailGeo,
        new THREE.MeshBasicMaterial({
          color: dotColor,
          transparent: true,
          opacity: this.onFire ? 0.72 : 0.45,
          depthWrite: false,
        })
      );
      dot.position.copy(this.ballGroup.position);
      this.engine.scene.add(dot);
      this.trailDots.push({ mesh: dot, life: 0, maxLife: this.onFire ? 0.4 : 0.32 });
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
