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
import { DIVE_ZONE_COORDS, type EvaluatedShot } from './penaltyEngine';

export type PenaltyCameraMode = 'broadcast' | 'striker_low' | 'keeper_pov';

const GOAL_Z = -8.5;
const GOAL_HALF_W = 2.8;
const GOAL_H = 2.35;
const GOAL_DEPTH = 1.9;
const BALL_SPOT_Z = 2.0;
const BALL_R = 0.21;

const CAMERA_MODES: Record<
  PenaltyCameraMode,
  { pos: [number, number, number]; look: [number, number, number] }
> = {
  broadcast: { pos: [0, 2.75, 7.25], look: [0, 1.05, GOAL_Z + 1.4] },
  striker_low: { pos: [0.42, 1.68, 6.25], look: [0, 1.2, GOAL_Z] },
  keeper_pov: { pos: [0, 2.45, -11.45], look: [0, 1.05, 2.4] },
};

interface TrailDot {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class PenaltyShootout3DScene {
  readonly engine: ThreeGameEngine;

  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private striker: RealisticPlayerRig;
  private keeper: RealisticPlayerRig;
  private ball: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private strikerShadow: THREE.Mesh;
  private keeperShadow: THREE.Mesh;

  private aimPlane: THREE.Mesh;
  private aimRing: THREE.Group;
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
  private trailSpawnTimer = 0;

