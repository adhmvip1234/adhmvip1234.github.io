// ARManager — WebXR immersive-ar session, capability detection, hit-test reticle,
// anchor placement, plane/depth features. Every capability is detected, never assumed.
import * as THREE from '../vendor/three.module.js?b=20261216063311';
import { RoomScanner } from './roomScanner.js?b=20261216063311';
import { DepthManager } from './depthManager.js?b=20261216063311';
import { AnchorManager } from './anchorManager.js?b=20261216063311';

export class ARManager {
  constructor(engine, settings, callbacks) {
    this.engine = engine;
    this.settings = settings;
    this.callbacks = callbacks || {};
    this.session = null;
    this.refSpace = null;
    this.hitSource = null;
    this.reticle = null;
    this.scanner = null;
    this.depth = null;
    this.anchors = null;
    this.placed = false;
    this.capabilities = { hitTest: false, anchors: false, depth: false, planes: false, domOverlay: false };
    this._tmpMatrix = new THREE.Matrix4();
    this._onSelect = null;
    this._onEnd = null;
    this.reticleVisible = false;
  }

  // Capability probe that works before any session exists.
  static async capability() {
    const out = { supported: false, reason: '', details: {} };
    if (typeof window === 'undefined') { out.reason = 'no-window'; return out; }
    if (!window.isSecureContext) { out.reason = 'insecure'; return out; }
    if (!navigator.xr) { out.reason = 'no-xr'; return out; }
    try {
      const ok = await navigator.xr.isSessionSupported('immersive-ar');
      out.details.immersiveAR = ok;
      if (!ok) { out.reason = 'no-immersive-ar'; return out; }
      out.supported = true;
      return out;
    } catch (e) {
      out.reason = 'probe-failed';
      out.details.error = String(e && e.message ? e.message : e);
      return out;
    }
  }

  async start(scene, hudRoot) {
    const cap = await ARManager.capability();
    if (!cap.supported) {
      const err = new Error('AR not supported');
      err.code = cap.reason;
      err.details = cap.details;
      throw err;
    }
    const optional = ['dom-overlay', 'anchors', 'hit-test', 'plane-detection', 'depth-sensing', 'light-estimation'];
    const init = {
      requiredFeatures: ['hit-test'],
      optionalFeatures: optional,
      domOverlay: hudRoot ? { root: hudRoot } : undefined
    };
    // Depth sensing preferences (only used when the browser grants the feature)
    if (this.settings.get('arDepth')) {
      init.depthSensing = { usagePreference: ['gpu-optimized', 'cpu-optimized'], dataFormatPreference: ['luminance-alpha', 'float32'] };
    }
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-ar', init);
    } catch (e) {
      const err = new Error('AR session refused');
      err.code = 'session-failed';
      err.details = { message: String(e && e.message ? e.message : e) };
      throw err;
    }
    this.session = session;
    const features = session.enabledFeatures ? Array.from(session.enabledFeatures) : [];
    this.capabilities = {
      hitTest: features.includes('hit-test'),
      anchors: features.includes('anchors'),
      depth: features.includes('depth-sensing'),
      planes: features.includes('plane-detection'),
      domOverlay: features.includes('dom-overlay'),
      features
    };

    const renderer = this.engine.renderer;
    renderer.xr.enabled = true;
    await renderer.xr.setSession(session);
    renderer.xr.setReferenceSpaceType('local-floor');
    try {
      this.refSpace = await session.requestReferenceSpace('local-floor');
    } catch (e) {
      this.refSpace = await session.requestReferenceSpace('local');
    }

    // hit test
    if (this.capabilities.hitTest) {
      try {
        const viewerSpace = await session.requestReferenceSpace('viewer');
        this.hitSource = await session.requestHitTestSource({ space: viewerSpace });
      } catch (e) {
        this.capabilities.hitTest = false;
      }
    }

    // reticle
    const ringGeo = new THREE.RingGeometry(0.14, 0.19, 40);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x33e1ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    this.reticle = new THREE.Group();
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    this.reticle.add(ring);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.035, 20), ringMat.clone());
    dot.rotation.x = -Math.PI / 2;
    this.reticle.add(dot);
    this.reticle.visible = false;
    scene.add(this.reticle);

    this.scanner = new RoomScanner(scene, { showMarkers: this.settings.get('arGrid') });
    this.depth = new DepthManager(session, renderer);
    await this.depth.init();
    this.anchors = new AnchorManager(session, this.refSpace, scene);

    this._onSelect = () => {
      if (this.placed) return;
      const hit = this._lastHit;
      if (!hit) return;
      this.anchors.place(hit).then((pos) => {
        if (pos && this.callbacks.onPlace) this.callbacks.onPlace(pos, this.anchors);
        this.placed = true;
      }).catch(() => {});
    };
    session.addEventListener('select', this._onSelect);
    this._onEnd = () => { this.callbacks.onEnd && this.callbacks.onEnd(); };
    session.addEventListener('end', this._onEnd);
    return session;
  }

  // Called every XR frame from the render loop.
  update(frame) {
    if (!this.session || !frame || !this.refSpace) return null;
    let hitPose = null;
    if (this.hitSource) {
      try {
        const results = frame.getHitTestResults(this.hitSource);
        if (results.length) {
          hitPose = results[0].getPose(this.refSpace);
          if (hitPose) {
            this._tmpMatrix.fromArray(hitPose.transform.matrix);
            if (this.reticle) {
              this.reticle.visible = !this.placed;
              this.reticle.matrixAutoUpdate = false;
              this.reticle.matrix.copy(this._tmpMatrix);
            }
            this._lastHit = results[0];
            const camPos = new THREE.Vector3();
            const viewer = frame.getViewerPose(this.refSpace);
            if (viewer) camPos.setFromMatrixPosition(new THREE.Matrix4().fromArray(viewer.transform.matrix));
            if (this.scanner) this.scanner.addHit(hitPose, camPos);
          }
        } else if (this.reticle) {
          this.reticle.visible = false;
          this._lastHit = null;
        }
      } catch (e) { /* hit test can throw while tracking is re-establishing */ }
    }
    if (this.scanner && this.capabilities.planes) this.scanner.updatePlanes(frame);
    const depthPoints = this.depth ? this.depth.sample(frame, this.refSpace) : [];
    const tracking = this.anchors ? this.anchors.update(frame) : true;
    if (this.placed && !tracking && this.callbacks.onTrackingLost) this.callbacks.onTrackingLost();
    return { hitPose, depthPoints, anchors: this.anchors, tracking };
  }

  placeFromLastHit() {
    if (this._onSelect) this._onSelect();
  }

  get scanInfo() {
    const surfaces = this.scanner ? this.scanner.surfaceCount : 0;
    return {
      surfaces,
      planes: this.scanner ? this.scanner.planeMeshes.size : 0,
      depth: this.depth ? this.depth.accuracy : 'none',
      anchors: this.anchors ? this.anchors.supportsAnchors : false,
      capabilities: this.capabilities
    };
  }

  async end() {
    if (this.session) {
      try { if (this.hitSource) this.hitSource.cancel(); } catch (e) {}
      try { if (this._onSelect) this.session.removeEventListener('select', this._onSelect); } catch (e) {}
      try { if (this._onEnd) this.session.removeEventListener('end', this._onEnd); } catch (e) {}
      try { if (this.anchors) this.anchors.end(); } catch (e) {}
      try { await this.session.end(); } catch (e) {}
    }
    this.session = null;
    this.placed = false;
    this.reticleVisible = false;
  }
}
