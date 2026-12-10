// KHARAB — player, weapon view model, enemies
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { settings } from './quality.js';

const V = (x,y,z)=>new THREE.Vector3(x,y,z);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------------------------------------------------------------- input */
export class Input {
  constructor(dom){
    this.dom = dom;
    this.keys = {};
    this.move = {x:0, y:0};      // x = strafe, y = forward
    this.look = {dx:0, dy:0};
    this.fire = false;
    this.firePressed = false;
    this.reloadPressed = false;
    this.jumpPressed = false;
    this.crouch = false;
    this.aim = false;
    this.sprint = false;
    this.touchMode = false;

    addEventListener('keydown', e=>{
      this.keys[e.code] = true;
      if(e.code === 'KeyR') this.reloadPressed = true;
      if(e.code === 'Space'){ this.jumpPressed = true; e.preventDefault(); }
      if(e.code === 'KeyC') this.crouch = !this.crouch;
      if(e.code === 'ShiftLeft') this.sprint = true;
    });
    addEventListener('keyup', e=>{
      this.keys[e.code] = false;
      if(e.code === 'ShiftLeft') this.sprint = false;
    });
    addEventListener('mousemove', e=>{
      if(document.pointerLockElement === dom){
        this.look.dx += e.movementX;
        this.look.dy += e.movementY;
      }
    });
    addEventListener('mousedown', e=>{
      if(document.pointerLockElement !== dom) return;
      if(e.button === 0){ this.fire = true; this.firePressed = true; }
      if(e.button === 2) this.aim = true;
    });
    addEventListener('mouseup', e=>{
      if(e.button === 0) this.fire = false;
      if(e.button === 2) this.aim = false;
    });
    addEventListener('contextmenu', e=>e.preventDefault());

    // ---- touch ----
    const stick = document.getElementById('stick');
    const knob = stick ? stick.querySelector('i') : null;
    const touch = document.getElementById('touch');
    let stickId = null, stickOrigin = {x:0,y:0}, lookId = null, lookLast = {x:0,y:0};
    const onStart = (e)=>{
      for(const t of e.changedTouches){
        const el = document.elementFromPoint(t.clientX, t.clientY);
        if(el && el.classList && el.classList.contains('tbtn')) continue;
        if(t.clientX < innerWidth*0.45 && stickId === null){
          stickId = t.identifier;
          stickOrigin = {x:t.clientX, y:t.clientY};
          if(stick){
            stick.style.display = 'block';
            stick.style.left = (t.clientX-59)+'px';
            stick.style.top = (t.clientY-59)+'px';
          }
        } else if(lookId === null){
          lookId = t.identifier; lookLast = {x:t.clientX, y:t.clientY};
        }
      }
    };
    const onMove = (e)=>{
      for(const t of e.changedTouches){
        if(t.identifier === stickId){
          let dx = t.clientX - stickOrigin.x, dy = t.clientY - stickOrigin.y;
          const len = Math.hypot(dx,dy) || 1, max = 52;
          const k = len > max ? max/len : 1;
          dx *= k; dy *= k;
          this.move.x = dx/max; this.move.y = -dy/max;
          if(knob) knob.style.transform = `translate(${dx}px,${dy}px)`;
          this.touchMode = true;
        } else if(t.identifier === lookId){
          this.look.dx += (t.clientX - lookLast.x)*1.35;
          this.look.dy += (t.clientY - lookLast.y)*1.35;
          lookLast = {x:t.clientX, y:t.clientY};
          this.touchMode = true;
        }
      }
    };
    const onEnd = (e)=>{
      for(const t of e.changedTouches){
        if(t.identifier === stickId){
          stickId = null; this.move.x = 0; this.move.y = 0;
          if(stick) stick.style.display = 'none';
          if(knob) knob.style.transform = '';
        }
        if(t.identifier === lookId) lookId = null;
      }
    };
    if(touch){
      touch.addEventListener('touchstart', onStart, {passive:true});
      touch.addEventListener('touchmove', onMove, {passive:true});
      touch.addEventListener('touchend', onEnd, {passive:true});
      touch.addEventListener('touchcancel', onEnd, {passive:true});
    }
    const bind = (id, down, up)=>{
      const el = document.getElementById(id); if(!el) return;
      el.addEventListener('touchstart', e=>{ e.preventDefault(); down(); }, {passive:false});
      el.addEventListener('touchend', e=>{ e.preventDefault(); if(up) up(); }, {passive:false});
      el.addEventListener('mousedown', e=>{ e.preventDefault(); down(); });
      el.addEventListener('mouseup', e=>{ e.preventDefault(); if(up) up(); });
    };
    bind('btnFire', ()=>{ this.fire = true; this.firePressed = true; }, ()=>{ this.fire = false; });
    bind('btnReload', ()=>{ this.reloadPressed = true; });
    bind('btnJump', ()=>{ this.jumpPressed = true; });
    bind('btnCrouch', ()=>{ this.crouch = !this.crouch; });
  }

