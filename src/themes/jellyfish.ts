import * as THREE from 'three';
import type { ThemeDef, ThemeInstance } from './types';
import { GridSurface, disposeTree, glow } from '../lib/three-util';
import { hash1, lerp, mulberry32 } from '../lib/math';

const BELL_U = 48; // 経線方向 (GridSurface の U)
const BELL_V = 24; // 緯線方向
const MAX_TENT = 36;
const TENT_SEG = 36;
const TENT_SIDES = 4;
const ARMS = 4;

function createJelly(): ThemeInstance {
  const root = new THREE.Group();

  // --- 環境: 深海とマリンスノー ---
  const rnd = mulberry32(7);
  const N = 700;
  const ppos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    ppos[i * 3] = (rnd() - 0.5) * 16;
    ppos[i * 3 + 1] = (rnd() - 0.5) * 14 + 1.5;
    ppos[i * 3 + 2] = (rnd() - 0.5) * 16;
  }
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
  const particles = new THREE.Points(
    pgeo,
    glow(new THREE.PointsMaterial({ color: 0xa8e6ff, size: 0.05, transparent: true, opacity: 0.7, depthWrite: false })),
  );
  root.add(particles);

  root.add(new THREE.AmbientLight(0x3a6a9a, 1.2));
  const top = new THREE.DirectionalLight(0x9fd8ff, 1.4);
  top.position.set(0, 10, 2);
  root.add(top);

  // --- クラゲ ---
  const subject = new THREE.Group();
  root.add(subject);
  const body = new THREE.Group();
  subject.add(body);

  const bellSurf = new GridSurface(BELL_U, BELL_V, false);
  const bellMat = glow(new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: 0x7a2c88,
    emissiveIntensity: 0.6,
    roughness: 0.3,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const bell = new THREE.Mesh(bellSurf.geometry, bellMat);
  bell.frustumCulled = false;
  body.add(bell);

  const core = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.06, 8, 24),
    glow(new THREE.MeshBasicMaterial({ color: 0xffa6e6, transparent: true, opacity: 0.8, depthWrite: false })),
  );
  core.rotation.x = Math.PI / 2;
  body.add(core);
  const innerLight = new THREE.PointLight(0xff9ee8, 2, 4);
  body.add(innerLight);

  // 触手 + 口腕 を 1 つのジオメトリに
  const strands = MAX_TENT + ARMS;
  const tentPos = new Float32Array(strands * (TENT_SEG + 1) * TENT_SIDES * 3);
  const tentIdx: number[] = [];
  for (let s = 0; s < strands; s++)
    for (let k = 0; k < TENT_SEG; k++)
      for (let j = 0; j < TENT_SIDES; j++) {
        const base = s * (TENT_SEG + 1) * TENT_SIDES;
        const a = base + k * TENT_SIDES + j;
        const b = base + k * TENT_SIDES + ((j + 1) % TENT_SIDES);
        tentIdx.push(a, a + TENT_SIDES, b, b, a + TENT_SIDES, b + TENT_SIDES);
      }
  const tentGeo = new THREE.BufferGeometry();
  tentGeo.setAttribute('position', new THREE.BufferAttribute(tentPos, 3));
  tentGeo.setIndex(tentIdx);
  const tentMat = glow(new THREE.MeshBasicMaterial({
    color: 0xd08cff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const tentacles = new THREE.Mesh(tentGeo, tentMat);
  tentacles.frustumCulled = false;
  body.add(tentacles);

  let L = 0.5, R = 0.5;
  const cTop = new THREE.Color(0xc7a6ff);
  const cRim = new THREE.Color(0xff8fd8);
  const tmp = new THREE.Color();

  const shape = (l: number) => ({
    aMax: THREE.MathUtils.degToRad(lerp(62, 112, l)), // 平たい ↔ 鐘型
    height: lerp(0.45, 1.15, l),
    ruffle: lerp(0.03, 0.14, l), // 波打ち
  });

  function rebuild(t: number) {
    const { aMax, height, ruffle } = shape(L);
    const pulse = Math.sin(t * 2.2);
    let rimY = 0, rimR = 1;
    bellSurf.build(BELL_U, (i, j, p, pi, c) => {
      const phi = (i / BELL_U) * Math.PI * 2;
      const v = j / BELL_V;
      const a = v * aMax;
      const contract = 1 - 0.1 * pulse * v * v;
      const wave = 1 + ruffle * Math.sin(phi * 8 + t * 1.5) * Math.pow(v, 3);
      const rr = Math.sin(a) * contract * wave;
      const y = Math.cos(a) * height + 0.04 * pulse * v;
      p[pi] = rr * Math.cos(phi);
      p[pi + 1] = y;
      p[pi + 2] = rr * Math.sin(phi);
      if (j === BELL_V && i === 0) { rimY = y; rimR = Math.sin(aMax) * contract; }
      tmp.copy(cTop).lerp(cRim, v * v);
      c[pi] = tmp.r; c[pi + 1] = tmp.g; c[pi + 2] = tmp.b;
    });

    const count = Math.round(lerp(6, MAX_TENT, R));
    const len = lerp(0.4, 3.6, R);
    let o = 0;
    const put = (x: number, y: number, z: number, rad: number) => {
      for (let j = 0; j < TENT_SIDES; j++) {
        const a = (j / TENT_SIDES) * Math.PI * 2;
        tentPos[o++] = x + Math.cos(a) * rad;
        tentPos[o++] = y;
        tentPos[o++] = z + Math.sin(a) * rad;
      }
    };
    for (let s = 0; s < strands; s++) {
      const isArm = s >= MAX_TENT;
      const visible = isArm || s < count;
      const phi0 = isArm ? ((s - MAX_TENT) / ARMS) * Math.PI * 2 + 0.4 : (s / count) * Math.PI * 2;
      const r0 = isArm ? 0.12 : rimR * 0.97;
      const sLen = isArm ? len * 0.55 + 0.3 : len * (0.85 + 0.3 * hash1(s));
      for (let k = 0; k <= TENT_SEG; k++) {
        if (!visible) { put(0, rimY, 0, 0); continue; }
        const u = k / TENT_SEG;
        const sway = Math.sin(t * 1.6 - u * 5 + s * 1.7) * 0.18 * u + Math.sin(t * 0.9 + s) * 0.05 * u;
        const rr = r0 * (1 - 0.35 * u) + (isArm ? Math.sin(u * 14 + t * 2 + s) * 0.05 : 0);
        const ph = phi0 + sway * 0.6;
        const x = Math.cos(ph) * rr + sway * Math.cos(s);
        const z = Math.sin(ph) * rr + sway * Math.sin(s);
        const y = (isArm ? height * 0.6 : rimY) - u * sLen;
        put(x, y, z, (isArm ? 0.045 : 0.012) * (1 - 0.7 * u));
      }
    }
    tentGeo.attributes.position.needsUpdate = true;
    core.position.y = height * 0.55;
    innerLight.position.y = height * 0.5;
  }

  return {
    root,
    subject,
    update(l, r) { L = l; R = r; },
    tick(t, dt) {
      rebuild(t);
      body.position.y = 2.6 + Math.sin(t * 2.2 - 0.6) * 0.12;
      body.rotation.y = t * 0.15;
      const p = pgeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        let y = p.getY(i) + dt * (0.08 + 0.05 * hash1(i));
        if (y > 8.5) y -= 14;
        p.setY(i, y);
      }
      p.needsUpdate = true;
    },
    env: () => ({
      skyTop: new THREE.Color(0x0f5c7e),
      skyBottom: new THREE.Color(0x020814),
      fog: new THREE.Color(0x04182c),
      fogDensity: 0.07,
    }),
    dispose: () => disposeTree(root),
  };
}

export const jellyfishTheme: ThemeDef = {
  id: 'jelly',
  name: 'クラゲ',
  icon: 'jelly',
  seed: 0xff8a5cf0,
  dark: true,
  left: { label: '傘の形', icon: 'bell', format: (v) => (v < 0.33 ? '平たい' : v < 0.66 ? 'まるい' : '鐘型') },
  right: { label: '触手', icon: 'tentacle', format: (v) => `${Math.round(lerp(6, MAX_TENT, v))} 本` },
  camera: { target: [0, 1.6, 0], radius: 2.5, maxPolar: 2.2 },
  create: createJelly,
};
