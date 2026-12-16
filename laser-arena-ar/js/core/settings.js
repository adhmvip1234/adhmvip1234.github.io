// SettingsManager — persisted player preferences
const KEY = 'laserarena.settings.v1';

export const DEFAULT_SETTINGS = {
  quality: 'auto',        // auto | low | medium | high
  sensitivity: 1.0,       // 0.3 - 2.5
  volume: 0.8,            // master
  music: 0.35,
  vibration: true,
  shadows: 'auto',        // auto | off | low | high
  effects: 'auto',        // auto | low | high
  lang: 'ar',
  invertY: false,
  arGrid: true,           // show detected surface markers in AR
  arDepth: true,          // use depth sensing when available
  showFps: false
};

export class SettingsManager {
  constructor() {
    this.data = { ...DEFAULT_SETTINGS };
    this._listeners = new Set();
    this.load();
  }
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) Object.assign(this.data, JSON.parse(raw));
    } catch (e) { /* corrupted storage: fall back to defaults */ }
    return this.data;
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {}
  }
  get(k) { return this.data[k]; }
  set(k, v) {
    this.data[k] = v;
    this.save();
    this._listeners.forEach((fn) => fn(k, v, this.data));
    return v;
  }
  toggle(k) { return this.set(k, !this.data[k]); }
  onChange(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  reset() {
    this.data = { ...DEFAULT_SETTINGS };
    this.save();
    this._listeners.forEach((fn) => fn('*', null, this.data));
  }
}
