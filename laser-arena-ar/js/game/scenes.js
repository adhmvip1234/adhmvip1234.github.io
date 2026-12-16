// Scenes — menu showcase, the 3D training arena, and the WebXR AR arena.
import * as THREE from '../vendor/three.module.js?b=20261216063730';
import { buildTrainingRoom } from './trainingRoom.js?b=20261216063730';
import { Effects } from './effects.js?b=20261216063730';
import { WeaponView } from './weapon.js?b=20261216063730';
import { Combat } from './combat.js?b=20261216063730';
import { PlayerController } from './player.js?b=20261216063730';
import { buildDroneModel } from './drone.js?b=20261216063730';
import { ARManager } from '../ar/arManager.js?b=20261216063730';

// ---------------------------------------------------------------- showcase
export class ShowcaseScene {
  constructor(engine, opts) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070f);
    this.scene.fog = new THREE.Fog(0x05070f, 8, 26);
    this.t = 0;
    const q = engine.quality.preset;

    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshStandardMaterial({ color: 0x0a1220, metalness: 0.95, roughness: 0.18, envMapIntensity: 1.2 }));
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(28, 28, 0x1c6d84, 0x123047);
    grid.position.y = 0.01;
    grid.material.transparent = true; grid.material.opacity = 0.35;
    this.scene.add(grid);

    const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.35, 64), new THREE.MeshBasicMaterial({ color: 0x33e1ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
    this.scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(5.4, 5.5, 64), new THREE.MeshBasicMaterial({ color: 0xff2d78, transparent: true, opacity: 0.3, side: THREE.DoubleSide }));
    ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.02;
    this.scene.add(ring2);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.5, 20), new THREE.MeshStandardMaterial({ color: 0x141d2b, metalness: 0.8, roughness: 0.35 }));
    pedestal.position.set(1.15, 0.25, -2.4);
    this.scene.add(pedestal);
    const holder = new THREE.Object3D();
    holder.position.set(1.15, 1.05, -2.4);
    holder.rotation.y = -0.5;
    this.scene.add(holder);
    this.weapon = new WeaponView(holder, 1);
    this.weapon.setWeapon({ color: 0x33e1ff, id: 'pulse' });
    this.weapon.group.position.set(0, 0, 0);
    this.weapon.group.rotation.set(0.1, 0.4, 0.05);

    this.drones = [];
    const types = ['scout', 'attack', 'heavy', 'scout'];
    for (let i = 0; i < 4; i++) {
      const built = buildDroneModel(types[i], q.detail);
      built.root.position.set(Math.cos(i * 1.6) * 4.5, 1.6 + i * 0.4, Math.sin(i * 1.6) * 4.5);
      this.scene.add(built.root);
      this.drones.push({ obj: built.root, rotors: built.rotors, phase: i * 1.7, radius: 3.4 + i * 0.9, speed: 0.22 + i * 0.05, y: 1.5 + i * 0.55 });
    }

    this.scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x0a1220, 1.2));
    this.scene.add(new THREE.AmbientLight(0x5577aa, 0.5));
    const key = new THREE.DirectionalLight(0xdcecff, 2.4);
    key.position.set(4, 8, 3);
    if (q.shadows) { key.castShadow = true; key.shadow.mapSize.set(q.shadowMap, q.shadowMap); }
    this.scene.add(key);
    const p1 = new THREE.PointLight(0x33e1ff, 22, 18, 2); p1.position.set(-3, 2.4, 2); this.scene.add(p1);
    const p2 = new THREE.PointLight(0xff2d78, 16, 16, 2); p2.position.set(3.5, 2, -3.5); this.scene.add(p2);
    this.scene.environment = engine.quality.preset.envMap ? engine.envTexture : null;
  }

  enter() { this.engine.camera.position.set(0, 1.75, 3.6); }
  exit() {}

  update(dt) {
    this.t += dt;
    const cam = this.engine.camera;
    const a = this.t * 0.09;
    cam.position.set(Math.sin(a) * 2.6, 1.62 + Math.sin(this.t * 0.4) * 0.1, Math.cos(a) * 2.6 + 0.6);
    cam.lookAt(0.75, 1.15, -1.7);
    this.weapon.update(dt, { moving: false, heat: 0, lookX: 0, lookY: 0 });
    this.weapon.group.rotation.y += dt * 0.25;
    for (const d of this.drones) {
      const ang = this.t * d.speed + d.phase;
      d.obj.position.set(Math.cos(ang) * d.radius, d.y + Math.sin(this.t * 1.1 + d.phase) * 0.25, Math.sin(ang) * d.radius);
      d.obj.rotation.y = -ang + Math.PI;
      for (let i = 0; i < d.rotors.length; i++) d.rotors[i].rotation.y += dt * 30 * (i % 2 ? 1 : -1);
    }
  }
}

