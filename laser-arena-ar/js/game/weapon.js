// WeaponSystem (view model) — a detailed laser rifle built from real geometry, with recoil,
// reload, heat glow and muzzle flash. Attached to the camera so it follows the view.
import * as THREE from '../vendor/three.module.js?b=20261216030210';

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function roundedBox(w, h, d, r) {
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), {
    depth: d, bevelEnabled: true, bevelSegments: 2, curveSegments: 4, steps: 1,
    bevelThickness: Math.min(r * 0.5, 0.006), bevelSize: Math.min(r * 0.5, 0.006)
  });
  geo.translate(0, 0, -d / 2);
  geo.computeVertexNormals();
  return geo;
}

export const WEAPON_DEFS = {
  pulse: { id: 'pulse', name: 'PULSE RIFLE', color: 0x33e1ff, dmg: 22, rpm: 430, mag: 30, reload: 1.55, spread: 0.0055, heat: 0.055, auto: true },
  arc: { id: 'arc', name: 'ARC SMG', color: 0xa855f7, dmg: 12, rpm: 780, mag: 48, reload: 1.35, spread: 0.013, heat: 0.035, auto: true },
  lance: { id: 'lance', name: 'LANCE CANNON', color: 0xff4d6d, dmg: 88, rpm: 105, mag: 8, reload: 2.25, spread: 0.0015, heat: 0.19, auto: false, pierce: true }
};

export class WeaponView {
  constructor(camera, detail) {
    this.camera = camera;
    this.detail = detail === undefined ? 1 : detail;
    this.group = new THREE.Group();
    this.group.position.set(0.27, -0.235, -0.58);
    this.group.rotation.set(0, -0.14, 0.02);
    this.group.scale.setScalar(0.8);
    this.basePos = this.group.position.clone();
    this.baseRot = this.group.rotation.clone();
    this.camera.add(this.group);

    this.mats = {
      metal: new THREE.MeshStandardMaterial({ color: 0x4b586b, metalness: 0.9, roughness: 0.34, envMapIntensity: 0.55 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x232c3b, metalness: 0.75, roughness: 0.42, envMapIntensity: 0.5 }),
      poly: new THREE.MeshStandardMaterial({ color: 0x2c3648, metalness: 0.2, roughness: 0.78, envMapIntensity: 0.4 }),
      glow: new THREE.MeshStandardMaterial({ color: 0x0a1a22, emissive: 0x33e1ff, emissiveIntensity: 1.15, metalness: 0.4, roughness: 0.35 }),
      lens: new THREE.MeshStandardMaterial({ color: 0x061018, emissive: 0x33e1ff, emissiveIntensity: 1.1, metalness: 0.9, roughness: 0.12, envMapIntensity: 0.5 })
    };

    this.root = new THREE.Group();
    this.group.add(this.root);
    this._build();
    this._buildMuzzle();

    this.recoil = 0;
    this.recoilVel = 0;
    this.swayX = 0; this.swayY = 0;
    this.lookX = 0; this.lookY = 0;
    this.heat = 0;
    this.reloadT = 0;
    this.reloadDur = 0;
    this.magDrop = 0;
    this.bobT = 0;
    this.moving = 0;
    this.flashT = 0;
  }

