import * as THREE from 'three';

export type EaseFn = (t: number) => number;

export const Easing = {
  linear: (t: number) => t,
  easeOutCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  easeInOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  easeOutBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

interface ActiveTween {
  elapsed: number;
  duration: number;
  ease: EaseFn;
  onUpdate: (p: number) => void;
  onComplete?: () => void;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
}

interface ShakeState {
  elapsed: number;
  duration: number;
  intensity: number;
}

export interface ThreeEngineOptions {
  fov?: number;
  near?: number;
  far?: number;
  cameraPosition?: [number, number, number];
  cameraLookAt?: [number, number, number];
  parallax?: boolean;
  alpha?: boolean;
  background?: number | null;
}

/**
 * Reusable Three.js 3D Game Engine powering QR Dine's 3D WebGL game fields.
 * Provides:
 * - Antialiased PCFSoftShadowMap ACESFilmic WebGLRenderer
 * - Clamped delta-time game loop + fixed-safe tween engine
 * - Tumbling 3D particle burst system with gravity
 * - Camera shake + subtle pointer parallax
 * - Touch/click-safe Raycaster picking (ignores scroll drags > 10px)
 * - Automatic ResizeObserver + safe disposal skipping globally cached textures
 */
export class ThreeGameEngine {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly raycaster = new THREE.Raycaster();
  readonly pointerNdc = new THREE.Vector2(0, 0);

  baseCameraPos = new THREE.Vector3(0, 8, 9);
  baseLookAt = new THREE.Vector3(0, 0, 0);
  private currentLookAt = new THREE.Vector3(0, 0, 0);

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastTime = 0;
  private disposed = false;

  private tweens: ActiveTween[] = [];
  private particles: Particle[] = [];
  private particleGeo: THREE.BoxGeometry;
  private particleGroup = new THREE.Group();
  private shakeState: ShakeState | null = null;

  private updateCallbacks = new Set<(dt: number, elapsed: number) => void>();
  private totalElapsed = 0;

  private interactiveObjects: THREE.Object3D[] = [];
  private hoveredObject: THREE.Object3D | null = null;
  private hoverHandler: ((obj: THREE.Object3D | null) => void) | null = null;
  private pickHandler: ((obj: THREE.Object3D) => void) | null = null;

  private pointerDownPos: { x: number; y: number } | null = null;
  private pointerParallaxEnabled: boolean;
  private parallaxTarget = { x: 0, y: 0 };
  private parallaxCurrent = { x: 0, y: 0 };

  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundPointerLeave: () => void;

  constructor(container: HTMLElement, options: ThreeEngineOptions = {}) {
    this.container = container;
    this.pointerParallaxEnabled = options.parallax ?? true;

    this.scene = new THREE.Scene();
    if (options.background !== undefined && options.background !== null) {
      this.scene.background = new THREE.Color(options.background);
    }

    const width = Math.max(1, container.clientWidth || 320);
    const height = Math.max(1, container.clientHeight || 260);

    this.camera = new THREE.PerspectiveCamera(
      options.fov ?? 40,
      width / height,
      options.near ?? 0.1,
      options.far ?? 100
    );

    if (options.cameraPosition) {
      this.baseCameraPos.set(...options.cameraPosition);
    }
    if (options.cameraLookAt) {
      this.baseLookAt.set(...options.cameraLookAt);
    }
    this.camera.position.copy(this.baseCameraPos);
    this.currentLookAt.copy(this.baseLookAt);
    this.camera.lookAt(this.currentLookAt);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: options.alpha ?? true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'manipulation';
    container.appendChild(canvas);

    this.particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.04);
    this.scene.add(this.particleGroup);

    this.boundPointerMove = this.onPointerMove.bind(this);
    this.boundPointerDown = this.onPointerDown.bind(this);
    this.boundPointerUp = this.onPointerUp.bind(this);
    this.boundPointerLeave = this.onPointerLeave.bind(this);

    canvas.addEventListener('pointermove', this.boundPointerMove, { passive: true });
    canvas.addEventListener('pointerdown', this.boundPointerDown, { passive: true });
    canvas.addEventListener('pointerup', this.boundPointerUp, { passive: true });
    canvas.addEventListener('pointerleave', this.boundPointerLeave, { passive: true });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.rafId = window.requestAnimationFrame((t) => this.tick(t));
  }

  onUpdate(cb: (dt: number, elapsed: number) => void): () => void {
    this.updateCallbacks.add(cb);
    return () => {
      this.updateCallbacks.delete(cb);
    };
  }

  setInteractiveObjects(objects: THREE.Object3D[]): void {
    this.interactiveObjects = objects;
  }

  onHover(cb: ((obj: THREE.Object3D | null) => void) | null): void {
    this.hoverHandler = cb;
  }

  onPick(cb: ((obj: THREE.Object3D) => void) | null): void {
    this.pickHandler = cb;
  }

  addTween(opts: {
    duration: number;
    ease?: EaseFn;
    onUpdate: (p: number) => void;
    onComplete?: () => void;
  }): void {
    const duration = Math.max(0.016, opts.duration);
    opts.onUpdate(0);
    this.tweens.push({
      elapsed: 0,
      duration,
      ease: opts.ease ?? Easing.easeOutCubic,
      onUpdate: opts.onUpdate,
      onComplete: opts.onComplete,
    });
  }

  moveCameraTo(
    pos: [number, number, number],
    lookAt: [number, number, number],
    duration = 0.55
  ): void {
    const startPos = this.baseCameraPos.clone();
    const endPos = new THREE.Vector3(...pos);
    const startLook = this.baseLookAt.clone();
    const endLook = new THREE.Vector3(...lookAt);
    this.addTween({
      duration,
      ease: Easing.easeOutCubic,
      onUpdate: (p) => {
        this.baseCameraPos.lerpVectors(startPos, endPos, p);
        this.baseLookAt.lerpVectors(startLook, endLook, p);
      },
    });
  }

  shake(intensity = 0.16, duration = 0.28): void {
    this.shakeState = { elapsed: 0, duration: Math.max(0.05, duration), intensity };
  }

  spawnBurst(
    origin: THREE.Vector3,
    colors: number[] = [0xfde047, 0xd92d20, 0x16a34a, 0x2563eb, 0xff943b],
    count = 26,
    power = 4.6
  ): void {
    for (let i = 0; i < count; i += 1) {
      const color = colors[i % colors.length];
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.22,
        roughness: 0.35,
        metalness: 0.25,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(origin);
      const angle = Math.random() * Math.PI * 2;
      const spread = (0.4 + Math.random() * 0.9) * power;
      const scale = 0.65 + Math.random() * 0.9;
      mesh.scale.setScalar(scale);
      this.particleGroup.add(mesh);

      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spread * 0.58,
        vy: 2.8 + Math.random() * power,
        vz: Math.sin(angle) * spread * 0.58,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        life: 0,
        maxLife: 0.8 + Math.random() * 0.55,
      });
    }
  }

  handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || 320);
    const height = Math.max(1, this.container.clientHeight || 260);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private findInteractiveMatch(): THREE.Object3D | null {
    if (this.interactiveObjects.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactiveObjects, true);
    if (hits.length === 0) return null;

    let current: THREE.Object3D | null = hits[0].object;
    while (current) {
      if (this.interactiveObjects.includes(current)) {
        return current;
      }
      current = current.parent;
    }
    return hits[0].object;
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.disposed) return;
    this.updatePointerNdc(e);
    if (this.pointerParallaxEnabled) {
      this.parallaxTarget.x = this.pointerNdc.x * 0.45;
      this.parallaxTarget.y = this.pointerNdc.y * 0.25;
    }
    const match = this.findInteractiveMatch();
    if (match !== this.hoveredObject) {
      this.hoveredObject = match;
      this.renderer.domElement.style.cursor = match ? 'pointer' : 'default';
      this.hoverHandler?.(match);
    }
  }

  private onPointerDown(e: PointerEvent): void {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.updatePointerNdc(e);
  }

  private onPointerUp(e: PointerEvent): void {
    if (this.disposed || !this.pointerDownPos) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    this.pointerDownPos = null;
    // Ignore scroll drags
    if (Math.hypot(dx, dy) > 10) return;

    this.updatePointerNdc(e);
    const match = this.findInteractiveMatch();
    if (match) {
      this.pickHandler?.(match);
    }
  }

  private onPointerLeave(): void {
    this.parallaxTarget.x = 0;
    this.parallaxTarget.y = 0;
    if (this.hoveredObject) {
      this.hoveredObject = null;
      this.renderer.domElement.style.cursor = 'default';
      this.hoverHandler?.(null);
    }
  }

  private tick(now: number): void {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.totalElapsed += dt;

    // 1. Update tweens
    if (this.tweens.length > 0) {
      const done: ActiveTween[] = [];
      for (let i = this.tweens.length - 1; i >= 0; i -= 1) {
        const tw = this.tweens[i];
        tw.elapsed += dt;
        const raw = Math.min(1, tw.elapsed / tw.duration);
        tw.onUpdate(tw.ease(raw));
        if (raw >= 1) {
          this.tweens.splice(i, 1);
          done.push(tw);
        }
      }
      for (const tw of done) tw.onComplete?.();
    }

    // 2. Update 3D particles
    if (this.particles.length > 0) {
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particleGroup.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          this.particles.splice(i, 1);
          continue;
        }
        p.vy -= 11.5 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.y += p.ry * dt;
        const fade = 1 - p.life / p.maxLife;
        (p.mesh.material as THREE.MeshStandardMaterial).opacity = fade;
      }
    }

    // 3. Smooth pointer parallax + camera shake
    this.parallaxCurrent.x += (this.parallaxTarget.x - this.parallaxCurrent.x) * Math.min(1, dt * 6);
    this.parallaxCurrent.y += (this.parallaxTarget.y - this.parallaxCurrent.y) * Math.min(1, dt * 6);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeState) {
      this.shakeState.elapsed += dt;
      if (this.shakeState.elapsed >= this.shakeState.duration) {
        this.shakeState = null;
      } else {
        const falloff = 1 - this.shakeState.elapsed / this.shakeState.duration;
        shakeX = (Math.random() - 0.5) * 2 * this.shakeState.intensity * falloff;
        shakeY = (Math.random() - 0.5) * 2 * this.shakeState.intensity * falloff;
      }
    }

    this.camera.position.set(
      this.baseCameraPos.x + this.parallaxCurrent.x + shakeX,
      this.baseCameraPos.y + this.parallaxCurrent.y + shakeY,
      this.baseCameraPos.z
    );
    this.currentLookAt.copy(this.baseLookAt);
    this.camera.lookAt(this.currentLookAt);

    // 4. Custom scene updates
    for (const cb of this.updateCallbacks) {
      cb(dt, this.totalElapsed);
    }

    this.renderer.render(this.scene, this.camera);
    this.rafId = window.requestAnimationFrame((t) => this.tick(t));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.boundPointerMove);
    canvas.removeEventListener('pointerdown', this.boundPointerDown);
    canvas.removeEventListener('pointerup', this.boundPointerUp);
    canvas.removeEventListener('pointerleave', this.boundPointerLeave);

    this.updateCallbacks.clear();
    this.tweens = [];

    for (const p of this.particles) {
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    this.particleGeo.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !obj.geometry.userData?.cached) {
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat || mat.userData?.cached) continue;
          const std = mat as THREE.MeshStandardMaterial;
          if (std.map && !std.map.userData?.cached) {
            std.map.dispose();
          }
          if (std.emissiveMap && !std.emissiveMap.userData?.cached) {
            std.emissiveMap.dispose();
          }
          mat.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (canvas.parentNode === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
