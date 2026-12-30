import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  getClothBumpTexture,
  getGoalkeeperJerseyTexture,
  getJerseySleeveTexture,
  getJerseyTorsoTexture,
  getPlayerFaceTexture,
  getTeamKit,
  getTeamSocksTexture,
  type FootballTeamId,
} from '@/lib/game-engine/footballJerseyTextures';

export interface RealisticPlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  collarMesh: THREE.Mesh;
  torsoMat: THREE.MeshStandardMaterial;
  sleeveMat: THREE.MeshStandardMaterial;
  cuffMat: THREE.MeshStandardMaterial;
  collarMat: THREE.MeshStandardMaterial;
  shortsMat: THREE.MeshStandardMaterial;
  socksMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  cleatsMat: THREE.MeshStandardMaterial;
  gloveMats: THREE.MeshStandardMaterial[];
  gloves: THREE.Mesh[];
  hands: THREE.Mesh[];
}

/**
 * Builds an anatomical, fully articulated 3D footballer / goalkeeper rig:
 * - Sculpted LatheGeometry torso w/ jersey cloth bump & 3D collar rim
 * - Oval head w/ painted face, sculpted ears, nose & styled 3D hair
 * - Articulated shoulders, jersey sleeves + cuffs, elbows, forearms, hands / padded GK gloves
 * - Sculpted shorts, hip/knee pivots, calf-contoured socks w/ top fold cuffs, & studded cleats
 */
