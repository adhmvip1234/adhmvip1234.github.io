// KHARAB — procedural audio (WebAudio, no external files)
import { settings } from './quality.js';

export class GameAudio {
  constructor(){ this.ctx = null; this.master = null; this.ready = false; }

  init(){
    if(this.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = settings.volume/100 * 0.9;
    this.master.connect(this.ctx.destination);
    // noise buffer
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i] = Math.random()*2-1;
    this.noise = buf;
    this.ready = true;
  }
  resume(){ if(this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setVolume(v){ if(this.master) this.master.gain.value = v/100 * 0.9; }

  noiseBurst({dur=0.18, freq=1200, q=0.8, gain=0.5, type='lowpass', sweep=0}){
    if(!this.ready) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const filt = this.ctx.createBiquadFilter(); filt.type = type; filt.frequency.value = freq; filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t+dur);
    if(sweep) filt.frequency.exponentialRampToValueAtTime(Math.max(120, freq*sweep), t+dur);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t); src.stop(t+dur+0.02);
  }
  tone({freq=440, dur=0.12, gain=0.25, type='sine', slide=0}){
    if(!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t+dur);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,freq*slide), t+dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t+dur+0.02);
  }
  shot(){
    this.noiseBurst({dur:0.19, freq:2600, q:0.7, gain:0.55, sweep:0.12});
    this.noiseBurst({dur:0.08, freq:900, q:1.2, gain:0.4, sweep:0.3});
    this.tone({freq:120, dur:0.16, gain:0.35, type:'triangle', slide:0.35});
  }
  enemyShot(dist=10){
    const g = Math.max(0.06, 0.4 - dist*0.012);
    this.noiseBurst({dur:0.16, freq:1500, q:0.6, gain:g, sweep:0.15});
    this.tone({freq:90, dur:0.14, gain:g*0.7, type:'triangle', slide:0.4});
  }
  reload(){
    this.tone({freq:2200, dur:0.05, gain:0.15, type:'square'});
    setTimeout(()=>this.tone({freq:1400, dur:0.06, gain:0.13, type:'square'}), 220);
    setTimeout(()=>this.tone({freq:900, dur:0.07, gain:0.16, type:'square'}), 1250);
  }
  hit(){ this.tone({freq:1700, dur:0.06, gain:0.2, type:'square', slide:0.6}); }
  kill(){ this.tone({freq:520, dur:0.12, gain:0.22, type:'triangle', slide:1.6}); }
  hurt(){ this.noiseBurst({dur:0.22, freq:420, q:0.6, gain:0.4}); this.tone({freq:70, dur:0.22, gain:0.3, type:'sine', slide:0.5}); }
  empty(){ this.tone({freq:1100, dur:0.05, gain:0.12, type:'square'}); }
  step(){ this.noiseBurst({dur:0.07, freq:520, q:0.9, gain:0.10}); }
  waveStart(){ this.tone({freq:300, dur:0.35, gain:0.25, type:'sawtooth', slide:2.2}); }
}
