// DroneAI + drone models. Four enemy classes, each a multi-part model with spinning rotors,
// red LEDs, health bar, damage flash, and its own behaviour.
import * as THREE from '../vendor/three.module.js?b=20261216063048';
import { roundedBox } from './weapon.js?b=20261216063048';

export const DRONE_TYPES = {
  scout: { hp: 58, speed: 3.0, radius: 0.42, range: 4.2, fireRate: 0, dmg: 0, score: 100, coins: 12, scale: 1 },
  attack: { hp: 115, speed: 2.1, radius: 0.55, range: 6.0, fireRate: 1.55, dmg: 8, score: 180, coins: 20, scale: 1.12 },
  heavy: { hp: 260, speed: 1.45, radius: 0.78, range: 7.0, fireRate: 2.4, dmg: 14, score: 320, coins: 34, scale: 1.35 },
  boss: { hp: 950, speed: 1.25, radius: 1.35, range: 9.0, fireRate: 1.1, dmg: 18, score: 1200, coins: 150, scale: 1 }
};

const MATS = {};
function mats() {
  if (MATS.carbon) return MATS;
  MATS.carbon = new THREE.MeshStandardMaterial({ color: 0x39424f, metalness: 0.65, roughness: 0.4, envMapIntensity: 0.7 });
  MATS.armor = new THREE.MeshStandardMaterial({ color: 0x5d6b80, metalness: 0.9, roughness: 0.26, envMapIntensity: 0.9 });
  MATS.dark = new THREE.MeshStandardMaterial({ color: 0x0e131b, metalness: 0.55, roughness: 0.6 });
  MATS.glass = new THREE.MeshStandardMaterial({ color: 0x08131c, metalness: 0.95, roughness: 0.08, envMapIntensity: 1.6 });
  MATS.red = new THREE.MeshStandardMaterial({ color: 0x3a0409, emissive: 0xff3040, emissiveIntensity: 5.5, metalness: 0.3, roughness: 0.4 });
  MATS.amber = new THREE.MeshStandardMaterial({ color: 0x3a1c05, emissive: 0xffb340, emissiveIntensity: 4.0, metalness: 0.3, roughness: 0.4 });
  MATS.blade = new THREE.MeshStandardMaterial({ color: 0x1b2230, metalness: 0.8, roughness: 0.35, transparent: true, opacity: 0.92 });
  return MATS;
}

function barTexture() {
  if (barTexture._t) return barTexture._t;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 16;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(0, 0, 128, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(2, 2, 124, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  barTexture._t = t;
  return t;
}

function rotorAssembly(radius, detail) {
  const M = mats();
  const g = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.045, 10), M.armor);
  g.add(hub);
  const blades = new THREE.Group();
  const count = detail > 0.6 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(radius * 2, 0.008, 0.045), M.blade);
    blade.rotation.y = (i * Math.PI) / count;
    blades.add(blade);
  }
  g.add(blades);
  if (detail > 0.5) {
    const guard = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.02, 0.008, 5, 16), M.dark);
    guard.rotation.x = Math.PI / 2;
    g.add(guard);
  }
  return { group: g, blades };
}