  desktopAxes(){
    let f = 0, s = 0;
    if(this.keys['KeyW'] || this.keys['ArrowUp']) f += 1;
    if(this.keys['KeyS'] || this.keys['ArrowDown']) f -= 1;
    if(this.keys['KeyD'] || this.keys['ArrowRight']) s += 1;
    if(this.keys['KeyA'] || this.keys['ArrowLeft']) s -= 1;
    return {x:s, y:f};
  }
  axes(){
    const d = this.desktopAxes();
    if(Math.abs(d.x)+Math.abs(d.y) > 0) return d;
    return this.move;
  }
  consumeLook(){ const l = {dx:this.look.dx, dy:this.look.dy}; this.look.dx = 0; this.look.dy = 0; return l; }
  consumeFlags(){
    const f = {fire:this.firePressed, reload:this.reloadPressed, jump:this.jumpPressed};
    this.firePressed = false; this.reloadPressed = false; this.jumpPressed = false;
    return f;
  }
}

/* ---------------------------------------------------------------- player */
export class Player {
  constructor(camera, world){
    this.camera = camera;
    this.world = world;
    this.pos = V(0, 0, 60);
    this.vel = V(0,0,0);
    this.yaw = Math.PI; this.pitch = 0;
    this.height = 1.72;
    this.crouching = false;
    this.onGround = true;
    this.health = 100;
    this.alive = true;
    this.radius = 0.36;
    this.bobT = 0;
    this.bobAmt = 0;
    this.shake = 0;
    this.speedMul = 1;
  }
  spawn(p){
    this.pos.set(p.x, 0, p.z);
    this.yaw = p.yaw !== undefined ? p.yaw : Math.PI;
    this.pitch = 0; this.vel.set(0,0,0);
    this.health = 100; this.alive = true;
  }
  get eye(){ return this.pos.y + (this.crouching ? 1.12 : this.height); }
  look(dx, dy){
    const s = (settings.sens/100) * 0.0022;
    this.yaw -= dx * s;
    this.pitch = clamp(this.pitch - dy * s, -1.45, 1.45);
  }
  forward(){ return V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  dir(){
    const cp = Math.cos(this.pitch);
    return V(-Math.sin(this.yaw)*cp, Math.sin(this.pitch), -Math.cos(this.yaw)*cp);
  }
  update(dt, input){
    if(!this.alive) return;
    this.crouching = input.crouch;
    const ax = input.axes();
    const fwd = this.forward();
    const right = V(fwd.z, 0, -fwd.x);
    const sprint = input.sprint || (Math.hypot(ax.x, ax.y) > 0.85 && !this.crouching);
    const base = this.crouching ? 2.4 : (sprint ? 6.4 : 4.3);
    const wish = V(
      fwd.x*ax.y + right.x*ax.x,
      0,
      fwd.z*ax.y + right.z*ax.x
    );
    if(wish.lengthSq() > 0) wish.normalize();
    const accel = this.onGround ? 14 : 4;
    this.vel.x += (wish.x*base*this.speedMul - this.vel.x) * Math.min(1, accel*dt);
    this.vel.z += (wish.z*base*this.speedMul - this.vel.z) * Math.min(1, accel*dt);

    if(input.consumeFlags().jump && this.onGround && !this.crouching){
      this.vel.y = 5.6; this.onGround = false;
    }
    this.vel.y -= 17*dt;
    this.pos.x += this.vel.x*dt;
    this.pos.z += this.vel.z*dt;
    this.pos.y += this.vel.y*dt;
    if(this.pos.y <= 0){ this.pos.y = 0; this.vel.y = 0; this.onGround = true; }
    this.world.resolveCircle(this.pos, this.radius);

    // head bob
    const spd = Math.hypot(this.vel.x, this.vel.z);
    this.bobT += dt * spd * 2.1;
    const targetBob = (spd > 0.6 && this.onGround && !settings.reduceMotion) ? Math.min(spd/6.4, 1) : 0;
    this.bobAmt += (targetBob - this.bobAmt) * Math.min(1, dt*6);
    this.shake = Math.max(0, this.shake - dt*3.2);

    const bobY = Math.sin(this.bobT*2)*0.035*this.bobAmt;
    const bobX = Math.cos(this.bobT)*0.03*this.bobAmt;
    const sh = settings.reduceMotion ? 0 : this.shake;
    this.camera.position.set(
      this.pos.x + bobX + (Math.random()-.5)*sh*0.1,
      this.eye + bobY + (Math.random()-.5)*sh*0.1,
      this.pos.z
    );
    this.camera.rotation.set(this.pitch + (Math.random()-.5)*sh*0.02, this.yaw, 0, 'YXZ');
  }
  hurt(n){
    if(!this.alive) return;
    this.health = Math.max(0, this.health - n);
    this.shake = Math.min(1.4, this.shake + n*0.05);
    if(this.health <= 0) this.alive = false;
  }
}

/* ---------------------------------------------------------------- weapon */
export class Weapon {
  constructor(camera, gltf, opts={}){
    this.camera = camera;
    this.root = new THREE.Group();
    const model = gltf.scene || gltf;
    // normalise size + orientation
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const long = Math.max(size.x, size.y, size.z);
    const s = 0.62 / long;
    model.scale.setScalar(s);
    const box2 = new THREE.Box3().setFromObject(model);
    const c = box2.getCenter(new THREE.Vector3());
    model.position.sub(c); // center at origin
    // orient: longest axis along -Z
    if(size.x >= size.y && size.x >= size.z) model.rotation.y = Math.PI/2;
    else if(size.y >= size.z) model.rotation.x = -Math.PI/2;
    const wrap = new THREE.Group(); wrap.add(model);
    wrap.traverse(n=>{ if(n.isMesh){ n.castShadow = false; n.receiveShadow = false; n.frustumCulled = false; } });
    this.model = wrap;
    this.root.add(wrap);

    this.base = V(0.20, -0.155, -0.52);
    this.adsBase = V(0, -0.075, -0.42);
    this.root.position.copy(this.base);
    this.root.rotation.set(0, 0.13, 0);
    camera.add(this.root);

    // muzzle flash
    const cvs = document.createElement('canvas'); cvs.width = cvs.height = 64;
    const g = cvs.getContext('2d').createRadialGradient(32,32,1,32,32,32);
    g.addColorStop(0,'rgba(255,240,190,1)'); g.addColorStop(.4,'rgba(255,160,50,.8)'); g.addColorStop(1,'rgba(255,80,0,0)');
    const ctx = cvs.getContext('2d'); ctx.fillStyle = g; ctx.fillRect(0,0,64,64);
    const tex = new THREE.CanvasTexture(cvs);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, blending: THREE.AdditiveBlending, transparent:true, depthWrite:false}));
    this.flash.scale.setScalar(0.42); this.flash.visible = false;
    this.flash.position.set(0.10, -0.12, -0.92);
    camera.add(this.flash);
    this.flashLight = new THREE.PointLight(0xffb060, 0, 12, 2);
    camera.add(this.flashLight);

    this.magSize = opts.mag || 10;
    this.ammo = this.magSize;
    this.reserve = 60;
    this.fireDelay = opts.fireDelay || 0.42;
    this.reloadTime = 2.0;
    this.cooldown = 0;
    this.reloading = 0;
    this.recoil = 0;
    this.sway = {x:0, y:0};
    this.ads = 0;
    this.flashT = 0;
    this.bobT = 0;
  }

  get canFire(){ return this.cooldown <= 0 && this.reloading <= 0 && this.ammo > 0; }

  fire(){
    this.ammo--;
    this.cooldown = this.fireDelay;
    this.recoil = 1;
    this.flashT = 0.055;
    this.flash.visible = true;
    this.flash.material.rotation = Math.random()*6.28;
    this.flash.scale.setScalar(0.34 + Math.random()*0.2);
    this.flashLight.intensity = 9;
    return true;
  }
  startReload(){
    if(this.reloading > 0 || this.ammo === this.magSize || this.reserve <= 0) return;
    this.reloading = this.reloadTime;
  }
  update(dt, player, input){
    this.cooldown = Math.max(0, this.cooldown - dt);
    if(this.reloading > 0){
      this.reloading -= dt;
      if(this.reloading <= 0){
        const need = this.magSize - this.ammo;
        const take = Math.min(need, this.reserve);
        this.ammo += take; this.reserve -= take;
      }
    }
    this.ads += ((input.aim ? 1 : 0) - this.ads) * Math.min(1, dt*10);
    this.recoil = Math.max(0, this.recoil - dt*5.5);
    if(this.flashT > 0){ this.flashT -= dt; if(this.flashT <= 0){ this.flash.visible = false; this.flashLight.intensity = 0; } }

    // sway / bob
    const spd = Math.hypot(player.vel.x, player.vel.z);
    this.bobT += dt * spd * 2.4;
    const motion = settings.reduceMotion ? 0.15 : 1;
    const bobX = Math.cos(this.bobT)*0.012*spd/4*motion;
    const bobY = Math.sin(this.bobT*2)*0.010*spd/4*motion;
    const l = input.lastLook || {dx:0, dy:0};
    this.sway.x += ((-l.dx*0.0009) - this.sway.x) * Math.min(1, dt*8);
    this.sway.y += ((-l.dy*0.0009) - this.sway.y) * Math.min(1, dt*8);

    const reloadDip = this.reloading > 0 ? Math.sin((1 - this.reloading/this.reloadTime)*Math.PI)*0.16 : 0;
    const b = this.base.clone().lerp(this.adsBase, this.ads);
    this.root.position.set(
      b.x + bobX + this.sway.x*(1-this.ads*0.7),
      b.y + bobY + this.sway.y*(1-this.ads*0.7) - reloadDip,
      b.z + this.recoil*0.075
    );
    this.root.rotation.set(this.recoil*0.16, 0.06*(1-this.ads) + this.sway.x*0.6, this.sway.x*0.4 + reloadDip*0.6);
    this.flash.position.set(this.root.position.x*0.55, this.root.position.y+0.02, this.root.position.z-0.50);
  }
}

