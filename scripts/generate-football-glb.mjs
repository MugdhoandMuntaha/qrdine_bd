/**
 * Pure-Node Blender-compatible glTF 2.0 binary (.glb) asset generator.
 * Produces 100% original 3D models in apps/customer/public/models/ that load
 * directly in Three.js GLTFLoader AND open/edit cleanly in Blender 4.x.
 */
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

const OUT_DIR = path.resolve('apps/customer/public/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

function pad4(num) {
  return (num + 3) & ~3;
}

/**
 * Minimal spec-compliant glTF 2.0 .glb encoder supporting mesh hierarchies,
 * local TRS transforms, POSITION + NORMAL + INDICES, and pbrMetallicRoughness materials.
 */
function exportGroupToGlb(rootGroup) {
  rootGroup.updateMatrixWorld(true);

  const chunks = [];
  let binByteLen = 0;

  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const matIndexMap = new Map();
  const meshes = [];
  const nodes = [];

  function pushBin(typedArray, target) {
    const src = new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const offset = binByteLen;
    const padded = pad4(src.byteLength);
    const buf = Buffer.alloc(padded, 0);
    Buffer.from(src).copy(buf);
    chunks.push(buf);
    binByteLen += padded;
    const bvIdx = bufferViews.length;
    const bv = { buffer: 0, byteOffset: offset, byteLength: src.byteLength };
    if (target) bv.target = target;
    bufferViews.push(bv);
    return bvIdx;
  }

  function getOrCreateMaterial(mat) {
    const key = mat.uuid;
    if (matIndexMap.has(key)) return matIndexMap.get(key);
    const col = mat.color ?? new THREE.Color(0xffffff);
    const em = mat.emissive ?? new THREE.Color(0x000000);
    const emInt = mat.emissiveIntensity ?? 1;
    const pbr = {
      baseColorFactor: [col.r, col.g, col.b, mat.opacity ?? 1],
      metallicFactor: mat.metalness ?? 0.0,
      roughnessFactor: mat.roughness ?? 0.6,
    };
    const gltfMat = { name: mat.name || `mat_${materials.length}`, pbrMetallicRoughness: pbr };
    if (em.r > 0 || em.g > 0 || em.b > 0) {
      gltfMat.emissiveFactor = [
        Math.min(1, em.r * emInt),
        Math.min(1, em.g * emInt),
        Math.min(1, em.b * emInt),
      ];
    }
    if (mat.transparent && (mat.opacity ?? 1) < 1) {
      gltfMat.alphaMode = 'BLEND';
    }
    const idx = materials.length;
    materials.push(gltfMat);
    matIndexMap.set(key, idx);
    return idx;
  }

  function addMesh(meshObj) {
    let geo = meshObj.geometry;
    if (!geo.attributes.normal) {
      geo = geo.clone();
      geo.computeVertexNormals();
    }
    const posAttr = geo.attributes.position;
    const normAttr = geo.attributes.normal;

    const posData = new Float32Array(posAttr.array);
    const normData = new Float32Array(normAttr.array);

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < posAttr.count; i += 1) {
      const x = posData[i * 3];
      const y = posData[i * 3 + 1];
      const z = posData[i * 3 + 2];
      if (x < min[0]) min[0] = x;
      if (y < min[1]) min[1] = y;
      if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x;
      if (y > max[1]) max[1] = y;
      if (z > max[2]) max[2] = z;
    }

    const posBv = pushBin(posData, 34962);
    const posAcc = accessors.length;
    accessors.push({
      bufferView: posBv,
      componentType: 5126, // FLOAT
      count: posAttr.count,
      type: 'VEC3',
      min,
      max,
    });

    const normBv = pushBin(normData, 34962);
    const normAcc = accessors.length;
    accessors.push({
      bufferView: normBv,
      componentType: 5126,
      count: normAttr.count,
      type: 'VEC3',
    });

    const primitive = {
      attributes: { POSITION: posAcc, NORMAL: normAcc },
      material: getOrCreateMaterial(Array.isArray(meshObj.material) ? meshObj.material[0] : meshObj.material),
    };

    if (geo.index) {
      const idxArr =
        posAttr.count > 65535
          ? new Uint32Array(geo.index.array)
          : new Uint16Array(geo.index.array);
      const idxBv = pushBin(idxArr, 34963);
      const idxAcc = accessors.length;
      accessors.push({
        bufferView: idxBv,
        componentType: posAttr.count > 65535 ? 5125 : 5123,
        count: idxArr.length,
        type: 'SCALAR',
      });
      primitive.indices = idxAcc;
    }

    const meshIdx = meshes.length;
    meshes.push({ name: meshObj.name || `mesh_${meshIdx}`, primitives: [primitive] });
    return meshIdx;
  }

  function visitNode(obj) {
    const node = { name: obj.name || 'node' };
    const p = obj.position;
    const q = obj.quaternion;
    const s = obj.scale;
    if (p.x !== 0 || p.y !== 0 || p.z !== 0) node.translation = [p.x, p.y, p.z];
    if (q.x !== 0 || q.y !== 0 || q.z !== 0 || q.w !== 1) node.rotation = [q.x, q.y, q.z, q.w];
    if (s.x !== 1 || s.y !== 1 || s.z !== 1) node.scale = [s.x, s.y, s.z];

    if (obj.isMesh) {
      node.mesh = addMesh(obj);
    }

    const childIndices = [];
    for (const ch of obj.children) {
      childIndices.push(visitNode(ch));
    }
    if (childIndices.length > 0) node.children = childIndices;

    const idx = nodes.length;
    nodes.push(node);
    return idx;
  }

  const rootIdx = visitNode(rootGroup);

  const jsonObj = {
    asset: { version: '2.0', generator: 'QR Dine Original 3D Asset Pipeline' },
    scene: 0,
    scenes: [{ nodes: [rootIdx] }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binByteLen }],
  };

  const jsonRaw = Buffer.from(JSON.stringify(jsonObj), 'utf8');
  const jsonPaddedLen = pad4(jsonRaw.byteLength);
  const jsonChunk = Buffer.alloc(jsonPaddedLen, 0x20); // space padding per glTF spec
  jsonRaw.copy(jsonChunk);

  const binChunk = Buffer.concat(chunks, binByteLen);

  const totalLen = 12 + 8 + jsonChunk.byteLength + 8 + binChunk.byteLength;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.byteLength, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // JSON

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.byteLength, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // BIN

  return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]);
}

