// KHARAB — bootstrap, game loop, modes
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { settings, saveSettings, tier, AutoQuality } from './quality.js';
import { World } from './world.js';
import { Input, Player, Weapon, EnemyManager } from './actors.js';
import { GameAudio } from './audio.js';
import { Net } from './net.js';
import { ui, initUI, syncSettingsUI } from './ui.js';

const V = (x,y,z)=>new THREE.Vector3(x,y,z);
const canvas = document.getElementById('c');

const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance', stencil:false});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = tier().shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth/innerHeight, 0.06, 420);
scene.add(camera);

function applyDynamicQuality(){
  const t = tier();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(Math.min(dpr * t.pixel, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.fov = settings.fov; camera.updateProjectionMatrix();
  if(scene.environment) scene.environmentIntensity = 0.32 * t.env;
  if(world) world.applyWeather();
  renderer.shadowMap.enabled = t.shadows;
  scene.traverse(o=>{ if(o.material){ const m = Array.isArray(o.material)?o.material:[o.material]; m.forEach(x=>x.needsUpdate = true); } });
}
addEventListener('resize', ()=>{
  camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  applyDynamicQuality();
});

const ASSET_LIST = {
  models: [
    ['rifle','./assets/models/bolt_action_rifle_7_62/bolt_action_rifle_7_62.gltf'],
    ['soldier','./assets/models/Soldier.glb'],
    ['barrier','./assets/models/concrete_road_barrier/concrete_road_barrier.gltf'],
    ['barrel','./assets/models/barrel_03/barrel_03.gltf'],
    ['ammo','./assets/models/ammo_box/ammo_box.gltf'],
    ['car','./assets/models/covered_car/covered_car.gltf'],
    ['hydrant','./assets/models/fire_hydrant/fire_hydrant.gltf'],
    ['lights','./assets/models/flood_lights/flood_lights.gltf']
  ],
  tex: [
    ['road', './assets/tex/road'],
    ['wall', './assets/tex/wall'],
    ['brick','./assets/tex/brick'],
    ['rust', './assets/tex/rust']
  ]
};

async function loadAssets(onProgress){
  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const total = ASSET_LIST.models.length + ASSET_LIST.tex.length + 1;
  let done = 0;
  const tick = ()=>onProgress(++done/total);
  const assets = {models:{}, tex:{}, props:{}};
  const loadModel = (name, url)=> new Promise(res=>{
    gltfLoader.load(url, g=>{ assets.models[name] = g; tick(); res(g); }, undefined, err=>{ console.warn('model fail', name, err); tick(); res(null); });
  });
  const loadTexSet = (name, base)=> new Promise(res=>{
    const set = {}; let pending = 0, doneInner = 0;
    const want = [['map','_col.jpg',true], ['normal','_nor.jpg',false], ['rough','_rough.jpg',false]];
    for(const [key, suf, srgb] of want){
      pending++;
      const finish = ()=>{ if(++doneInner === pending){ assets.tex[name] = set; tick(); res(set); } };
      texLoader.load(base+suf, t=>{
        if(srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        set[key] = t; finish();
      }, undefined, finish);
    }
  });
  const loadSky = ()=> new Promise(res=>{
    new HDRLoader().load('./assets/sky.hdr', t=>{
      t.mapping = THREE.EquirectangularReflectionMapping;
      assets.sky = t; tick(); res(t);
    }, undefined, ()=>{ tick(); res(null); });
  });
  await Promise.all([
    ...ASSET_LIST.models.map(([n,u])=>loadModel(n,u)),
    ...ASSET_LIST.tex.map(([n,b])=>loadTexSet(n,b)),
    loadSky()
  ]);
  assets.renderer = renderer;
  assets.props = {
    barrier: assets.models.barrier ? assets.models.barrier.scene : null,
    barrel: assets.models.barrel ? assets.models.barrel.scene : null,
    ammo: assets.models.ammo ? assets.models.ammo.scene : null,
    car: assets.models.car ? assets.models.car.scene : null,
    hydrant: assets.models.hydrant ? assets.models.hydrant.scene : null,
    lights: assets.models.lights ? assets.models.lights.scene : null
  };
  return assets;
}

function lockPointer(){ try{ const r = canvas.requestPointerLock && canvas.requestPointerLock(); if(r && r.catch) r.catch(()=>{}); }catch(e){} }

const audio = new GameAudio();
const net = new Net();
const input = new Input(canvas);
const autoQ = new AutoQuality();

let assets = null, world = null, player = null, weapon = null, enemies = null;
const G = {
  mode: null, running: false, paused: false,
  score: 0, wave: 1, kills: 0, waveDelay: 0, elapsed: 0,
  mp: null, remotes: new Map(), tracers: [], sparks: [], netAcc: 0
};
let last = performance.now(), fpsAcc = 0, fpsFrames = 0, fpsVal = 0;

function buildScene(){
  for(let i=scene.children.length-1;i>=0;i--){
    const o = scene.children[i];
    if(o !== camera) scene.remove(o);
  }
  world = new World(scene, assets);
  if(!player) player = new Player(camera, world); else player.world = world;
  if(!weapon && assets.models.rifle) weapon = new Weapon(camera, assets.models.rifle, {mag:10, fireDelay:0.40});
  if(!enemies && assets.models.soldier) enemies = new EnemyManager(scene, assets.models.soldier, world);
  else if(enemies) enemies.world = world;
  applyDynamicQuality();
}

const tracerMat = new THREE.LineBasicMaterial({color:0xffd9a0, transparent:true, opacity:0.85, blending:THREE.AdditiveBlending, depthWrite:false});
function tracer(from, to){
  const g = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
  const l = new THREE.Line(g, tracerMat.clone());
  scene.add(l);
  G.tracers.push({obj:l, t:0.07});
}
function spark(pos, color=0xffcf8a){
  const geo = new THREE.BufferGeometry();
  const n = 6, arr = new Float32Array(n*3);
  for(let i=0;i<n;i++){ arr[i*3]=pos.x; arr[i*3+1]=pos.y; arr[i*3+2]=pos.z; }
  geo.setAttribute('position', new THREE.BufferAttribute(arr,3));
  const m = new THREE.PointsMaterial({color, size:0.055, transparent:true, opacity:1, blending:THREE.AdditiveBlending, depthWrite:false});
  const p = new THREE.Points(geo, m);
  const vel = [];
  for(let i=0;i<n;i++) vel.push(V((Math.random()-.5)*3.4, Math.random()*2.6, (Math.random()-.5)*3.4));
  scene.add(p);
  G.sparks.push({obj:p, vel, t:0.5, life:0.5});
}
function updateFx(dt){
  for(let i=G.tracers.length-1;i>=0;i--){
    const tr = G.tracers[i]; tr.t -= dt;
    tr.obj.material.opacity = Math.max(0, tr.t/0.07)*0.9;
    if(tr.t <= 0){ scene.remove(tr.obj); tr.obj.geometry.dispose(); tr.obj.material.dispose(); G.tracers.splice(i,1); }
  }
  for(let i=G.sparks.length-1;i>=0;i--){
    const s = G.sparks[i]; s.t -= dt;
    const p = s.obj.geometry.attributes.position;
    for(let k=0;k<p.count;k++){
      s.vel[k].y -= 9*dt;
      p.setXYZ(k, p.getX(k)+s.vel[k].x*dt, p.getY(k)+s.vel[k].y*dt, p.getZ(k)+s.vel[k].z*dt);
    }
    p.needsUpdate = true;
    s.obj.material.opacity = Math.max(0, s.t/s.life);
    if(s.t <= 0){ scene.remove(s.obj); s.obj.geometry.dispose(); s.obj.material.dispose(); G.sparks.splice(i,1); }
  }
}

function playerShoot(){
  if(!weapon.canFire){
    if(weapon.ammo === 0 && weapon.reloading <= 0) audio.empty();
    return;
  }
  weapon.fire();
  audio.shot();
  const eye = V(player.pos.x, player.eye, player.pos.z);
  const dir = player.dir();
  const spread = (input.aim ? 0.002 : 0.012) * (1 + Math.hypot(player.vel.x,player.vel.z)*0.06);
  dir.x += (Math.random()-.5)*spread; dir.y += (Math.random()-.5)*spread; dir.z += (Math.random()-.5)*spread;
  dir.normalize();

  let hitPoint = null;
  if(G.mode === 'solo' && enemies){
    const hit = enemies.raycast(eye, dir, 140);
    if(hit){
      const dmg = hit.head ? 130 : 42;
      const killed = hit.enemy.hurt(dmg, dir);
      hitPoint = hit.point;
      ui.hitmarker(killed); audio.hit();
      spark(hit.point, killed ? 0xff3b20 : 0xffd0a0);
      if(killed){
        audio.kill();
        G.kills++; G.score += hit.head ? 150 : 100;
        ui.setScore(G.score);
        ui.killfeed('قتلت واحد' + (hit.head ? ' · هيدشوت' : ''));
      }
    }
  }
  if(G.mode === 'mp'){
    let best = null, bestT = 140;
    for(const [id, r] of G.remotes){
      if(!r.hp || r.hp <= 0) continue;
      const body = {c:V(r.group.position.x, 0.95, r.group.position.z), r:0.45};
      const head = {c:V(r.group.position.x, 1.62, r.group.position.z), r:0.24};
      for(const s of [head, body]){
        const oc = s.c.clone().sub(eye);
        const t = oc.dot(dir);
        if(t < 0 || t > bestT) continue;
        const d2 = oc.lengthSq() - t*t;
        if(d2 <= s.r*s.r){
          const wall = world.castRay(eye, dir, t);
          if(!wall.hit || wall.dist >= t-0.2){ bestT = t; best = {id, head: s === head, point: eye.clone().add(dir.clone().multiplyScalar(t))}; }
        }
      }
    }
    if(best){
      hitPoint = best.point;
      ui.hitmarker(false); audio.hit(); spark(best.point);
      net.send({t:'hit', target:best.id, dmg: best.head ? 100 : 34, head:best.head});
    }
  }
  if(!hitPoint){
    const wall = world.castRay(eye, dir, 140);
    hitPoint = eye.clone().add(dir.clone().multiplyScalar(wall.dist));
    if(wall.hit) spark(hitPoint, 0xffb066);
  }
  const muzzle = V(0.22, -0.16, -0.7).applyMatrix4(camera.matrixWorld);
  if(!settings.battery) tracer(muzzle, hitPoint);
  net.send({t:'shot', o:[eye.x,eye.y,eye.z], d:[dir.x,dir.y,dir.z]});
}

function enemyShoot(enemy, from, target, accuracy){
  const dist = from.distanceTo(target);
  audio.enemyShot(dist);
  const miss = V((Math.random()-.5)*1.5, (Math.random()-.5)*1.2, (Math.random()-.5)*1.5);
  tracer(from, target.clone().add(miss));
  if(Math.random() < accuracy * (dist < 12 ? 1.15 : 0.85)){
    player.hurt(enemy.damage * (0.7 + Math.random()*0.6));
    ui.damage(enemy.damage); audio.hurt();
    ui.setHealth(player.health);
    if(!player.alive) onPlayerDeath();
  }
}

function startSolo(){
  G.mode = 'solo'; G.running = true; G.paused = false;
  G.score = 0; G.wave = 1; G.kills = 0; G.waveDelay = 0; G.elapsed = 0;
  buildScene();
  player.spawn(world.spawnPoints()[0]);
  weapon.ammo = weapon.magSize; weapon.reserve = 60; weapon.reloading = 0; weapon.cooldown = 0;
  enemies.clear();
  enemies.spawnWave(4, player.pos);
  ui.hideAll(); ui.hud(true);
  ui.setWave(1, true); ui.setScore(0); ui.setHealth(100); ui.setAmmo(weapon.ammo, weapon.reserve);
  audio.init(); audio.resume();
  if(!ui.touch) lockPointer();
  autoQ.reset();
}

function startMP(){
  G.mode = 'mp'; G.running = true; G.paused = false;
  G.elapsed = 0; G.score = 0;
  G.mp = G.mp || {scores:{}, limit:15, time:300};
  buildScene();
  const sp = world.spawnPoints()[Math.floor(Math.random()*world.spawnPoints().length)];
  player.spawn(sp);
  weapon.ammo = weapon.magSize; weapon.reserve = 90; weapon.reloading = 0;
  if(enemies) enemies.clear();
  ui.hideAll(); ui.hud(true); ui.setWave(0, false);
  ui.setScore(0); ui.setHealth(100); ui.setAmmo(weapon.ammo, weapon.reserve);
  audio.init(); audio.resume();
  if(!ui.touch) lockPointer();
  autoQ.reset();
}

function onPlayerDeath(){
  ui.hud(false);
  if(G.mode === 'solo'){
    G.running = false;
    if(document.exitPointerLock) document.exitPointerLock();
    document.getElementById('endTitle').textContent = 'مِت';
    document.getElementById('endBody').textContent = 'وصلت للموجة ' + G.wave + ' · مجموعك ' + G.score;
    ui.show('end');
  } else {
    setTimeout(()=>{ if(G.mode === 'mp'){ player.spawn(world.spawnPoints()[Math.floor(Math.random()*6)]); ui.hud(true); ui.setHealth(100); } }, 2600);
  }
}

function quitToMenu(){
  G.running = false; G.paused = false; G.mode = null;
  ui.hud(false);
  if(document.exitPointerLock) document.exitPointerLock();
  net.destroy();
  for(const r of G.remotes.values()) scene.remove(r.group);
  G.remotes.clear();
  if(enemies) enemies.clear();
  ui.hideAll(); ui.show('menu');
}

function makeNameTag(text){
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(0,0,256,64);
  x.font = 'bold 34px Tahoma, Arial'; x.fillStyle = '#ffd9b0'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text || 'لاعب', 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map:t, transparent:true, depthWrite:false}));
  s.scale.set(1.5, 0.38, 1); s.position.y = 2.15;
  return s;
}
function addRemote(id, name){
  if(G.remotes.has(id)) return;
  const proto = assets.models.soldier;
  const group = new THREE.Group();
  if(proto){
    const m = skClone(proto.scene);
    const box = new THREE.Box3().setFromObject(m);
    m.scale.setScalar(1.82 / ((box.max.y-box.min.y)||1.8));
    const b2 = new THREE.Box3().setFromObject(m);
    const c2 = b2.getCenter(new THREE.Vector3());
    m.position.set(-c2.x, -b2.min.y, -c2.z);
    group.add(m);
    const mixer = new THREE.AnimationMixer(m);
    const clips = proto.animations || [];
    const idle = clips.find(c=>/idle/i.test(c.name)) || clips[0];
    if(idle) mixer.clipAction(idle).play();
    group.userData.mixer = mixer;
  }
  group.add(makeNameTag(name));
  group.position.set((Math.random()-.5)*8, 0, 10);
  scene.add(group);
  G.remotes.set(id, {group, hp:100, name, target:V(0,0,10)});
}
function removeRemote(id){
  const r = G.remotes.get(id);
  if(!r) return;
  scene.remove(r.group); G.remotes.delete(id);
}