  private cameraMode: PenaltyCameraMode = 'broadcast';
  private animating = false;
  private showAim = true;
  private rippleTime = 0;
  private rippleCenter = new THREE.Vector3(0, 1.2, GOAL_Z - GOAL_DEPTH);
  private removeUpdate: () => void;
  private onAimChange: ((aimX: number, aimY: number) => void) | null = null;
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
      background: 0x061021,
      parallax: false,
    });

    const { scene, renderer } = this.engine;
    scene.fog = new THREE.FogExp2(0x061021, 0.0155);

    // Night-stadium PMREM reflections so metallic posts, leather ball & boots glint realistically
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0b162c);
    const envLampGeo = new THREE.BoxGeometry(8, 2, 2);
    const envLampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    for (const [x, y, z] of [
      [-12, 12, -10],
      [12, 12, -10],
      [-12, 12, 10],
      [12, 12, 10],
    ]) {
      const l = new THREE.Mesh(envLampGeo, envLampMat);
      l.position.set(x, y, z);
      envScene.add(l);
    }
    this.envRT = this.pmremGenerator.fromScene(envScene, 0.04);
    scene.environment = this.envRT.texture;
    envLampGeo.dispose();
    envLampMat.dispose();

    // Multi-light Night Stadium Lighting Rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f3d20, 0.85);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffdf5, 1.65);
    key.position.set(10, 19, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const floodL = new THREE.PointLight(0xe0f2fe, 2.6, 46);
    floodL.position.set(-14, 13, -10);
    const floodR = new THREE.PointLight(0xe0f2fe, 2.6, 46);
    floodR.position.set(14, 13, -10);
    const rimBack = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rimBack.position.set(0, 8, -16);
    scene.add(floodL, floodR, rimBack);

    // Technical Athletic Apron surrounding the grass pitch
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 54),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, -0.02, -3);
    apron.receiveShadow = true;
    scene.add(apron);

    // Striped Stadium Grass Pitch with Grass Blade Bump Map
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 34),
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

    // Raised 3D white chalk penalty spot disc
    const spot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.012, 20),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 })
    );
    spot.position.set(0, 0.006, BALL_SPOT_Z);
    scene.add(spot);

    // Soft Ground Contact Shadows
    const makeShadowDisc = (radius: number) => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 24),
        new THREE.MeshBasicMaterial({
          color: 0x000000,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.014;
      scene.add(m);
      return m;
    };
    this.ballShadow = makeShadowDisc(0.28);
    this.strikerShadow = makeShadowDisc(0.46);
    this.keeperShadow = makeShadowDisc(0.48);

    // Realistic 3D Goalpost Assembly + Mitered Joints + Rear Stanchions + Knotted Alpha Net
    this.buildRealisticGoal(scene);

    // Initialize backNetGeo & base positions (created inside buildRealisticGoal)
    // Multi-tier Architectural Stadium Bowl + InstancedMesh 3D Spectators + Floodlights + Props
    const { bodyInst, headInst } = this.buildStadiumArchitecture(scene);
    this.spectatorsBody = bodyInst;
    this.spectatorsHead = headInst;

    // LED Perimeter Advertising Boards
    this.ledTex = getStadiumLedTexture();
    const ledMat = new THREE.MeshStandardMaterial({
      map: this.ledTex,
      emissiveMap: this.ledTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    const ledFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const buildLedRun = (w: number, x: number, z: number, rotY: number) => {
      const g = new THREE.Group();
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.88), ledMat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.92, 0.16), ledFrameMat);
      back.position.z = -0.09;
      g.add(face, back);
      g.position.set(x, 0.46, z);
      g.rotation.y = rotY;
      scene.add(g);
    };
    buildLedRun(26, 0, GOAL_Z - 3.6, 0);
    buildLedRun(18, -13.2, -3.1, Math.PI / 2);
    buildLedRun(18, 13.2, -3.1, -Math.PI / 2);

    // Fluttering 3D Corner Flags
    this.buildCornerFlag(scene, -11.8, GOAL_Z + 0.05, 0);
    this.buildCornerFlag(scene, 11.8, GOAL_Z + 0.05, 1.8);

    // Pitchside Broadcast Cameras & Dugout
    this.buildBroadcastCamera(scene, -4.9, GOAL_Z - 1.3, 0.55);
    this.buildBroadcastCamera(scene, 5.1, GOAL_Z - 1.1, -0.58);
    this.buildDugout(scene, -10.8, 0.2);

    // Invisible Aiming Plane across goal mouth
    this.aimPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(GOAL_HALF_W * 2.3, GOAL_H * 1.3),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.aimPlane.position.set(0, GOAL_H * 0.56, GOAL_Z + 0.08);
    scene.add(this.aimPlane);

    // Crisp 3D Aim Reticle Ring
    this.aimRing = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide });
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.32, 32), ringMat);
    const crossH = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.035), ringMat);
    const crossV = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.56), ringMat);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), ringMat);
    this.aimRing.add(outer, crossH, crossV, inner);
    this.aimRing.position.set(0, GOAL_H * 0.48, GOAL_Z + 0.14);
    scene.add(this.aimRing);

    // High-Poly Bump-Mapped Match Football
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
    this.ball.position.set(0, BALL_R, BALL_SPOT_Z);
    this.ball.castShadow = true;
    scene.add(this.ball);

    this.trailGeo = new THREE.SphereGeometry(BALL_R * 0.58, 12, 10);

    // Anatomical Articulated 3D Striker & Goalkeeper Rigs
    this.striker = buildRealisticPlayerRig();
    this.keeper = buildRealisticPlayerRig();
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

    // Continuous 3D animation update loop
    this.removeUpdate = this.engine.onUpdate((dt, elapsed) => {
      this.aimRing.visible = this.showAim && !this.animating;
      if (this.aimRing.visible) {
        const pulse = 1 + Math.sin(elapsed * 6.5) * 0.07;
        this.aimRing.scale.setScalar(pulse);
      }

      // Scroll LED perimeter boards smoothly
      this.ledTex.offset.x = (elapsed * 0.045) % 1;

      // Fluttering 3D corner flags
      for (const cf of this.cornerFlags) {
        const attr = cf.geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < attr.count; i += 1) {
          const bx = cf.base[i * 3];
          const wave = Math.sin(elapsed * 7 + bx * 5 + cf.phase) * 0.08 * Math.max(0, bx + 0.25);
          attr.setZ(i, wave);
        }
        attr.needsUpdate = true;
      }

      // Dynamic contact shadows tracking positions & ball altitude
      const ballAlt = Math.max(0, this.ball.position.y - BALL_R);
      this.ballShadow.position.set(this.ball.position.x, 0.014, this.ball.position.z);
      const bsScale = Math.max(0.35, 1 - ballAlt * 0.22);
      this.ballShadow.scale.setScalar(bsScale);
      (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.44 - ballAlt * 0.12);

      this.strikerShadow.position.set(this.striker.root.position.x, 0.014, this.striker.root.position.z);
      this.keeperShadow.position.set(this.keeper.root.position.x, 0.014, this.keeper.root.position.z);

      // Goalkeeper ready-stance athletic sway
      if (!this.animating) {
        this.keeper.root.position.x = Math.sin(elapsed * 2.2) * 0.2;
        this.keeper.body.position.y = 0.01 + Math.abs(Math.sin(elapsed * 5.2)) * 0.045;
        this.keeper.leftKnee.rotation.x = 0.22;
        this.keeper.rightKnee.rotation.x = 0.22;
        this.keeper.leftLeg.rotation.x = -0.18;
        this.keeper.rightLeg.rotation.x = -0.18;
        this.keeper.leftForearm.rotation.x = -0.75;
        this.keeper.rightForearm.rotation.x = -0.75;
      }

      // Back Net Ripple Deformation
      if (this.rippleTime > 0) {
        this.rippleTime = Math.max(0, this.rippleTime - dt);
        const amp = (this.rippleTime / 0.9) * 0.62;
        const posAttr = this.backNetGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i += 1) {
          const wx = this.backNetBasePos[i * 3];
          const wy = this.backNetBasePos[i * 3 + 1] + GOAL_H / 2;
          const dist = Math.hypot(wx - this.rippleCenter.x, wy - this.rippleCenter.y);
          const wave = Math.exp(-dist * 0.78) * Math.sin(elapsed * 26 - dist * 4.5) * amp;
          posAttr.setZ(i, -Math.abs(wave) * 1.25 - wave * 0.35);
        }
        posAttr.needsUpdate = true;
      }

      // Animated InstancedMesh 3D Spectators (wave cheer excitement after GOAL!)
      this.crowdExcitement = Math.max(1, this.crowdExcitement - dt * 0.45);
      for (let i = 0; i < this.spectatorBasePositions.length; i += 1) {
        const sp = this.spectatorBasePositions[i];
        const hop =
          Math.abs(Math.sin(elapsed * (2.6 * this.crowdExcitement) + sp.phase)) *
          (0.05 + (this.crowdExcitement - 1) * 0.16);
        this.dummy.position.set(sp.x, sp.y + hop, sp.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.spectatorsBody.setMatrixAt(i, this.dummy.matrix);

        this.dummy.position.set(sp.x, sp.y + 0.34 + hop, sp.z);
        this.dummy.updateMatrix();
        this.spectatorsHead.setMatrixAt(i, this.dummy.matrix);
      }
      this.spectatorsBody.instanceMatrix.needsUpdate = true;
      this.spectatorsHead.instanceMatrix.needsUpdate = true;

      // Update fading 3D ball trajectory trail spheres
      for (let i = this.trailDots.length - 1; i >= 0; i -= 1) {
        const td = this.trailDots[i];
        td.life += dt;
        if (td.life >= td.maxLife) {
          scene.remove(td.mesh);
          (td.mesh.material as THREE.Material).dispose();
          this.trailDots.splice(i, 1);
          continue;
        }
        const fade = 1 - td.life / td.maxLife;
        td.mesh.scale.setScalar(0.35 + fade * 0.65);
        (td.mesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.38;
      }
    });
  }

  private buildRealisticGoal(scene: THREE.Scene): void {
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.16,
      metalness: 0.38,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.55,
    });

    // Main cylindrical aluminum posts & crossbar
    const postGeo = new THREE.CylinderGeometry(0.082, 0.082, GOAL_H, 20);
    for (const sx of [-GOAL_HALF_W, GOAL_HALF_W]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(sx, GOAL_H / 2, GOAL_Z);
      post.castShadow = true;
      scene.add(post);

      // Rounded top corner elbow joint
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.092, 16, 12), jointMat);
      elbow.position.set(sx, GOAL_H, GOAL_Z);
      scene.add(elbow);

      // Rear D-support stanchions & diagonal brace
      const topBar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, GOAL_DEPTH, 12),
        jointMat
      );
      topBar.rotation.x = Math.PI / 2;
      topBar.position.set(sx, GOAL_H, GOAL_Z - GOAL_DEPTH / 2);

      const bottomBar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.046, 0.046, GOAL_DEPTH, 12),
        jointMat
      );
      bottomBar.rotation.x = Math.PI / 2;
      bottomBar.position.set(sx, 0.045, GOAL_Z - GOAL_DEPTH / 2);

      const rearLeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, GOAL_H, 12),
        jointMat
      );
      rearLeg.position.set(sx, GOAL_H / 2, GOAL_Z - GOAL_DEPTH);
      scene.add(topBar, bottomBar, rearLeg);
    }

    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.082, GOAL_HALF_W * 2, 20),
      postMat
    );
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, GOAL_H, GOAL_Z);
    bar.castShadow = true;
    scene.add(bar);

    const groundRearBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, GOAL_HALF_W * 2, 12),
      jointMat
    );
    groundRearBar.rotation.z = Math.PI / 2;
    groundRearBar.position.set(0, 0.045, GOAL_Z - GOAL_DEPTH);
    scene.add(groundRearBar);

    // 3D net clips along crossbar
    const clipMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
    const clipGeo = new THREE.TorusGeometry(0.088, 0.012, 6, 12);
    for (let x = -GOAL_HALF_W + 0.35; x < GOAL_HALF_W; x += 0.55) {
      const clip = new THREE.Mesh(clipGeo, clipMat);
      clip.rotation.y = Math.PI / 2;
      clip.position.set(x, GOAL_H, GOAL_Z);
      scene.add(clip);
    }

    // Knotted Alpha-Cutout Goal Netting (NOT wireframe!)
    const netTex = getGoalNetTexture();
    const netMat = new THREE.MeshStandardMaterial({
      map: netTex,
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
    scene.add(backNet);

    const sideNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_H, 10, 10);
    const leftNet = new THREE.Mesh(sideNetGeo, netMat);
    leftNet.rotation.y = Math.PI / 2;
    leftNet.position.set(-GOAL_HALF_W, GOAL_H / 2, GOAL_Z - GOAL_DEPTH / 2);
    const rightNet = new THREE.Mesh(sideNetGeo, netMat);
    rightNet.rotation.y = -Math.PI / 2;
    rightNet.position.set(GOAL_HALF_W, GOAL_H / 2, GOAL_Z - GOAL_DEPTH / 2);

    const topNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH, 16, 6);
    const topNet = new THREE.Mesh(topNetGeo, netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, GOAL_H, GOAL_Z - GOAL_DEPTH / 2);
    scene.add(leftNet, rightNet, topNet);
  }

  private buildStadiumArchitecture(scene: THREE.Scene): {
    bodyInst: THREE.InstancedMesh;
    headInst: THREE.InstancedMesh;
  } {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88 });
    const tierMat = new THREE.MeshStandardMaterial({ color: 0x172540, roughness: 0.84 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.45 });
    const fasciaMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });

    // Multi-tier stands behind goal
    for (let t = 0; t < 6; t += 1) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(36, 0.85, 1.35), t % 2 === 0 ? concreteMat : tierMat);
      step.position.set(0, 0.55 + t * 0.92, GOAL_Z - 5.4 - t * 1.15);
      step.receiveShadow = true;
      scene.add(step);
    }

    // Side stand wings
    for (const side of [-1, 1]) {
      for (let t = 0; t < 4; t += 1) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 22), t % 2 === 0 ? concreteMat : tierMat);
        wing.position.set(side * (15.2 + t * 1.1), 0.55 + t * 0.9, -3.5);
        scene.add(wing);
      }
    }

    // Stadium Roof Canopy & Glowing Fascia Strip
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(38, 0.55, 10), roofMat);
    canopy.position.set(0, 9.6, GOAL_Z - 9.2);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(38, 0.24, 0.22), fasciaMat);
    fascia.position.set(0, 9.28, GOAL_Z - 4.2);
    scene.add(canopy, fascia);

    // 4 Realistic Lattice Floodlight Pylon Towers w/ Volumetric Light Beams
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 });
    const lampFaceMat = new THREE.MeshBasicMaterial({ color: 0xfffef0 });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.045,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const [tx, tz] of [
      [-13.8, -13.5],
      [13.8, -13.5],
      [-14.8, 7.5],
      [14.8, 7.5],
    ]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 13.5, 10), pylonMat);
      mast.position.set(tx, 6.75, tz);
      scene.add(mast);

      const bank = new THREE.Group();
      bank.position.set(tx, 13.5, tz);
      bank.lookAt(0, 0, -2.5);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.4, 0.28), pylonMat);
      bank.add(frame);
      for (let r = -1; r <= 1; r += 1) {
        for (let c = -1.5; c <= 1.5; c += 1) {
          const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.14), lampFaceMat);
          bulb.position.set(c * 0.65, r * 0.42, 0.18);
          bank.add(bulb);
        }
      }
      // Subtle volumetric floodlight beam cone
      const beam = new THREE.Mesh(new THREE.ConeGeometry(5.6, 17.5, 16, 1, true), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, 0, 8.8);
      bank.add(beam);
      scene.add(bank);
    }

    // InstancedMesh 3D Spectators (420 seated fans)
    const count = 420;
    const bodyGeo = new THREE.BoxGeometry(0.32, 0.46, 0.22);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
    const headGeo = new THREE.SphereGeometry(0.11, 8, 6);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.65 });
    const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
    const headInst = new THREE.InstancedMesh(headGeo, headMat, count);

    const shirtPalette = [0xf8fafc, 0x38bdf8, 0xfacc15, 0xe11d48, 0x16a34a, 0xff943b, 0x2563eb];
    const tmpColor = new THREE.Color();

    for (let i = 0; i < count; i += 1) {
      const tier = Math.floor(Math.random() * 6);
      const x = (Math.random() - 0.5) * 32;
      const y = 1.2 + tier * 0.92;
      const z = GOAL_Z - 5.2 - tier * 1.15 + (Math.random() - 0.5) * 0.4;
      this.spectatorBasePositions.push({ x, y, z, phase: Math.random() * Math.PI * 2 });

      tmpColor.setHex(shirtPalette[i % shirtPalette.length]);
      bodyInst.setColorAt(i, tmpColor);

      this.dummy.position.set(x, y, z);
      this.dummy.scale.set(1, 1, 1);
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
    pole.castShadow = true;
    scene.add(pole);

    const flagGeo = new THREE.PlaneGeometry(0.5, 0.34, 8, 4);
    const flag = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide, roughness: 0.6 })
    );
    flag.position.set(x + 0.25, 1.16, z);
    scene.add(flag);

    this.cornerFlags.push({
      geo: flagGeo,
      base: new Float32Array(flagGeo.attributes.position.array),
      phase,
    });
  }

  private buildBroadcastCamera(scene: THREE.Scene, x: number, z: number, rotY: number): void {
    const g = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9 });
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.05, 6), darkMat);
      leg.position.set(Math.cos(a) * 0.24, 0.48, Math.sin(a) * 0.24);
      leg.rotation.z = Math.cos(a) * 0.32;
      leg.rotation.x = -Math.sin(a) * 0.32;
      g.add(leg);
    }
    const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.48), darkMat);
    camBody.position.y = 1.04;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 12), lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 1.04, 0.32);
    g.add(camBody, lens);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
  }

  private buildDugout(scene: THREE.Scene, x: number, z: number): void {
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.28,
      roughness: 0.12,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.6 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.8), glassMat);
    back.rotation.y = Math.PI / 2;
    back.position.set(-0.6, 0.9, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 4.3), frameMat);
    roof.position.set(0, 1.85, 0);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 3.8), benchMat);
    bench.position.set(-0.25, 0.28, 0);
    g.add(back, roof, bench);
    g.position.set(x, 0, z);
    scene.add(g);
  }

  private spawnTrailDot(pos: THREE.Vector3): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.trailGeo, mat);
    mesh.position.copy(pos);
    this.engine.scene.add(mesh);
    this.trailDots.push({ mesh, life: 0, maxLife: 0.32 });
  }

  applyKits(
    playerTeamId: FootballTeamId,
    opponentTeamId: FootballTeamId,
    playerIsShooting: boolean
  ): void {
    applyRealisticKit(this.striker, playerIsShooting ? playerTeamId : opponentTeamId, false);
    applyRealisticKit(this.keeper, playerIsShooting ? opponentTeamId : playerTeamId, true);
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
    this.aimRing.position.set(normX * GOAL_HALF_W, normY * GOAL_H, GOAL_Z + 0.14);
  }

  resetPositions(): void {
    this.animating = false;
    this.ball.position.set(0, BALL_R, BALL_SPOT_Z);
    this.ball.rotation.set(0, 0, 0);

    // Striker athletic stance facing goal (-Z)
    this.striker.root.position.set(-0.78, 0, BALL_SPOT_Z + 2.25);
    this.striker.root.rotation.set(0, Math.PI, 0);
    this.striker.body.position.set(0, 0, 0);
    this.striker.body.rotation.set(0, 0, 0);
    this.striker.leftLeg.rotation.set(0, 0, 0);
    this.striker.rightLeg.rotation.set(0, 0, 0);
    this.striker.leftKnee.rotation.set(0, 0, 0);
    this.striker.rightKnee.rotation.set(0, 0, 0);
    this.striker.leftArm.rotation.set(0, 0, -0.22);
    this.striker.rightArm.rotation.set(0, 0, 0.22);
    this.striker.leftForearm.rotation.set(-0.35, 0, 0);
    this.striker.rightForearm.rotation.set(-0.35, 0, 0);

    // Keeper ready stance on goal line facing striker (+Z)
    this.keeper.root.position.set(0, 0, GOAL_Z + 0.35);
    this.keeper.root.rotation.set(0, 0, 0);
    this.keeper.body.position.set(0, 0, 0);
    this.keeper.body.rotation.set(0, 0, 0);
    this.keeper.leftArm.rotation.set(0, 0, -0.7);
    this.keeper.rightArm.rotation.set(0, 0, 0.7);
    this.keeper.leftForearm.rotation.set(-0.75, 0, 0);
    this.keeper.rightForearm.rotation.set(-0.75, 0, 0);
    this.keeper.leftLeg.rotation.set(-0.18, 0, 0);
    this.keeper.rightLeg.rotation.set(-0.18, 0, 0);
    this.keeper.leftKnee.rotation.set(0.22, 0, 0);
    this.keeper.rightKnee.rotation.set(0.22, 0, 0);

    this.setCameraMode(this.cameraMode);
  }

  playKickAnimation(
    shot: EvaluatedShot,
    onKickMoment: () => void,
    onComplete: () => void
  ): void {
    this.animating = true;
    const destX = shot.targetX * GOAL_HALF_W;
    const destY = Math.max(BALL_R, shot.targetY * GOAL_H);
    const destZ =
      shot.outcome === 'over'
        ? GOAL_Z - 4.8
        : shot.outcome === 'goal'
          ? GOAL_Z - GOAL_DEPTH + 0.24
          : GOAL_Z + 0.12;

    const divePt = DIVE_ZONE_COORDS[shot.keeperDiveZone];
    const diveX = divePt.x * GOAL_HALF_W * 0.85;
    const diveTilt = shot.keeperDiveZone.includes('left')
      ? 1.24
      : shot.keeperDiveZone.includes('right')
        ? -1.24
        : 0;
    const diveJumpY =
      shot.keeperDiveZone.includes('top') || shot.keeperDiveZone === 'center_high' ? 0.62 : 0.16;

    // Subtle broadcast dolly zoom-in during kick
    if (this.cameraMode === 'broadcast') {
      this.engine.moveCameraTo([0, 2.3, 5.2], [destX * 0.35, 1.15, GOAL_Z], 0.9);
    }

    // 1. Articulated Run-up Sprint
    const startSX = this.striker.root.position.x;
    const startSZ = this.striker.root.position.z;
    this.engine.addTween({
      duration: 0.48,
      ease: Easing.easeInOutQuad,
      onUpdate: (p) => {
        this.striker.root.position.x = THREE.MathUtils.lerp(startSX, -0.24, p);
        this.striker.root.position.z = THREE.MathUtils.lerp(startSZ, BALL_SPOT_Z + 0.56, p);
        const swing = Math.sin(p * Math.PI * 3.2);
        this.striker.leftLeg.rotation.x = swing * 0.6;
        this.striker.rightLeg.rotation.x = -swing * 0.7;
        this.striker.leftKnee.rotation.x = Math.max(0, -swing * 0.55);
        this.striker.rightKnee.rotation.x = Math.max(0, swing * 0.6);
        this.striker.leftArm.rotation.x = -swing * 0.48;
        this.striker.rightArm.rotation.x = swing * 0.48;
        this.striker.body.rotation.x = -0.14;
      },
      onComplete: () => {
        onKickMoment();
        // Striker Kick Follow-through
        this.striker.rightLeg.rotation.x = 1.15;
        this.striker.rightKnee.rotation.x = 0.08;
        this.striker.leftKnee.rotation.x = 0.25;
        this.striker.leftArm.rotation.x = -0.68;
        this.striker.body.rotation.x = 0.16;
        this.engine.shake(0.11, 0.16);

        // Athletic 3D Goalkeeper Dive
        const kStartX = this.keeper.root.position.x;
        this.engine.addTween({
          duration: 0.46,
          ease: Easing.easeOutCubic,
          onUpdate: (kp) => {
            this.keeper.root.position.x = THREE.MathUtils.lerp(kStartX, diveX, kp);
            this.keeper.body.position.y = Math.sin(kp * Math.PI * 0.85) * diveJumpY;
            this.keeper.body.rotation.z = THREE.MathUtils.lerp(0, diveTilt, kp);
            this.keeper.leftArm.rotation.z = THREE.MathUtils.lerp(-0.7, -2.35, kp);
            this.keeper.rightArm.rotation.z = THREE.MathUtils.lerp(0.7, 2.35, kp);
            this.keeper.leftForearm.rotation.x = 0;
            this.keeper.rightForearm.rotation.x = 0;
            this.keeper.leftKnee.rotation.x = Math.sin(kp * Math.PI) * 0.45;
          },
        });

        // Ball Flight with Magnus Curve, Spin & Trail
        const startPos = new THREE.Vector3(0, BALL_R, BALL_SPOT_Z);
        const endPos = new THREE.Vector3(destX, destY, destZ);
        const arcPeak = shot.outcome === 'over' ? destY + 1.85 : Math.max(destY, 1.35) + 0.55;
        this.trailSpawnTimer = 0;
        this.engine.addTween({
          duration: 0.55,
          ease: Easing.linear,
          onUpdate: (bp) => {
            this.ball.position.x =
              THREE.MathUtils.lerp(startPos.x, endPos.x, bp) +
              Math.sin(bp * Math.PI) * shot.curveX;
            const linY = THREE.MathUtils.lerp(startPos.y, endPos.y, bp);
            this.ball.position.y = linY + Math.sin(bp * Math.PI) * (arcPeak - linY) * 0.45;
            this.ball.position.z = THREE.MathUtils.lerp(startPos.z, endPos.z, bp);
            this.ball.rotation.x -= 0.52;
            this.ball.rotation.z += shot.curveX * 0.16;

            if (bp > this.trailSpawnTimer + 0.075 && bp < 0.96) {
              this.trailSpawnTimer = bp;
              this.spawnTrailDot(this.ball.position);
            }
          },
          onComplete: () => {
            if (shot.outcome === 'goal') {
              this.rippleCenter.set(destX, destY, GOAL_Z - GOAL_DEPTH);
              this.rippleTime = 0.9;
              this.crowdExcitement = 2.8;
              this.engine.spawnBurst(
                new THREE.Vector3(destX, destY, GOAL_Z + 0.25),
                [0xfde047, 0x22c55e, 0xffffff, 0xff943b],
                42,
                5.4
              );
              this.engine.shake(0.18, 0.32);
              this.engine.addTween({
                duration: 0.48,
                ease: Easing.easeOutBack,
                onUpdate: (cp) => {
                  this.striker.body.position.y = Math.sin(cp * Math.PI) * 0.62;
                  this.striker.leftArm.rotation.z = -2.5;
                  this.striker.rightArm.rotation.z = 2.5;
                  this.striker.body.rotation.x = 0;
                },
              });
            } else if (shot.outcome === 'saved') {
              const outX = destX + (destX >= 0 ? 2.1 : -2.1);
              const sPos = this.ball.position.clone();
              this.crowdExcitement = 2.1;
              this.engine.addTween({
                duration: 0.44,
                ease: Easing.easeOutCubic,
                onUpdate: (rp) => {
                  this.ball.position.x = THREE.MathUtils.lerp(sPos.x, outX, rp);
                  this.ball.position.y = Math.max(BALL_R, sPos.y * (1 - rp) + Math.sin(rp * Math.PI) * 0.65);
                  this.ball.position.z = THREE.MathUtils.lerp(sPos.z, GOAL_Z + 3.4, rp);
                },
              });
              this.engine.shake(0.14, 0.24);
            } else if (shot.outcome === 'post') {
              const bounceX = destX > 0 ? destX + 2.6 : destX - 2.6;
              const sPos = this.ball.position.clone();
              this.engine.addTween({
                duration: 0.5,
                ease: Easing.easeOutCubic,
                onUpdate: (rp) => {
                  this.ball.position.x = THREE.MathUtils.lerp(sPos.x, bounceX, rp);
                  this.ball.position.y = Math.max(BALL_R, sPos.y * (1 - rp) + Math.sin(rp * Math.PI) * 0.95);
                  this.ball.position.z = THREE.MathUtils.lerp(sPos.z, GOAL_Z + 3.0, rp);
                },
              });
              this.engine.shake(0.24, 0.34);
            }

            window.setTimeout(() => {
              onComplete();
            }, 720);
          },
        });
      },
    });
  }

  dispose(): void {
    this.removeUpdate();
    const canvas = this.engine.renderer.domElement;
    canvas.removeEventListener('pointermove', this.boundMove);
    canvas.removeEventListener('pointerdown', this.boundDown);
    for (const td of this.trailDots) {
      (td.mesh.material as THREE.Material).dispose();
    }
    this.trailDots = [];
    this.trailGeo.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.engine.dispose();
  }
}
