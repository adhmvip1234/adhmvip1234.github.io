// QualityManager — presets, device probing, dynamic resolution and auto-downgrade.
export const PRESETS = {
  low: {
    label: 'LOW', pixelRatio: 0.7, shadows: false, shadowMap: 512,
    maxEnemies: 4, particleScale: 0.4, detail: 0.45, fog: true, envMap: false,
    droneLights: false, targetFps: 40
  },
  medium: {
    label: 'MEDIUM', pixelRatio: 1.0, shadows: true, shadowMap: 1024,
    maxEnemies: 7, particleScale: 0.75, detail: 0.75, fog: true, envMap: true,
    droneLights: true, targetFps: 50
  },
  high: {
    label: 'HIGH', pixelRatio: Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1.5),
    shadows: true, shadowMap: 2048, maxEnemies: 11, particleScale: 1, detail: 1, fog: true,
    envMap: true, droneLights: true, targetFps: 58
  }
};

export class QualityManager {
  constructor(settings) {
    this.settings = settings;
    this.fpsSamples = [];
    this.current = 'medium';
    this.preset = { ...PRESETS.medium };
    this.dynamicScale = 1;
    this.lastAdjust = 0;
    this.autoDowngrades = 0;
    this.measuredFps = 60;
    this.device = null;
  }

  probe(renderer) {
    const nav = (typeof navigator !== 'undefined') ? navigator : {};
    const threads = nav.hardwareConcurrency || 4;
    const mem = nav.deviceMemory || 4;
    let gpu = '';
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) gpu = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    } catch (e) {}
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '');
    const weakGpu = /Mali-4|Mali-T|Adreno [23]|PowerVR|Intel HD Graphics [23]|SwiftShader|llvmpipe/i.test(gpu);
    let score = 0;
    score += Math.min(4, threads / 2);
    score += mem >= 6 ? 3 : mem >= 4 ? 2 : 1;
    if (/RTX|Radeon RX|Apple M|Adreno 7|Adreno 6|Mali-G[7-9]|GeForce GTX 1[6-9]|GeForce RTX/i.test(gpu)) score += 3;
    if (weakGpu) score -= 3;
    if (mobile) score -= 1;
    const tier = score >= 8 ? 'high' : score >= 5 ? 'medium' : 'low';
    return { threads, mem, gpu, mobile, tier, score };
  }

  resolve(renderer) {
    const setting = this.settings.get('quality');
    let tier = setting;
    if (!setting || setting === 'auto') {
      if (!this.device) this.device = this.probe(renderer);
      tier = this.device.tier;
    }
    this.current = tier;
    this.preset = { ...(PRESETS[tier] || PRESETS.medium) };
    const shadows = this.settings.get('shadows');
    if (shadows === 'off') this.preset.shadows = false;
    else if (shadows === 'low') { this.preset.shadows = true; this.preset.shadowMap = 512; }
    else if (shadows === 'high') { this.preset.shadows = true; this.preset.shadowMap = 2048; }
    const fx = this.settings.get('effects');
    if (fx === 'low') this.preset.particleScale = Math.min(this.preset.particleScale, 0.4);
    if (fx === 'high') this.preset.particleScale = 1;
    this.dynamicScale = 1;
    return this.preset;
  }

  applyToRenderer(renderer) {
    const p = this.preset;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(Math.max(0.5, Math.min(p.pixelRatio, dpr) * this.dynamicScale));
    renderer.shadowMap.enabled = !!p.shadows;
    return p;
  }

  tick(dt, renderer, onChange) {
    if (!dt || !renderer) return;
    this.fpsSamples.push(1 / Math.max(dt, 0.0001));
    if (this.fpsSamples.length > 90) this.fpsSamples.shift();
    const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
    if (now - this.lastAdjust < 1500 || this.fpsSamples.length < 45) return;
    this.lastAdjust = now;
    const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
    this.measuredFps = Math.round(avg);
    const target = this.preset.targetFps;
    let changed = false;
    if (avg < target - 10) {
      if (this.dynamicScale > 0.62) {
        this.dynamicScale = Math.max(0.62, this.dynamicScale - 0.08);
        changed = true;
      } else if (this.settings.get('quality') === 'auto' && this.current !== 'low') {
        const order = ['high', 'medium', 'low'];
        const idx = Math.min(order.length - 1, order.indexOf(this.current) + 1);
        this.settings.set('quality', order[idx]);
        if (onChange) onChange(this.current);
        return;
      }
    } else if (avg > target + 8 && this.dynamicScale < 1) {
      this.dynamicScale = Math.min(1, this.dynamicScale + 0.05);
      changed = true;
    }
    if (changed) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(Math.max(0.5, Math.min(this.preset.pixelRatio, dpr) * this.dynamicScale));
      if (onChange) onChange(this.current);
    }
  }
}