net.on('players', list=>{
  const myId = net.isHost ? 'host' : net.myId;
  ui.setPlayers(list, myId);
  const ids = new Set(list.map(([id])=>id));
  for(const [id, p] of list) if(id !== myId) addRemote(id, p && p.name);
  for(const id of [...G.remotes.keys()]) if(!ids.has(id)) removeRemote(id);
});
net.on('status', s=>{
  ui.setNetStatus(s);
  if(s === 'ready') ui.setCode(net.roomCode);
  if(s === 'joined' && net.myId) ui.setPlayers([...(net.players.entries())], net.myId);
});
net.on('join', (id, name)=>addRemote(id, name));
net.on('leave', id=>removeRemote(id));
net.on('data', (from, msg)=>{
  if(msg.t === 'state'){
    const r = G.remotes.get(from);
    if(r){ r.target.set(msg.x, 0, msg.z); r.group.rotation.y = msg.yaw; r.hp = msg.hp; }
  } else if(msg.t === 'shot'){
    const o = V(...msg.o), d = V(...msg.d);
    tracer(o, o.clone().add(d.clone().multiplyScalar(60)));
    audio.enemyShot(12);
  } else if(msg.t === 'hit'){
    if(msg.target === (net.isHost ? 'host' : net.myId)){
      player.hurt(msg.dmg); ui.damage(msg.dmg); audio.hurt(); ui.setHealth(player.health);
      if(!player.alive) onPlayerDeath();
      if(G.mp && msg.from) G.mp.scores[msg.from] = (G.mp.scores[msg.from]||0) + 1;
    }
  } else if(msg.t === 'start'){
    if(!net.isHost) startMP();
  }
});