export function buildDroneModel(type, detail) {
  detail = detail === undefined ? 1 : detail;
  const M = mats();
  const root = new THREE.Group();
  const rotors = [];
  const leds = [];

  if (type === 'scout') {
    const body = new THREE.Mesh(roundedBox(0.24, 0.12, 0.3, 0.05), M.carbon);
    root.add(body);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), M.glass);
    canopy.scale.set(1.1, 0.7, 1.3);
    canopy.position.set(0, 0.06, 0.02);
    root.add(canopy);
    const gimbal = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), M.dark);
    gimbal.position.set(0, -0.055, -0.12);
    root.add(gimbal);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), M.red);
    lens.position.set(0, -0.055, -0.163);
    lens.rotation.y = Math.PI;
    root.add(lens);
    leds.push(lens);
    const armLen = 0.19;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, armLen, 8), M.armor);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = -a;
      arm.position.set(Math.cos(a) * armLen * 0.5, 0.01, Math.sin(a) * armLen * 0.5);
      root.add(arm);
      const rotor = rotorAssembly(0.1, detail);
      rotor.group.position.set(Math.cos(a) * armLen, 0.04, Math.sin(a) * armLen);
      root.add(rotor.group);
      rotors.push(rotor.blades);
    }
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 5), M.dark);
    antenna.position.set(0.06, 0.1, 0.08);
    antenna.rotation.z = 0.25;
    root.add(antenna);
  } else if (type === 'attack') {
    const body = new THREE.Mesh(roundedBox(0.34, 0.16, 0.44, 0.07), M.carbon);
    root.add(body);
    for (const sx of [-1, 1]) {
      const plate = new THREE.Mesh(roundedBox(0.06, 0.13, 0.3, 0.03), M.armor);
      plate.position.set(sx * 0.2, 0.01, 0);
      root.add(plate);
      const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.22, 10), M.armor);
      gun.rotation.x = Math.PI / 2;
      gun.position.set(sx * 0.1, -0.03, -0.29);
      root.add(gun);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 8, 24), M.red);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.085, 0.02);
    root.add(ring);
    leds.push(ring);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), M.glass);
    canopy.scale.set(1, 0.65, 1.25);
    canopy.position.set(0, 0.07, 0.02);
    root.add(canopy);
    const armLen = 0.26;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, armLen, 8), M.armor);
      arm.rotation.z = Math.PI / 2; arm.rotation.y = -a;
      arm.position.set(Math.cos(a) * armLen * 0.5, 0.02, Math.sin(a) * armLen * 0.5);
      root.add(arm);
      const rotor = rotorAssembly(0.13, detail);
      rotor.group.position.set(Math.cos(a) * armLen, 0.05, Math.sin(a) * armLen);
      root.add(rotor.group);
      rotors.push(rotor.blades);
    }
    for (const sx of [-1, 1]) {
      const skid = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 5, 12, Math.PI), M.dark);
      skid.position.set(sx * 0.12, -0.1, 0);
      skid.rotation.set(0, Math.PI / 2, Math.PI);
      root.add(skid);
    }
  } else if (type === 'heavy') {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.24, 6), M.carbon);
    root.add(core);
    const topPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.08, 6), M.armor);
    topPlate.position.y = 0.15;
    root.add(topPlate);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.09), M.amber);
      vent.position.set(Math.cos(a) * 0.26, -0.02, Math.sin(a) * 0.26);
      vent.rotation.y = -a;
      root.add(vent);
      leds.push(vent);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 12), M.red);
    eye.position.set(0, 0.02, -0.29);
    root.add(eye);
    leds.push(eye);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      const armLen = 0.3;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, armLen, 8), M.armor);
      arm.rotation.z = Math.PI / 2; arm.rotation.y = -a;
      arm.position.set(Math.cos(a) * armLen * 0.5, 0.02, Math.sin(a) * armLen * 0.5);
      root.add(arm);
      const rotor = rotorAssembly(0.15, detail);
      rotor.group.position.set(Math.cos(a) * armLen, 0.06, Math.sin(a) * armLen);
      root.add(rotor.group);
      rotors.push(rotor.blades);
    }
    for (const sx of [-1, 1]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.24, 10), M.dark);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(sx * 0.11, -0.08, -0.26);
      root.add(barrel);
    }
  } else {
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 2), M.carbon);
    root.add(body);
    const armorShell = new THREE.Mesh(new THREE.SphereGeometry(0.66, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), M.armor);
    armorShell.position.y = 0.02;
    root.add(armorShell);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14), M.red);
    eye.position.set(0, 0, -0.56);
    root.add(eye);
    leds.push(eye);
    const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 8, 26), M.armor);
    eyeRing.position.set(0, 0, -0.55);
    root.add(eyeRing);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 6), M.armor);
      spike.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0);
      spike.rotation.z = -a - Math.PI / 2;
      root.add(spike);
    }
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.035, 8, 34), M.armor);
    ringA.rotation.x = Math.PI / 2.3;
    root.add(ringA);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.02, 8, 34), M.red);
    ringB.rotation.x = Math.PI / 1.7;
    root.add(ringB);
    leds.push(ringB);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const armLen = 0.75;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, armLen, 8), M.armor);
      arm.rotation.z = Math.PI / 2; arm.rotation.y = -a;
      arm.position.set(Math.cos(a) * armLen * 0.5, 0.05, Math.sin(a) * armLen * 0.5);
      root.add(arm);
      const rotor = rotorAssembly(0.26, detail);
      rotor.group.position.set(Math.cos(a) * armLen, 0.1, Math.sin(a) * armLen);
      root.add(rotor.group);
      rotors.push(rotor.blades);
    }
    root.userData.ringA = ringA;
    root.userData.ringB = ringB;
  }

  return { root, rotors, leds };
}

let nextId = 1;

