import * as THREE from 'three';

export function disposeTree(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
}

/** ライト強度とマテリアル不透明度をまとめてフェードする (テーマ切替のクロスフェード用) */
export function setFade(obj: THREE.Object3D, a: number) {
  obj.traverse((o) => {
    if ((o as THREE.Light).isLight) {
      const l = o as THREE.Light;
      l.userData.baseI ??= l.intensity;
      l.intensity = l.userData.baseI * a;
    }
    const m = o as THREE.Mesh;
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      mat.userData.baseO ??= mat.opacity;
      mat.userData.baseT ??= mat.transparent;
      if (a < 1) {
        if (!mat.transparent) { mat.transparent = true; mat.needsUpdate = true; }
        mat.opacity = mat.userData.baseO * a;
      } else {
        mat.opacity = mat.userData.baseO;
        if (mat.transparent !== mat.userData.baseT) { mat.transparent = mat.userData.baseT; mat.needsUpdate = true; }
      }
    }
  });
}

/** 足元の柔らかい接地影 */
export function contactShadow(radius: number, opacity = 0.35) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `rgba(0,0,0,${opacity})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.005;
  mesh.renderOrder = 1;
  return mesh;
}

/** 位置・色だけ毎回書き換える格子サーフェス (U×V) */
export class GridSurface {
  readonly geometry = new THREE.BufferGeometry();
  private pos: Float32Array;
  private col: Float32Array;
  private u = -1;
  constructor(private maxU: number, readonly v: number, readonly wrapV = true) {
    const n = (maxU + 1) * (v + 1);
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
  }
  /** fn(i, j, out) で各頂点の位置と色を書く */
  build(U: number, fn: (i: number, j: number, p: Float32Array, pi: number, c: Float32Array) => void) {
    U = Math.min(U, this.maxU);
    const V = this.v;
    if (U !== this.u) {
      this.u = U;
      const idx: number[] = [];
      for (let i = 0; i < U; i++)
        for (let j = 0; j < V; j++) {
          const a = i * (V + 1) + j, b = a + V + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      this.geometry.setIndex(idx);
    }
    for (let i = 0; i <= U; i++)
      for (let j = 0; j <= V; j++) fn(i, j, this.pos, (i * (V + 1) + j) * 3, this.col);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }
}

/**
 * 透明キャンバス(背景は CSS)上での加算合成。
 * アルファを書き換えないので、背景の空のグラデーションを暗くせずに光が足される。
 */
export function glow<T extends THREE.Material>(mat: T): T {
  mat.blending = THREE.CustomBlending;
  mat.blendEquation = THREE.AddEquation;
  mat.blendSrc = THREE.SrcAlphaFactor;
  mat.blendDst = THREE.OneFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor;
  mat.blendDstAlpha = THREE.OneFactor;
  return mat;
}
