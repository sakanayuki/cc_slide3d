import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ThemeDef, ThemeInstance } from './themes/types';
import { setFade } from './lib/three-util';
import { smoothstep } from './lib/math';
import { Spring } from './ui/motion';

const SHRINK = 0.25; // 縮小
const FADE_START = 0.2; // 背景クロスフェード
const FADE_LEN = 0.4;
const GROW_START = 0.45; // 拡大 (ばね)

interface Live {
  def: ThemeDef;
  inst: ThemeInstance;
  l: number; // 補間済みパラメータ
  r: number;
  sky: HTMLDivElement;
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
  readonly controls: OrbitControls;
  private fog = new THREE.FogExp2(0xffffff, 0.04);
  private cur: Live | null = null;
  private old: Live | null = null;
  private transStart = 0;
  private grow = new Spring(220, 0.55, 1);
  private skies: [HTMLDivElement, HTMLDivElement];
  private skyIdx = 0;
  private camFrom = { target: new THREE.Vector3(), dist: 6 };
  private camDist = 6;
  private time = 0;
  target = { l: 0.5, r: 0.5 };

  constructor(private host: HTMLElement, canvas: HTMLCanvasElement, skyA: HTMLDivElement, skyB: HTMLDivElement) {
    this.skies = [skyA, skyB];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene.fog = this.fog;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableZoom = false; // ピンチ・ホイールのズームは無効
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.7;
    // 2本指はズーム/パンだが両方無効化済み = 何もしない
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.camera.position.set(0, 2.2, 7);

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }

  get transitioning() {
    return this.old !== null;
  }

  private fitDistance(radius: number) {
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    return radius / Math.sin(Math.min(vfov, hfov) / 2);
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.cur && !this.old) this.setCamDist(this.fitDistance(this.cur.def.camera.radius));
  }

  private setCamDist(d: number) {
    this.camDist = d;
    const off = this.camera.position.clone().sub(this.controls.target).setLength(d);
    this.camera.position.copy(this.controls.target).add(off);
  }

  private paintSky(live: Live) {
    const e = live.inst.env();
    live.sky.style.background = `linear-gradient(to bottom, ${e.skyTop.getStyle()}, ${e.skyBottom.getStyle()})`;
  }

  /** テーマを切り替える。初回は演出なし */
  show(def: ThemeDef) {
    if (this.old) this.finishTransition();
    const inst = def.create();
    inst.update(0.5, 0.5);
    this.skyIdx = 1 - this.skyIdx;
    const live: Live = { def, inst, l: 0.5, r: 0.5, sky: this.skies[this.skyIdx] };
    this.target = { l: 0.5, r: 0.5 };
    this.scene.add(inst.root);
    this.controls.maxPolarAngle = def.camera.maxPolar;
    this.paintSky(live);

    if (!this.cur) {
      this.cur = live;
      live.sky.style.opacity = '1';
      this.controls.target.set(...def.camera.target);
      this.camera.position.set(0, def.camera.target[1] + 1.2, 6);
      this.setCamDist(this.fitDistance(def.camera.radius));
      return;
    }
    this.old = this.cur;
    this.cur = live;
    live.sky.style.opacity = '0';
    live.sky.style.zIndex = '-1';
    this.old.sky.style.zIndex = '-2';
    inst.subject.scale.setScalar(0.0001);
    setFade(inst.root, 0);
    this.grow.x = 0;
    this.grow.v = 0;
    this.grow.target = 1;
    this.camFrom = { target: this.controls.target.clone(), dist: this.camDist };
    this.transStart = this.time;
  }

  private finishTransition() {
    if (!this.old || !this.cur) return;
    this.scene.remove(this.old.inst.root);
    this.old.inst.dispose();
    this.old.sky.style.opacity = '0';
    this.old = null;
    setFade(this.cur.inst.root, 1);
    this.cur.sky.style.opacity = '1';
    this.cur.inst.subject.scale.setScalar(1);
    this.grow.x = 1;
    this.grow.v = 0;
    this.controls.target.set(...this.cur.def.camera.target);
    this.setCamDist(this.fitDistance(this.cur.def.camera.radius));
  }

  frame(dt: number) {
    this.time += dt;
    const cur = this.cur;
    if (!cur) return;

    // スライダー値をなめらかに追従させ、変化した時だけ再生成
    const k = 1 - Math.exp(-dt * 14);
    const nl = cur.l + (this.target.l - cur.l) * k;
    const nr = cur.r + (this.target.r - cur.r) * k;
    if (Math.abs(nl - cur.l) > 1e-5 || Math.abs(nr - cur.r) > 1e-5) {
      cur.l = Math.abs(this.target.l - nl) < 1e-4 ? this.target.l : nl;
      cur.r = Math.abs(this.target.r - nr) < 1e-4 ? this.target.r : nr;
      cur.inst.update(cur.l, cur.r);
      if (!this.old) this.paintSky(cur);
    }

    let fogA = 1;
    if (this.old) {
      const e = this.time - this.transStart;
      // 1) 旧テーマの主役を縮小
      const s = 1 - smoothstep(0, SHRINK, e);
      this.old.inst.subject.scale.setScalar(Math.max(0.0001, s * s));
      // 2) 背景・環境をクロスフェード + カメラ移動
      const a = smoothstep(0, 1, (e - FADE_START) / FADE_LEN);
      // 3D の環境は重ねると半透明の地形同士が交差して見えるので、前半で旧を消し後半で新を出す
      const half = FADE_START + FADE_LEN / 2;
      const oldA = 1 - smoothstep(FADE_START, half, e);
      setFade(this.old.inst.root, oldA);
      this.old.inst.root.visible = oldA > 0.001;
      setFade(cur.inst.root, smoothstep(half, FADE_START + FADE_LEN, e));
      cur.sky.style.opacity = String(a);
      fogA = a;
      const tgt = new THREE.Vector3(...cur.def.camera.target);
      this.controls.target.lerpVectors(this.camFrom.target, tgt, a);
      this.setCamDist(this.camFrom.dist + (this.fitDistance(cur.def.camera.radius) - this.camFrom.dist) * a);
      // 3) 新テーマの主役をばねで拡大
      if (e > GROW_START) {
        this.grow.step(dt);
        cur.inst.subject.scale.setScalar(Math.max(0.0001, this.grow.x));
      }
      this.old.inst.tick(this.time, dt);
      if (e > FADE_START + FADE_LEN && e > GROW_START + 0.1 && this.grow.settled) this.finishTransition();
    }

    // フォグ
    const ce = cur.inst.env();
    if (this.old && fogA < 1) {
      const oe = this.old.inst.env();
      this.fog.color.copy(oe.fog).lerp(ce.fog, fogA);
      this.fog.density = oe.fogDensity + (ce.fogDensity - oe.fogDensity) * fogA;
    } else {
      this.fog.color.copy(ce.fog);
      this.fog.density = ce.fogDensity;
    }

    cur.inst.tick(this.time, dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
