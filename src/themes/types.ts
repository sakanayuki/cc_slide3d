import type * as THREE from 'three';
import type { SliderSpec } from '../ui/slider';
import type { IconName } from '../ui/icons';

export interface Environment {
  skyTop: THREE.Color;
  skyBottom: THREE.Color;
  fog: THREE.Color;
  fogDensity: number;
}

export interface ThemeInstance {
  /** テーマの全オブジェクト (背景の地面・ライト等を含む) */
  root: THREE.Group;
  /** 切替時に縮小/拡大する主役 */
  subject: THREE.Object3D;
  /** スライダー値 (0..1, 補間済み) が変わった時に呼ばれる */
  update(left: number, right: number): void;
  tick(time: number, dt: number): void;
  env(): Environment;
  dispose(): void;
}

export interface ThemeDef {
  id: string;
  name: string;
  icon: IconName;
  /** M3 カラースキームのシード色 (ARGB) */
  seed: number;
  dark: boolean;
  left: SliderSpec;
  right: SliderSpec;
  camera: { target: [number, number, number]; radius: number; maxPolar: number };
  create(): ThemeInstance;
}
