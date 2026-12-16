// LASER ARENA AR — bootstrap, menus, game flow. 7ADHM STUDIOS / ادهم ياسر محمد
import * as THREE from './vendor/three.module.js?b=20261216063711';
import { SettingsManager } from './core/settings.js?b=20261216063711';
import { SaveManager } from './core/save.js?b=20261216063711';
import { AudioManager } from './core/audio.js?b=20261216063711';
import { HapticsManager } from './core/haptics.js?b=20261216063711';
import { QualityManager } from './core/quality.js?b=20261216063711';
import { Engine } from './game/engine.js?b=20261216063711';
import { ShowcaseScene, TrainingScene, ARScene } from './game/scenes.js?b=20261216063711';
import { UI } from './ui/ui.js?b=20261216063711';
import { setLang, lang } from './ui/i18n.js?b=20261216063711';
import { ARManager } from './ar/arManager.js?b=20261216063711';
import { Multiplayer } from './net/multiplayer.js?b=20261216063711';

const $ = (id) => document.getElementById(id);

const app = {
  settings: null, save: null, quality: null, audio: null, haptics: null,
  engine: null, ui: null, menu: null, world: null, mode: 'menu', boosts: {}
};

function tBoth(ar, en) { return lang() === 'ar' ? ar : en; }

