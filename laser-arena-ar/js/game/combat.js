// Combat — shared battle systems used by both the training arena and the AR arena:
// wave manager, drone spawner, hit detection, projectiles, player health, score.
import * as THREE from '../vendor/three.module.js?b=20261216063540';
import { Drone, DRONE_TYPES } from './drone.js?b=20261216063540';
import { WEAPON_DEFS } from './weapon.js?b=20261216063540';

export function waveComposition(n) {
  const list = [];
  const scouts = Math.min(9, 2 + Math.floor(n * 0.75));
  const attacks = n >= 3 ? Math.min(7, 1 + Math.floor((n - 2) * 0.6)) : 0;
  const heavies = n >= 5 ? Math.min(4, 1 + Math.floor((n - 4) * 0.45)) : 0;
  for (let i = 0; i < scouts; i++) list.push('scout');
  for (let i = 0; i < attacks; i++) list.push('attack');
  for (let i = 0; i < heavies; i++) list.push('heavy');
  if (n % 5 === 0) list.push('boss');
  return list;
}

export function waveScale(n) { return 1 + (n - 1) * 0.13; }
export function waveSpeedScale(n) { return 1 + (n - 1) * 0.035; }

export class Combat {
  constructor(opts) {
    this.scene = opts.scene;
    this.camera = opts.camera;
    this.effects = opts.effects;
    this.audio = opts.audio;
    this.haptics = opts.haptics;
    this.quality = opts.quality;
    this.save = opts.save;
    this.callbacks = opts.callbacks || {};
    this.weaponView = opts.weaponView || null;
    this.weaponId = opts.weaponId || 'pulse';
    this.net = opts.net || null;
    this.netRole = opts.netRole || null;
    this._netTimer = 0;
    this._remoteAvatar = null;
    this.skinColor = opts.skinColor || 0x33e1ff;

    this.drones = [];
    this.pool = [];
    this.projectiles = [];
    this.spawnQueue = [];
    this.wave = 0;
    this.state = 'idle'; // idle | intermission | active | over
    this.intermission = 0;
    this.spawnTimer = 0;
    this.score = 0;
    this.kills = 0;
    this.coinsEarned = 0;
    this.time = 0;
    this.trigger = false;
    this.raycaster = new THREE.Raycaster();
    this._center = new THREE.Vector2(0, 0);
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._muzzle = new THREE.Vector3();
    this._hudDirty = true;
    this.player = { health: 100, maxHealth: 100, shield: 50, maxShield: 50, regenDelay: 0, alive: true };
    this._buildProjectiles();
    this.applyWeapon(this.weaponId);
  }

  configure(world) {
    this.bounds = world.bounds;
    this.obstacles = world.obstacles || [];
    this.collisionMeshes = world.collisionMeshes || [];
    this.spawnPoints = world.spawnPoints || [];
    this.groundY = world.groundY || 0;
    this.world = world;
  }

  applyWeapon(id) {
    const def = WEAPON_DEFS[id] || WEAPON_DEFS.pulse;
    this.weaponId = id;
    this.weapon = def;
    const st = this.save.stats();
    this.magSize = Math.round(def.mag * st.magMul);
    this.ammo = this.magSize;
    this.reloading = false;
    this.reloadT = 0;
    this.cooldown = 0;
    this.heat = 0;
    this.overheated = false;
    if (this.weaponView) this.weaponView.setWeapon(def);
    this._hudDirty = true;
  }

