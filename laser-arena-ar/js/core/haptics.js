// HapticsManager — vibration patterns, honouring the settings toggle
export class HapticsManager {
  constructor(settings) {
    this.settings = settings;
    this.supported = typeof navigator !== 'undefined' && !!navigator.vibrate;
  }
  get enabled() { return this.settings.get('vibration') && this.supported; }
  _go(pattern) {
    if (!this.enabled) return false;
    try { return navigator.vibrate(pattern); } catch (e) { return false; }
  }
  fire() { return this._go(8); }
  hit() { return this._go(18); }
  damage() { return this._go([28, 40, 28]); }
  destroy() { return this._go(14); }
  explosion() { return this._go([60, 40, 90]); }
  reload() { return this._go([12, 60, 12]); }
  ui() { return this._go(6); }
}