async function boot() {
  app.settings = new SettingsManager();
  app.save = new SaveManager();
  app.quality = new QualityManager(app.settings);
  app.audio = new AudioManager(app.settings);
  app.haptics = new HapticsManager(app.settings);

  const canvas = $('gl');
  app.engine = new Engine(canvas, app.settings, app.quality);
  app.quality.resolve(app.engine.renderer);
  app.quality.applyToRenderer(app.engine.renderer);

  setLang(app.settings.get('lang'));

  app.ui = new UI({
    settings: app.settings, save: app.save, audio: app.audio, haptics: app.haptics,
    onStart: () => startTraining(),
    onStartAR: () => startAR(),
    onQuit: () => quitToMenu(),
    onResume: () => resumeMatch(),
    onLangChange: () => setLang(app.settings.get('lang')),
    onQualityChange: () => applyQuality(),
    onSkinChange: () => {}
  });
  app.ui.onPause = () => pauseMatch();
  app.ui.onTrigger = (v) => { const c = currentCombat(); if (c) c.setTrigger(v); };
  app.ui.onReload = () => { const c = currentCombat(); if (c) c.reload(); };
  app.ui.onPlace = () => { if (app.world && app.world.ar) app.world.ar.placeFromLastHit(); };
  app.ui.onSettingsClosed = () => { applyQuality(); };

  app.net = new Multiplayer({
    onStatus: (st) => handleNetStatus(st),
    onWorld: (msg) => { const c = currentCombat(); if (c) c.applyRemoteWorld(msg); },
    onEvent: (msg) => {
      if (msg.t === 'hit') { const c = currentCombat(); if (c) c.applyRemoteHit(msg); }
      if (msg.t === 'hello') { const c = currentCombat(); if (c) c._hudDirty = true; }
    },
    onClosed: () => {
      app.ui.mpStatus(tBoth('الاتصال اتقطع. ارجع للغرفة وحاول تاني.', 'Connection closed. Go back and try again.'), true);
      if (app.mode === 'training') quitToMenu();
    }
  });
  app.netRole = null;
  app.ui.onHostRoom = () => hostRoom();
  app.ui.onJoinRoom = (code) => joinRoom(code);
  app.ui.onMpStart = () => { if (app.netRole === 'host') startTraining(); };

  app.menu = new ShowcaseScene(app.engine);
  app.engine.setWorld(app.menu);
  app.engine.start();

  const unlock = async () => {
    await app.audio.init();
    app.audio.resume();
    app.audio.applyVolumes();
    app.settings.onChange((k) => { if (k === 'volume' || k === 'music') app.audio.applyVolumes(); });
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('touchstart', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('touchstart', unlock);
  window.addEventListener('keydown', unlock);

  $('loading').classList.add('hidden');
  window.__booted = true;
  setInterval(() => { if (app.ui) app.ui.setFps(app.engine.fps); }, 500);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  exposeDebugApi();
}

async function hostRoom() {
  if (!app.net.available) { app.ui.mpStatus(tBoth('مكتبة الاتصال مش محمّلة.', 'Network library not loaded.'), true); return; }
  try {
    const code = await app.net.host();
    app.netRole = 'host';
    app.ui.mpShowCode(code);
    app.ui.mpStatus(tBoth('مستني صاحبك ينضم بالكود…', 'Waiting for your friend to join with the code…'));
  } catch (e) {
    app.netRole = null;
    app.ui.mpStatus(tBoth('مش قادر أفتح غرفة (' + e.message + ')', 'Could not open a room (' + e.message + ')'), true);
  }
}

async function joinRoom(code) {
  if (!app.net.available) { app.ui.mpStatus(tBoth('مكتبة الاتصال مش محمّلة.', 'Network library not loaded.'), true); return; }
  app.ui.mpStatus(tBoth('بجرّب أدخل الغرفة…', 'Connecting…'));
  try {
    await app.net.join(code);
    app.netRole = 'guest';
    app.ui.mpStatus(tBoth('اتصلنا! جاري بدء المعركة…', 'Connected! Starting…'));
    setTimeout(() => startTraining(), 400);
  } catch (e) {
    app.netRole = null;
    const map = {
      'room-not-found': tBoth('مفيش غرفة بالكود ده.', 'No room with that code.'),
      'bad-code': tBoth('الكود مش صحيح.', 'That code is not valid.'),
      'timeout': tBoth('الغرفة مش بترد. غالباً الشبكة عندك بتمنع الاتصال المباشر بين الجهازين — جرّب شبكة تانية أو بيانات الموبايل.', 'The room did not answer. Your network is probably blocking the direct device-to-device connection - try another network or mobile data.'),
      'peerjs-missing': tBoth('مكتبة الاتصال مش محمّلة.', 'Network library not loaded.')
    };
    app.ui.mpStatus(map[e.message] || tBoth('فشل الاتصال: ' + e.message, 'Connection failed: ' + e.message), true);
  }
}

function handleNetStatus(st) {
  if (!st) return;
  if (st.state === 'connected') {
    app.ui.mpStatus(tBoth('متصل — ' + (st.role === 'host' ? 'انت المضيف' : 'انت اللاعب التاني'), 'Connected'));
    app.ui.mpShowStart(st.role === 'host');
    if (st.role === 'guest') { app.ui.mpShowCode(st.code); }
  } else if (st.state === 'waiting') {
    app.ui.mpStatus(tBoth('مستني صاحبك…', 'Waiting for a friend…'));
  } else if (st.state === 'closed') {
    app.ui.mpStatus(tBoth('الغرفة اتقفلت.', 'Room closed.'), true);
  } else if (st.state === 'error') {
    app.ui.mpStatus(tBoth('خطأ في الاتصال: ' + st.message, 'Connection error: ' + st.message), true);
  }
}

function currentCombat() {
  const w = app.engine && app.engine.world;
  return w && w.combat ? w.combat : null;
}

function applyQuality() {
  if (!app.engine) return;
  app.quality.resolve(app.engine.renderer);
  app.quality.applyToRenderer(app.engine.renderer);
  if (app.engine.world && app.engine.world.onQualityChange) app.engine.world.onQualityChange(app.quality.preset);
}

function skinColor() {
  const skins = { cyan: 0x33e1ff, crimson: 0xff2d78, toxic: 0x7dff5e, gold: 0xffc23d };
  return skins[app.save.data.skin] || 0x33e1ff;
}

function trainingDeps() {
  return {
    settings: app.settings, save: app.save, audio: app.audio, haptics: app.haptics, ui: app.ui,
    skinColor: skinColor(), boosts: app.boosts,
    net: app.netRole ? app.net : null, netRole: app.netRole,
    callbacks: {
      onWave: (n, boss) => {
        app.ui.waveBanner(tBoth(`الموجة ${n}`, `WAVE ${n}`));
        if (boss) app.ui.toast(tBoth('زعيم قادم!', 'Boss incoming!'), 2600);
      },
      onWaveCleared: (n, bonus) => app.ui.toast(tBoth(`خلصت الموجة ${n} — +${bonus} كوينز`, `Wave ${n} cleared — +${bonus} coins`)),
      onKill: () => app.ui.hitmarker(true),
      onHit: (killed) => { if (!killed) app.ui.hitmarker(false); },
      onPlayerHit: () => app.ui.damageFlash(),
      onGameOver: (data) => endMatch(data),
      onPause: () => pauseMatch()
    }
  };
}

function startTraining() {
  app.audio.resume();
  applyQuality();
  if (!app.netRole) app.net.leave();
  app.boosts = app.save.consumeBoosts();
  const world = new TrainingScene(app.engine, trainingDeps());
  app.world = world;
  app.mode = 'training';
  app.engine.paused = false;
  app.ui.hideAll();
  app.ui.showHud(true);
  app.engine.setWorld(world);
  if (window.__LA) window.__LA.mode = 'training';
}

async function startAR() {
  app.audio.resume();
  const cap = await ARManager.capability();
  if (!cap.supported) {
    showARUnsupported(cap);
    return;
  }
  app.boosts = app.save.consumeBoosts();
  const deps = trainingDeps();
  deps.onSessionEnd = () => quitToMenu();
  const world = new ARScene(app.engine, deps);
  app.world = world;
  app.mode = 'ar';
  app.ui.hideAll();
  app.ui.showHud(true);
  $('ar-hud').classList.remove('hidden');
  app.ui.arHint(tBoth('حرّك الموبايل على الأرض عشان نلاقي سطح…', 'Move the phone over the floor to find a surface…'));
  app.engine.setWorld(world);
  try {
    await world.begin($('ar-hud'));
    if (window.__LA) { window.__LA.mode = 'ar'; window.__LA.arCapabilities = world.ar.capabilities; }
  } catch (e) {
    $('ar-hud').classList.add('hidden');
    app.world = null;
    app.mode = 'menu';
    app.ui.showHud(false);
    app.engine.setWorld(app.menu);
    showARUnsupported({ supported: false, reason: e.code || 'session-failed', details: e.details || {} });
  }
}

function showARUnsupported(cap) {
  const reasons = {
    'insecure': tBoth('الصفحة لازم تكون مفتوحة على https.', 'The page must be served over https.'),
    'no-xr': tBoth('المتصفح ده مش بيدعم WebXR أصلاً.', 'This browser does not support WebXR at all.'),
    'no-immersive-ar': tBoth('المتصفح بيدعم WebXR لكن الجهاز مش بيدعم جلسة AR غامرة (immersive-ar).', 'WebXR is present but this device does not support an immersive-ar session.'),
    'probe-failed': tBoth('محاولة فحص دعم AR فشلت.', 'Checking AR support failed.'),
    'session-failed': tBoth('المتصفح رفض يفتح جلسة AR.', 'The browser refused to open an AR session.')
  };
  const lines = [
    tBoth('وضع AR بيحتاج موبايل أندرويد بيدعم ARCore، وChrome حديث، وإذن كاميرا.', 'AR mode needs an Android phone with ARCore support, a recent Chrome, and camera permission.'),
    tBoth('الفحص على الجهاز ده قال: ' + (reasons[cap.reason] || cap.reason), 'The check on this device reported: ' + (reasons[cap.reason] || cap.reason)),
    tBoth('وضع التدريب ثلاثي الأبعاد شغال على أي جهاز، وفيه نفس الدرونز والأسلحة والموجات.', 'The 3D training mode runs on any device with the same drones, weapons and waves.')
  ];
  if (cap.details && cap.details.message) lines.push(cap.details.message);
  app.ui.arNotice(tBoth('وضع الواقع المعزز مش متاح هنا', 'AR mode is not available here'), lines);
}

function pauseMatch() {
  if (app.mode === 'menu') return;
  app.engine.paused = true;
  if (app.world && app.world.player) app.world.player.setEnabled(false);
  const c = currentCombat();
  if (c) c.setTrigger(false);
  app.ui.show('pause');
}

function resumeMatch() {
  app.ui.hide('pause');
  app.engine.paused = false;
  if (app.world && app.world.player) app.world.player.setEnabled(true);
}

function endMatch(data) {
  app.mode = 'over';
  if (app.world && app.world.player) app.world.player.setEnabled(false);
  app.ui.results(data);
  app.ui.showHud(false);
}

function quitToMenu() {
  if (app.net && app.net.role) { app.net.leave(); app.netRole = null; }
  app.engine.paused = false;
  app.mode = 'menu';
  app.ui.hideAll();
  app.ui.showHud(false);
  $('ar-hud').classList.add('hidden');
  app.world = null;
  app.engine.setWorld(app.menu);
  app.ui.show('menu');
  app.ui.refreshMenuStats();
  if (window.__LA) window.__LA.mode = 'menu';
}

function exposeDebugApi() {
  window.__LA = {
    version: '1.0.0-stage1',
    mode: 'menu',
    THREE,
    app,
    get state() {
      const c = currentCombat();
      return c ? c.debugState() : { mode: app.mode };
    },
    hud() { const c = currentCombat(); return c ? c.hudState() : null; },
    fps() { return app.engine.fps; },
    startTraining,
    startAR,
    quit: quitToMenu,
    pause: pauseMatch,
    resume: resumeMatch,
    fire() { const c = currentCombat(); return c ? c.fire() : false; },
    reload() { const c = currentCombat(); if (c) c.reload(); },
    setTrigger(v) { const c = currentCombat(); if (c) c.setTrigger(v); },
    startWave(n) { const c = currentCombat(); if (c) c.startWave(n); },
    spawnDrone(type) { const c = currentCombat(); if (c) c._spawnDrone(type); },
    addCoins(n) { app.save.addCoins(n); app.ui.refreshMenuStats(); return app.save.data.coins; },
    resetProgress() { app.save.reset(); app.ui.refreshMenuStats(); },
    errors() { return window.__errors || []; }
  };
}

window.addEventListener('load', () => {
  boot().catch((e) => {
    console.error('boot failed', e);
    const el = $('loading-text');
    if (el) el.textContent = 'فشل التحميل: ' + (e && e.message ? e.message : e);
    if (window.__errors) window.__errors.push('boot: ' + (e && e.message ? e.message : e));
  });
});
