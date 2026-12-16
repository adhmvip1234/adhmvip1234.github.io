// Effects — pooled tracers, sparks, explosions, hit flashes. No allocation in the hot path.
import * as THREE from '../vendor/three.module.js?b=20261216030600';

function softSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Effects {
  constructor(scene, quality) {
    this.scene = scene;
    this.quality = quality;
    this.sprite = softSprite();
    this._buildSparks();
    this._buildTracers();
    this._buildBlasts();
    this._buildFlashes();
  }

  _buildSparks() {
    const MAX = Math.round(900 * (this.quality.preset.particleScale || 1));
    this.sparkMax = MAX;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX * 3);
    const col = new Float32Array(MAX * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setDrawRange(0, 0);
    const mat = new THREE.PointsMaterial({
      size: 0.09, map: this.sprite, vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    });
    this.sparkPoints = new THREE.Points(geo, mat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);
    this.sparks = [];
    for (let i = 0; i < MAX; i++) this.sparks.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, x: 0, y: 0, z: 0, r: 1, g: 1, b: 1 });
    this.sparkCursor = 0;
    this.sparkActive = 0;
  }

  _buildTracers() {
    const geo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true);
    geo.translate(0, 0.5, 0);
    this.tracers = [];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x9ff8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false; m.frustumCulled = false;
      this.scene.add(m);
      this.tracers.push({ mesh: m, life: 0 });
    }
    this.tracerCursor = 0;
  }

  _buildBlasts() {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    this.blasts = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false; m.frustumCulled = false;
      this.scene.add(m);
      this.blasts.push({ mesh: m, life: 0, max: 0.5, scale: 1 });
    }
    this.blastCursor = 0;
    this.blastLights = [];
    if (this.quality.preset.droneLights) {
      for (let i = 0; i < 3; i++) {
        const l = new THREE.PointLight(0xffa04d, 0, 8, 2);
        l.visible = false;
        this.scene.add(l);
        this.blastLights.push({ light: l, life: 0 });
      }
    }
    this.blastLightCursor = 0;
  }

  _buildFlashes() {
    this.flashes = [];
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.sprite, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const s = new THREE.Sprite(mat);
      s.visible = false; s.scale.set(0.3, 0.3, 0.3);
      this.scene.add(s);
      this.flashes.push({ sprite: s, life: 0, max: 0.18 });
    }
    this.flashCursor = 0;
  }

  spawnSparks(point, normal, count, color, speed) {
    color = color || new THREE.Color(0x9ff8ff);
    speed = speed || 3.2;
    const n = Math.max(3, Math.round(count * (this.quality.preset.particleScale || 1)));
    for (let i = 0; i < n; i++) {
      const idx = this.sparkCursor;
      const s = this.sparks[idx];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkMax;
      const spread = 0.85;
      s.x = point.x + (Math.random() - 0.5) * 0.08;
      s.y = point.y + (Math.random() - 0.5) * 0.08;
      s.z = point.z + (Math.random() - 0.5) * 0.08;
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(spread);
      if (normal) dir.addScaledVector(normal, 0.9);
      s.vx = dir.x * speed; s.vy = dir.y * speed + 0.7; s.vz = dir.z * speed;
      s.life = 0.28 + Math.random() * 0.35;
      s.max = s.life;
      s.r = color.r; s.g = color.g; s.b = color.b;
    }
    this.sparkActive = Math.min(this.sparkMax, this.sparkActive + n);
  }

  tracer(from, to, color, thickness) {
    const t = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % this.tracers.length;
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.001) return;
    dir.normalize();
    t.mesh.position.copy(from);
    t.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    t.mesh.scale.set(thickness || 1, len, thickness || 1);
    t.mesh.material.color.set(color || 0x9ff8ff);
    t.mesh.material.opacity = 0.95;
    t.mesh.visible = true;
    t.life = 0.09;
  }

  blast(point, radius, color) {
    const b = this.blasts[this.blastCursor];
    this.blastCursor = (this.blastCursor + 1) % this.blasts.length;
    b.mesh.position.copy(point);
    b.mesh.material.color.set(color || 0xffb35c);
    b.mesh.scale.setScalar(radius * 0.25);
    b.mesh.visible = true;
    b.life = 0.45; b.max = 0.45; b.scale = radius;
    this.spawnSparks(point, null, 34, new THREE.Color(0xffc46b), 5.5);
    if (this.blastLights.length) {
      const bl = this.blastLights[this.blastLightCursor];
      this.blastLightCursor = (this.blastLightCursor + 1) % this.blastLights.length;
      bl.light.position.copy(point);
      bl.light.color.set(color || 0xffa04d);
      bl.light.intensity = 18;
      bl.light.visible = true;
      bl.life = 0.28;
    }
  }

  hitFlash(point, color) {
    const f = this.flashes[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % this.flashes.length;
    f.sprite.position.copy(point);
    f.sprite.material.color.set(color || 0xffffff);
    f.sprite.material.opacity = 0.9;
    f.sprite.scale.setScalar(0.35);
    f.sprite.visible = true;
    f.life = 0.16; f.max = 0.16;
  }

  update(dt) {
    // sparks
    const pos = this.sparkPoints.geometry.attributes.position;
    const col = this.sparkPoints.geometry.attributes.color;
    let count = 0;
    for (let i = 0; i < this.sparkMax; i++) {
      const s = this.sparks[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) continue;
      s.vy -= 7.5 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const k = Math.max(0, s.life / s.max);
      pos.setXYZ(count, s.x, s.y, s.z);
      col.setXYZ(count, s.r * k, s.g * k, s.b * k);
      count++;
    }
    this.sparkPoints.geometry.setDrawRange(0, count);
    pos.needsUpdate = true; col.needsUpdate = true;
    this.sparkActive = count;

    // tracers
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      t.mesh.material.opacity = Math.max(0, t.life / 0.09) * 0.95;
      if (t.life <= 0) t.mesh.visible = false;
    }
    // blasts
    for (const b of this.blasts) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const k = 1 - Math.max(0, b.life / b.max);
      b.mesh.scale.setScalar(b.scale * (0.25 + k * 0.95));
      b.mesh.material.opacity = Math.max(0, 0.85 * (1 - k));
      if (b.life <= 0) b.mesh.visible = false;
    }
    for (const bl of this.blastLights) {
      if (bl.life <= 0) continue;
      bl.life -= dt;
      bl.light.intensity = Math.max(0, 18 * (bl.life / 0.28));
      if (bl.life <= 0) bl.light.visible = false;
    }
    // flashes
    for (const f of this.flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const k = Math.max(0, f.life / f.max);
      f.sprite.material.opacity = k * 0.9;
      f.sprite.scale.setScalar(0.35 + (1 - k) * 0.5);
      if (f.life <= 0) f.sprite.visible = false;
    }
  }
}
