import type { Preferences } from '../save';

const tiers = ['low', 'medium', 'high'];
type Quality = Preferences['quality'];

export class Detail {
  level: number;
  fit = 1;
  private mode: Quality = 'auto';
  private sample: number[] = [];
  private elapsed = 0;
  private stable = 0;
  private wait = 5;
  private probing = 0;

  constructor(private touch: boolean) {
    this.level = this.ceiling;
  }
  private get ceiling() {
    return this.touch ? 1 : 2;
  }
  select(value: Quality) {
    if (this.mode === value) return;
    this.mode = value;
    this.level = value === 'auto' ? this.ceiling : tiers.indexOf(value);
    this.fit = 1;
    this.wait = 5;
    this.probing = 0;
    this.restart();
  }
  size(w: number, h: number, dpr: number) {
    const cap = (this.touch ? [0.53, 0.884, 1.52] : [0.929, 1.68, 2.97])[this.level] * 1e6;
    const scale = Math.min(dpr || 1, Math.sqrt(cap / (w * h)), this.touch ? 1.72 : 1.67) * this.fit;
    return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
  }
  restart() {
    this.elapsed = 0;
    this.sample.length = 0;
    this.stable = 0;
  }
  // Drop detail after sustained misses. Promote only after several healthy
  // windows. A failed promotion doubles the time before the next attempt.
  observe(dt: number) {
    if (this.mode !== 'auto' || dt <= 0 || dt > 0.12) return false;
    this.elapsed += dt;
    this.sample.push(dt);
    if (this.elapsed < 2.2 || this.sample.length < 35) return false;
    this.sample.sort((a, b) => a - b);
    const p80 = this.sample[Math.floor(this.sample.length * 0.8)];
    const p95 = this.sample[Math.floor(this.sample.length * 0.95)];
    this.sample.length = 0;
    this.elapsed = 0;
    const budget = this.touch ? 1 / 30 : 1 / 60;
    if (p80 > 1.25 * budget) {
      this.stable = 0;
      if (this.probing) this.wait = Math.min(24, 2 * this.wait);
      this.probing = 0;
      if (this.level > 0) {
        // Preserve the light and depth passes on a marginal mobile GPU
        // before falling back to direct rendering.
        if (this.level === 1 && this.fit === 1 && p80 < 1.8 * budget) this.fit = 0.836;
        else {
          this.level--;
          this.fit = 1;
        }
      } else {
        if (this.fit <= 0.711) return false;
        this.fit = Math.max(0.711, this.fit - 0.117);
      }
      return true;
    }
    if (this.probing && --this.probing === 0) this.wait = 5;
    this.stable = p95 < 0.0187 ? this.stable + 1 : 0;
    if (this.stable < this.wait || (this.level === this.ceiling && this.fit === 1)) return false;
    this.stable = 0;
    if (this.fit < 1) this.fit = Math.min(1, this.fit + 0.166);
    else this.level++;
    this.probing = 2;
    return true;
  }
}