export class Drone {
  constructor(type, opts) {
    opts = opts || {};
    this.id = opts.id || ('drone-' + (nextId++));
    this.type = type;
    this.def = DRONE_TYPES[type];
    this.detail = opts.detail === undefined ? 1 : opts.detail;
    const built = buildDroneModel(type, this.detail);
    this.group = built.root;
    this.rotors = built.rotors;
    this.leds = built.leds;
    this.scene = opts.scene;
    if (this.scene) this.scene.add(this.group);

    this.maxHp = this.def.hp;
    this.hp = this.def.hp;
    this.radius = this.def.radius * this.def.scale;
    this.alive = true;
    this.dying = 0;
    this.speed = this.def.speed;
    this.fireCd = Math.random() * 1.2;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.phase = Math.random() * Math.PI * 2;
    this.state = 'hunt';
    this.flash = 0;
    this.altitudeBias = type === 'scout' ? 1.9 : type === 'boss' ? 1.7 : 1.5;

    const smat = new THREE.SpriteMaterial({ map: barTexture(), color: 0x3ef08a, transparent: true, depthTest: false, depthWrite: false });
    this.bar = new THREE.Sprite(smat);
    this.bar.scale.set(0.62, 0.07, 1);
    this.bar.position.set(0, this.radius + 0.34, 0);
    this.bar.visible = false;
    this.group.add(this.bar);

    if (opts.lights && (type === 'heavy' || type === 'boss' || type === 'attack')) {
      this.ledLight = new THREE.PointLight(0xff3040, type === 'boss' ? 6 : 2.6, type === 'boss' ? 7 : 3.5, 2);
      this.ledLight.position.set(0, 0.05, -0.2);
      this.group.add(this.ledLight);
    }
    this._tmp = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.enabled = true;
  }

  spawn(pos, waveScale) {
    this.group.position.copy(pos);
    this.maxHp = Math.round(this.def.hp * (waveScale || 1));
    this.hp = this.maxHp;
    this.speed = this.def.speed * (0.9 + Math.random() * 0.25);
    this.fireCd = 0.8 + Math.random();
    this.alive = true;
    this.enabled = true;
    this.group.visible = true;
    this.group.scale.setScalar(1);
    this.bar.visible = false;
    return this;
  }

  get position() { return this.group.position; }

