import * as THREE from 'three';
import type { ThemeDef, ThemeInstance } from './types';
import { disposeTree, glow } from '../lib/three-util';
import { clamp, fbm3, lerp, mulberry32 } from '../lib/math';

const MAX_RINGS = 5;
const PLANET_R = 0.95;

const C = {
  deep: new THREE.Color(0x173a7a),
  shallow: new THREE.Color(0x3d9be0),
  beach: new THREE.Color(0xe6d39a),
  low: new THREE.Color(0x5fa844),
  mid: new THREE.Color(0x8a6a4a),
  high: new THREE.Color(0x6e6460),
  snow: new THREE.Color(0xf4f6fa),
};
const RING_COLORS = [0xe8c99a, 0xc9a2d8, 0xf0dcb8, 0x9fc4e0, 0xd8a890];

function createPlanet(): ThemeInstance {
  const root = new THREE.Group();

  // --- 環境: 星空 ---
  const rnd = mulberry32(42);
  const NS = 1800;
  const spos = new Float32Array(NS * 3);
  const scol = new Float32Array(NS * 3);
  for (let i = 0; i < NS; i++) {
    const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().multiplyScalar(40 + rnd() * 20);
    spos.set([v.x, v.y, v.z], i * 3);
    const c = new THREE.Color().setHSL(0.55 + rnd() * 0.2, 0.5, 0.75 + rnd() * 0.25);
    scol.set([c.r, c.g, c.b], i * 3);
  }
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  sgeo.setAttribute('color', new THREE.BufferAttribute(scol, 3));
  const stars = new THREE.Points(sgeo, new THREE.PointsMaterial({ size: 0.25, vertexColors: true, transparent: true, depthWrite: false }));
  root.add(stars);

  root.add(new THREE.AmbientLight(0x404a70, 0.8));
  const sun = new THREE.DirectionalLight(0xfff2dd, 3.2);
  sun.position.set(-6, 3, 5);
  root.add(sun);

  // --- 惑星 ---
  const subject = new THREE.Group();
  root.add(subject);
  const tilt = new THREE.Group();
  tilt.rotation.z = 0.35;
  subject.add(tilt);

  const geo = new THREE.IcosahedronGeometry(1, 28); // 非インデックス = フラットシェーディングのローポリ
  const dirs = Float32Array.from(geo.attributes.position.array as Float32Array);
  const vcount = geo.attributes.position.count;
  const n = new Float32Array(vcount);
  for (let i = 0; i < vcount; i++) {
    const x = dirs[i * 3], y = dirs[i * 3 + 1], z = dirs[i * 3 + 2];
    n[i] = fbm3(x * 1.7 + 10, y * 1.7, z * 1.7, 5) + Math.abs(y) * 0.05;
  }
  // 0..1 に正規化 (海面の高さをこの値で直接指定できるように)
  let nMin = Infinity, nMax = -Infinity;
  for (const h of n) { nMin = Math.min(nMin, h); nMax = Math.max(nMax, h); }
  for (let i = 0; i < vcount; i++) n[i] = (n[i] - nMin) / (nMax - nMin);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vcount * 3), 3));
  const planet = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }));
  tilt.add(planet);

  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(PLANET_R * 1.12, 48, 24),
    glow(new THREE.MeshBasicMaterial({ color: 0x7fc4ff, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false })),
  );
  tilt.add(atmo);

  const ringGroup = new THREE.Group();
  ringGroup.rotation.x = -Math.PI / 2 + 0.38;
  tilt.add(ringGroup);
  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_RINGS; i++) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(1, 1.01, 128, 1),
      new THREE.MeshStandardMaterial({ color: RING_COLORS[i], roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    rings.push(m);
    ringGroup.add(m);
  }

  const tmp = new THREE.Color();

  function update(l: number, r: number) {
    // 地形: 海面と起伏
    const sea = lerp(1.01, 0.12, r); // r=0 で全面が海
    const amp = lerp(0.02, 0.13, r);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < vcount; i++) {
      const h = n[i];
      const land = Math.max(0, h - sea) / Math.max(0.2, 1 - sea);
      const rad = PLANET_R * (1 + amp * land * land * 1.4);
      pos.setXYZ(i, dirs[i * 3] * rad, dirs[i * 3 + 1] * rad, dirs[i * 3 + 2] * rad);
      if (h < sea) tmp.copy(C.deep).lerp(C.shallow, clamp(1 - (sea - h) * 5));
      else if (land < 0.04) tmp.copy(C.beach);
      else if (land < 0.3) tmp.copy(C.low).lerp(C.mid, land / 0.3);
      else if (land < 0.6) tmp.copy(C.mid).lerp(C.high, (land - 0.3) / 0.3);
      else tmp.copy(C.high).lerp(C.snow, clamp((land - 0.72) / 0.1));
      col.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    geo.computeVertexNormals();

    // リング: 枚数 (連続) と幅
    const count = l * MAX_RINGS;
    const width = lerp(0.05, 0.12, l);
    let inner = PLANET_R * 1.25;
    rings.forEach((ring, i) => {
      const f = clamp(count - i);
      ring.visible = f > 0.01;
      if (!ring.visible) return;
      const w = width * (0.7 + 0.5 * ((i * 37) % 10) / 10) * f;
      ring.geometry.dispose();
      ring.geometry = new THREE.RingGeometry(inner, inner + w, 128, 1);
      inner += w + 0.035;
    });
  }

  return {
    root,
    subject,
    update,
    tick(t, dt) {
      planet.rotation.y += dt * 0.15;
      stars.rotation.y = t * 0.005;
    },
    env: () => ({
      skyTop: new THREE.Color(0x05040f),
      skyBottom: new THREE.Color(0x1b1240),
      fog: new THREE.Color(0x0b0820),
      fogDensity: 0,
    }),
    dispose: () => disposeTree(root),
  };
}

export const planetTheme: ThemeDef = {
  id: 'planet',
  name: '惑星',
  icon: 'planet',
  seed: 0xff5a6ad8,
  dark: true,
  left: { label: 'リング', icon: 'ring', format: (v) => `${(v * MAX_RINGS).toFixed(1)} 本` },
  right: {
    label: '地形',
    icon: 'mountain',
    format: (v) => (v < 0.2 ? '海の惑星' : v < 0.5 ? '島々' : v < 0.8 ? '大陸' : '山岳'),
  },
  camera: { target: [0, 0, 0], radius: 2.0, maxPolar: Math.PI - 0.15 },
  create: createPlanet,
};
