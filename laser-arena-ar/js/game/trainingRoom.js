// TrainingRoom — the full 3D training arena: concrete floor, panel walls, pillars, crates,
// server racks, ceiling pipes, neon strips and real lights. Also returns obstacle data used
// by drone avoidance, player collision and shot raycasts.
import * as THREE from '../vendor/three.module.js?b=20261216062755';
import { roundedBox } from './weapon.js?b=20261216062755';

function concreteTexture(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#39424f';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 26; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const a = Math.random() * 0.09;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.6})`;
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  // panel seams
  ctx.strokeStyle = 'rgba(0,0,0,.45)';
  ctx.lineWidth = 2;
  const step = size / 4;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(size, i * step); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function panelTexture(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b3644';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(120,160,200,.12)';
  ctx.lineWidth = 3;
  for (let x = 0; x < size; x += size / 4) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size); ctx.stroke(); }
  for (let y = 0; y < size; y += size / 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke(); }
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.18})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, Math.random() * 60, Math.random() * 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTrainingRoom(scene, quality) {
  const preset = quality.preset;
  const group = new THREE.Group();
  scene.add(group);

  const W = 18, D = 24, H = 6.4;
  const obstacles = [];
  const collisionMeshes = [];
  const colliders = []; // AABBs for player collision

  const texSize = 512;
  const floorTex = concreteTexture(texSize);
  floorTex.repeat.set(6, 8);
  const wallTex = panelTexture(512);
  wallTex.repeat.set(4, 2);

  const matFloor = new THREE.MeshStandardMaterial({ map: floorTex, color: 0xdfe7f2, metalness: 0.2, roughness: 0.72, envMapIntensity: 0.8 });
  const matWall = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xd3dcea, metalness: 0.35, roughness: 0.62, envMapIntensity: 0.9 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x39445a, metalness: 0.6, roughness: 0.45 });
  const matCrate = new THREE.MeshStandardMaterial({ color: 0x55647d, metalness: 0.5, roughness: 0.5 });
  const matRack = new THREE.MeshStandardMaterial({ color: 0x2a3547, metalness: 0.7, roughness: 0.4 });
  const matNeon = new THREE.MeshStandardMaterial({ color: 0x0a2530, emissive: 0x33e1ff, emissiveIntensity: 2.6, metalness: 0.3, roughness: 0.4 });
  const matNeonMag = new THREE.MeshStandardMaterial({ color: 0x2a0a16, emissive: 0xff2d78, emissiveIntensity: 2.2, metalness: 0.3, roughness: 0.4 });

  // floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D, 1, 1), matFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = preset.shadows;
  group.add(floor);
  collisionMeshes.push(floor);

  // ceiling
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), matDark);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  group.add(ceil);
  collisionMeshes.push(ceil);

  // walls
  const wallDefs = [
    { pos: [0, H / 2, -D / 2], rot: 0, w: W },
    { pos: [0, H / 2, D / 2], rot: 0, w: W },
    { pos: [-W / 2, H / 2, 0], rot: Math.PI / 2, w: D },
    { pos: [W / 2, H / 2, 0], rot: Math.PI / 2, w: D }
  ];
  for (const w of wallDefs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w.w, H, 0.3), matWall);
    wall.position.set(w.pos[0], w.pos[1], w.pos[2]);
    wall.rotation.y = w.rot;
    wall.receiveShadow = preset.shadows;
    group.add(wall);
    collisionMeshes.push(wall);
    // neon strip along the wall
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w.w * 0.86, 0.09, 0.06), matNeon);
    strip.position.set(w.pos[0], 2.9, w.pos[2]);
    strip.rotation.y = w.rot;
    if (w.rot === 0) strip.position.z += (w.pos[2] > 0 ? -0.2 : 0.2);
    else strip.position.x += (w.pos[0] > 0 ? -0.2 : 0.2);
    group.add(strip);
  }

  // wall signage (canvas texture, no external assets)
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024; signCanvas.height = 256;
  const sc = signCanvas.getContext('2d');
  sc.fillStyle = '#050a12';
  sc.fillRect(0, 0, 1024, 256);
  sc.font = '900 120px "Segoe UI", Arial, sans-serif';
  sc.textAlign = 'center';
  sc.textBaseline = 'middle';
  sc.shadowColor = '#33e1ff';
  sc.shadowBlur = 28;
  sc.fillStyle = '#bff4ff';
  sc.fillText('LASER ARENA AR', 512, 108);
  sc.shadowBlur = 0;
  sc.font = '600 44px "Segoe UI", Arial, sans-serif';
  sc.fillStyle = '#ff5c92';
  sc.fillText('7ADHM STUDIOS  •  TRAINING DECK', 512, 196);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), new THREE.MeshBasicMaterial({ map: signTex, transparent: false }));
  sign.position.set(0, 4.3, -D / 2 + 0.18);
  group.add(sign);
  const signLight = new THREE.PointLight(0x33e1ff, 6, 10, 2);
  signLight.position.set(0, 4.0, -D / 2 + 1.2);
  group.add(signLight);

  // floor arena markings
  const ringGeo = new THREE.RingGeometry(4.6, 4.75, 64);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x33e1ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  group.add(ring);
  const crossGeo = new THREE.PlaneGeometry(9.4, 0.06);
  for (let i = 0; i < 2; i++) {
    const c = new THREE.Mesh(crossGeo, new THREE.MeshBasicMaterial({ color: 0xff2d78, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
    c.rotation.x = -Math.PI / 2;
    c.rotation.z = i * Math.PI / 2;
    c.position.y = 0.011;
    group.add(c);
  }

  // pillars
  const pillarPositions = [[-5.6, -7.5], [5.6, -7.5], [-5.6, 7.5], [5.6, 7.5]];
  for (const [x, z] of pillarPositions) {
    const pillar = new THREE.Mesh(roundedBox(1.1, H, 1.1, 0.06), matWall);
    pillar.position.set(x, H / 2, z);
    pillar.castShadow = preset.shadows;
    pillar.receiveShadow = preset.shadows;
    group.add(pillar);
    collisionMeshes.push(pillar);
    colliders.push({ minX: x - 0.62, maxX: x + 0.62, minZ: z - 0.62, maxZ: z + 0.62 });
    obstacles.push({ center: new THREE.Vector3(x, 1.4, z), radius: 0.85 });
    obstacles.push({ center: new THREE.Vector3(x, 3.8, z), radius: 0.85 });
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 1.18), matNeonMag);
    band.position.set(x, 2.4, z);
    group.add(band);
  }

  // crates and barriers
  const crateSpots = [
    [-2.2, -3.2, 1.0], [1.6, -4.6, 0.9], [3.4, 2.2, 1.1], [-3.6, 4.4, 1.0],
    [6.4, -1.6, 0.95], [-6.8, -0.8, 1.05], [-5.2, 8.6, 1.0], [-1.4, -8.6, 0.9]
  ];
  for (const [x, z, s] of crateSpots) {
    const stack = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < stack; i++) {
      const size = s * (1 - i * 0.18);
      const crate = new THREE.Mesh(roundedBox(size, size * 0.92, size, 0.05), matCrate);
      crate.position.set(x + (Math.random() - 0.5) * 0.12, size * 0.46 + i * size * 0.9, z + (Math.random() - 0.5) * 0.12);
      crate.rotation.y = Math.random() * 0.6;
      crate.castShadow = preset.shadows;
      crate.receiveShadow = preset.shadows;
      group.add(crate);
      collisionMeshes.push(crate);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(size * 1.01, 0.03, size * 1.01), i % 2 ? matNeon : matNeonMag);
      trim.position.copy(crate.position);
      trim.position.y += size * 0.3;
      trim.rotation.y = crate.rotation.y;
      group.add(trim);
    }
    colliders.push({ minX: x - s * 0.6, maxX: x + s * 0.6, minZ: z - s * 0.6, maxZ: z + s * 0.6 });
    obstacles.push({ center: new THREE.Vector3(x, 0.6, z), radius: s * 0.7 });
  }

  // low barriers
  const barrierSpots = [[0, -6.4, 0], [-4.6, 1.2, Math.PI / 2], [4.6, -1.2, Math.PI / 2], [6.6, 5.2, 0]];
  for (const [x, z, rot] of barrierSpots) {
    const bar = new THREE.Mesh(roundedBox(3.2, 0.85, 0.4, 0.05), matDark);
    bar.position.set(x, 0.42, z);
    bar.rotation.y = rot;
    bar.castShadow = preset.shadows;
    bar.receiveShadow = preset.shadows;
    group.add(bar);
    collisionMeshes.push(bar);
    const len = 3.2, half = 0.22;
    if (rot === 0) colliders.push({ minX: x - len / 2, maxX: x + len / 2, minZ: z - half, maxZ: z + half });
    else colliders.push({ minX: x - half, maxX: x + half, minZ: z - len / 2, maxZ: z + len / 2 });
    obstacles.push({ center: new THREE.Vector3(x, 0.5, z), radius: 1.1 });
  }

  // server racks against the far wall
  for (let i = 0; i < 6; i++) {
    const rack = new THREE.Mesh(roundedBox(1.1, 2.2, 0.7, 0.04), matRack);
    rack.position.set(-6.6 + i * 2.6, 1.1, -11.2);
    rack.castShadow = preset.shadows;
    group.add(rack);
    collisionMeshes.push(rack);
    colliders.push({ minX: rack.position.x - 0.6, maxX: rack.position.x + 0.6, minZ: -11.6, maxZ: -10.8 });
    obstacles.push({ center: new THREE.Vector3(rack.position.x, 1.1, -11.2), radius: 0.85 });
    for (let k = 0; k < 5; k++) {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.02), k % 2 ? matNeon : matNeonMag);
      led.position.set(rack.position.x - 0.35 + k * 0.17, 1.9 - k * 0.12, -10.84);
      group.add(led);
    }
  }

  // ceiling pipes and cable trays
  for (let i = 0; i < 3; i++) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, D * 0.94, 10), matDark);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(-4 + i * 4, H - 0.45 - i * 0.12, 0);
    group.add(pipe);
  }
  for (let i = 0; i < 7; i++) {
    const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), matDark);
    hanger.position.set(-4 + (i % 3) * 4, H - 0.22, -9 + i * 3);
    group.add(hanger);
  }

  // ceiling light fixtures
  const lightPositions = [[-4, -6], [4, -6], [-4, 4], [4, 4]];
  for (const [x, z] of lightPositions) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.6), matDark);
    housing.position.set(x, H - 0.2, z);
    group.add(housing);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.42), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbfe9ff, emissiveIntensity: 2.6 }));
    bulb.position.set(x, H - 0.28, z);
    group.add(bulb);
  }

  // ---- lighting ----
  const hemi = new THREE.HemisphereLight(0xbcd8ff, 0x1a2432, 1.05);
  const ambient = new THREE.AmbientLight(0x6f8bb0, 0.55);
  group.add(ambient);
  group.add(hemi);

  const key = new THREE.DirectionalLight(0xdcecff, 2.6);
  key.position.set(6, 12, 6);
  if (preset.shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(preset.shadowMap, preset.shadowMap);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 40;
    key.shadow.camera.left = -14; key.shadow.camera.right = 14;
    key.shadow.camera.top = 14; key.shadow.camera.bottom = -14;
    key.shadow.bias = -0.0012;
    key.shadow.normalBias = 0.02;
  }
  group.add(key);

  const fill = new THREE.DirectionalLight(0x6f9cff, 0.9);
  fill.position.set(-8, 6, -8);
  group.add(fill);

  const points = [];
  for (const [x, z] of lightPositions) {
    const pl = new THREE.PointLight(0xbfe9ff, 14, 18, 2);
    pl.position.set(x, H - 0.5, z);
    group.add(pl);
    points.push(pl);
  }
  const neonGlow = new THREE.PointLight(0x33e1ff, 8, 14, 2);
  neonGlow.position.set(0, 2.6, 6.5);
  group.add(neonGlow);

  const magentaGlow = new THREE.PointLight(0xff2d78, 5, 12, 2);
  magentaGlow.position.set(0, 2.4, -8);
  group.add(magentaGlow);

  const bounds = new THREE.Box3(
    new THREE.Vector3(-W / 2 + 0.5, 0.2, -D / 2 + 0.5),
    new THREE.Vector3(W / 2 - 0.5, H - 0.4, D / 2 - 0.5)
  );

  const spawnPoints = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    spawnPoints.push(new THREE.Vector3(Math.cos(a) * 7.2, 1.6 + Math.random() * 2.4, Math.sin(a) * 9.4));
  }
  spawnPoints.push(new THREE.Vector3(0, 3.2, -9.5), new THREE.Vector3(0, 3.4, 9.5));

  return {
    group, obstacles, colliders, collisionMeshes, bounds, spawnPoints,
    size: { W, D, H },
    groundY: 0,
    lights: { hemi, key, fill, points, neonGlow, magentaGlow }
  };
}