function updateHUD(){
  ui.setHealth(player.health);
  ui.setAmmo(weapon.ammo, weapon.reserve);
  ui.setPerf(fpsVal + ' FPS · ' + settings.quality + (settings.auto?' · تلقائي':''));
}

function drawMinimap(){
  const c = document.getElementById('minimap');
  const x = c.getContext('2d');
  const W = c.width, H = c.height;
  x.clearRect(0,0,W,H);
  x.save();
  x.translate(W/2, H/2);
  const scale = 2.0;
  x.rotate(player.yaw);
  x.fillStyle = 'rgba(120,140,165,.20)';
  x.fillRect(-9.2*scale, -88*scale + (player.pos.z*scale), 18.4*scale, 176*scale);
  x.fillStyle = 'rgba(255,255,255,.14)';
  for(const col of world.colliders){
    const cx = (col.min.x+col.max.x)/2, cz = (col.min.z+col.max.z)/2;
    const w = (col.max.x-col.min.x)*scale, d = (col.max.z-col.min.z)*scale;
    x.fillRect((cx-player.pos.x)*scale - w/2, (cz-player.pos.z)*scale - d/2, w, d);
  }
  x.fillStyle = '#ff4b2b';
  if(G.mode === 'solo' && enemies){
    for(const e of enemies.enemies){
      if(!e.alive) continue;
      x.beginPath(); x.arc((e.pos.x-player.pos.x)*scale, (e.pos.z-player.pos.z)*scale, 4, 0, 7); x.fill();
    }
  }
  x.fillStyle = '#35d6ff';
  for(const r of G.remotes.values()){
    x.beginPath(); x.arc((r.group.position.x-player.pos.x)*scale, (r.group.position.z-player.pos.z)*scale, 4, 0, 7); x.fill();
  }
  x.fillStyle = '#ffffff';
  x.beginPath(); x.moveTo(0,-7); x.lineTo(5,6); x.lineTo(-5,6); x.closePath(); x.fill();
  x.restore();
}

