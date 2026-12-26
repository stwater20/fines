// 機車的雙缸排氣、進氣、風切與路過車聲。第一次開啟音效才建立音訊圖。
const unit = x => Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0;
const UP = [42, 68, 96, 124, 151], RATIO = [213, 133, 95, 74, 62, 54];

// The same gearbox drives the tachometer and sound. Downshift later to avoid
// repeatedly changing gears when coasting near a shift point.
export function powertrain(kmh, throttle, previousGear = 1) {
  const speed = Number.isFinite(kmh) ? Math.abs(kmh) : 0;
  let gear = Number.isInteger(previousGear) && previousGear >= 1 && previousGear <= 6 ? previousGear : 1;
  while (gear < 6 && speed >= UP[gear - 1]) gear++;
  while (gear > 1 && speed < UP[gear - 2] - 9) gear--;
  const rpm = Math.min(10000, Math.max(1350 + unit(throttle) * 2200, speed * RATIO[gear - 1]));
  return { gear, rpm: Math.round(rpm) };
}

// A 270° crank fires twice, unevenly spaced, over two revolutions.
// Sum two exhaust pulses in the frequency domain so the oscillator stays band-limited.
function twin(ctx) {
  const re = new Float32Array(65), im = new Float32Array(65);
  for (let k = 1; k < re.length; k++) {
    const a = 2 * Math.PI * k * 270 / 720;
    const strength = Math.pow(k, -.64);
    re[k] = strength * (1 + .92 * Math.cos(a));
    im[k] = strength * .92 * Math.sin(a);
  }
  const motor = ctx.createOscillator();
  motor.setPeriodicWave(ctx.createPeriodicWave(re, im));
  motor.frequency.value = 1350 / 120;
  return motor;
}

export class RideSound {
  constructor() {
    this.enabled = this.paused = false;
    this.last = new Map();
    this.near = this.shift = this.gear = 0;
  }

  enable(on) {
    this.enabled = !!on;
    if (on && !this.ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      try {
        this.ctx = new Audio();
        this.build();
      } catch {
        this.ctx?.close?.()?.catch(() => {});
        this.ctx = null;
        return;
      }
    }
    this.sync();
  }

  pause(paused) {
    this.paused = !!paused;
    this.sync();
  }

  sync() {
    const ctx = this.ctx;
    if (!ctx) return;
    clearTimeout(this.timer);
    const active = this.enabled && !this.paused;
    this.output.gain.setTargetAtTime(active ? .34 : 0, ctx.currentTime, .012);
    if (active) ctx.resume?.()?.catch(() => {});
    else this.timer = setTimeout(() => ctx.suspend?.()?.catch(() => {}), 100);
  }

  build() {
    const ctx = this.ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -15;
    limiter.ratio.value = 8;
    limiter.attack.value = .003;
    this.output = ctx.createGain();
    this.output.gain.value = 0;
    this.output.connect(limiter).connect(ctx.destination);

    const buffer = this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const air = ctx.createBufferSource();
    air.buffer = buffer;
    air.loop = true;
    const channel = (source, type, q, destination = this.output) => {
      const filter = ctx.createBiquadFilter(), level = ctx.createGain();
      filter.type = type;
      filter.Q.value = q;
      level.gain.value = 0;
      source.connect(filter).connect(level).connect(destination);
      return (hz, volume, lag) => {
        filter.frequency.setTargetAtTime(hz, ctx.currentTime, lag);
        level.gain.setTargetAtTime(volume, ctx.currentTime, lag);
      };
    };
    this.motor = twin(ctx);
    this.exhaust = channel(this.motor, 'lowpass', 0);
    this.intake = channel(air, 'bandpass', 2);
    this.wind = channel(air, 'lowpass', -4);
    this.tyres = channel(air, 'bandpass', 1.7);
    this.panner = ctx.createStereoPanner?.();
    this.panner?.connect(this.output);
    this.traffic = channel(air, 'bandpass', .75, this.panner);
    this.motor.start();
    air.start();
  }

  update(state, dt) {
    if (!this.ctx || !this.enabled || this.paused) return;
    const kmh = Number.isFinite(state.kmh) ? Math.abs(state.kmh) : 0;
    const v = unit(kmh / 176), throttle = unit(state.throttle), brake = unit(state.brake);
    const near = unit(state.near), seconds = Math.max(.001, Math.min(.2, dt || .016));
    const { gear, rpm } = Number.isFinite(state.rpm) && state.gear ? state : powertrain(kmh, throttle, this.gear);
    if (this.gear && gear !== this.gear) this.shift = .12;
    this.gear = gear;
    this.shift = Math.max(0, this.shift - seconds);
    const load = throttle * (1 - this.shift / .12);
    const rev = unit(rpm / 10000);
    const flutter = (Math.random() - .5) * (1 - rev) * .04;
    this.motor.frequency.setTargetAtTime(rev * 10000 * (1 + flutter) / 120, this.ctx.currentTime, .065);
    this.exhaust(270 + rev * 980 + load * 630, .18 + .09 * rev + .21 * load, .04);
    this.intake(440 + 1600 * rev, .15 * load * rev, .06);
    this.wind(180 + v * 1630, .17 * v, .2);
    this.tyres(800 + 1350 * v, .13 * brake * unit(kmh / 20), .045);
    // A passing car sounds brighter as it approaches, then drops in pitch.
    const approach = Math.tanh((near - this.near) / seconds);
    this.near = near;
    if (near && this.panner && state.cars) {
      let side = 0, distance = 16;
      for (const car of state.cars) {
        const gap = Math.abs(car.s - state.s);
        if (gap < distance) {
          distance = gap;
          side = Math.sign(car.x - state.x);
        }
      }
      this.panner.pan.setTargetAtTime(side * near * .8, this.ctx.currentTime, .08);
    }
    this.traffic(410 + 330 * near + 215 * approach, near * (.08 + .21 * v), .09);
  }

  cue(name) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || this.paused) return;
    const now = ctx.currentTime;
    if (now < (this.last.get(name) || 0)) return;
    this.last.set(name, now + (name === 'speed' ? 1 : .16));
    const pulse = (hz, end, duration, volume, delay = 0, noise = false) => {
      const t = now + delay, env = ctx.createGain();
      const src = noise ? ctx.createBufferSource() : ctx.createOscillator();
      let tone = src;
      if (noise) {
        src.buffer = this.noise;
        tone = ctx.createBiquadFilter();
        src.connect(tone);
      }
      tone.frequency.setValueAtTime(hz, t);
      tone.frequency.exponentialRampToValueAtTime(end, t + duration);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(volume, t + .004);
      env.gain.exponentialRampToValueAtTime(.0001, t + duration);
      tone.connect(env).connect(this.output);
      src.start(t);
      src.stop(t + duration);
    };
    switch (name) {
      case 'hit':
        pulse(155, 39, .31, .39);
        pulse(4100, 180, .4, .48, 0, true);
        break;
      case 'signal': pulse(2400, 680, .055, .28, 0, true); break;
      case 'speed':
        pulse(830, 820, .14, .15);
        pulse(830, 820, .14, .15, .16);
        break;
      case 'gate': pulse(1260, 1240, .27, .18); break;
      case 'finish':
        pulse(960, 960, .84, .2);
        pulse(1925, 1925, .47, .08);
        break;
    }
  }
}