/* ---------------------------------------------------------------- enemies */
const ENEMY_HEIGHT = 1.82;

// skinned models report tiny/incorrect geometry bounds; measure from the skeleton bones instead
function boneBounds(obj){
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  let any = false;
  obj.traverse(n=>{ if(n.isBone){ box.expandByPoint(n.getWorldPosition(v)); any = true; } });
  if(!any) box.setFromObject(obj);
  return box;
}


export class Enemy {
  constructor(proto, pos, world, opts={}){
    this.world = world;
    const model = skClone(proto.scene || proto);
    const b1 = boneBounds(model);
    const h = b1.max.y - b1.min.y || 1.8;
    model.scale.setScalar(ENEMY_HEIGHT / h);
    const b2 = boneBounds(model);
    const ctr = b2.getCenter(new THREE.Vector3());
    model.position.set(-ctr.x, -b2.min.y, -ctr.z);
    this.root = new THREE.Group();
    this.root.add(model);
    this.root.position.set(pos.x, 0, pos.z);
    this.root.traverse(n=>{ if(n.isMesh){
      n.castShadow = false; n.receiveShadow = false; n.frustumCulled = false;
      if(n.material && n.material.isMeshStandardMaterial){
        n.material = n.material.clone();
        n.material.emissive = new THREE.Color(0x1a2230);
        n.material.emissiveIntensity = 0.55;
      }
    } });
    this.model = model;
    this.pos = this.root.position;
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for(const clip of (proto.animations || [])){
      const a = this.mixer.clipAction(clip);
      this.actions[clip.name.toLowerCase()] = a;
    }
    this.idle = this.actions['idle'] || Object.values(this.actions)[0];
    this.run = this.actions['run'] || this.idle;
    this.walk = this.actions['walk'] || this.run;
    if(this.idle){ this.idle.play(); }
    this.health = opts.health || 100;
    this.alive = true;
    this.deadT = 0;
    this.speed = opts.speed || 3.1;
    this.fireT = 1.2 + Math.random()*1.6;
    this.accuracy = opts.accuracy !== undefined ? opts.accuracy : 0.55;
    this.damage = opts.damage || 9;
    this.range = 26;
    this.state = 'idle';
    this.hitFlash = 0;
    this.yaw = 0;
  }
  eye(){ return V(this.pos.x, 1.55, this.pos.z); }
  hurt(n, dir){
    if(!this.alive) return false;
    this.health -= n;
    this.hitFlash = 0.12;
    if(this.health <= 0){
      this.alive = false; this.deadT = 0;
      if(this.idle) this.idle.stop();
      return true;
    }
    return false;
  }
  update(dt, playerPos, onShoot){
    this.mixer.update(dt);
    if(!this.alive){
      this.deadT += dt;
      this.root.rotation.z = Math.min(Math.PI/2, this.deadT*3.4);
      this.root.position.y = -Math.min(0.55, this.deadT*0.8);
      return;
    }
    const toP = V(playerPos.x - this.pos.x, 0, playerPos.z - this.pos.z);
    const dist = toP.length();
    const dirN = toP.clone().normalize();
    this.yaw = Math.atan2(dirN.x, dirN.z);
    this.root.rotation.y = this.yaw;

    // movement
    let move = 0;
    if(dist > this.range) move = 1;
    else if(dist < 7) move = -0.6;
    else move = 0.25;
    if(move !== 0){
      const step = this.speed * move * dt;
      this.pos.x += dirN.x * step;
      this.pos.z += dirN.z * step;
      this.world.resolveCircle(this.pos, 0.4);
      const a = move > 0 ? this.run : this.walk;
      if(a && this._cur !== a){ Object.values(this.actions).forEach(x=>x.stop()); a.reset().play(); this._cur = a; }
    } else if(this.idle && this._cur !== this.idle){
      Object.values(this.actions).forEach(x=>x.stop()); this.idle.reset().play(); this._cur = this.idle;
    }

    // shooting
    this.fireT -= dt;
    if(this.fireT <= 0 && dist < this.range*1.25){
      this.fireT = 1.4 + Math.random()*1.8;
      const eye = this.eye();
      const target = V(playerPos.x, 1.35, playerPos.z);
      const dir = target.clone().sub(eye).normalize();
      const blocked = this.world.castRay(eye, dir, dist);
      if(!blocked.hit){
        onShoot(this, eye, target, this.accuracy);
      }
    }
  }
  dispose(scene){ scene.remove(this.root); }
}

