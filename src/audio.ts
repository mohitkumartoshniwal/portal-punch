import { tune } from './game/rules.ts';
const tones = {
  charge: [300, 550, 0.13],
  launch: [540, 220, 0.17],
  strike: [610, 1170, 0.105],
  danger: [172, 76, 0.34],
  tap: [410, 780, 0.16],
  count: [470, 470, 0.12],
  end: [240, 56, 0.54],
  ui: [680, 900, 0.1],
  miss: [185, 130, 0.1],
};
export class AudioCues {
  ctx?: AudioContext;
  unlock() {
    try {
      this.ctx ??= new AudioContext();
      void this.ctx.resume().catch(() => {});
    } catch {
      /* Sound is optional. */
    }
  }
  play(id: keyof typeof tones, x = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const [from, to, d] = tones[id],
      now = ctx.currentTime,
      o = ctx.createOscillator(),
      g = ctx.createGain(),
      pan = ctx.createStereoPanner();
    pan.pan.value = Math.min(1, Math.max(-1, x * 0.45));
    o.type = id === 'danger' || id === 'end' ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(from, now);
    o.frequency.exponentialRampToValueAtTime(to, now + d);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(tune.volume, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d);
    o.connect(g).connect(pan).connect(ctx.destination);
    o.start(now);
    o.stop(now + d);
  }
}
