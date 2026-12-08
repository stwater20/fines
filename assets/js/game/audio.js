// Tiny synthesized sound engine (no audio files needed)
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.sirenOn = false; }

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(ctx.destination);
    // engine
    this.eng = ctx.createOscillator(); this.eng.type = 'sawtooth';
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 500;
    this.engG = ctx.createGain(); this.engG.gain.value = 0.0;
    this.eng.connect(this.engF).connect(this.engG).connect(this.master); this.eng.start();
    // siren
    this.sir = ctx.createOscillator(); this.sir.type = 'triangle';
    this.sirG = ctx.createGain(); this.sirG.gain.value = 0;
    this.sir.connect(this.sirG).connect(this.master); this.sir.start();
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.5; }

  engine(speed, throttle) {
    if (!this.ctx) return;
    if (!Number.isFinite(speed)) speed = 0;
    const t = this.ctx.currentTime;
    const gear = speed % 14 / 14;
    this.eng.frequency.setTargetAtTime(55 + gear * 60 + speed * 1.6, t, 0.08);
    this.engF.frequency.setTargetAtTime(300 + speed * 18 + (throttle ? 300 : 0), t, 0.1);
    this.engG.gain.setTargetAtTime(0.04 + (throttle ? 0.04 : 0) + Math.min(speed, 40) * 0.0012, t, 0.1);
  }

  siren(on, distance = 50) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = on ? Math.max(0.02, Math.min(0.18, 9 / Math.max(distance, 1))) : 0;
    this.sirG.gain.setTargetAtTime(vol, t, 0.2);
    if (on) this.sir.frequency.setTargetAtTime((t * 1.6) % 2 < 1 ? 960 : 720, t, 0.02);
  }

  ambulance(on, distance = 50) {
    if (!this.ctx) return;
    if (!this.amb) {
      this.amb = this.ctx.createOscillator(); this.amb.type = 'square';
      this.ambF = this.ctx.createBiquadFilter(); this.ambF.type = 'lowpass'; this.ambF.frequency.value = 1800;
      this.ambG = this.ctx.createGain(); this.ambG.gain.value = 0;
      this.amb.connect(this.ambF).connect(this.ambG).connect(this.master); this.amb.start();
    }
    const t = this.ctx.currentTime;
    this.ambG.gain.setTargetAtTime(on ? Math.max(0.015, Math.min(0.09, 7 / Math.max(distance, 1))) : 0, t, 0.2);
    if (on) this.amb.frequency.setTargetAtTime((t * 1.1) % 2 < 1 ? 650 : 900, t, 0.05);
  }

  horn() { this.blip([392, 494], 0.22, 'square', 0.07); }
  shutter() { this.blip([2400, 1800], 0.04, 'square', 0.08); }
  fanfare() { this.blip([659, 784, 1047, 1319, 1568], 0.12, 'triangle', 0.14); }

  /** 給愛麗絲 (Beethoven, public domain) — Taiwanese garbage trucks play it */
  elise(on, distance = 50) {
    if (!this.ctx) return;
    const vol = on ? Math.max(0, Math.min(0.12, 10 / Math.max(distance, 1) - 0.06)) : 0;
    this.eliseVol = vol;
    if (vol <= 0.001 || this.muted) return;
    const ctx = this.ctx;
    if (!this.eliseNext || this.eliseNext < ctx.currentTime) { this.eliseNext = ctx.currentTime + 0.05; this.eliseI = this.eliseI || 0; }
    const N = { E5: 659.25, Ds5: 622.25, B4: 493.88, D5: 587.33, C5: 523.25, A4: 440, C4: 261.63, E4: 329.63, Gs4: 415.3, A3: 220, E3: 164.81 };
    const seq = ['E5', 'Ds5', 'E5', 'Ds5', 'E5', 'B4', 'D5', 'C5', ['A4', 2], 0, 'C4', 'E4', 'A4', ['B4', 2], 0, 'E4', 'Gs4', 'B4', ['C5', 2], 0, 'E4',
      'E5', 'Ds5', 'E5', 'Ds5', 'E5', 'B4', 'D5', 'C5', ['A4', 2], 0, 'C4', 'E4', 'A4', ['B4', 2], 0, 'E4', 'C5', 'B4', ['A4', 3], 0, 0];
    const step = 0.19;
    while (this.eliseNext < ctx.currentTime + 0.4) {
      const n = seq[this.eliseI % seq.length];
      this.eliseI++;
      const [name, len] = Array.isArray(n) ? n : [n, 1];
      if (name) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = N[name];
        const t0 = this.eliseNext;
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t0 + step * len * 0.95);
        o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + step * len);
      }
      this.eliseNext += step * len;
    }
  }

  blip(freqs, dur = 0.12, type = 'square', vol = 0.12) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx; let t = ctx.currentTime;
    for (const f of freqs) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(this.master); o.start(t); o.stop(t + dur);
      t += dur * 0.8;
    }
  }
  alert() { this.blip([880, 660], 0.14, 'square', 0.08); }
  reveal(r) { this.blip(r >= 5 ? [523, 659, 784, 1047, 1319] : r >= 4 ? [523, 659, 784, 988] : [523, 659, 784], 0.16, 'triangle', 0.16); }
  tick() { this.blip([1200], 0.05, 'square', 0.05); }
  crash() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, n = ctx.sampleRate * 0.3, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = 0.3;
    s.buffer = b; s.connect(g).connect(this.master); s.start();
  }
}
