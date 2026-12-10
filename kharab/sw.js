const CACHE = 'kharab-v1';
const ASSETS = [
  './', './index.html', './manifest.json',
  './js/main.js', './js/world.js', './js/actors.js', './js/audio.js', './js/net.js', './js/ui.js', './js/quality.js',
  './vendor/three.module.js', './vendor/three.core.js',
  './vendor/jsm/loaders/GLTFLoader.js', './vendor/jsm/loaders/RGBELoader.js', './vendor/jsm/loaders/HDRLoader.js',
  './vendor/jsm/utils/SkeletonUtils.js', './vendor/jsm/utils/BufferGeometryUtils.js', './vendor/peerjs.min.js',
  './assets/sky.hdr',
  './icons/icon-192.png','./icons/icon-256.png','./icons/icon-512.png','./icons/icon-180.png','./icons/icon-32.png','./icons/icon.svg',
  './assets/tex/road_col.jpg','./assets/tex/road_nor.jpg','./assets/tex/road_rough.jpg',
  './assets/tex/wall_col.jpg','./assets/tex/wall_nor.jpg','./assets/tex/wall_rough.jpg',
  './assets/tex/brick_col.jpg','./assets/tex/brick_nor.jpg','./assets/tex/brick_rough.jpg',
  './assets/tex/rust_col.jpg','./assets/tex/rust_nor.jpg','./assets/tex/rust_rough.jpg',
  './assets/models/Soldier.glb',
  './assets/models/bolt_action_rifle_7_62/bolt_action_rifle_7_62.gltf'
];
self.addEventListener('install', e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', e=>{
  if(e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(hit=>hit || fetch(e.request).then(res=>{
    const copy = res.clone();
    caches.open(CACHE).then(c=>c.put(e.request, copy)).catch(()=>{});
    return res;
  }).catch(()=>caches.match('./index.html'))));
});