// ---------------------------------------------------------------- training
export class TrainingScene {
  constructor(engine, deps) {
    this.engine = engine;
    this.deps = deps;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05080f);
    const q = engine.quality.preset;
    this.scene.fog = q.fog ? new THREE.Fog(0x0b1424, 18, 52) : null;

    this.room = buildTrainingRoom(this.scene, engine.quality);
    this.effects = new Effects(this.scene, engine.quality);
    this.weaponView = new WeaponView(engine.camera, q.detail);
    this.weaponView.setColor(deps.skinColor || 0x33e1ff);
    this.scene.add(engine.camera);

    this.combat = new Combat({
      scene: this.scene, camera: engine.camera, effects: this.effects,
      audio: deps.audio, haptics: deps.haptics, quality: engine.quality, save: deps.save,
      weaponView: this.weaponView, weaponId: deps.save.data.selectedWeapon || 'pulse',
      callbacks: deps.callbacks || {},
      net: deps.net || null, netRole: deps.netRole || null
    });
    this.combat.configure(this.room);
    this._netTimer = 0;
    this.remoteAvatar = null;

    this.player = new PlayerController(engine.camera, engine.canvas, {
      settings: deps.settings, colliders: this.room.colliders, bounds: this.room.bounds
    });
    this.player.onReload = () => this.combat.reload();
    this.player.onPause = () => deps.callbacks && deps.callbacks.onPause && deps.callbacks.onPause();
    this.player.onTrigger = (v) => this.combat.setTrigger(v);
  }

  enter() {
    this.engine.camera.position.set(0, 1.65, 10.2);
    this.player.reset(new THREE.Vector3(0, 1.65, 10.2));
    this.player.setEnabled(true);
    this.combat.start(this.deps.boosts || {});
    if (this.deps.net && this.deps.netRole) {
      const avatar = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.8, 6, 12), new THREE.MeshStandardMaterial({ color: 0x33e1ff, emissive: 0x0a3d4d, metalness: 0.7, roughness: 0.3 }));
      body.position.y = 0.9;
      avatar.add(body);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 24), new THREE.MeshBasicMaterial({ color: 0xff2d78, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      avatar.add(ring);
      avatar.visible = false;
      this.scene.add(avatar);
      this.remoteAvatar = avatar;
    }
    if (this.deps.audio) { this.deps.audio.resume(); this.deps.audio.startMusic(); }
  }

  exit() {
    this.player.setEnabled(false);
    this.combat.setTrigger(false);
    if (this.deps.audio) this.deps.audio.stopMusic();
    this.engine.camera.remove(this.weaponView.group);
    if (this.remoteAvatar) { this.scene.remove(this.remoteAvatar); this.remoteAvatar = null; }
  }

  update(dt) {
    this.player.update(dt);
    this.combat.update(dt, { playerPos: this.engine.camera.position });
    if (this.deps.net && this.deps.net.connected) {
      this._netTimer = (this._netTimer || 0) - dt;
      if (this._netTimer <= 0) {
        this._netTimer = 0.1;
        this.deps.net.sendPos(this.engine.camera.position, this.player.yaw);
      }
      const rp = this.deps.net.remotePos;
      if (this.remoteAvatar && rp) {
        this.remoteAvatar.visible = true;
        this.remoteAvatar.position.lerp(new THREE.Vector3(rp[0], rp[1] - 1.65, rp[2]), Math.min(1, dt * 8));
      }
    }
    this.weaponView.update(dt, {
      heat: this.combat.heat, moving: this.player.moving,
      lookX: this.player.lookDelta.x, lookY: this.player.lookDelta.y
    });
    this.effects.update(dt);
    if (this.deps.audio) this.deps.audio.setListener(this.engine.camera, THREE);
    if (this.deps.ui) this.deps.ui.updateHud(this.combat.hudState());
  }
}

