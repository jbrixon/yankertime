export const SLOW_SECOND = 1900;

// The clock port returns real milliseconds; the browser supplies performance.now.
export class SlowClock {
  constructor({ now, duration = null, rate = 1000 / SLOW_SECOND }) {
    this.now = now;
    this.duration = duration;
    this.rate = rate;
    this.elapsed = 0;
    this.startedAt = null;
  }
  get running() { return this.startedAt !== null; }
  get elapsedMs() { return this.elapsed + (this.running ? this.now() - this.startedAt : 0); }
  get value() {
    const seconds = this.elapsedMs * this.rate / 1000;
    return this.duration === null ? seconds : Math.max(0, this.duration - seconds);
  }
  get complete() { return this.duration !== null && this.value <= 0; }
  start() { if (!this.running && !this.complete) this.startedAt = this.now(); }
  pause() {
    this.elapsed = this.elapsedMs;
    this.startedAt = null;
  }
  reset(duration = this.duration) {
    this.elapsed = 0;
    this.startedAt = null;
    this.duration = duration;
  }
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
}
