// DepthManager — uses WebXR Depth Sensing when the device and browser provide it, to add
// real obstacle points the drones must avoid, and to report the accuracy level to the player.
import * as THREE from '../vendor/three.module.js?b=20261216062755';

export class DepthManager {
  constructor(session, renderer) {
    this.session = session;
    this.renderer = renderer;
    this.binding = null;
    this.available = false;
    this.usage = null;
    this.format = null;
    this.points = [];
    this.lastSample = 0;
    this._v = new THREE.Vector3();
    this._invProj = new THREE.Matrix4();
    this._view = new THREE.Matrix4();
  }

  async init() {
    if (!this.session) return false;
    try {
      const enabled = this.session.enabledFeatures || [];
      if (!enabled.includes('depth-sensing')) return false;
      const XRWebGLBinding = window.XRWebGLBinding;
      if (!XRWebGLBinding) return false;
      this.binding = new XRWebGLBinding(this.session, this.renderer.getContext());
      this.available = true;
      return true;
    } catch (e) {
      this.available = false;
      return false;
    }
  }

  // Samples the depth buffer on a coarse grid and returns world-space obstacle points.
  sample(frame, referenceSpace) {
    if (!this.available || !this.binding) return [];
    const now = performance.now();
    if (now - this.lastSample < 500) return this.points;
    this.lastSample = now;
    const pose = frame.getViewerPose(referenceSpace);
    if (!pose || !pose.views.length) return this.points;
    const view = pose.views[0];
    let info = null;
    try {
      info = this.binding.getDepthInformation(view);
    } catch (e) {
      return this.points;
    }
    if (!info || !info.width || !info.height) return this.points;
    this.usage = info.usage || 'unknown';
    this.format = info.format || 'unknown';
    const out = [];
    const stepX = Math.max(8, Math.floor(info.width / 10));
    const stepY = Math.max(8, Math.floor(info.height / 8));
    this._invProj.copy(view.projectionMatrix).invert();
    this._view.fromArray(view.transform.matrix);
    for (let y = stepY; y < info.height; y += stepY) {
      for (let x = stepX; x < info.width; x += stepX) {
        let d = null;
        try {
          const raw = info.getDepthInMeters(x, y);
          d = Array.isArray(raw) ? raw[0] : raw;
        } catch (e) { continue; }
        if (!d || d <= 0.2 || d > 6) continue;
        const ndcX = (x / info.width) * 2 - 1;
        const ndcY = -((y / info.height) * 2 - 1);
        this._v.set(ndcX, ndcY, d * 2 - 1).applyMatrix4(this._invProj);
        if (this._v.w) this._v.divideScalar(this._v.w);
        this._v.applyMatrix4(this._view);
        out.push({ center: this._v.clone(), radius: 0.16 });
        if (out.length > 90) break;
      }
      if (out.length > 90) break;
    }
    this.points = out;
    return out;
  }

  get accuracy() {
    if (!this.available) return 'none';
    if (this.usage === 'gpu-optimized') return 'high';
    if (this.usage === 'cpu-optimized') return 'medium';
    return 'low';
  }
}