  takeDamage(amount, point, ctx) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.flash = 0.12;
    this.bar.visible = true;
    const frac = Math.max(0, this.hp / this.maxHp);
    this.bar.scale.x = 0.62 * Math.max(0.08, frac);
    const col = new THREE.Color().setHSL(0.33 * frac, 0.9, 0.55);
    this.bar.material.color.copy(col);
    if (ctx && ctx.effects && point) {
      ctx.effects.spawnSparks(point, null, 10, new THREE.Color(0xffd7a0), 3.4);
      ctx.effects.hitFlash(point, 0xfff2c4);
    }
    if (this.hp <= 0) {
      this.alive = false;
      this.dying = 0.001;
      return true;
    }
    return false;
  }

  update(dt, ctx) {
    if (!this.alive) { this._updateDying(dt, ctx); return; }
    if (this.mirror) {
      // guest copy: position comes from the host, no local AI
      if (this.targetPos) {
        this.group.position.lerp(this.targetPos, Math.min(1, dt * 7));
        const dir = this.targetPos.clone().sub(this.group.position);
        if (dir.lengthSq() > 0.0004) {
          const yaw = Math.atan2(dir.x, dir.z);
          this.group.rotation.y += (yaw - this.group.rotation.y) * Math.min(1, dt * 4);
        }
      }
      const spin = dt * 30;
      for (let i = 0; i < this.rotors.length; i++) this.rotors[i].rotation.y += spin * (i % 2 ? 1 : -1);
      if (this.group.userData.ringA) {
        this.group.userData.ringA.rotation.z += dt * 0.7;
        this.group.userData.ringB.rotation.z -= dt * 1.1;
      }
      if (this.flash > 0) {
        this.flash -= dt;
        const k = Math.max(0, this.flash / 0.12);
        for (const l of this.leds) {
          if (l.material && l.material.emissive) l.material.emissiveIntensity = 3.2 + k * 9;
        }
      }
      return;
    }

    const p = this.group.position;
    const player = ctx.playerPos;
    const toPlayer = this._dir.subVectors(player, p);
    const dist = toPlayer.length() || 0.001;
    toPlayer.divideScalar(dist);

    const desired = this._tmp.set(0, 0, 0);
    const def = this.def;
    const range = def.range;
    if (dist > range) {
      desired.addScaledVector(toPlayer, this.speed);
      this.state = 'hunt';
    } else {
      this.state = 'strafe';
      const tangent = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(this.strafeDir * this.speed * 0.85);
      const inward = toPlayer.clone().multiplyScalar((dist - range * 0.72) * 1.6);
      desired.add(tangent).add(inward);
      if (Math.random() < dt * 0.25) this.strafeDir *= -1;
    }

    const targetY = ctx.groundY + this.altitudeBias + Math.sin(ctx.time * 0.9 + this.phase) * 0.35;
    desired.y += (targetY - p.y) * 2.2;

    if (ctx.obstacles) {
      for (let i = 0; i < ctx.obstacles.length; i++) {
        const o = ctx.obstacles[i];
        const d = o.center.distanceTo(p);
        const minD = o.radius + this.radius + 0.35;
        if (d < minD && d > 0.0001) {
          const push = new THREE.Vector3().subVectors(p, o.center).divideScalar(d).multiplyScalar((minD - d) * 6);
          desired.add(push);
        }
      }
    }

    const b = ctx.bounds;
    if (b) {
      const margin = this.radius + 0.3;
      if (p.x < b.min.x + margin) desired.x += (b.min.x + margin - p.x) * 5;
      if (p.x > b.max.x - margin) desired.x -= (p.x - (b.max.x - margin)) * 5;
      if (p.z < b.min.z + margin) desired.z += (b.min.z + margin - p.z) * 5;
      if (p.z > b.max.z - margin) desired.z -= (p.z - (b.max.z - margin)) * 5;
      if (p.y < b.min.y + 0.5) desired.y += (b.min.y + 0.5 - p.y) * 6;
      if (p.y > b.max.y - 0.3) desired.y -= (p.y - (b.max.y - 0.3)) * 6;
    }

    this.vel.lerp(desired, Math.min(1, dt * 2.4));
    p.addScaledVector(this.vel, dt);

    const yaw = Math.atan2(toPlayer.x, toPlayer.z);
    this.group.rotation.y += (yaw - this.group.rotation.y) * Math.min(1, dt * 3.5);
    this.group.rotation.z = THREE.MathUtils.clamp(-this.vel.x * 0.09, -0.35, 0.35);
    this.group.rotation.x = THREE.MathUtils.clamp(this.vel.z * 0.07, -0.25, 0.25);

    const spin = dt * (26 + this.speed * 4);
    for (let i = 0; i < this.rotors.length; i++) this.rotors[i].rotation.y += spin * (i % 2 ? 1 : -1);

    if (this.group.userData.ringA) {
      this.group.userData.ringA.rotation.z += dt * 0.7;
      this.group.userData.ringB.rotation.z -= dt * 1.1;
    }

    if (this.flash > 0) {
      this.flash -= dt;
      const k = Math.max(0, this.flash / 0.12);
      for (const l of this.leds) {
        if (l.material && l.material.emissive) l.material.emissiveIntensity = 3.2 + k * 9;
      }
    }

    if (def.fireRate > 0 && this.state === 'strafe' && dist < def.range * 1.15) {
      this.fireCd -= dt;
      if (this.fireCd <= 0) {
        this.fireCd = def.fireRate * (0.85 + Math.random() * 0.4);
        if (ctx.fireProjectile) {
          const origin = p.clone().add(new THREE.Vector3(0, -0.05, 0));
          const aim = player.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.35, -0.15, (Math.random() - 0.5) * 0.35));
          const dir = aim.sub(origin).normalize();
          const shots = this.type === 'boss' ? 3 : 1;
          for (let s = 0; s < shots; s++) {
            const d2 = dir.clone();
            if (s > 0) {
              d2.x += (Math.random() - 0.5) * 0.12;
              d2.y += (Math.random() - 0.5) * 0.1;
              d2.normalize();
            }
            ctx.fireProjectile(origin.clone(), d2, def.dmg, this.type === 'boss' ? 0xff3355 : 0xff7733);
          }
        }
      }
    }
  }

  _updateDying(dt) {
    this.dying += dt;
    const k = Math.min(1, this.dying / 0.55);
    this.group.rotation.z += dt * 4.5;
    this.group.position.y -= dt * (1.2 + k * 3);
    this.group.scale.setScalar(Math.max(0.01, 1 - k));
    if (this.bar) this.bar.visible = false;
    if (k >= 1) { this.enabled = false; this.group.visible = false; }
  }

  dispose(scene) {
    if (scene && this.group.parent) scene.remove(this.group);
    if (this.bar && this.bar.material) this.bar.material.dispose();
  }
}