  _build() {
    const d = this.detail;
    const root = this.root;
    const M = this.mats;

    // main receiver
    const body = new THREE.Mesh(roundedBox(0.085, 0.1, 0.4, 0.018), M.metal);
    body.castShadow = false; body.receiveShadow = false;
    root.add(body);

    // upper rail with slots
    const rail = new THREE.Mesh(roundedBox(0.05, 0.02, 0.3, 0.006), M.dark);
    rail.position.set(0, 0.058, 0.02);
    root.add(rail);
    if (d > 0.5) {
      for (let i = 0; i < 7; i++) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.008, 0.012), M.metal);
        slot.position.set(0, 0.062, -0.1 + i * 0.038);
        root.add(slot);
      }
    }

    // barrel shroud with cooling fins
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.26, 16), M.dark);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.005, -0.3);
    root.add(shroud);
    const fins = d > 0.45 ? 6 : 3;
    for (let i = 0; i < fins; i++) {
      const fin = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.006, 6, 14), M.metal);
      fin.position.set(0, 0.005, -0.2 - i * 0.035);
      root.add(fin);
    }

    // glowing energy core inside the shroud
    this.core = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 12), M.glow);
    this.core.rotation.x = Math.PI / 2;
    this.core.position.set(0, 0.005, -0.3);
    root.add(this.core);

    // muzzle
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.05, 14), M.metal);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.005, -0.44);
    root.add(muzzle);

    // side emissive strips
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.014, 0.2), M.glow);
      strip.position.set(sx * 0.045, 0.012, -0.06);
      root.add(strip);
    }

    // scope
    const scope = new THREE.Mesh(roundedBox(0.048, 0.045, 0.14, 0.01), M.dark);
    scope.position.set(0, 0.093, 0.03);
    root.add(scope);
    const lensF = new THREE.Mesh(new THREE.CircleGeometry(0.019, 18), M.lens);
    lensF.position.set(0, 0.093, -0.041);
    lensF.rotation.y = Math.PI;
    root.add(lensF);
    const lensB = new THREE.Mesh(new THREE.CircleGeometry(0.015, 16), M.lens);
    lensB.position.set(0, 0.093, 0.101);
    root.add(lensB);
    for (const z of [-0.03, 0.06]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 16), M.metal);
      ring.position.set(0, 0.093, z);
      root.add(ring);
    }

    // grip
    const grip = new THREE.Mesh(roundedBox(0.045, 0.13, 0.06, 0.012), M.poly);
    grip.position.set(0, -0.1, 0.11);
    grip.rotation.x = -0.22;
    root.add(grip);

    // trigger guard + trigger
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 6, 14, Math.PI), M.metal);
    guard.position.set(0, -0.055, 0.055);
    guard.rotation.set(Math.PI / 2, 0, Math.PI);
    root.add(guard);
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.024, 0.008), M.dark);
    trigger.position.set(0, -0.052, 0.05);
    root.add(trigger);

    // magazine (animated on reload)
    this.mag = new THREE.Group();
    const magBody = new THREE.Mesh(roundedBox(0.036, 0.13, 0.05, 0.01), M.poly);
    magBody.position.set(0, -0.085, 0);
    this.mag.add(magBody);
    const magGlow = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.008, 0.052), M.glow);
    magGlow.position.set(0, -0.13, 0);
    this.mag.add(magGlow);
    this.mag.position.set(0, -0.05, 0.02);
    root.add(this.mag);

    // stock / rear
    const stock = new THREE.Mesh(roundedBox(0.05, 0.07, 0.1, 0.012), M.metal);
    stock.position.set(0, -0.005, 0.2);
    root.add(stock);
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 12), M.glow);
    cell.rotation.z = Math.PI / 2;
    cell.position.set(0, 0.03, 0.13);
    root.add(cell);

    // cable
    if (d > 0.6) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.04, 0.02, 0.1),
        new THREE.Vector3(0.06, -0.02, 0.02),
        new THREE.Vector3(0.045, -0.06, -0.06)
      ]);
      const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.006, 6, false), M.poly);
      root.add(cable);
    }
  }

  _buildMuzzle() {
    this.muzzlePoint = new THREE.Object3D();
    this.muzzlePoint.position.set(0, 0.005, -0.47);
    this.root.add(this.muzzlePoint);

    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(160,240,255,.9)');
    g.addColorStop(0.6, 'rgba(51,225,255,.35)');
    g.addColorStop(1, 'rgba(51,225,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    this.flash = new THREE.Sprite(mat);
    this.flash.position.set(0, 0.005, -0.5);
    this.flash.scale.set(0.22, 0.22, 0.22);
    this.flash.visible = false;
    this.root.add(this.flash);

    this.muzzleLight = new THREE.PointLight(0x33e1ff, 0, 6, 2);
    this.muzzleLight.position.set(0, 0.02, -0.5);
    this.root.add(this.muzzleLight);
  }

  setColor(hex) {
    this.mats.glow.emissive.setHex(hex);
    this.mats.lens.emissive.setHex(hex);
    if (this.muzzleLight) this.muzzleLight.color.setHex(hex);
    this.flash.material.color.setHex(hex);
  }

  setWeapon(def) {
    this.def = def;
    this.setColor(def.color);
  }

  kick(strength) {
    this.recoilVel += strength || 1;
    this.flashT = 0.055;
    this.flash.visible = true;
    const s = 0.16 + Math.random() * 0.1;
    this.flash.scale.set(s, s, s);
    this.flash.material.rotation = Math.random() * Math.PI;
    if (this.muzzleLight) this.muzzleLight.intensity = 6;
  }

  startReload(duration) {
    this.reloadDur = duration;
    this.reloadT = duration;
  }

  cancelReload() { this.reloadDur = 0; this.reloadT = 0; }

  update(dt, state) {
    state = state || {};
    const s = this.settings = state;

    // recoil spring
    this.recoilVel *= Math.pow(0.0016, dt);
    this.recoil += this.recoilVel * dt;
    this.recoil *= Math.pow(0.02, dt);

    // sway from look input
    this.lookX += ((state.lookX || 0) - this.lookX) * Math.min(1, dt * 9);
    this.lookY += ((state.lookY || 0) - this.lookY) * Math.min(1, dt * 9);
    this.swayX = -this.lookX * 0.06;
    this.swayY = -this.lookY * 0.06;

    // walk bob
    this.moving += ((state.moving ? 1 : 0) - this.moving) * Math.min(1, dt * 6);
    this.bobT += dt * (6 + this.moving * 5);
    const bobX = Math.sin(this.bobT) * 0.006 * this.moving;
    const bobY = Math.abs(Math.cos(this.bobT)) * 0.008 * this.moving;
    const breathe = Math.sin(performance.now() * 0.0012) * 0.0025;

    // heat
    this.heat = state.heat || 0;

    // reload animation
    let reloadAngle = 0, reloadDrop = 0;
    if (this.reloadT > 0) {
      this.reloadT = Math.max(0, this.reloadT - dt);
      const k = 1 - this.reloadT / this.reloadDur;
      const curve = Math.sin(Math.min(1, k) * Math.PI);
      reloadAngle = curve * 0.55;
      reloadDrop = curve;
      this.magDrop = curve;
    } else {
      this.magDrop = Math.max(0, this.magDrop - dt * 4);
    }

    this.group.position.set(
      this.basePos.x + this.swayX + bobX,
      this.basePos.y + this.swayY + bobY + breathe - reloadAngle * 0.12 + this.recoil * 0.012,
      this.basePos.z + this.recoil * 0.07
    );
    this.group.rotation.set(
      this.baseRot.x + this.recoil * 0.09 + reloadAngle * 0.5,
      this.baseRot.y + this.swayX * 0.5,
      this.baseRot.z + reloadAngle * 0.9 + this.swayX * 0.4
    );

    // magazine drop animation
    this.mag.position.y = -0.05 - this.magDrop * 0.16;
    this.mag.rotation.z = this.magDrop * 0.5;

    // heat glow
    const heatK = Math.min(1, this.heat);
    this.mats.glow.emissiveIntensity = 0.9 + heatK * 3.0 + Math.sin(performance.now() * 0.006) * 0.15 * (1 - heatK);
    if (this.def && this.def.color !== undefined) {
      // colour shifts toward red as the weapon overheats
      const base = new THREE.Color(this.def.color);
      const hot = new THREE.Color(0xff3b2f);
      const c = base.clone().lerp(hot, heatK * 0.75);
      this.mats.glow.emissive.copy(c);
    }

    // muzzle flash decay
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) { this.flash.visible = false; if (this.muzzleLight) this.muzzleLight.intensity = 0; }
      else if (this.muzzleLight) this.muzzleLight.intensity = 6 * (this.flashT / 0.055);
    }
  }

  getMuzzleWorld(target) {
    return this.muzzlePoint.getWorldPosition(target);
  }
}