function saveGlb(filename, group) {
  const buf = exportGroupToGlb(group);
  const out = path.join(OUT_DIR, filename);
  fs.writeFileSync(out, buf);
  console.log(`GENERATED: ${filename} (${(buf.byteLength / 1024).toFixed(1)} KB)`);
}

/* ----------------------------------------------------------------------------
 * 1. match-ball.glb — True 3D 32-panel icosahedron-derived match football
 * -------------------------------------------------------------------------- */
{
  const g = new THREE.Group();
  g.name = 'MatchBall';

  const coreMat = new THREE.MeshStandardMaterial({
    name: 'GoldSeamCore',
    color: 0xd4af37,
    metalness: 0.72,
    roughness: 0.28,
  });
  const whitePanelMat = new THREE.MeshStandardMaterial({
    name: 'PearlLeather',
    color: 0xf8fafc,
    metalness: 0.08,
    roughness: 0.26,
  });
  const blackPanelMat = new THREE.MeshStandardMaterial({
    name: 'ObsidianPanel',
    color: 0x111827,
    metalness: 0.14,
    roughness: 0.3,
  });

  // Recessed metallic gold seam sphere
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.198, 28, 22), coreMat);
  core.name = 'SeamCore';
  g.add(core);

  // Outer pearl-white shell
  const outer = new THREE.Mesh(new THREE.SphereGeometry(0.205, 32, 24), whitePanelMat);
  outer.name = 'WhitePanels';
  g.add(outer);

  // 12 raised obsidian pentagon panels at icosahedron vertices
  const ico = new THREE.IcosahedronGeometry(0.209, 0);
  const seen = new Set();
  const pos = ico.attributes.position;
  const pentGeo = new THREE.CylinderGeometry(0.056, 0.058, 0.016, 5);
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < pos.count; i += 1) {
    const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
    const key = `${v.x.toFixed(2)}_${v.y.toFixed(2)}_${v.z.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const panel = new THREE.Mesh(pentGeo, blackPanelMat);
    const n = v.clone().normalize();
    panel.position.copy(n.clone().multiplyScalar(0.204));
    panel.quaternion.setFromUnitVectors(up, n);
    panel.name = `Pentagon_${seen.size}`;
    g.add(panel);
  }

  // Subtle gold trim rings hugging ball poles
  const accentRing = new THREE.Mesh(new THREE.TorusGeometry(0.206, 0.004, 6, 40), coreMat);
  accentRing.rotation.x = Math.PI / 2;
  accentRing.name = 'SeamRing';
  g.add(accentRing);

  saveGlb('match-ball.glb', g);
}

/* ----------------------------------------------------------------------------
 * 2. stadium-goal.glb — European aluminum stadium goal frame w/ elbows & clips
 * -------------------------------------------------------------------------- */
{
  const g = new THREE.Group();
  g.name = 'StadiumGoal';
  const HALF_W = 2.8;
  const H = 2.35;
  const D = 1.9;

  const postMat = new THREE.MeshStandardMaterial({
    name: 'GlossyAluminum',
    color: 0xf8fafc,
    metalness: 0.42,
    roughness: 0.16,
  });
  const stanchionMat = new THREE.MeshStandardMaterial({
    name: 'BrushedSteel',
    color: 0xcbd5e1,
    metalness: 0.62,
    roughness: 0.28,
  });
  const clipMat = new THREE.MeshStandardMaterial({
    name: 'NetClipDark',
    color: 0x1e293b,
    metalness: 0.2,
    roughness: 0.48,
  });

  const postGeo = new THREE.CylinderGeometry(0.086, 0.086, H, 20);
  const elbowGeo = new THREE.SphereGeometry(0.098, 16, 12);
  const rearLegGeo = new THREE.CylinderGeometry(0.048, 0.048, H, 12);
  const depthBarGeo = new THREE.CylinderGeometry(0.048, 0.048, D, 12);

  for (const sx of [-HALF_W, HALF_W]) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(sx, H / 2, 0);
    const elbow = new THREE.Mesh(elbowGeo, stanchionMat);
    elbow.position.set(sx, H, 0);
    const topDepth = new THREE.Mesh(depthBarGeo, stanchionMat);
    topDepth.rotation.x = Math.PI / 2;
    topDepth.position.set(sx, H, -D / 2);
    const botDepth = new THREE.Mesh(depthBarGeo, stanchionMat);
    botDepth.rotation.x = Math.PI / 2;
    botDepth.position.set(sx, 0.048, -D / 2);
    const rearLeg = new THREE.Mesh(rearLegGeo, stanchionMat);
    rearLeg.position.set(sx, H / 2, -D);
    // Diagonal side brace
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.35, 10), stanchionMat);
    brace.position.set(sx, 0.48, -D + 0.42);
    brace.rotation.x = Math.PI / 4;
    // Foot base anchor
    const anchor = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 12), clipMat);
    anchor.position.set(sx, 0.03, 0);
    g.add(post, elbow, topDepth, botDepth, rearLeg, brace, anchor);
  }

  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, HALF_W * 2, 20), postMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, H, 0);
  g.add(crossbar);

  const rearBar = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, HALF_W * 2, 12), stanchionMat);
  rearBar.rotation.z = Math.PI / 2;
  rearBar.position.set(0, 0.048, -D);
  g.add(rearBar);

  const clipGeo = new THREE.TorusGeometry(0.092, 0.012, 6, 12);
  for (let x = -HALF_W + 0.35; x < HALF_W; x += 0.52) {
    const clip = new THREE.Mesh(clipGeo, clipMat);
    clip.rotation.y = Math.PI / 2;
    clip.position.set(x, H, 0);
    g.add(clip);
  }

  saveGlb('stadium-goal.glb', g);
}

/* ----------------------------------------------------------------------------
 * 3. bullseye-target.glb — Beveled concentric arcade target disc
 * -------------------------------------------------------------------------- */
{
  const g = new THREE.Group();
  g.name = 'BullseyeTarget';

  const metalMat = new THREE.MeshStandardMaterial({
    name: 'BezelMetal',
    color: 0xe2e8f0,
    metalness: 0.75,
    roughness: 0.22,
  });
  const outerMat = new THREE.MeshStandardMaterial({
    name: 'TargetOuter',
    color: 0xef4444,
    metalness: 0.15,
    roughness: 0.35,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    name: 'TargetWhite',
    color: 0xffffff,
    metalness: 0.1,
    roughness: 0.3,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    name: 'TargetGold',
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    metalness: 0.5,
    roughness: 0.25,
  });

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 12, 32), metalMat);
  rim.name = 'OuterRim';
  const disc1 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 32), outerMat);
  disc1.rotation.x = Math.PI / 2;
  disc1.name = 'OuterRing';
  const disc2 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.064, 32), whiteMat);
  disc2.rotation.x = Math.PI / 2;
  disc2.name = 'WhiteRing';
  const disc3 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.076, 32), outerMat);
  disc3.rotation.x = Math.PI / 2;
  disc3.name = 'InnerRing';
  const center = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.092, 24), goldMat);
  center.rotation.x = Math.PI / 2;
  center.name = 'BullseyeHub';
  g.add(rim, disc1, disc2, disc3, center);

  saveGlb('bullseye-target.glb', g);
}

/* ----------------------------------------------------------------------------
 * 4. trophy-cup.glb — Sculpted golden championship chalice w/ twin handles
 * -------------------------------------------------------------------------- */
{
  const g = new THREE.Group();
  g.name = 'TrophyCup';

  const goldMat = new THREE.MeshStandardMaterial({
    name: 'ChampionGold',
    color: 0xfacc15,
    metalness: 0.88,
    roughness: 0.18,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    name: 'DarkMarble',
    color: 0x0f172a,
    metalness: 0.25,
    roughness: 0.32,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.18, 24), plinthMat);
  plinth.position.y = 0.09;
  g.add(plinth);

  const cupProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.14, 0.08),
    new THREE.Vector2(0.06, 0.18),
    new THREE.Vector2(0.055, 0.34),
    new THREE.Vector2(0.14, 0.42),
    new THREE.Vector2(0.25, 0.56),
    new THREE.Vector2(0.29, 0.82),
    new THREE.Vector2(0.26, 0.84),
    new THREE.Vector2(0.22, 0.62),
    new THREE.Vector2(0.01, 0.44),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(cupProfile, 28), goldMat);
  cup.position.y = 0.18;
  g.add(cup);

  const handleGeo = new THREE.TorusGeometry(0.14, 0.022, 8, 20, Math.PI * 1.2);
  const hL = new THREE.Mesh(handleGeo, goldMat);
  hL.position.set(-0.27, 0.78, 0);
  hL.rotation.z = Math.PI * 0.42;
  const hR = new THREE.Mesh(handleGeo, goldMat);
  hR.position.set(0.27, 0.78, 0);
  hR.rotation.z = -Math.PI * 0.42;
  hR.rotation.y = Math.PI;
  g.add(hL, hR);

  saveGlb('trophy-cup.glb', g);
}
