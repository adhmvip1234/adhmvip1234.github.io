// KHARAB — quality tiers + persisted settings
export const TIERS = {
  low:    { key:'low',    pixel:0.62, shadows:false, shadowSize:0,   aniso:1, fogMul:1.25, lights:1, particles:0.35, env:0.45, msaa:0, far:95  },
  medium: { key:'medium', pixel:0.80, shadows:false, shadowSize:0,   aniso:2, fogMul:1.10, lights:2, particles:0.65, env:0.65, msaa:0, far:110 },
  high:   { key:'high',   pixel:1.00, shadows:true,  shadowSize:1024,aniso:4, fogMul:1.00, lights:3, particles:1.00, env:0.85, msaa:1, far:130 },
  ultra:  { key:'ultra',  pixel:1.35, shadows:true,  shadowSize:2048,aniso:8, fogMul:0.90, lights:4, particles:1.35, env:1.00, msaa:1, far:160 }
};

const DEFAULTS = {
  quality: 'high',
  auto: true,
  fov: 82,
  sens: 100,
  battery: false,
  reduceMotion: true,
  weather: 'storm',
  volume: 80,
  name: 'ADHM'
};

function load(){
  try{
    const raw = localStorage.getItem('kharab.settings');
    if(raw) return Object.assign({}, DEFAULTS, JSON.parse(raw));
  }catch(e){}
  return Object.assign({}, DEFAULTS);
}

export const settings = load();
export function saveSettings(){
  try{ localStorage.setItem('kharab.settings', JSON.stringify(settings)); }catch(e){}
}
export function tier(){ return TIERS[settings.quality] || TIERS.high; }

// --- auto quality: measure fps for a few seconds and pick a tier ---
export class AutoQuality {
  constructor(){ this.frames = 0; this.time = 0; this.done = false; this.warmup = 2.5; }
  reset(){ this.frames = 0; this.time = 0; this.done = false; }
  sample(dt){
    if(!settings.auto || this.done) return null;
    this.time += dt;
    if(this.time < this.warmup) return null;
    this.frames++;
    if(this.time > this.warmup + 2.5){
      this.done = true;
      const fps = this.frames / (this.time - this.warmup);
      let pick;
      if(fps < 24) pick = 'low';
      else if(fps < 40) pick = 'medium';
      else if(fps < 58) pick = 'high';
      else pick = 'ultra';
      return { fps: Math.round(fps), pick };
    }
    return null;
  }
}