export function buildRealisticPlayerRig(): RealisticPlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const clothBump = getClothBumpTexture();

  const torsoMat = new THREE.MeshPhysicalMaterial({
    roughness: 0.72,
    metalness: 0.02,
    sheen: 0.45,
    sheenRoughness: 0.75,
    bumpMap: clothBump,
    bumpScale: 0.014,
  });
  const sleeveMat = new THREE.MeshPhysicalMaterial({
    roughness: 0.72,
    metalness: 0.02,
    sheen: 0.45,
    sheenRoughness: 0.75,
    bumpMap: clothBump,
    bumpScale: 0.012,
  });
  const cuffMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.05 });
  const collarMat = new THREE.MeshStandardMaterial({ roughness: 0.58, metalness: 0.06 });
  const shortsMat = new THREE.MeshPhysicalMaterial({
    roughness: 0.74,
    metalness: 0.02,
    sheen: 0.35,
    bumpMap: clothBump,
    bumpScale: 0.012,
  });
  const socksMat = new THREE.MeshStandardMaterial({
    roughness: 0.78,
    metalness: 0.02,
    bumpMap: clothBump,
    bumpScale: 0.014,
  });
  const skinMat = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.02 });
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.03 });
  const cleatsMat = new THREE.MeshPhysicalMaterial({
    roughness: 0.24,
    metalness: 0.28,
    clearcoat: 0.58,
    clearcoatRoughness: 0.22,
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.6 });
  const studMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 });

  // Sculpted Athletic Torso (LatheGeometry with chest/waist/shoulder taper)
  const torsoProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.21, 0.01),
    new THREE.Vector2(0.205, 0.14),
    new THREE.Vector2(0.225, 0.32),
    new THREE.Vector2(0.275, 0.54),
    new THREE.Vector2(0.28, 0.62),
    new THREE.Vector2(0.145, 0.69),
    new THREE.Vector2(0.01, 0.69),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 28);
  torsoGeo.rotateY(Math.PI / 2);
  torsoGeo.scale(1.06, 1, 0.78);
  const torso = new THREE.Mesh(torsoGeo, torsoMat);
  torso.position.y = 0.93;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Sculpted 3D Collar Rim
  const collarGeo = new THREE.TorusGeometry(0.125, 0.028, 10, 24);
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.rotation.x = Math.PI / 2 + 0.12;
  collarMesh.position.set(0, 1.615, 0.01);
  collarMesh.castShadow = true;
  body.add(collarMesh);

  // Neck + Sculpted Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);
  body.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.12, 14), skinMat);
  neck.position.y = 0.05;
  neck.castShadow = true;
  headGroup.add(neck);

  const headGeo = new THREE.SphereGeometry(0.165, 24, 20);
  headGeo.scale(0.9, 1.07, 0.95);
  // Rotate so face texture center (u=0.5) faces +Z
  headGeo.rotateY(-Math.PI / 2);
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.y = 0.21;
  head.castShadow = true;
  headGroup.add(head);

  // 3D Sculpted Ears
  const earGeo = new THREE.SphereGeometry(0.032, 10, 8);
  earGeo.scale(0.55, 1.1, 0.8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.15, 0.21, -0.01);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(0.15, 0.21, -0.01);
  headGroup.add(earL, earR);

  // 3D Sculpted Nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.065, 8), skinMat);
  nose.rotation.x = Math.PI / 2 + 0.18;
  nose.position.set(0, 0.2, 0.155);
  headGroup.add(nose);

  // Multi-part Athletic 3D Hair
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.172, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.scale.set(0.91, 1.06, 0.96);
  hairCap.position.set(0, 0.228, -0.012);
  hairCap.castShadow = true;
  const hairCrest = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.055, 0.17), hairMat);
  hairCrest.position.set(0, 0.36, 0.05);
  hairCrest.rotation.x = -0.22;
  hairCrest.castShadow = true;
  headGroup.add(hairCap, hairCrest);

  // Articulated Arms + Sleeves + Cuffs + Elbows + Hands / GK Gloves
  const hands: THREE.Mesh[] = [];
  const gloves: THREE.Mesh[] = [];
  const gloveMats: THREE.MeshStandardMaterial[] = [];

  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.325, 1.515, 0);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.098, 14, 12), sleeveMat);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.092, 0.074, 0.24, 14),
      sleeveMat
    );
    sleeve.position.y = -0.12;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.074, 0.016, 8, 18),
      cuffMat
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.23;
    shoulder.add(cuff);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.26, 0);
    shoulder.add(forearmPivot);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), skinMat);
    forearmPivot.add(elbow);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.052, 0.28, 12),
      skinMat
    );
    forearm.position.y = -0.15;
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), skinMat);
    hand.scale.set(0.85, 1.15, 0.55);
    hand.position.y = -0.32;
    forearmPivot.add(hand);
    hands.push(hand);

    // Padded Goalkeeper Glove (hidden unless keeper)
    const gMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.08,
    });
    gloveMats.push(gMat);
    const glove = new THREE.Mesh(new RoundedBoxGeometry(0.118, 0.15, 0.068, 3, 0.022), gMat);
    glove.position.set(0, -0.33, 0);
    glove.visible = false;
    glove.castShadow = true;
    forearmPivot.add(glove);
    gloves.push(glove);

    return { shoulder, forearmPivot };
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);
  body.add(armL.shoulder, armR.shoulder);

  // Sculpted Shorts Waist/Pelvis
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.228, 0.242, 0.24, 22),
    shortsMat
  );
  pelvis.scale.set(1.04, 1, 0.8);
  pelvis.position.y = 0.85;
  pelvis.castShadow = true;
  body.add(pelvis);

  // Articulated Legs + Knee Pivots + Calf-Contoured Socks + Studded Cleats
  const sockProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.052, 0.01),
    new THREE.Vector2(0.06, 0.16),
    new THREE.Vector2(0.076, 0.28),
    new THREE.Vector2(0.066, 0.37),
    new THREE.Vector2(0.01, 0.37),
  ];
  const sockGeo = new THREE.LatheGeometry(sockProfile, 16);

  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.132, 0.8, 0);

    const thighShort = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.095, 0.28, 14),
      shortsMat
    );
    thighShort.position.y = -0.11;
    thighShort.castShadow = true;
    hip.add(thighShort);

    const thighSkin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.072, 0.14, 12),
      skinMat
    );
    thighSkin.position.y = -0.28;
    hip.add(thighSkin);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.35, 0);
    hip.add(kneePivot);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), skinMat);
    kneePivot.add(kneeCap);

    // Calf-contoured banded athletic sock
    const sock = new THREE.Mesh(sockGeo, socksMat);
    sock.position.y = -0.41;
    sock.castShadow = true;
    kneePivot.add(sock);

    // Sock top fold-over cuff ring
    const sockCuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.012, 8, 16),
      cuffMat
    );
    sockCuff.rotation.x = Math.PI / 2;
    sockCuff.position.y = -0.06;
    kneePivot.add(sockCuff);

    // Sculpted Football Boot (Cleat) with toe box, soleplate & 6 studs
    const bootGroup = new THREE.Group();
    bootGroup.position.set(0, -0.42, 0.045);
    kneePivot.add(bootGroup);

    const bootUpper = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.086, 0.235, 3, 0.024), cleatsMat);
    bootUpper.castShadow = true;
    const toeBox = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 8), cleatsMat);
    toeBox.scale.set(0.95, 0.7, 1.25);
    toeBox.position.set(0, -0.008, 0.105);
    const solePlate = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.02, 0.25), soleMat);
    solePlate.position.set(0, -0.044, 0.015);
    bootGroup.add(bootUpper, toeBox, solePlate);

    const studGeo = new THREE.CylinderGeometry(0.012, 0.01, 0.026, 6);
    for (const [sx, sz] of [
      [-0.036, 0.085],
      [0.036, 0.085],
      [-0.036, 0.015],
      [0.036, 0.015],
      [-0.036, -0.075],
      [0.036, -0.075],
    ]) {
      const stud = new THREE.Mesh(studGeo, studMat);
      stud.position.set(sx, -0.062, sz);
      bootGroup.add(stud);
    }

    return { hip, kneePivot };
  };

  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  body.add(legL.hip, legR.hip);

  return {
    root,
    body,
    headGroup,
    leftArm: armL.shoulder,
    rightArm: armR.shoulder,
    leftForearm: armL.forearmPivot,
    rightForearm: armR.forearmPivot,
    leftLeg: legL.hip,
    rightLeg: legR.hip,
    leftKnee: legL.kneePivot,
    rightKnee: legR.kneePivot,
    collarMesh,
    torsoMat,
    sleeveMat,
    cuffMat,
    collarMat,
    shortsMat,
    socksMat,
    skinMat,
    headMat,
    hairMat,
    cleatsMat,
    gloveMats,
    gloves,
    hands,
  };
}