function loop(now){
  requestAnimationFrame(loop);
  const dtRaw = (now - last)/1000; last = now;
  const dt = Math.min(0.05, dtRaw);
  fpsAcc += dtRaw; fpsFrames++;
  if(fpsAcc > 0.5){ fpsVal = Math.round(fpsFrames/fpsAcc); fpsAcc = 0; fpsFrames = 0; }

  if(weapon) weapon.root.visible = G.running && !G.paused;
  if(G.running && !G.paused && player && weapon){
    G.elapsed += dt;
    const look = input.consumeLook();
    player.look(look.dx, look.dy);
    input.lastLook = look;
    player.update(dt, input);
    weapon.update(dt, player, input);
    const flags = input.consumeFlags();
    if(flags.fire) playerShoot();
    if(flags.reload){ weapon.startReload(); audio.reload(); }

    if(G.mode === 'solo' && enemies){
      enemies.update(dt, player.pos, enemyShoot);
      if(enemies.aliveCount === 0){
        G.waveDelay += dt;
        if(G.waveDelay > 3.5){
          G.waveDelay = 0; G.wave++;
          ui.setWave(G.wave, true); audio.waveStart();
          enemies.spawnWave(Math.min(10, 3 + G.wave), player.pos);
          ui.killfeed('الموجة ' + G.wave + ' بدأت');
        }
      }
    }
    if(G.mode === 'mp'){
      for(const r of G.remotes.values()){
        r.group.position.lerp(r.target, Math.min(1, dt*9));
        if(r.group.userData.mixer) r.group.userData.mixer.update(dt);
      }
      G.netAcc += dt;
      if(G.netAcc > 0.08){
        G.netAcc = 0;
        net.send({t:'state', x:player.pos.x, z:player.pos.z, yaw:player.yaw, pitch:player.pitch, hp:player.health, alive:player.alive});
      }
    }
    world.update(dt, G.elapsed);
    world.focus(player.pos);
    updateFx(dt);
    updateHUD();
    drawMinimap();

    const q = autoQ.sample(dt);
    if(q && q.pick !== settings.quality){
      settings.quality = q.pick; saveSettings(); syncSettingsUI(); applyDynamicQuality();
      ui.toast('الجودة اتظبطت تلقائي على: ' + q.pick);
    }
  } else if(!G.running){
    const t = now/1000;
    camera.position.set(Math.sin(t*0.12)*3.2, 2.1 + Math.sin(t*0.4)*0.08, 58 - (t*0.6 % 40));
    camera.rotation.set(-0.02 + Math.sin(t*0.3)*0.01, Math.sin(t*0.1)*0.12, 0, 'YXZ');
    if(world) world.update(dt, t);
    updateFx(dt);
  }
  renderer.render(scene, camera);
}

