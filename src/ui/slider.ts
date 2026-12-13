import { icons, type IconName } from './icons';

export interface SliderSpec {
  label: string;
  icon: IconName;
  format: (v: number) => string;
}

const HANDLE_TH = 4;
const GAP = 6;

/**
 * M3 Expressive の縦スライダー。
 * pointerId ごとにキャプチャするので、左右のスライダーを同時に操作できる。
 */
export class VerticalSlider {
  readonly el: HTMLDivElement;
  readonly labelEl: HTMLDivElement;
  private active: HTMLDivElement;
  private inactive: HTMLDivElement;
  private handle: HTMLDivElement;
  private iconEl: HTMLDivElement;
  private bubble: HTMLDivElement;
  private pointerId: number | null = null;
  private spec!: SliderSpec;
  private height = 0;
  value = 0.5;
  onInput: (v: number) => void = () => {};

  constructor(host: HTMLElement, side: 'left' | 'right') {
    this.el = document.createElement('div');
    this.el.className = `slider slider--${side}`;
    this.el.tabIndex = 0;
    this.el.setAttribute('role', 'slider');
    this.el.setAttribute('aria-orientation', 'vertical');
    this.el.setAttribute('aria-valuemin', '0');
    this.el.setAttribute('aria-valuemax', '100');
    this.el.innerHTML = `
      <div class="slider__track slider__inactive"></div>
      <div class="slider__stop"></div>
      <div class="slider__track slider__active"></div>
      <div class="slider__icon"></div>
      <div class="slider__handle"></div>
      <div class="slider__bubble"></div>`;
    this.inactive = this.el.querySelector('.slider__inactive')!;
    this.active = this.el.querySelector('.slider__active')!;
    this.handle = this.el.querySelector('.slider__handle')!;
    this.iconEl = this.el.querySelector('.slider__icon')!;
    this.bubble = this.el.querySelector('.slider__bubble')!;
    this.labelEl = document.createElement('div');
    this.labelEl.className = 'slider-label';
    host.append(this.el, this.labelEl);

    this.el.addEventListener('pointerdown', this.onDown);
    this.el.addEventListener('pointermove', this.onMove);
    this.el.addEventListener('pointerup', this.onUp);
    this.el.addEventListener('pointercancel', this.onUp);
    this.el.addEventListener('lostpointercapture', this.onUp);
    this.el.addEventListener('keydown', this.onKey);

    new ResizeObserver(() => {
      this.height = this.el.clientHeight;
      this.render();
    }).observe(this.el);
  }

  setSpec(spec: SliderSpec) {
    this.spec = spec;
    this.iconEl.innerHTML = icons[spec.icon];
    this.labelEl.textContent = spec.label;
    this.el.setAttribute('aria-label', spec.label);
    this.render();
  }

  /** スプリングで指定値へ戻す (テーマ切替時のリセット) */
  animateTo(v: number) {
    this.el.classList.add('is-animating');
    this.set(v, false);
    window.setTimeout(() => this.el.classList.remove('is-animating'), 600);
  }

  private set(v: number, emit = true) {
    const nv = Math.min(1, Math.max(0, v));
    const hitEdge = (nv === 0 || nv === 1) && nv !== this.value;
    this.value = nv;
    if (hitEdge && emit) navigator.vibrate?.(8);
    this.render();
    if (emit) this.onInput(nv);
  }

  private valueFromY(clientY: number) {
    const r = this.el.getBoundingClientRect();
    const usable = r.height - HANDLE_TH;
    return 1 - (clientY - r.top - HANDLE_TH / 2) / usable;
  }

  private onDown = (e: PointerEvent) => {
    if (this.pointerId !== null) return;
    this.pointerId = e.pointerId;
    this.el.setPointerCapture(e.pointerId);
    this.el.classList.add('is-dragging');
    this.el.classList.remove('is-animating');
    this.set(this.valueFromY(e.clientY));
    e.preventDefault();
  };
  private onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.pointerId) return;
    this.set(this.valueFromY(e.clientY));
  };
  private onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.el.classList.remove('is-dragging');
  };
  private onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') this.set(this.value + step);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') this.set(this.value - step);
    else return;
    e.preventDefault();
  };

  private render() {
    const h = this.height;
    if (!h || !this.spec) return;
    // ハンドル中心の位置 (下端からの距離)
    const center = HANDLE_TH / 2 + this.value * (h - HANDLE_TH);
    const activeH = Math.max(0, center - HANDLE_TH / 2 - GAP);
    const inactiveH = Math.max(0, h - center - HANDLE_TH / 2 - GAP);
    this.active.style.height = `${activeH}px`;
    this.inactive.style.height = `${inactiveH}px`;
    this.handle.style.bottom = `${center - HANDLE_TH / 2}px`;
    this.bubble.style.transform = `translateY(${h - center - 22}px)`;
    this.bubble.textContent = this.spec.format(this.value);
    // アイコンはアクティブトラック内に収まるときだけ onPrimary 色
    this.iconEl.classList.toggle('on-inactive', activeH < 14 + 24 + 8);
    this.el.setAttribute('aria-valuenow', String(Math.round(this.value * 100)));
    this.el.setAttribute('aria-valuetext', this.spec.format(this.value));
  }
}
