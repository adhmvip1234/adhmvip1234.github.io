// AudioManager — every sound is synthesised with the Web Audio API (no external files, no licences).
export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.ready = false;
    this.engines = new Map();
    this.musicTimer = null;
    this.musicStep = 0;
    this.noise = null;
  }

  async init() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.ratio.value = 4;
    this.sfx = this.ctx.createGain();
    this.music = this.ctx.createGain();
    this.sfx.connect(this.master);
    this.music.connect(this.master);
    this.master.connect(this.comp);
    this.comp.connect(this.ctx.destination);
    this.noise = this._makeNoise(1.2);
    this.applyVolumes();
    this.ready = true;
    return this.ctx;
  }

  _makeNoise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const v = this.settings.get('volume');
    const m = this.settings.get('music');
    this.master.gain.value = Math.max(0, Math.min(1, v));
    this.music.gain.value = Math.max(0, Math.min(1, m)) * 0.6;
    this.sfx.gain.value = 1;
  }

  resume() {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _now() { return this.ctx.currentTime; }

  _noiseSource() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    return src;
  }

  play(name, opts) {
    if (!this.ready || !this.ctx) return;
    opts = opts || {};
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const t = this._now();
    const out = this.sfx;
    switch (name) {
      case 'laser': {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const f = this.ctx.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(opts.pitch || 1400, t);
        o.frequency.exponentialRampToValueAtTime(opts.pitch2 || 190, t + 0.11);
        f.type = 'bandpass'; f.frequency.value = 1600; f.Q.value = 2.5;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(f); f.connect(g); g.connect(out);
        o.start(t); o.stop(t + 0.18);
        const n = this._noiseSource();
        const ng = this.ctx.createGain();
        const nf = this.ctx.createBiquadFilter();
        nf.type = 'highpass'; nf.frequency.value = 2400;
        ng.gain.setValueAtTime(0.09, t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        n.connect(nf); nf.connect(ng); ng.connect(out);
        n.start(t); n.stop(t + 0.1);
        break;
      }
      case 'hit': {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(980, t);
        o.frequency.exponentialRampToValueAtTime(420, t + 0.07);
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1);
        break;
      }
      case 'kill': {
        [660, 440, 300].forEach((fq, i) => {
          const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
          o.type = 'square';
          o.frequency.value = fq;
          g.gain.setValueAtTime(0.0001, t + i * 0.05);
          g.gain.exponentialRampToValueAtTime(0.11, t + i * 0.05 + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.05 + 0.14);
          o.connect(g); g.connect(out); o.start(t + i * 0.05); o.stop(t + i * 0.05 + 0.16);
        });
        break;
      }
      case 'explosion': {
        const n = this._noiseSource();
        const f = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(2200, t);
        f.frequency.exponentialRampToValueAtTime(140, t + 0.55);
        g.gain.setValueAtTime(0.5, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        n.connect(f); f.connect(g); g.connect(out);
        n.start(t); n.stop(t + 0.72);
        const sub = this.ctx.createOscillator(); const sg = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(110, t);
        sub.frequency.exponentialRampToValueAtTime(38, t + 0.5);
        sg.gain.setValueAtTime(0.35, t);
        sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        sub.connect(sg); sg.connect(out); sub.start(t); sub.stop(t + 0.62);
        break;
      }
      case 'reload': {
        [0, 0.16, 0.34].forEach((d, i) => {
          const n = this._noiseSource();
          const f = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          f.type = 'bandpass'; f.frequency.value = 1400 + i * 500; f.Q.value = 3;
          g.gain.setValueAtTime(0.14, t + d);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.06);
          n.connect(f); f.connect(g); g.connect(out);
          n.start(t + d); n.stop(t + d + 0.08);
        });
        const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(240, t + 0.05);
        o.frequency.linearRampToValueAtTime(520, t + 0.3);
        g.gain.setValueAtTime(0.05, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
        o.connect(g); g.connect(out); o.start(t + 0.05); o.stop(t + 0.34);
        break;
      }
      case 'wave': {
        [392, 523, 659].forEach((fq, i) => {
          const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
          o.type = 'sawtooth'; o.frequency.value = fq;
          g.gain.setValueAtTime(0.0001, t + i * 0.08);
          g.gain.exponentialRampToValueAtTime(0.09, t + i * 0.08 + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 0.7);
          const f2 = this.ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 2600;
          o.connect(f2); f2.connect(g); g.connect(out);
          o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.75);
        });
        break;
      }
      case 'gameover': {
        [440, 349, 262].forEach((fq, i) => {
          const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
          o.type = 'triangle'; o.frequency.value = fq;
          g.gain.setValueAtTime(0.0001, t + i * 0.2);
          g.gain.exponentialRampToValueAtTime(0.14, t + i * 0.2 + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.2 + 0.9);
          o.connect(g); g.connect(out); o.start(t + i * 0.2); o.stop(t + i * 0.2 + 0.95);
        });
        break;
      }
      case 'ui': {
        const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
        o.type = 'sine'; o.frequency.value = 880;
        g.gain.setValueAtTime(0.06, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.07);
        break;
      }
      case 'deny': {
        const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
        o.type = 'square'; o.frequency.value = 160;
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.17);
        break;
      }
      case 'pickup': {
        [660, 990].forEach((fq, i) => {
          const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
          o.type = 'sine'; o.frequency.value = fq;
          g.gain.setValueAtTime(0.0001, t + i * 0.07);
          g.gain.exponentialRampToValueAtTime(0.1, t + i * 0.07 + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.2);
          o.connect(g); g.connect(out); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.22);
        });
        break;
      }
      default: break;
    }
  }

  addEngine(id, pos) {
    if (!this.ready || this.engines.has(id)) return;
    if (this.engines.size >= 10) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filt = ctx.createBiquadFilter();
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.6;
    panner.maxDistance = 45;
    panner.rolloffFactor = 1.4;
    osc.type = 'sawtooth';
    osc.frequency.value = 92 + Math.random() * 26;
    osc2.type = 'square';
    osc2.frequency.value = osc.frequency.value * 2.02;
    filt.type = 'lowpass';
    filt.frequency.value = 900;
    filt.Q.value = 1.2;
    gain.gain.value = 0.0001;
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    osc.connect(filt); osc2.connect(g2); g2.connect(filt);
    filt.connect(gain); gain.connect(panner); panner.connect(this.sfx);
    osc.start(); osc2.start();
    gain.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 0.5);
    this._setPanner(panner, pos);
    this.engines.set(id, { osc, osc2, gain, panner, filt });
  }

  _setPanner(panner, pos) {
    if (!pos) return;
    if (panner.positionX) {
      panner.positionX.value = pos.x; panner.positionY.value = pos.y; panner.positionZ.value = pos.z;
    } else if (panner.setPosition) {
      panner.setPosition(pos.x, pos.y, pos.z);
    }
  }

  updateEngine(id, pos, alive) {
    const e = this.engines.get(id);
    if (!e) return;
    this._setPanner(e.panner, pos);
    const target = alive === false ? 0.0001 : 0.085;
    e.gain.gain.value += (target - e.gain.gain.value) * 0.2;
    if (pos) e.filt.frequency.value = 700 + Math.min(1400, Math.max(0, pos.y) * 120);
  }

  removeEngine(id) {
    const e = this.engines.get(id);
    if (!e) return;
    try {
      e.gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.25);
      setTimeout(() => { try { e.osc.stop(); e.osc2.stop(); } catch (err) {} }, 300);
    } catch (err) {}
    this.engines.delete(id);
  }

  startMusic() {
    if (!this.ready || this.musicTimer) return;
    const pattern = [0, 3, 7, 10, 7, 3, 12, 7];
    const root = 55;
    this.musicTimer = setInterval(() => {
      if (!this.ready || this.ctx.state !== 'running') return;
      const step = this.musicStep++ % pattern.length;
      const semi = pattern[step];
      const freq = root * Math.pow(2, semi / 12) * 2;
      const t = this._now();
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      const f = this.ctx.createBiquadFilter();
      o.type = step % 4 === 0 ? 'triangle' : 'sine';
      o.frequency.value = freq;
      f.type = 'lowpass'; f.frequency.value = 1200;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(f); f.connect(g); g.connect(this.music);
      o.start(t); o.stop(t + 0.45);
      if (step % 4 === 0) {
        const b = this.ctx.createOscillator(); const bg = this.ctx.createGain();
        b.type = 'sine'; b.frequency.value = 55;
        bg.gain.setValueAtTime(0.0001, t);
        bg.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        b.connect(bg); bg.connect(this.music); b.start(t); b.stop(t + 0.62);
      }
    }, 260);
  }

  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  }

  setListener(camera, THREE) {
    if (!this.ctx || !camera) return;
    const l = this.ctx.listener;
    const p = camera.position;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    if (l.positionX) {
      l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
      l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else if (l.setPosition) {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0);
    }
  }
}