async function boot(){
  applyDynamicQuality();
  assets = await loadAssets(p=>ui.setLoading(p, 'بيتحمّل… ' + Math.round(p*100) + '%'));
  ui.setLoading(1, 'جاهز');
  buildScene();
  initUI({
    onSolo: ()=>startSolo(),
    onLan: ()=>{},
    onLobbyOpen: ()=>ui.setNetStatus(''),
    onHost: ()=>{
      const code = String(Math.floor(1000 + Math.random()*9000));
      net.host(code, settings.name || 'المضيف');
      ui.setCode(code);
      document.getElementById('btnStartMatch').classList.remove('hidden');
    },
    onJoin: (code)=>{
      if(!/^\d{4}$/.test(code)){ ui.setNetStatus('اكتب كود من 4 أرقام'); return; }
      net.join(code, settings.name || 'لاعب');
      document.getElementById('btnStartMatch').classList.add('hidden');
    },
    onStartMatch: ()=>{ net.send({t:'start'}); startMP(); },
    onLeave: ()=>net.destroy(),
    onResume: ()=>{ G.paused = false; ui.hide('pause'); if(!ui.touch) lockPointer(); },
    onQuit: ()=>quitToMenu(),
    onAgain: ()=>{ ui.hide('end'); if(G.mode === 'mp') startMP(); else startSolo(); },
    onQuality: ()=>applyDynamicQuality(),
    onVolume: ()=>audio.setVolume(settings.volume)
  });
  ui.hideAll(); ui.show('menu');

  addEventListener('keydown', e=>{
    if(e.code === 'Escape' && G.running){
      G.paused = !G.paused;
      if(G.paused){ ui.show('pause'); if(document.exitPointerLock) document.exitPointerLock(); }
      else { ui.hide('pause'); if(!ui.touch) lockPointer(); }
    }
  });
  canvas.addEventListener('click', ()=>{
    if(G.running && !G.paused && !ui.touch && document.pointerLockElement !== canvas) lockPointer();
  });
  document.addEventListener('pointerlockchange', ()=>{
    if(G.running && !ui.touch && !document.pointerLockElement && !G.paused){ G.paused = true; ui.show('pause'); }
  });
  const unlock = ()=>{ audio.init(); audio.resume(); };
  addEventListener('pointerdown', unlock, {once:true});
  addEventListener('keydown', unlock, {once:true});

  requestAnimationFrame(loop);
  window.__KHARAB__ = {G, get player(){return player;}, get world(){return world;}, get weapon(){return weapon;}, get enemies(){return enemies;}, startSolo, startMP, fire: playerShoot, settings, renderer, scene, camera, net, assets};
}

boot().catch(err=>{
  console.error(err);
  ui.setLoading(1, 'حصل خطأ في التحميل');
  const t = document.getElementById('loadtxt'); if(t) t.textContent = 'خطأ: ' + err.message;
});
