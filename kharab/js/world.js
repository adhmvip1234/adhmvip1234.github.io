// KHARAB — level: one night street in a ruined city
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tier, settings } from './quality.js';

const V = (x,y,z)=>new THREE.Vector3(x,y,z);
const rnd = (a,b)=>a + Math.random()*(b-a);

function tiledTexture(tex, rx, ry){
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

// box with UVs scaled to world size so one shared material tiles correctly
function boxGeo(w,h,d, texScale=4){
  const g = new THREE.BoxGeometry(w,h,d);
  const uv = g.attributes.uv;
  const dims = [[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
  for(let f=0; f<6; f++){
    const [su,sv] = dims[f];
    for(let i=0;i<4;i++){
      const idx = f*4+i;
      uv.setXY(idx, uv.getX(idx)*su/texScale, uv.getY(idx)*sv/texScale);
    }
  }
  uv.needsUpdate = true;
  return g;
}

function flameTexture(){
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const grd = x.createRadialGradient(64,80,4,64,70,64);
  grd.addColorStop(0,'rgba(255,245,200,1)');
  grd.addColorStop(.35,'rgba(255,160,40,.95)');
  grd.addColorStop(.7,'rgba(220,60,10,.45)');
  grd.addColorStop(1,'rgba(60,10,0,0)');
  x.fillStyle = grd; x.beginPath(); x.ellipse(64,74,44,58,0,0,7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTexture(color){
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32,32,1,32,32,32);
  g.addColorStop(0,color+'1)'); g.addColorStop(.5,color+'.45)'); g.addColorStop(1,color+'0)');
  x.fillStyle = g; x.fillRect(0,0,64,64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function windowTexture(){
  const c = document.createElement('canvas'); c.width = 128; c.height = 176;
  const x = c.getContext('2d');
  x.fillStyle = '#0a0b0d'; x.fillRect(0,0,128,176);
  const g = x.createLinearGradient(0,0,0,176);
  g.addColorStop(0,'#ffd9a0'); g.addColorStop(.6,'#ffab55'); g.addColorStop(1,'#8a4a12');
  x.fillStyle = g; x.fillRect(10,10,108,156);
  // mullions
  x.fillStyle = '#0a0b0d';
  x.fillRect(60,10,8,156); x.fillRect(10,84,108,8);
  // some darkness / curtain
  x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(10,10,52,74);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class World {
  constructor(scene, assets){
    this.scene = scene;
    this.assets = assets;
    this.colliders = [];
    this.fires = [];
    this.time = 0;
    this.texScale = 4;
    this.build();
  }

  addCollider(cx, cz, w, d, h){
    this.colliders.push({ min: V(cx-w/2, 0, cz-d/2), max: V(cx+w/2, h, cz+d/2) });
  }

  build(){
    const s = this.scene;
    const T = this.assets.tex;
    const t = tier();
    this.tierRef = t;

    this.fogColor = new THREE.Color(0x05070a);
    s.fog = new THREE.FogExp2(this.fogColor.getHex(), 0.028 * t.fogMul);
    s.background = this.fogColor.clone();
    if(this.assets.sky && this.assets.renderer){
      const pmrem = new THREE.PMREMGenerator(this.assets.renderer);
      this.envMap = pmrem.fromEquirectangular(this.assets.sky).texture;
      s.environment = this.envMap;
      s.environmentIntensity = 0.30 * t.env;
      pmrem.dispose();
    }

    const moon = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTexture('rgba(190,215,255,'), blending: THREE.AdditiveBlending, depthWrite:false, transparent:true, fog:false}));
    moon.position.set(-90, 120, -170); moon.scale.set(64,64,1); s.add(moon);
    const moonCore = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTexture('rgba(255,255,255,'), depthWrite:false, transparent:true, fog:false}));
    moonCore.position.copy(moon.position); moonCore.scale.set(13,13,1); s.add(moonCore);

    s.add(new THREE.HemisphereLight(0x22303f, 0x08060a, 0.42));
    const moonLight = new THREE.DirectionalLight(0x9fc3ff, 0.34);
    moonLight.position.set(-40, 70, -60);
    if(t.shadows){
      moonLight.castShadow = true;
      moonLight.shadow.mapSize.set(t.shadowSize, t.shadowSize);
      moonLight.shadow.camera.left = -26; moonLight.shadow.camera.right = 26;
      moonLight.shadow.camera.top = 40; moonLight.shadow.camera.bottom = -40;
      moonLight.shadow.camera.far = 160; moonLight.shadow.bias = -0.0016;
    }
    s.add(moonLight);
    this.moonLight = moonLight;

    const aniso = t.aniso;
    const mk = (set, rep, extra={}) => {
      const map = set.map ? tiledTexture(set.map, rep[0], rep[1]) : null;
      if(map) map.anisotropy = aniso;
      const nor = set.normal ? tiledTexture(set.normal, rep[0], rep[1]) : null;
      const rgh = set.rough ? tiledTexture(set.rough, rep[0], rep[1]) : null;
      if(nor) nor.anisotropy = aniso;
      return new THREE.MeshStandardMaterial(Object.assign({
        map, normalMap: nor, roughnessMap: rgh, roughness: 1, metalness: 0.06,
        normalScale: new THREE.Vector2(1,1)
      }, extra));
    };
    this.matRoad  = mk(T.road,  [4, 24], {metalness:0.04, roughness:0.95});
    this.matWall  = mk(T.wall,  [1, 1],  {metalness:0.03, color:0x9aa0a6});
    this.matBrick = mk(T.brick, [1, 1],  {metalness:0.02});
    this.matRust  = mk(T.rust,  [2, 2],  {metalness:0.5, roughness:0.85});

    // ---------------- ground ----------------
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(46, 190), this.matRoad);
    ground.rotation.x = -Math.PI/2; ground.receiveShadow = t.shadows; s.add(ground);

    // wet puddles
    const puddleMat = new THREE.MeshStandardMaterial({color:0x0d1218, roughness:0.14, metalness:0.35, transparent:true, opacity:0.75});
    const puddles = [];
    for(let i=0;i<14;i++){
      const g = new THREE.CircleGeometry(rnd(0.5,1.5), 12);
      g.rotateX(-Math.PI/2);
      g.translate(rnd(-8,8), 0.012, rnd(-80,80));
      puddles.push(g);
    }
    const puddleMesh = new THREE.Mesh(mergeGeometries(puddles), puddleMat);
    puddleMesh.receiveShadow = false; s.add(puddleMesh);

    for(const sx of [-1, 1]){
      const sw = new THREE.Mesh(boxGeo(3.2, 0.28, 190, 3), this.matWall);
      sw.position.set(sx*8.6, 0.14, 0); sw.receiveShadow = t.shadows; s.add(sw);
    }

    // ---------------- buildings (merged per material) ----------------
    const winMat = new THREE.MeshBasicMaterial({map: windowTexture(), transparent:true, opacity:0.95, depthWrite:true});
    const winGeo = new THREE.PlaneGeometry(1.15, 1.55);
    const winInst = new THREE.InstancedMesh(winGeo, winMat, 260);
    let wi = 0; const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const sc = V(1,1,1);

    const buckets = new Map(); // material -> [geometry]
    const pushGeo = (mat, geo, x, y, z, rotY=0, rotZ=0)=>{
      if(rotY) geo.rotateY(rotY);
      if(rotZ) geo.rotateZ(rotZ);
      geo.translate(x,y,z);
      if(!buckets.has(mat)) buckets.set(mat, []);
      buckets.get(mat).push(geo);
    };

    let z = -86;
    while(z < 86){
      const len = 10 + Math.random()*8;
      for(const side of [-1, 1]){
        if(Math.random() < 0.13){ continue; }
        const h = 9 + Math.random()*22;
        const w = 9 + Math.random()*4;
        const x = side * (11.5 + Math.random()*1.5);
        const mat = Math.random() < 0.5 ? this.matWall : this.matBrick;
        pushGeo(mat, boxGeo(w, h, len, this.texScale), x, h/2, z + len/2);
        this.addCollider(x, z+len/2, w, len, h);
        // broken top slab
        if(Math.random() < 0.55){
          pushGeo(mat, boxGeo(w*0.7, 0.7, len*0.5, this.texScale),
                  x + rnd(-2,2), h + 0.35, z + len*rnd(0.2,0.6), 0, rnd(-0.09,0.09));
        }
        // facade ledges (floor lines) for depth
        for(let fy = 3.2; fy < h-1; fy += 3.4){
          if(Math.random() < 0.55)
            pushGeo(mat, boxGeo(0.28, 0.22, len*0.96, 2), x - side*(w/2+0.06), fy, z + len/2);
        }
        // windows
        const faceX = x - side*(w/2) - side*0.03;
        const rows = Math.floor(h/3.4), cols = Math.floor(len/3.2);
        for(let r=1;r<rows;r++){
          for(let c=0;c<cols;c++){
            if(Math.random() > 0.30 || wi >= 260) continue;
            q.setFromEuler(new THREE.Euler(0, side>0 ? -Math.PI/2 : Math.PI/2, 0));
            m4.compose(V(faceX, r*3.4 - 0.4, z + 1.6 + c*3.2), q, sc);
            winInst.setMatrixAt(wi++, m4);
          }
        }
      }
      z += len + 1.5;
    }
    winInst.count = wi; winInst.instanceMatrix.needsUpdate = true; s.add(winInst);

    for(const [mat, geos] of buckets){
      const merged = mergeGeometries(geos);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = t.shadows; mesh.receiveShadow = t.shadows;
      s.add(mesh);
    }

    // ---------------- far skyline (one merged mesh) ----------------
    const skyMat = new THREE.MeshBasicMaterial({color:0x080c12});
    const skyGeos = [];
    for(let i=0;i<30;i++){
      const w = rnd(8,22), h = rnd(20,60);
      const g = new THREE.BoxGeometry(w,h,w);
      g.translate(rnd(-90,90), h/2-2, -125 - Math.random()*130);
      skyGeos.push(g);
    }
    s.add(new THREE.Mesh(mergeGeometries(skyGeos), skyMat));

    // ---------------- boundaries ----------------
    this.bounds = {minX:-9.2, maxX:9.2, minZ:-88, maxZ:88};
    const endGeos = [];
    for(const ez of [-88, 88]){
      for(let i=0;i<10;i++){
        const g = boxGeo(rnd(2,4), rnd(1,3.4), rnd(2,4), 2);
        g.rotateY(Math.random()*3); g.rotateZ(rnd(-.3,.3));
        g.translate(-9 + i*2.2 + Math.random(), 0.7, ez + rnd(-1.5,1.5));
        endGeos.push(g);
      }
      this.addCollider(0, ez, 24, 3, 3);
    }
    s.add(new THREE.Mesh(mergeGeometries(endGeos), this.matWall));

    // ---------------- rubble ----------------
    const rubbleGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const rubble = new THREE.InstancedMesh(rubbleGeo, this.matRust, 190);
    for(let i=0;i<190;i++){
      const scl = rnd(0.4,1.1);
      q.setFromEuler(new THREE.Euler(Math.random()*3, Math.random()*3, Math.random()*3));
      m4.compose(V(rnd(-8.5,8.5), scl*0.22, rnd(-86,86)), q, V(scl, scl*0.7, scl));
      rubble.setMatrixAt(i, m4);
    }
    rubble.receiveShadow = t.shadows; s.add(rubble);

    // ---------------- props ----------------
    this.props = [];
    const placeProp = (proto, x, z, ry, scale=1, collide=null) => {
      if(!proto) return null;
      const o = proto.clone(true);
      o.position.set(x, 0, z); o.rotation.y = ry; o.scale.setScalar(scale);
      o.traverse(n=>{ if(n.isMesh){ n.castShadow = t.shadows; n.receiveShadow = t.shadows; } });
      s.add(o); this.props.push(o);
      if(collide) this.addCollider(x, z, collide[0], collide[1], collide[2]);
      return o;
    };
    const P = this.assets.props || {};
    const rich = (settings.quality === 'high' || settings.quality === 'ultra');
    placeProp(P.car, -5.6, 30, 0.25, 1, [2.2, 4.6, 1.7]);
    placeProp(P.car,  5.9, -14, -0.4, 1, [2.2, 4.6, 1.7]);
    placeProp(P.car, -6.1, -58, 0.1, 1, [2.2, 4.6, 1.7]);
    const barriers = [[-3.2, 14, 0.2], [3.4, 2, -0.3], [-2.6, -26, 0.1], [1.2, 62, 0.35]];
    for(const [bx, bz, br] of barriers) placeProp(P.barrier, bx, bz, br, 1, [1.6, 3.2, 1.1]);
    placeProp(P.barrel, -7.4, 8, 0.4, 1, [0.8,0.8,1.1]);
    placeProp(P.barrel, -7.9, 9.4, 1.4, 1, [0.8,0.8,1.1]);
    placeProp(P.barrel,  7.6, -32, 0.9, 1, [0.8,0.8,1.1]);
    placeProp(P.ammo, -6.9, 26, 0.7, 1.1, [0.9,0.6,0.5]);
    placeProp(P.ammo, 6.8, -6, -0.5, 1.1, [0.9,0.6,0.5]);
    if(rich){
      placeProp(P.hydrant, 8.1, 40, 0.2, 1, [0.6,0.6,1.0]);
      placeProp(P.lights, -7.9, -70, 0.6, 1.1, null);
    }

    // ---------------- street lamps ----------------
    const lampMat = new THREE.MeshStandardMaterial({color:0x24282e, metalness:.6, roughness:.5});
    const bulbMat = new THREE.MeshBasicMaterial({color:0xffd9a0});
    const lampPositions = [[-8.2, 20], [8.2, -20], [-8.2, -50], [8.2, 55]];
    lampPositions.forEach(([lx, lz], i) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.11,7,6), lampMat);
      pole.position.set(lx, 3.5, lz); pole.castShadow = t.shadows; s.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2,0.08,0.08), lampMat);
      arm.position.set(lx - Math.sign(lx)*0.6, 6.9, lz); s.add(arm);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6), bulbMat);
      bulb.position.set(lx - Math.sign(lx)*1.15, 6.8, lz); s.add(bulb);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTexture('rgba(255,200,130,'), blending:THREE.AdditiveBlending, transparent:true, depthWrite:false, opacity:.6}));
      glow.position.copy(bulb.position); glow.scale.setScalar(2.6); s.add(glow);
      if(i < t.lights){
        const pl = new THREE.PointLight(0xffc98a, 7, 22, 2);
        pl.position.copy(bulb.position); s.add(pl);
      }
    });

    // ---------------- fires ----------------
    const flameTex = flameTexture();
    const fireSpots = [[-5.6, 30, 1.5], [5.9, -14, 1.2], [-6.1, -58, 1.6], [3.0, 44, 0.9], [-2.0, -78, 1.1], [6.5, 68, 1.0]];
    fireSpots.forEach(([fx, fz, fs], i) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: flameTex, blending: THREE.AdditiveBlending, transparent:true, depthWrite:false, opacity:.95}));
      sp.position.set(fx, fs*0.62, fz); sp.scale.set(fs*1.5, fs*2.6, 1); s.add(sp);
      const core = new THREE.Sprite(new THREE.SpriteMaterial({map: flameTex, blending: THREE.AdditiveBlending, transparent:true, depthWrite:false, opacity:.95}));
      core.position.set(fx, fs*0.42, fz); core.scale.set(fs*0.8, fs*1.4, 1); s.add(core);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTexture('rgba(255,120,40,'), blending: THREE.AdditiveBlending, transparent:true, depthWrite:false, opacity:.55}));
      glow.position.set(fx, fs*0.8, fz); glow.scale.setScalar(fs*6); s.add(glow);
      const rec = {sprite: sp, core, glow, base: fs, phase: Math.random()*10};
      if(i < Math.max(1, t.lights-1)){
        const pl = new THREE.PointLight(0xff7a1e, 24, 28, 2);
        pl.position.set(fx, fs*1.2, fz); s.add(pl); rec.light = pl;
      }
      this.fires.push(rec);
    });

    // ---------------- embers ----------------
    const emberCount = Math.floor(260 * t.particles);
    const eg = new THREE.BufferGeometry();
    const pos = new Float32Array(emberCount*3), vel = new Float32Array(emberCount);
    for(let i=0;i<emberCount;i++){
      pos[i*3] = rnd(-15,15); pos[i*3+1] = Math.random()*14; pos[i*3+2] = rnd(-85,85);
      vel[i] = 0.4 + Math.random()*1.2;
    }
    eg.setAttribute('position', new THREE.BufferAttribute(pos,3));
    const emberMat = new THREE.PointsMaterial({color:0xff8a3c, size:0.07, transparent:true, opacity:.85, blending:THREE.AdditiveBlending, depthWrite:false});
    this.embers = new THREE.Points(eg, emberMat); this.emberVel = vel; s.add(this.embers);

    // ---------------- rain ----------------
    const rainCount = Math.floor(1000 * t.particles);
    const rg = new THREE.BufferGeometry();
    const rpos = new Float32Array(rainCount*3);
    for(let i=0;i<rainCount;i++){
      rpos[i*3] = rnd(-30,30); rpos[i*3+1] = Math.random()*22; rpos[i*3+2] = rnd(-30,30);
    }
    rg.setAttribute('position', new THREE.BufferAttribute(rpos,3));
    const rainMat = new THREE.PointsMaterial({color:0x9fc8e8, size:0.07, transparent:true, opacity:.45, depthWrite:false});
    this.rain = new THREE.Points(rg, rainMat); s.add(this.rain);

    this.applyWeather();
  }

  applyWeather(){
    const t = this.tierRef;
    const w = settings.weather;
    let d = 0.028 * t.fogMul;
    if(w === 'fog') d *= 2.0;
    if(w === 'storm') d *= 1.45;
    this.scene.fog.density = d;
    if(this.rain) this.rain.visible = (w === 'storm') && !settings.battery;
    this.scene.background = new THREE.Color(w === 'fog' ? 0x0d1319 : (w === 'storm' ? 0x05070a : 0x080d15));
    this.scene.fog.color.copy(this.scene.background);
  }

  castRay(origin, dir, maxDist=200){
    let best = maxDist, hitN = null;
    for(const c of this.colliders){
      const tt = this.rayBox(origin, dir, c);
      if(tt !== null && tt < best){ best = tt; hitN = c; }
    }
    return { dist: best, collider: hitN, hit: best < maxDist };
  }
  rayBox(o, d, c){
    let tmin = 0, tmax = Infinity;
    for(const ax of ['x','y','z']){
      const od = o[ax], dd = d[ax];
      const mn = c.min[ax], mx = c.max[ax];
      if(Math.abs(dd) < 1e-6){ if(od < mn || od > mx) return null; }
      else {
        let t1 = (mn-od)/dd, t2 = (mx-od)/dd;
        if(t1 > t2){ const tmp=t1; t1=t2; t2=tmp; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if(tmin > tmax) return null;
      }
    }
    return tmin;
  }
  resolveCircle(pos, radius){
    const b = this.bounds;
    for(const c of this.colliders){
      if(pos.y > c.max.y - 0.1) continue;
      const cx = Math.max(c.min.x, Math.min(pos.x, c.max.x));
      const cz = Math.max(c.min.z, Math.min(pos.z, c.max.z));
      const dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx*dx + dz*dz;
      if(d2 < radius*radius){
        const d = Math.sqrt(d2) || 0.0001;
        if(d2 < 1e-8){
          const toMinX = Math.abs(pos.x - c.min.x), toMaxX = Math.abs(pos.x - c.max.x);
          const toMinZ = Math.abs(pos.z - c.min.z), toMaxZ = Math.abs(pos.z - c.max.z);
          const m = Math.min(toMinX,toMaxX,toMinZ,toMaxZ);
          if(m === toMinX) pos.x = c.min.x - radius;
          else if(m === toMaxX) pos.x = c.max.x + radius;
          else if(m === toMinZ) pos.z = c.min.z - radius;
          else pos.z = c.max.z + radius;
        } else {
          const push = (radius - d);
          pos.x += dx/d * push; pos.z += dz/d * push;
        }
      }
    }
    pos.x = Math.max(b.minX, Math.min(b.maxX, pos.x));
    pos.z = Math.max(b.minZ, Math.min(b.maxZ, pos.z));
    return pos;
  }

  spawnPoints(){
    return [
      {x:0, z:60, yaw:0}, {x:0, z:-60, yaw:Math.PI},
      {x:-6, z:0, yaw:-Math.PI/2}, {x:6, z:0, yaw:Math.PI/2},
      {x:0, z:20, yaw:0}, {x:0, z:-30, yaw:Math.PI}
    ];
  }
  enemySpawns(){
    return [
      {x:-4, z:-10}, {x:5, z:-18}, {x:0, z:-34}, {x:-6, z:-46},
      {x:6, z:4}, {x:-4, z:22}, {x:4.5, z:34}, {x:0, z:46}, {x:-6, z:52}
    ];
  }

  update(dt, elapsed){
    this.time = elapsed;
    for(const f of this.fires){
      const k = 1 + Math.sin(elapsed*7 + f.phase)*0.12 + Math.sin(elapsed*17 + f.phase)*0.06;
      const k2 = 1 + Math.sin(elapsed*11 + f.phase*1.7)*0.18;
      f.sprite.scale.set(f.base*1.5*k2, f.base*2.6*k, 1);
      f.sprite.material.opacity = 0.85 + Math.sin(elapsed*9+f.phase)*0.1;
      if(f.core) f.core.scale.set(f.base*0.8*k, f.base*1.4*k2, 1);
      if(f.glow) f.glow.scale.setScalar(f.base*6*(1 + Math.sin(elapsed*5+f.phase)*0.07));
      if(f.light) f.light.intensity = 20*k;
    }
    if(this.embers.visible && !settings.battery){
      const p = this.embers.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        let y = p.getY(i) + this.emberVel[i]*dt;
        if(y > 16){ y = 0.2; p.setX(i, rnd(-15,15)); p.setZ(i, rnd(-85,85)); }
        p.setY(i, y);
      }
      p.needsUpdate = true;
    }
    if(this.rain.visible){
      const p = this.rain.geometry.attributes.position;
      const cx = this._focus ? this._focus.x : 0, cz = this._focus ? this._focus.z : 0;
      for(let i=0;i<p.count;i++){
        let y = p.getY(i) - 26*dt;
        if(y < 0){ y = 22; p.setX(i, cx + rnd(-30,30)); p.setZ(i, cz + rnd(-30,30)); }
        p.setY(i, y);
      }
      p.needsUpdate = true;
    }
  }
  focus(pos){ this._focus = pos; }
}
