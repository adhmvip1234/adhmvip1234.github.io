// GameEngine — renderer, shared camera, world switching, main loop.
import * as THREE from '../vendor/three.module.js?b=20261216063540';

export class Engine {
  constructor(canvas, settings, quality) {
    this.canvas = canvas;
    this.settings = settings;
    this.quality = quality;
    this.THREE = THREE;
    this.world = null;
    this.paused = false;
    this.elapsed = 0;
    this.fps = 60;
    this._fpsAcc = 0;
    this._fpsFrames = 0;
    this._listeners = { resize: [] };

    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.32;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.xr.enabled = false;
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / Math.max(1, window.innerHeight), 0.02, 160);
    this.camera.position.set(0, 1.6, 0);

    this.clock = new THREE.Clock();
    this.envTexture = this._buildEnvironment();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
  }

  // Procedural environment map (no external HDR): a dark studio with two coloured softboxes.
  _buildEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x0a1220);
      const geo = new THREE.PlaneGeometry(12, 5);
      const cyan = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x8ff4ff, side: THREE.DoubleSide }));
      cyan.position.set(0, 5, -6); cyan.rotation.x = Math.PI / 2.2;
      const mag = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff3d80, side: THREE.DoubleSide }));
      mag.position.set(-6, 3, 3); mag.rotation.y = Math.PI / 2;
      const top = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: 0x1b2c48, side: THREE.DoubleSide }));
      top.position.set(0, 8, 0); top.rotation.x = Math.PI / 2;
      envScene.add(cyan, mag, top);
      const rt = pmrem.fromScene(envScene, 0.08);
      pmrem.dispose();
      return rt.texture;
    } catch (e) {
      return null;
    }
  }

  setWorld(world) {
    if (this.world && this.world.exit) { try { this.world.exit(); } catch (e) {} }
    this.world = world;
    if (world && world.scene) {
      world.scene.environment = this.quality.preset.envMap ? this.envTexture : null;
    }
    if (world && world.enter) { try { world.enter(); } catch (e) { console.warn('world.enter failed', e); } }
  }

  start() {
    this.quality.applyToRenderer(this.renderer);
    this.resize();
    this.renderer.setAnimationLoop((time, frame) => this._tick(time, frame));
  }

  stop() { this.renderer.setAnimationLoop(null); }

  _tick(time, frame) {
    const dt = Math.min(0.06, this.clock.getDelta() || 0.016);
    this.elapsed += dt;
    this.xrFrame = frame || null;
    if (frame && this.world && this.world.updateXR) {
      try { this.world.updateXR(frame); } catch (e) { console.error('updateXR error', e); }
    }
    if (this.world && !this.paused && this.world.update) {
      try { this.world.update(dt, this.elapsed); } catch (e) { console.error('world update error', e); }
    }
    const scene = this.world && this.world.scene ? this.world.scene : null;
    if (scene) this.renderer.render(scene, this.camera);
    this._fpsAcc += dt; this._fpsFrames++;
    if (this._fpsAcc >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAcc);
      this._fpsAcc = 0; this._fpsFrames = 0;
    }
    this.quality.tick(dt, this.renderer, () => { if (this.world && this.world.onQualityChange) this.world.onQualityChange(this.quality.preset); });
  }

  resize() {
    const w = window.innerWidth, h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.renderer.xr.isPresenting) {
      this.renderer.setSize(w, h, false);
      this.quality.applyToRenderer(this.renderer);
    }
    if (this.world && this.world.resize) this.world.resize(w, h);
    this._listeners.resize.forEach((fn) => fn(w, h));
  }

  onResize(fn) { this._listeners.resize.push(fn); }
}
