'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCw } from 'lucide-react';
import { ThreeGameEngine } from '@/lib/game-engine/ThreeGameEngine';
import {
  getTeamKit,
  type FootballTeamId,
} from '@/lib/game-engine/footballJerseyTextures';
import {
  applyRealisticKit,
  buildRealisticPlayerRig,
  type RealisticPlayerRig,
} from './footballPlayerRig';

type ViewMode = 'auto' | 'front' | 'back';

/**
 * Interactive 3D turntable showcasing the selected team's realistic 2025–2026 footballer
 * (front crest/stripes/collar AND back player surname & squad number).
 */
export function Jersey3DPreview({ teamId }: { teamId: FootballTeamId }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<RealisticPlayerRig | null>(null);
  const viewModeRef = useRef<ViewMode>('auto');
  const [viewMode, setViewMode] = useState<ViewMode>('auto');
  viewModeRef.current = viewMode;

  const kit = getTeamKit(teamId);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new ThreeGameEngine(mountRef.current, {
      fov: 34,
      cameraPosition: [0, 1.38, 3.85],
      cameraLookAt: [0, 1.0, 0],
      alpha: true,
      parallax: true,
    });

    const { scene } = engine;
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x0f172a, 0.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffbeb, 1.6);
    key.position.set(3.5, 5, 4);
    key.castShadow = true;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-3, 3, -3);
    scene.add(rim);

    // Glowing Pedestal Disc
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.08, 0.14, 36),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.35,
        metalness: 0.72,
      })
    );
    ped.position.y = -0.07;
    ped.receiveShadow = true;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.025, 10, 40),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.85,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ped, ring);

    const rig = buildRealisticPlayerRig();
    rig.leftArm.rotation.z = -0.18;
    rig.rightArm.rotation.z = 0.18;
    rig.leftForearm.rotation.x = -0.2;
    rig.rightForearm.rotation.x = -0.2;
    scene.add(rig.root);
    rigRef.current = rig;
    applyRealisticKit(rig, teamId, false);

    const removeUpdate = engine.onUpdate((dt, elapsed) => {
      if (!rigRef.current) return;
      if (viewModeRef.current === 'auto') {
        rigRef.current.root.rotation.y += dt * 0.72;
      } else if (viewModeRef.current === 'front') {
        rigRef.current.root.rotation.y +=
          (0 - rigRef.current.root.rotation.y) * Math.min(1, dt * 8);
      } else {
        rigRef.current.root.rotation.y +=
          (Math.PI - rigRef.current.root.rotation.y) * Math.min(1, dt * 8);
      }
      // Gentle athletic breathing bob
      rigRef.current.body.position.y = Math.sin(elapsed * 2.5) * 0.015;
    });

    return () => {
      removeUpdate();
      rigRef.current = null;
      engine.dispose();
    };
  }, []);

  // Swap 3D kit textures smoothly when user taps another team card
  useEffect(() => {
    if (rigRef.current) {
      applyRealisticKit(rigRef.current, teamId, false);
    }
  }, [teamId]);

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-white/15 bg-[radial-gradient(ellipse_at_top,#1E3A5F_0%,#071226_100%)] shadow-xl">
      <div
        ref={mountRef}
        className="h-[235px] w-full sm:h-[265px]"
        aria-label={`3D preview of ${kit.name} ${kit.kitYear} jersey`}
      />

      <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-0.5">
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-black/50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#FDE047] backdrop-blur-md">
          {kit.flag} {kit.name} · 3D Kit
        </span>
        <span className="pl-1 text-[10.5px] font-bold text-white/80">
          {kit.kitYear} · #{kit.starNumber} {kit.starName}
        </span>
      </div>

      <div className="absolute right-3 top-3 flex items-center gap-1">
        {(['front', 'back', 'auto'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setViewMode(m)}
            className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[10px] font-extrabold uppercase transition ${
              viewMode === m
                ? 'bg-[#FDE047] text-black'
                : 'bg-black/45 text-white/80 backdrop-blur-md hover:bg-black/70'
            }`}
          >
            {m === 'auto' && <RotateCw className="h-2.5 w-2.5" />}
            {m}
          </button>
        ))}
      </div>
    </div>
  );
}