// ---------------------------------------------------------------- AR arena
export class ARScene {
  constructor(engine, deps) {
    this.engine = engine;
    this.deps = deps;
    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.arena = new THREE.Group();
    this.arena.visible = false;
    this.scene.add(this.arena);
    this.scene.add(engine.camera);
    this.placed = false;
    this.trackingLost = false;
    this.lastHit = null;

    this.scene.add(new THREE.HemisphereLight(0xd8ecff, 0x101820, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(2, 6, 2);
    this.scene.add(sun);

    this.ring = new THREE.Mesh(new THREE.RingGeometry(2.7, 2.85, 64), new THREE.MeshBasicMaterial({ color: 0x33e1ff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.arena.add(this.ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.7, 48), new THREE.MeshBasicMaterial({ color: 0x0a2a38, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.001;
    this.arena.add(disc);
    for (let i = 0; i < 12; i++) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.04), new THREE.MeshBasicMaterial({ color: 0xff2d78, transparent: true, opacity: 0.6 }));
      tick.rotation.x = -Math.PI / 2;
      const a = (i / 12) * Math.PI * 2;
      tick.position.set(Math.cos(a) * 2.77, 0.002, Math.sin(a) * 2.77);
      tick.rotation.z = -a;
      this.arena.add(tick);
    }

    this.effects = new Effects(this.scene, engine.quality);
    this.weaponView = new WeaponView(engine.camera, engine.quality.preset.detail);
    this.weaponView.setColor(deps.skinColor || 0x33e1ff);

    this.ar = new ARManager(engine, deps.settings, {
      onPlace: (pos, anchors) => this.onPlaced(pos, anchors),
      onEnd: () => this.onSessionEnd(),
      onTrackingLost: () => this.onTrackingLost()
    });

    this.combat = new Combat({
      scene: this.scene, camera: engine.camera, effects: this.effects,
      audio: deps.audio, haptics: deps.haptics, quality: engine.quality, save: deps.save,
      weaponView: this.weaponView, weaponId: deps.save.data.selectedWeapon || 'pulse',
      callbacks: deps.callbacks || {}
    });
  }

  async begin(hudRoot) {
    await this.ar.start(this.scene, hudRoot);
    return this.ar.capabilities;
  }

  onPlaced(pos) {
    this.placed = true;
    this.arena.visible = true;
    this.arena.position.copy(pos);
    const half = 3.0;
    const bounds = new THREE.Box3(
      new THREE.Vector3(pos.x - half, pos.y + 0.35, pos.z - half),
      new THREE.Vector3(pos.x + half, pos.y + 2.6, pos.z + half)
    );
    const spawnPoints = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      spawnPoints.push(new THREE.Vector3(pos.x + Math.cos(a) * 2.3, pos.y + 1.2 + Math.random() * 0.9, pos.z + Math.sin(a) * 2.3));
    }
    this.combat.configure({ bounds, obstacles: [], collisionMeshes: [], spawnPoints, groundY: pos.y });
    this.combat.start(this.deps.boosts || {});
    if (this.deps.audio) { this.deps.audio.resume(); this.deps.audio.startMusic(); }
    if (this.deps.ui) this.deps.ui.arHint('');
  }

  onTrackingLost() {
    if (this.trackingLost) return;
    this.trackingLost = true;
    if (this.deps.ui) this.deps.ui.arHint('فقدنا التتبع — حرّك الموبايل ببطء ناحية الأرض من تاني.');
    setTimeout(() => { this.trackingLost = false; }, 4000);
  }

  onSessionEnd() {
    if (this.deps.onSessionEnd) this.deps.onSessionEnd();
  }

  updateXR(frame) {
    const res = this.ar.update(frame);
    if (!res) return;
    if (this.ar.depth && res.depthPoints && res.depthPoints.length) {
      this.combat.obstacles = res.depthPoints;
    }
    if (this.deps.ui && this.ar.session) {
      this.deps.ui.arScanInfo(this.ar.scanInfo);
      if (!this.placed && this.ar._lastHit) this.deps.ui.arHint('لقينا سطح — دوس «ثبّت الساحة هنا».');
    }
  }

  enter() { this.arena.visible = false; this.placed = false; }

  exit() {
    if (this.deps.audio) this.deps.audio.stopMusic();
    this.engine.camera.remove(this.weaponView.group);
    this.ar.end();
  }

  update(dt) {
    this.combat.update(dt, { playerPos: this.engine.camera.position });
    this.weaponView.update(dt, { heat: this.combat.heat, moving: false, lookX: 0, lookY: 0 });
    this.effects.update(dt);
    if (this.deps.audio) this.deps.audio.setListener(this.engine.camera, THREE);
    if (this.deps.ui) this.deps.ui.updateHud(this.combat.hudState());
  }
}