export class EnemyManager {
  constructor(scene, proto, world){
    this.scene = scene; this.proto = proto; this.world = world;
    this.enemies = [];
  }
  clear(){
    for(const e of this.enemies) e.dispose(this.scene);
    this.enemies = [];
  }
  spawnWave(count, playerPos){
    const spots = this.world.enemySpawns();
    let n = 0;
    for(let i=0;i<count;i++){
      // pick a spawn away from the player
      let best = null, bestScore = -1;
      for(let k=0;k<10;k++){
        const s = spots[Math.floor(Math.random()*spots.length)];
        const d = Math.hypot(s.x-playerPos.x, s.z-playerPos.z);
        // prefer 16–42 m away
        const score = (d > 15 && d < 45) ? 100 - Math.abs(28-d) : -d;
        if(score > bestScore){ best = s; bestScore = score; }
      }
      best = best || spots[0];
      const heavy = Math.random() < 0.25;
      const e = new Enemy(this.proto, best, this.world, {
        health: heavy ? 160 : 100,
        speed: heavy ? 2.2 : (3.0 + Math.random()*0.9),
        damage: heavy ? 14 : 8,
        accuracy: heavy ? 0.4 : 0.55
      });
      if(heavy) e.root.scale.multiplyScalar(1.12);
      this.scene.add(e.root);
      this.enemies.push(e);
      n++;
    }
    return n;
  }
  get aliveCount(){ return this.enemies.filter(e=>e.alive).length; }
  update(dt, playerPos, onShoot){
    for(const e of this.enemies) e.update(dt, playerPos, onShoot);
    // cull long-dead
    for(let i=this.enemies.length-1;i>=0;i--){
      if(!this.enemies[i].alive && this.enemies[i].deadT > 6){ this.enemies[i].dispose(this.scene); this.enemies.splice(i,1); }
    }
  }
  // nearest enemy hit by a ray (spheres: head + body), respecting walls
  raycast(origin, dir, maxDist){
    let best = null, bestT = maxDist;
    for(const e of this.enemies){
      if(!e.alive) continue;
      const body = {c: V(e.pos.x, 0.95, e.pos.z), r: 0.42};
      const head = {c: V(e.pos.x, 1.62, e.pos.z), r: 0.22};
      for(const s of [head, body]){
        const oc = s.c.clone().sub(origin);
        const t = oc.dot(dir);
        if(t < 0 || t > bestT) continue;
        const d2 = oc.lengthSq() - t*t;
        if(d2 <= s.r*s.r){
          const wall = this.world.castRay(origin, dir, t);
          if(!wall.hit || wall.dist >= t - 0.15){
            bestT = t; best = { enemy: e, dist: t, head: s === head, point: origin.clone().add(dir.clone().multiplyScalar(t)) };
          }
        }
      }
    }
    return best;
  }
}