  _buildProjectiles() {
    const geo = new THREE.SphereGeometry(0.075, 10, 8);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff7733, transparent: true, opacity: 0.95 });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      const glowMat = new THREE.SpriteMaterial({ color: 0xff9955, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
      const sprite = new THREE.Sprite(glowMat);
      sprite.scale.set(0.45, 0.45, 0.45);
      m.add(sprite);
      this.projectiles.push({ mesh: m, active: false, vel: new THREE.Vector3(), life: 0, dmg: 0 });
    }
  }

  start(boosts) {
    boosts = boosts || {};
    if (this.netRole === 'guest') {
      const st0 = this.save.stats();
      this.player.maxHealth = 100;
      this.player.health = 100;
      this.player.maxShield = 50 + st0.bonusShield;
      this.player.shield = this.player.maxShield;
      this.player.alive = true;
      this.player.regenDelay = 0;
      this.ammo = this.magSize;
      this.score = 0; this.kills = 0; this.coinsEarned = 0;
      this.state = 'active';
      this.spawnQueue = [];
      this._clearDrones();
      this._hudDirty = true;
      if (this.callbacks.onState) this.callbacks.onState('running');
      return;
    }
    const st = this.save.stats();
    this.player.maxHealth = 100;
    this.player.health = boosts.repair ? 100 : 100;
    this.player.maxShield = 50 + st.bonusShield + (boosts.shield ? 50 : 0);
    this.player.shield = this.player.maxShield;
    this.player.alive = true;
    this.player.regenDelay = 0;
    if (boosts.ammo) this.magSize = Math.round(this.magSize * 2);
    this.ammo = this.magSize;
    this.score = 0; this.kills = 0; this.coinsEarned = 0; this.wave = 0;
    this.state = 'intermission';
    this.intermission = 3.2;
    this.spawnQueue = [];
    this._clearDrones();
    this._hudDirty = true;
    if (this.callbacks.onState) this.callbacks.onState('running');
  }

  _clearDrones() {
    for (const d of this.drones) {
      if (this.audio) this.audio.removeEngine(d.id);
      d.dispose(this.scene);
    }
    this.drones = [];
    for (const p of this.projectiles) { p.active = false; p.mesh.visible = false; }
  }

  _spawnDrone(type) {
    let drone = this.pool.find((d) => d.type === type && !d.enabled);
    const detail = this.quality.preset.detail;
    if (!drone) {
      drone = new Drone(type, { scene: this.scene, detail, lights: !!this.quality.preset.droneLights });
      this.pool.push(drone);
    } else {
      drone.group.visible = true;
    }
    const pts = this.spawnPoints.length ? this.spawnPoints : [new THREE.Vector3(0, 2, -6)];
    const base = pts[Math.floor(Math.random() * pts.length)];
    const pos = base.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 1.6));
    if (this.bounds) {
      pos.x = THREE.MathUtils.clamp(pos.x, this.bounds.min.x + 0.8, this.bounds.max.x - 0.8);
      pos.y = THREE.MathUtils.clamp(pos.y, this.bounds.min.y + 1.0, this.bounds.max.y - 0.4);
      pos.z = THREE.MathUtils.clamp(pos.z, this.bounds.min.z + 0.8, this.bounds.max.z - 0.8);
    }
    drone.spawn(pos, waveScale(this.wave) * (type === 'boss' ? 1 : 1));
    drone.speed *= waveSpeedScale(this.wave);
    this.drones.push(drone);
    if (this.audio) this.audio.addEngine(drone.id, drone.position);
    return drone;
  }

  startWave(n) {
    this.wave = n;
    this.state = 'active';
    const comp = waveComposition(n);
    this.spawnQueue = comp.slice();
    this.spawnTimer = 0.2;
    this.coinsEarned += 0;
    if (this.audio) this.audio.play('wave');
    if (this.callbacks.onWave) this.callbacks.onWave(n, comp.includes('boss'));
    this._hudDirty = true;
  }

  get aliveDrones() { return this.drones.filter((d) => d.alive).length; }
  get pendingEnemies() { return this.aliveDrones + this.spawnQueue.length; }

  fire() {
    if (this.state !== 'active' || !this.player.alive) return false;
    if (this.reloading || this.overheated || this.cooldown > 0) return false;
    if (this.ammo <= 0) { this.reload(); return false; }
    const def = this.weapon;
    this.ammo -= 1;
    this.cooldown = 60 / def.rpm;
    this.heat = Math.min(1.2, this.heat + def.heat);
    if (this.heat >= 1) this.overheated = true;
    if (this.audio) this.audio.play('laser', { pitch: 1200 + Math.random() * 300 });
    if (this.haptics) this.haptics.fire();
    if (this.weaponView) this.weaponView.kick(1);

    // ray from the exact screen centre
    this.raycaster.setFromCamera(this._center, this.camera);
    const ray = this.raycaster.ray;
    let envDist = Infinity;
    if (this.collisionMeshes && this.collisionMeshes.length) {
      const hits = this.raycaster.intersectObjects(this.collisionMeshes, false);
      if (hits.length) envDist = hits[0].distance;
    }
    // drone sphere tests, nearest first
    const candidates = [];
    for (const d of this.drones) {
      if (!d.alive) continue;
      const toC = this._v1.subVectors(d.position, ray.origin);
      const proj = toC.dot(ray.direction);
      if (proj <= 0) continue;
      const closest = this._v2.copy(ray.direction).multiplyScalar(proj).add(ray.origin);
      const dist = closest.distanceTo(d.position);
      if (dist <= d.radius * 1.15) candidates.push({ drone: d, dist: proj, point: closest.clone() });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const shots = def.pierce ? 2 : 1;
    const st = this.save.stats();
    const dmg = def.dmg * st.damageMul;
    let hitAny = false;
    let killedAny = false;
    let count = 0;
    for (const c of candidates) {
      if (count >= shots) break;
      if (c.dist > envDist) break;
      count++;
      hitAny = true;
      let killed = false;
      if (this.netRole === 'guest' && this.net) {
        // host owns drone health: report the hit and show local feedback only
        this.net.send({ t: 'hit', i: c.drone.id, d: Math.round(dmg) });
        c.drone.flash = 0.12;
        if (this.effects) this.effects.spawnSparks(c.point, null, 10, new THREE.Color(0xffd7a0), 3.4);
      } else {
        killed = c.drone.takeDamage(dmg, c.point, { effects: this.effects });
      }
      if (this.audio) this.audio.play('hit');
      if (killed) {
        killedAny = true;
        this._onDroneKilled(c.drone, c.point);
      }
      if (!def.pierce) break;
    }
    // tracer + impact
    const muzzle = this.weaponView ? this.weaponView.getMuzzleWorld(this._muzzle) : this.camera.position.clone();
    let end;
    if (hitAny && candidates[0] && candidates[0].dist <= envDist) end = candidates[0].point;
    else if (envDist < Infinity) end = ray.origin.clone().addScaledVector(ray.direction, envDist);
    else end = ray.origin.clone().addScaledVector(ray.direction, 45);
    this.effects.tracer(muzzle, end, def.color, def.pierce ? 2.2 : 1);
    if (!hitAny && envDist < Infinity) {
      this.effects.spawnSparks(end, ray.direction.clone().negate(), 8, new THREE.Color(0x9fe8ff), 2.2);
    }
    if (this.callbacks.onHit) this.callbacks.onHit(killedAny, hitAny);
    if (this.ammo <= 0) this.reload();
    this._hudDirty = true;
    return true;
  }

  _onDroneKilled(drone, point) {
    const def = DRONE_TYPES[drone.type];
    this.kills += 1;
    this.score += Math.round(def.score * (1 + (this.wave - 1) * 0.12));
    const coins = Math.round(def.coins * (1 + (this.wave - 1) * 0.1));
    this.coinsEarned += coins;
    this.effects.blast(drone.position.clone(), drone.type === 'boss' ? 3.4 : 1.6, drone.type === 'boss' ? 0xff5566 : 0xffb35c);
    if (this.audio) { this.audio.play('kill'); this.audio.play('explosion'); this.audio.removeEngine(drone.id); }
    if (this.haptics) { this.haptics.destroy(); if (drone.type === 'boss') this.haptics.explosion(); }
    if (this.callbacks.onKill) this.callbacks.onKill(drone, def, coins);
    this._hudDirty = true;
  }

  reload() {
    if (this.reloading || this.ammo >= this.magSize || this.state === 'over') return;
    const st = this.save.stats();
    this.reloadT = this.weapon.reload * st.reloadMul;
    this.reloading = true;
    this.reloadTotal = this.reloadT;
    if (this.audio) this.audio.play('reload');
    if (this.haptics) this.haptics.reload();
    if (this.weaponView) this.weaponView.startReload(this.reloadT);
    this._hudDirty = true;
  }

  _fireEnemyProjectile(origin, dir, dmg, color) {
    const p = this.projectiles.find((x) => !x.active);
    if (!p) return;
    p.active = true;
    p.life = 3.2;
    p.dmg = dmg;
    p.mesh.position.copy(origin);
    p.mesh.material.color.setHex(color);
    p.mesh.children[0].material.color.setHex(color);
    p.mesh.visible = true;
    p.vel.copy(dir).multiplyScalar(9.5);
  }

  damagePlayer(amount) {
    if (!this.player.alive) return;
    let dmg = amount;
    if (this.player.shield > 0) {
      const absorbed = Math.min(this.player.shield, dmg);
      this.player.shield -= absorbed;
      dmg -= absorbed;
    }
    this.player.health = Math.max(0, this.player.health - dmg);
    this.player.regenDelay = 6;
    if (this.audio) this.audio.play('hit');
    if (this.haptics) this.haptics.damage();
    if (this.callbacks.onPlayerHit) this.callbacks.onPlayerHit(amount);
    if (this.player.health <= 0) this._gameOver();
    this._hudDirty = true;
  }

  _gameOver() {
    if (this.state === 'over') return;
    this.state = 'over';
    this.player.alive = false;
    if (this.audio) { this.audio.play('gameover'); this.audio.stopMusic(); }
    for (const d of this.drones) if (this.audio) this.audio.removeEngine(d.id);
    const best = Math.max(this.save.data.bestWave, this.wave);
    this.save.data.bestWave = best;
    this.save.data.bestScore = Math.max(this.save.data.bestScore || 0, this.score);
    this.save.data.totalKills = (this.save.data.totalKills || 0) + this.kills;
    this.save.addCoins(this.coinsEarned);
    const leveled = this.save.addXp(Math.round(this.score / 10) + this.kills * 4);
    if (this.callbacks.onGameOver) {
      this.callbacks.onGameOver({
        score: this.score, wave: this.wave, kills: this.kills, coins: this.coinsEarned,
        leveled, level: this.save.data.level
      });
    }
  }

  update(dt, ctx) {
    this.time += dt;
    if (this.state === 'over' || this.state === 'idle') {
      for (const d of this.drones) if (d.alive) d.update(dt, this._droneCtx(ctx));
      this._updateProjectiles(dt, ctx);
      return;
    }

    // weapon timers
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.heat = Math.max(0, this.heat - dt * 0.36);
    if (this.overheated && this.heat < 0.35) this.overheated = false;
    if (this.reloading) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        this.reloading = false;
        this.ammo = this.magSize;
        if (this.weaponView) this.weaponView.cancelReload();
        this._hudDirty = true;
      }
    }
    // shield regen
    if (this.player.regenDelay > 0) this.player.regenDelay -= dt;
    else if (this.player.shield < this.player.maxShield) {
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + dt * 6);
      this._hudDirty = true;
    }

    // network: host broadcasts the arena, guest receives it
    if (this.net && this.netRole === 'host' && this.net.connected) {
      this._netTimer -= dt;
      if (this._netTimer <= 0) {
        this._netTimer = 0.1;
        this.net.broadcastWorld({
          w: this.wave, s: this.score, k: this.kills,
          over: this.state === 'over',
          drones: this.drones.filter((d) => d.enabled && d.alive).map((d) => ({
            i: d.id, t: d.type, hp: Math.round(d.hp), mhp: Math.round(d.maxHp),
            p: [+d.position.x.toFixed(2), +d.position.y.toFixed(2), +d.position.z.toFixed(2)]
          }))
        });
      }
    }
    if (this.netRole === 'guest') {
      this._updateGuest(dt);
      return;
    }

    // waves
    if (this.state === 'intermission') {
      this.intermission -= dt;
      if (this.intermission <= 0) this.startWave(this.wave + 1);
    } else if (this.state === 'active') {
      const maxAlive = this.quality.preset.maxEnemies;
      this.spawnTimer -= dt;
      if (this.spawnQueue.length && this.spawnTimer <= 0 && this.aliveDrones < maxAlive) {
        const type = this.spawnQueue.shift();
        this._spawnDrone(type);
        this.spawnTimer = type === 'boss' ? 1.6 : 0.55 + Math.random() * 0.5;
      }
      if (!this.spawnQueue.length && this.aliveDrones === 0) {
        const bonus = 25 + this.wave * 10;
        this.coinsEarned += bonus;
        this.score += bonus * 2;
        if (this.callbacks.onWaveCleared) this.callbacks.onWaveCleared(this.wave, bonus);
        this.state = 'intermission';
        this.intermission = 6;
        this._hudDirty = true;
      }
    }

    // trigger
    if (this.trigger && (this.weapon.auto || !this._firedThisPress)) {
      if (this.fire()) this._firedThisPress = true;
    }

    const dctx = this._droneCtx(ctx);
    for (const d of this.drones) {
      if (!d.enabled) continue;
      d.update(dt, dctx);
      if (this.audio) this.audio.updateEngine(d.id, d.position, d.alive);
      if (!d.alive && d.dying > 0.6 && this.audio) this.audio.removeEngine(d.id);
    }
    this._updateProjectiles(dt, ctx);
  }

  _droneCtx(ctx) {
    return {
      playerPos: ctx.playerPos,
      obstacles: this.obstacles,
      bounds: this.bounds,
      groundY: this.groundY,
      time: this.time,
      effects: this.effects,
      fireProjectile: (o, dir, dmg, color) => this._fireEnemyProjectile(o, dir, dmg, color)
    };
  }

  _updateProjectiles(dt, ctx) {
    const playerPos = ctx.playerPos;
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const pos = p.mesh.position;
      if (p.life <= 0 || pos.y < this.groundY - 0.2 || (this.bounds && !this.bounds.containsPoint(pos) && pos.distanceTo(playerPos) > 1)) {
        p.active = false; p.mesh.visible = false; continue;
      }
      if (pos.distanceTo(playerPos) < 0.55) {
        p.active = false; p.mesh.visible = false;
        this.damagePlayer(p.dmg);
        this.effects.spawnSparks(pos.clone(), null, 14, new THREE.Color(0xff6a4d), 3.2);
      }
    }
  }

  applyRemoteWorld(msg) {
    if (!msg) return;
    this.wave = msg.w || 1;
    this.score = msg.s || 0;
    const seen = new Set();
    for (const d of (msg.drones || [])) {
      seen.add(d.i);
      let drone = this.drones.find((x) => x.id === d.i);
      if (!drone) {
        drone = new Drone(d.t, { scene: this.scene, detail: this.quality.preset.detail, id: d.i, lights: false });
        drone.mirror = true;
        drone.spawn(new THREE.Vector3(d.p[0], d.p[1], d.p[2]), 1);
        this.drones.push(drone);
      }
      drone.targetPos = new THREE.Vector3(d.p[0], d.p[1], d.p[2]);
      drone.hp = d.hp;
      drone.maxHp = d.mhp || drone.maxHp;
      const frac = Math.max(0, drone.hp / drone.maxHp);
      drone.bar.visible = frac < 0.999;
      drone.bar.scale.x = 0.62 * Math.max(0.08, frac);
    }
    for (const drone of this.drones) {
      if (!seen.has(drone.id) && drone.alive) {
        drone.alive = false;
        drone.dying = 0.001;
        this.effects.blast(drone.position.clone(), 1.4, 0xffb35c);
        if (this.audio) { this.audio.play('explosion'); this.audio.removeEngine(drone.id); }
      }
    }
    this.drones = this.drones.filter((d) => d.enabled);
    if (msg.over && this.state !== 'over') this._gameOver();
    this._hudDirty = true;
  }

  applyRemoteHit(msg) {
    if (!msg || !msg.i) return;
    const drone = this.drones.find((d) => d.id === msg.i && d.alive);
    if (!drone) return;
    const dmg = Math.max(1, Math.min(200, Number(msg.d) || 10));
    const killed = drone.takeDamage(dmg, drone.position.clone(), { effects: this.effects });
    if (killed) this._onDroneKilled(drone, drone.position.clone());
  }

  _updateGuest(dt) {
    const ctx = { playerPos: this.camera.position };
    const dctx = this._droneCtx(ctx);
    for (const d of this.drones) {
      if (!d.enabled) continue;
      d.update(dt, dctx);
      if (this.audio) this.audio.updateEngine(d.id, d.position, d.alive);
    }
    this._updateProjectiles(dt, ctx);
  }

  setTrigger(v) {
    if (v && !this.trigger) this._firedThisPress = false;
    this.trigger = !!v;
  }

  hudState() {
    return {
      ammo: this.ammo, mag: this.magSize, reloading: this.reloading,
      health: Math.round(this.player.health), maxHealth: this.player.maxHealth,
      shield: Math.round(this.player.shield), maxShield: this.player.maxShield,
      score: this.score, wave: this.wave, enemies: this.pendingEnemies,
      heat: Math.min(1, this.heat), weapon: this.weapon.name, overheated: this.overheated,
      state: this.state, intermission: Math.max(0, this.intermission)
    };
  }

  debugState() {
    return {
      state: this.state, wave: this.wave, alive: this.aliveDrones, pending: this.pendingEnemies,
      score: this.score, kills: this.kills, ammo: this.ammo, mag: this.magSize,
      health: this.player.health, shield: this.player.shield, reloading: this.reloading,
      drones: this.drones.filter((d) => d.enabled).map((d) => ({
        type: d.type, alive: d.alive, hp: Math.round(d.hp),
        pos: [d.position.x.toFixed(2), d.position.y.toFixed(2), d.position.z.toFixed(2)]
      }))
    };
  }
}
