import * as THREE from 'three';
import type { ThemeDef, ThemeInstance } from './types';
import { contactShadow, disposeTree } from '../lib/three-util';
import { clamp, fbm3, hash1, lerp } from '../lib/math';

const MAX_DEPTH = 7;
const MAX_BRANCH = 1200;
const MAX_LEAF = 2400;
const MAX_FALLEN = 500;

// 季節のキーフレーム (0 = 芽吹き → 1 = 冬)
const SEASONS: [number, string][] = [[0.15, '芽吹き'], [0.32, '新緑'], [0.58, '夏'], [0.78, '紅葉'], [0.94, '落葉'], [1.01, '冬']];
const LEAF_KEYS: [number, number][] = [
  [0, 0xd4f0a0], [0.2, 0x8fd060], [0.35, 0x4caf50], [0.55, 0x2e8b3a], [0.66, 0xf2c12e], [0.78, 0xe0522a], [0.9, 0x8a5a3c], [1, 0x8a5a3c],
];
const GROUND_KEYS: [number, number][] = [
  [0, 0xa8d87e], [0.35, 0x6cbc4e], [0.55, 0x5aa845], [0.75, 0xb8a24a], [0.9, 0x8f8268], [1, 0xe4e8ec],
];
const SKY_TOP: [number, number][] = [[0, 0x9ad4ff], [0.45, 0x3f9be8], [0.75, 0x6f9fd8], [1, 0x9aa8b8]];
const SKY_BOTTOM: [number, number][] = [[0, 0xffeef4], [0.45, 0xe3f4ff], [0.75, 0xffdcb0], [1, 0xe6e9ee]];

function ramp(keys: [number, number][], t: number, out: THREE.Color) {
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, c0] = keys[i - 1];
      const [t1, c1] = keys[i];
      return out.set(c0).lerp(new THREE.Color(c1), (t - t0) / Math.max(1e-6, t1 - t0));
    }
  }
  return out.set(keys[keys.length - 1][1]);
}

function leafSize(s: number) {
  if (s < 0.3) return lerp(0.2, 1, s / 0.3);
  if (s < 0.78) return 1;
  return clamp(1 - (s - 0.78) / 0.15);
}

