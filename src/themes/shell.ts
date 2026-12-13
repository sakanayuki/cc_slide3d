import * as THREE from 'three';
import type { ThemeDef, ThemeInstance } from './types';
import { GridSurface, contactShadow, disposeTree } from '../lib/three-util';
import { fbm3, lerp } from '../lib/math';

const V = 28;
const MAX_U = 420;

function params(l: number, r: number) {
  const turns = 1.5 + 5.5 * l; // 巻数
  const radius = 0.45 + 0.55 * l; // 殻口の螺旋半径 (= 太さ)
  const height = 0.4 + 2.6 * r; // 殻頂までの高さ
  return { turns, radius, height };
}

function createShell(): ThemeInstance {
  const root = new THREE.Group();

  // --- 環境: 砂浜と海 ---
  const sandGeo = new THREE.PlaneGeometry(60, 60, 120, 120);
  sandGeo.rotateX(-Math.PI / 2);
  const sp = sandGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i);
    // 奥に向かって下がり海の下に潜る
    const slope = z < -4 ? (z + 4) * 0.12 : 0;
    const flat = Math.min(1, Math.max(0, (Math.hypot(x, z) - 2.5) / 3)); // 貝の周りは平らに
    sp.setY(i, fbm3(x * 0.35, 0, z * 0.35, 3) * 0.12 * flat + slope);
  }
  sandGeo.computeVertexNormals();
  const sand = new THREE.Mesh(sandGeo, new THREE.MeshStandardMaterial({ color: 0xe9d3a8, roughness: 1 }));
  root.add(sand);

  const seaGeo = new THREE.PlaneGeometry(80, 40, 80, 40);
  seaGeo.rotateX(-Math.PI / 2);
  seaGeo.translate(0, -0.35, -26);
  const seaBase = Float32Array.from(seaGeo.attributes.position.array as Float32Array);
  const sea = new THREE.Mesh(
    seaGeo,
    new THREE.MeshStandardMaterial({ color: 0x3f9fc0, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 }),
  );
  root.add(sea);

  root.add(new THREE.HemisphereLight(0xdff3ff, 0xd8b98a, 1.6));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(4, 8, 5);
  root.add(sun);

  // --- 巻貝 ---
  const subject = new THREE.Group();
  root.add(subject);
  const surf = new GridSurface(MAX_U, V);
  const shell = new THREE.Mesh(
    surf.geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05, side: THREE.DoubleSide }),
  );
  subject.add(shell);
  const shadow = contactShadow(1, 0.4);
  subject.add(shadow);

  const cA = new THREE.Color(0xfff1dc); // クリーム
  const cB = new THREE.Color(0xc06a3d); // 帯の茶
  const cIn = new THREE.Color(0xf6b4a4); // 殻口内側のピンク
  const tmp = new THREE.Color();

  function update(l: number, r: number) {
    const { turns, radius, height } = params(l, r);
    // 対数螺旋: 1巻きごとに g 倍に縮む
    const g = Math.pow(0.06, 1 / turns);
    const slant = Math.hypot(height / turns, radius / turns);
    const tube = Math.min(radius * 0.95, Math.max(radius * 0.62, slant * 0.6 + radius * 0.4));
    const U = Math.ceil(turns * 56);
    surf.build(U, (i, j, p, pi, c) => {
      const w = turns * (1 - i / U); // 殻口からの巻数 (0 = 殻口)
      const s = Math.pow(g, w);
      const th = -w * Math.PI * 2;
      const rc = radius * s;
      const a = tube * s;
      const yc = tube + height * (1 - s);
      const ph = (j / V) * Math.PI * 2;
      const er = rc + a * Math.cos(ph);
      p[pi] = er * Math.cos(th);
      p[pi + 1] = yc + a * Math.sin(ph) * 0.9;
      p[pi + 2] = er * Math.sin(th);
      // 色: 成長線 + 螺旋帯
      const band = 0.5 + 0.5 * Math.sin(ph * 3 + w * 1.3);
      const growth = 0.5 + 0.5 * Math.sin(th * 7);
      tmp.copy(cA).lerp(cB, Math.pow(band, 3) * 0.85 + growth * 0.08);
      if (i > U - 3) tmp.lerp(cIn, 0.6);
      c[pi] = tmp.r; c[pi + 1] = tmp.g; c[pi + 2] = tmp.b;
    });
    shadow.scale.setScalar((radius + tube) * 1.6);
  }

  return {
    root,
    subject,
    update,
    tick(t) {
      const pos = seaGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = seaBase[i * 3], z = seaBase[i * 3 + 2];
        pos.setY(i, seaBase[i * 3 + 1] + Math.sin(x * 0.4 + t * 1.2) * 0.06 + Math.sin(z * 0.7 - t * 1.6) * 0.08);
      }
      pos.needsUpdate = true;
      seaGeo.computeVertexNormals();
      subject.rotation.y = Math.sin(t * 0.3) * 0.15;
    },
    env: () => ({
      skyTop: new THREE.Color(0x6fb7f0),
      skyBottom: new THREE.Color(0xfbe9cc),
      fog: new THREE.Color(0xf3e6cf),
      fogDensity: 0.045,
    }),
    dispose: () => disposeTree(root),
  };
}

export const shellTheme: ThemeDef = {
  id: 'shell',
  name: '巻貝',
  icon: 'shell',
  seed: 0xffc06a3d,
  dark: false,
  left: { label: '巻き', icon: 'spiral', format: (v) => `${params(v, 0).turns.toFixed(1)} 巻` },
  right: { label: '高さ', icon: 'height', format: (v) => `${lerp(4, 30, v).toFixed(0)} cm` },
  camera: { target: [0, 1.2, 0], radius: 2.1, maxPolar: 1.45 },
  create: createShell,
};
