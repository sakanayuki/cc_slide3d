// M3 Expressive のスプリング (damping ratio / stiffness) から CSS linear() イージングを生成する

interface SpringToken { damping: number; stiffness: number }

/** 減衰ばね (質量1) を 0→1 にシミュレートし、サンプル列と所要時間を返す */
function simulate({ damping, stiffness }: SpringToken) {
  const c = 2 * damping * Math.sqrt(stiffness);
  let x = 0;
  let v = 0;
  const dt = 1 / 240;
  const samples: number[] = [0];
  let t = 0;
  let settled = 0;
  while (t < 3) {
    const a = -stiffness * (x - 1) - c * v;
    v += a * dt;
    x += v * dt;
    t += dt;
    samples.push(x);
    if (Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01) {
      if (++settled > 12) break;
    } else settled = 0;
  }
  return { samples, duration: t };
}

function toLinear(token: SpringToken) {
  const { samples, duration } = simulate(token);
  const n = 48;
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const idx = Math.round((i / n) * (samples.length - 1));
    pts.push(i === n ? '1' : samples[idx].toFixed(4));
  }
  return { easing: `linear(${pts.join(', ')})`, ms: Math.round(duration * 1000) };
}

// Expressive モーションスキームのトークン
const TOKENS: Record<string, SpringToken> = {
  'fast-spatial': { damping: 0.6, stiffness: 800 },
  'default-spatial': { damping: 0.8, stiffness: 380 },
  'default-effects': { damping: 1, stiffness: 1600 },
};

export function installMotionTokens() {
  if (!CSS.supports('transition-timing-function', 'linear(0, 1)')) return;
  const root = document.documentElement.style;
  for (const [name, token] of Object.entries(TOKENS)) {
    const { easing, ms } = toLinear(token);
    root.setProperty(`--md-spring-${name}`, easing);
    root.setProperty(`--md-spring-${name}-dur`, `${ms}ms`);
  }
}

/** JS 側(3D)で使うばね */
export class Spring {
  x: number;
  v = 0;
  target: number;
  constructor(public stiffness: number, public damping: number, x = 0) {
    this.x = x;
    this.target = x;
  }
  step(dt: number) {
    const c = 2 * this.damping * Math.sqrt(this.stiffness);
    // 安定のため細かく刻む
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = -this.stiffness * (this.x - this.target) - c * this.v;
      this.v += a * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  get settled() {
    return Math.abs(this.x - this.target) < 0.001 && Math.abs(this.v) < 0.01;
  }
}