function createTree(): ThemeInstance {
  const root = new THREE.Group();

  // --- 環境: 丘 ---
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x7cbf5a, roughness: 1, flatShading: true });
  const groundGeo = new THREE.PlaneGeometry(80, 80, 80, 80);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i);
    const d = Math.hypot(x, z);
    gp.setY(i, d < 3 ? 0 : fbm3(x * 0.12, 1, z * 0.12, 3) * Math.min(1, (d - 3) / 6) * 3);
  }
  groundGeo.computeVertexNormals();
  root.add(new THREE.Mesh(groundGeo, groundMat));

  const hillMat = groundMat.clone();
  for (const [x, z, s] of [[-9, -16, 7], [8, -20, 9], [0, -30, 12]] as const) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), hillMat);
    hill.scale.set(s * 1.6, s * 0.45, s);
    hill.position.set(x, -s * 0.15, z);
    root.add(hill);
  }

  const hemi = new THREE.HemisphereLight(0xeaf6ff, 0x6b8a4a, 1.5);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
  sun.position.set(-5, 9, 6);
  root.add(sun);

  // --- 木 ---
  const subject = new THREE.Group();
  root.add(subject);
  const tree = new THREE.Group();
  subject.add(tree);

  const branchGeo = new THREE.CylinderGeometry(0.68, 1, 1, 7, 1);
  branchGeo.translate(0, 0.5, 0);
  const branches = new THREE.InstancedMesh(branchGeo, new THREE.MeshStandardMaterial({ color: 0x6b4a36, roughness: 0.9 }), MAX_BRANCH);
  const leafGeo = new THREE.IcosahedronGeometry(1, 0);
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), MAX_LEAF);
  const fallenGeo = new THREE.CircleGeometry(1, 5);
  fallenGeo.rotateX(-Math.PI / 2);
  const fallen = new THREE.InstancedMesh(fallenGeo, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), MAX_FALLEN);
  for (const m of [branches, leaves, fallen]) m.frustumCulled = false;
  tree.add(branches, leaves);
  subject.add(fallen);
  const shadow = contactShadow(1.4, 0.35);
  subject.add(shadow);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const sc = new THREE.Vector3();
  const col = new THREE.Color();
  const leafCol = new THREE.Color();
  let season = 0.5;

  function update(l: number, r: number) {
    season = r;
    const depth = 1 + (MAX_DEPTH - 1) * l; // 枝分かれ回数 (連続)
    const spread = THREE.MathUtils.degToRad(16 + 30 * l); // 分岐角
    const size = leafSize(r);
    ramp(LEAF_KEYS, r, leafCol);
    let nb = 0, nl = 0;

    const addLeaves = (id: number, at: THREE.Vector3, dir: THREE.Vector3, grow: number) => {
      if (size <= 0.01) return;
      for (let k = 0; k < 2 && nl < MAX_LEAF; k++) {
        const h = id * 2 + k;
        const p = at.clone().addScaledVector(dir, 0.08 * k).add(
          new THREE.Vector3(hash1(h) - 0.5, hash1(h + 7) - 0.5, hash1(h + 13) - 0.5).multiplyScalar(0.22),
        );
        const s = (0.13 + 0.06 * hash1(h + 3)) * size * grow * (1.2 - depth * 0.05);
        q.setFromEuler(new THREE.Euler(hash1(h + 5) * 6, hash1(h + 9) * 6, 0));
        m4.compose(p, q, sc.set(s, s * 0.8, s));
        leaves.setMatrixAt(nl, m4);
        col.copy(leafCol).offsetHSL((hash1(h + 11) - 0.5) * (r > 0.62 ? 0.08 : 0.03), 0, (hash1(h + 17) - 0.5) * 0.12);
        leaves.setColorAt(nl, col);
        nl++;
      }
    };

    const grow = (id: number, level: number, pos: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number) => {
      const g = clamp(depth - level); // この枝の伸び具合 0..1
      if (g <= 0 || nb >= MAX_BRANCH) return;
      const L = len * g;
      q.setFromUnitVectors(up, dir);
      m4.compose(pos, q, sc.set(rad * Math.sqrt(g), L, rad * Math.sqrt(g)));
      branches.setMatrixAt(nb++, m4);
      const end = pos.clone().addScaledVector(dir, L);
      const terminal = level + 1 >= depth;
      if (terminal) {
        addLeaves(id, end, dir, Math.max(0.35, g));
        return;
      }
      // 側方の基準軸
      const side = new THREE.Vector3(1, 0, 0);
      if (Math.abs(dir.x) > 0.9) side.set(0, 0, 1);
      side.cross(dir).normalize();
      const az0 = hash1(id * 31 + 1) * Math.PI * 2 + level * 2.4;
      for (let k = 0; k < 3; k++) {
        const cid = id * 3 + k + 1;
        const az = az0 + (k * Math.PI * 2) / 3;
        const ang = k === 0 ? spread * 0.35 : spread * (0.9 + 0.3 * hash1(cid));
        const axis = side.clone().applyAxisAngle(dir, az);
        const nd = dir.clone().applyAxisAngle(axis, ang);
        nd.y += 0.12; // 光に向かう
        nd.normalize();
        grow(cid, level + 1, end, nd, len * (0.7 + 0.08 * hash1(cid + 99)), rad * 0.62);
      }
    };

    grow(0, 0, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 1.05, 0.13);
    branches.count = nb;
    leaves.count = nl;
    branches.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;

    // 落ち葉 (紅葉〜冬)
    const nf = Math.floor(clamp((r - 0.68) / 0.25) * MAX_FALLEN * Math.min(1, depth / 4));
    for (let i = 0; i < nf; i++) {
      const a = hash1(i * 3 + 500) * Math.PI * 2;
      const d = Math.sqrt(hash1(i * 3 + 501)) * (0.6 + depth * 0.32);
      const s = 0.05 + 0.03 * hash1(i * 3 + 502);
      q.setFromAxisAngle(up, hash1(i + 900) * 6.28);
      m4.compose(new THREE.Vector3(Math.cos(a) * d, 0.01 + i * 0.00002, Math.sin(a) * d), q, sc.set(s, 1, s));
      fallen.setMatrixAt(i, m4);
      ramp(LEAF_KEYS, lerp(0.68, 0.9, hash1(i + 700)), col);
      if (r > 0.92) col.lerp(new THREE.Color(0xe8ecef), (r - 0.92) / 0.08);
      fallen.setColorAt(i, col);
    }
    fallen.count = nf;
    fallen.instanceMatrix.needsUpdate = true;
    if (fallen.instanceColor) fallen.instanceColor.needsUpdate = true;

    ramp(GROUND_KEYS, r, groundMat.color);
    ramp(GROUND_KEYS, r, hillMat.color).offsetHSL(0, -0.05, -0.05);
    shadow.scale.setScalar(0.4 + depth * 0.22);
  }

  return {
    root,
    subject,
    update,
    tick(t) {
      tree.rotation.z = Math.sin(t * 0.9) * 0.015;
      tree.rotation.x = Math.sin(t * 0.7 + 1) * 0.01;
    },
    env: () => {
      const top = ramp(SKY_TOP, season, new THREE.Color());
      const bottom = ramp(SKY_BOTTOM, season, new THREE.Color());
      return { skyTop: top, skyBottom: bottom, fog: bottom.clone(), fogDensity: 0.04 };
    },
    dispose: () => disposeTree(root),
  };
}

export const treeTheme: ThemeDef = {
  id: 'tree',
  name: '樹木',
  icon: 'tree',
  seed: 0xff4f8f3a,
  dark: false,
  left: { label: '枝分かれ', icon: 'branch', format: (v) => `${(1 + (MAX_DEPTH - 1) * v).toFixed(1)} 段` },
  right: {
    label: '季節',
    icon: 'season',
    format: (v) => SEASONS.find(([t]) => v < t)![1],
  },
  camera: { target: [0, 1.5, 0], radius: 2.2, maxPolar: 1.45 },
  create: createTree,
};
