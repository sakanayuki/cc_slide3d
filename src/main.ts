import './style.css';
import { Stage } from './stage';
import { VerticalSlider } from './ui/slider';
import { applyScheme } from './ui/color';
import { installMotionTokens } from './ui/motion';
import { icons } from './ui/icons';
import { shellTheme } from './themes/shell';
import { treeTheme } from './themes/tree';
import { jellyfishTheme } from './themes/jellyfish';
import { planetTheme } from './themes/planet';
import type { ThemeDef } from './themes/types';

const THEMES: ThemeDef[] = [shellTheme, treeTheme, jellyfishTheme, planetTheme];

// --- ピンチ/ダブルタップズームの封印 (touch-action: none に加えて iOS 対策) ---
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length > 1) e.preventDefault();
  },
  { passive: false },
);
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());

installMotionTokens();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = new Stage($('stage'), $('gl'), $('sky-a'), $('sky-b'));
const left = new VerticalSlider($('slot-left'), 'left');
const right = new VerticalSlider($('slot-right'), 'right');
left.onInput = (v) => (stage.target.l = v);
right.onInput = (v) => (stage.target.r = v);

const fab = $<HTMLButtonElement>('fab');
const fabIcon = $('fab-icon');
const dots = $('dots');
dots.innerHTML = THEMES.map(() => '<span></span>').join('');

let index = 0;
let spin = 0;

function applyTheme(i: number, first = false) {
  const def = THEMES[i];
  applyScheme(def.seed, def.dark);
  left.setSpec(def.left);
  right.setSpec(def.right);
  if (first) {
    left.value = right.value = 0.5;
    left.setSpec(def.left);
    right.setSpec(def.right);
  } else {
    left.animateTo(0.5);
    right.animateTo(0.5);
  }
  fabIcon.innerHTML = icons[def.icon];
  fab.setAttribute('aria-label', `テーマを切り替え (現在: ${def.name})`);
  [...dots.children].forEach((d, k) => d.classList.toggle('is-active', k === i));
  stage.show(def);
}

// 押下中は角丸→円へモーフィング (M3 Expressive の shape morph)
fab.addEventListener('pointerdown', () => fab.classList.add('is-pressed'));
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) {
  fab.addEventListener(ev, () => fab.classList.remove('is-pressed'));
}
fab.addEventListener('click', () => {
  index = (index + 1) % THEMES.length;
  spin += 180;
  fabIcon.style.rotate = `${spin}deg`;
  navigator.vibrate?.(15);
  applyTheme(index);
});

applyTheme(0, true);

let last = performance.now();
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  stage.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