function getCollarHex(teamId: FootballTeamId): string {
  switch (teamId) {
    case 'argentina':
      return '#14213D';
    case 'brazil':
      return '#0B6A66';
    case 'bangladesh':
      return '#D9252E';
    case 'real-madrid':
      return '#E5E7EB';
    case 'barcelona':
      return '#15337A';
    case 'france':
      return '#FFFFFF';
    case 'portugal':
      return '#0D6E4F';
    case 'germany':
      return '#111111';
  }
}

export function applyRealisticKit(
  rig: RealisticPlayerRig,
  teamId: FootballTeamId,
  asKeeper: boolean
): void {
  const kit = getTeamKit(teamId);
  const faceTex = getPlayerFaceTexture(kit.skinHex, kit.hairHex);

  rig.skinMat.color.set(kit.skinHex);
  rig.headMat.map = faceTex;
  rig.headMat.color.setHex(0xffffff);
  rig.headMat.needsUpdate = true;
  rig.hairMat.color.set(kit.hairHex);
  rig.cleatsMat.color.set(kit.cleatsHex);

  if (asKeeper) {
    const gkColor =
      kit.gkVariant === 'neon_lime'
        ? '#A3E635'
        : kit.gkVariant === 'electric_orange'
          ? '#F97316'
          : '#06B6D4';
    rig.torsoMat.map = getGoalkeeperJerseyTexture(kit.gkVariant);
    rig.torsoMat.color.setHex(0xffffff);
    rig.torsoMat.needsUpdate = true;
    rig.sleeveMat.map = null;
    rig.sleeveMat.color.set(gkColor);
    rig.sleeveMat.needsUpdate = true;
    rig.cuffMat.color.set('#18181B');
    rig.collarMat.color.set('#18181B');
    rig.shortsMat.color.set('#111827');
    rig.socksMat.map = null;
    rig.socksMat.color.set(gkColor);
    rig.socksMat.needsUpdate = true;

    rig.hands.forEach((h) => {
      h.visible = false;
    });
    rig.gloves.forEach((g) => {
      g.visible = true;
    });
    rig.gloveMats.forEach((m) => {
      m.color.set(gkColor === '#A3E635' ? '#FFFFFF' : '#FDE047');
    });
  } else {
    rig.torsoMat.map = getJerseyTorsoTexture(teamId);
    rig.torsoMat.color.setHex(0xffffff);
    rig.torsoMat.needsUpdate = true;
    rig.sleeveMat.map = getJerseySleeveTexture(teamId);
    rig.sleeveMat.color.setHex(0xffffff);
    rig.sleeveMat.needsUpdate = true;
    const collarHex = getCollarHex(teamId);
    rig.cuffMat.color.set(collarHex);
    rig.collarMat.color.set(collarHex);
    rig.shortsMat.color.set(kit.shortsHex);
    rig.socksMat.map = getTeamSocksTexture(teamId);
    rig.socksMat.color.setHex(0xffffff);
    rig.socksMat.needsUpdate = true;

    rig.hands.forEach((h) => {
      h.visible = true;
    });
    rig.gloves.forEach((g) => {
      g.visible = false;
    });
  }
}
