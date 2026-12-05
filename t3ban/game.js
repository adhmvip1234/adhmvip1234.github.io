/* 7ADHM SNAKE — سناك أرينا · 7ADHM STUDIOS · ادهم ياسر محمد */
(function () {
'use strict';

var TAU = Math.PI * 2;
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function rnd(a, b) { return a + Math.random() * (b - a); }
function ri(n) { return (Math.random() * n) | 0; }
function angDiff(a, b) { var d = (a - b + Math.PI * 3) % TAU - Math.PI; return d; }
function hexA(hex, a) {
  var h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  var n = parseInt(h, 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

var SKINS = [
  { n: 'نار',   c1: '#ff5a3c', c2: '#ffd166', g: '#ff7a4d', p: 0,   pt: 'stripe' },
  { n: 'سما',   c1: '#3ddcff', c2: '#eafcff', g: '#5ee7ff', p: 0,   pt: 'stripe' },
  { n: 'أخضر',  c1: '#54ff9f', c2: '#0c3d22', g: '#6dffb0', p: 0,   pt: 'solid'  },
  { n: 'بنفسج', c1: '#a97bff', c2: '#ffe6ff', g: '#c49bff', p: 180, pt: 'stripe' },
  { n: 'دهبي',  c1: '#ffc93c', c2: '#6b3f00', g: '#ffd75e', p: 240, pt: 'dot'    },
  { n: 'فوشيا', c1: '#ff4fd8', c2: '#2b0b3a', g: '#ff77e2', p: 300, pt: 'stripe' },
  { n: 'توت',   c1: '#ff6b6b', c2: '#2b0b3a', g: '#ff8f8f', p: 360, pt: 'dot'    },
  { n: 'بحر',   c1: '#2f7dff', c2: '#bfe0ff', g: '#5aa0ff', p: 420, pt: 'stripe' },
  { n: 'ليمون', c1: '#c6ff3c', c2: '#204000', g: '#dcff7a', p: 480, pt: 'dot'    },
  { n: 'لبن',   c1: '#eef3fb', c2: '#8a95a8', g: '#ffffff', p: 560, pt: 'solid'  },
  { n: 'ظل',    c1: '#3a3f4d', c2: '#9aa4b8', g: '#8fa0ff', p: 700, pt: 'dot'    },
  { n: 'ذهب',   c1: '#ffdf6b', c2: '#a8761a', g: '#ffe98a', p: 900, pt: 'solid'  }
];
var FOODC = ['#7ef9a2', '#67d8ff', '#ffd166', '#ff6b9d', '#c084fc', '#ff8f4d', '#9dff6b', '#ffe066'];
var BOTNAMES = ['نور', 'كريم', 'سيف', 'ميدو', 'زعيم', 'عمر', 'ليلى', 'صقر', 'قطة', 'جوكر', 'باسم',
  'تايجر', 'كوكو', 'فارس', 'هنا', 'رامي', 'شادي', 'ملك', 'دودو', 'سمسم', 'نيمو', 'رعد'];

var CFG = {
  worldR: 1600,
  speed: 3.1,
  boostSpeed: 5.9,
  turn: 0.082,
  step: 6,
  startMass: 40,
  botCount: 14,
  maxPts: 620
};

var QS = {};
(location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
  if (!kv) return;
  var a = kv.split('=');
  QS[a[0]] = decodeURIComponent(a[1] || '');
});
if (QS.demo) { CFG.botCount = 7; CFG.startMass = 190; }
if (QS.mock) { CFG.botCount = 8; CFG.startMass = 60; }

var Q = { level: 'med', dpr: 2, food: 1750, glow: true };

var cv = document.getElementById('cv');
var ctx = cv.getContext('2d', { alpha: false });
var mini = document.getElementById('mini');
var mctx = mini.getContext('2d');

var G = {
  state: 'menu',
  W: 0, H: 0, dpr: 1,
  cam: { x: 0, y: 0, s: 1 },
  snakes: [], player: null, food: [],
  parts: [], feed: [],
  foodGrid: null, foodDirty: true, bodyGrid: new Map(),
  t: 0, tk: 0, respawns: [], kills: 0, rank: 0,
  best: +(localStorage.getItem('snake7adhm_best') || 0),
  vib: localStorage.getItem('snake7adhm_vib') !== '0',
  sound: localStorage.getItem('snake7adhm_snd') !== '0',
  skin: +(localStorage.getItem('snake7adhm_skin') || 0),
  name: localStorage.getItem('snake7adhm_name') || ''
};

/* ---------------- sound ---------------- */
var Snd = (function () {
  var ac = null;
  function get() {
    if (!ac) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f1, f2, dur, type, vol) {
    if (!G.sound) return;
    var a = get(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f1, a.currentTime);
    if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), a.currentTime + dur);
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.exponentialRampToValueAtTime(vol || 0.09, a.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + dur + 0.02);
  }
  return {
    eat: function (big) { tone(big ? 620 : 780, big ? 900 : 1040, big ? 0.11 : 0.07, 'triangle', big ? 0.1 : 0.05); },
    kill: function () { tone(300, 760, 0.18, 'square', 0.07); setTimeout(function () { tone(760, 1100, 0.14, 'triangle', 0.06); }, 70); },
    die: function () { tone(320, 60, 0.6, 'sawtooth', 0.09); },
    click: function () { tone(520, 660, 0.05, 'sine', 0.05); },
    boost: function () { tone(200, 320, 0.09, 'sawtooth', 0.03); }
  };
})();

/* ---------------- glow sprites ---------------- */
var spriteCache = {};
function glowSprite(color) {
  var s = spriteCache[color];
  if (s) return s;
  var size = 64, c = document.createElement('canvas');
  c.width = c.height = size;
  var g = c.getContext('2d');
  var grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, hexA(color, 1));
  grd.addColorStop(0.34, hexA(color, 0.85));
  grd.addColorStop(0.62, hexA(color, 0.28));
  grd.addColorStop(1, hexA(color, 0));
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  spriteCache[color] = c;
  return c;
}

/* ---------------- world ---------------- */
function spawnFood(x, y, v, color, r) {
  var a = rnd(0, TAU), d = Math.sqrt(Math.random()) * (CFG.worldR - 60);
  var f = {
    x: x == null ? Math.cos(a) * d : x,
    y: y == null ? Math.sin(a) * d : y,
    v: v || 1,
    c: color || FOODC[ri(FOODC.length)],
    r: r || rnd(5, 7.5),
    ph: rnd(0, TAU),
    alive: true
  };
  G.food.push(f);
  G.foodDirty = true;
  return f;
}

function fillFood(n) {
  G.food = [];
  for (var i = 0; i < n; i++) spawnFood();
  G.foodDirty = true;
}

function makeSnake(name, skinIdx, isPlayer, mass) {
  var sk = SKINS[skinIdx % SKINS.length];
  var a = rnd(0, TAU);
  var d = isPlayer ? 0 : rnd(200, CFG.worldR * 0.82);
  var s = {
    name: name, isPlayer: !!isPlayer, skin: skinIdx % SKINS.length,
    c1: sk.c1, c2: sk.c2, glow: sk.g, pt: sk.pt || 'stripe',
    x: Math.cos(a) * d, y: Math.sin(a) * d,
    angle: a, target: a, mass: mass || CFG.startMass,
    boosting: false, alive: true, kills: 0, prot: isPlayer ? 150 : 0,
    path: [], aiTarget: null, aiTimer: ri(40), dash: 0, boostT: 0
  };
  for (var i = 0; i < 240; i++) {
    s.path.push({ x: s.x - Math.cos(a) * i * CFG.step, y: s.y - Math.sin(a) * i * CFG.step });
  }
  return s;
}

function radius(s) { return 11 + Math.min(16, s.mass * 0.0075); }
function bodyPts(s) { return clamp(Math.round((95 + s.mass * 1.15) / CFG.step), 22, CFG.maxPts); }
function bodyLen(s) { return Math.round(95 + s.mass * 1.15); }

function spawnBot() {
  var used = {}, i;
  for (i = 0; i < G.snakes.length; i++) used[G.snakes[i].name] = 1;
  var nm = BOTNAMES[ri(BOTNAMES.length)];
  for (i = 0; i < 8 && used[nm]; i++) nm = BOTNAMES[ri(BOTNAMES.length)] + (1 + ri(9));
  return makeSnake(nm, ri(SKINS.length), false, rnd(22, 90));
}

function seedArena() {
  G.snakes = [];
  G.parts = [];
  fillFood(Q.food);
  for (var i = 0; i < CFG.botCount; i++) {
    var b = spawnBot();
    if (i < 4) {
      var an = (i / 4) * TAU + rnd(-0.3, 0.3), dd = rnd(300, 640);
      b.x = Math.cos(an) * dd; b.y = Math.sin(an) * dd;
      for (var j = 0; j < b.path.length; j++) {
        b.path[j].x = b.x - Math.cos(b.angle) * j * CFG.step;
        b.path[j].y = b.y - Math.sin(b.angle) * j * CFG.step;
      }
    }
    G.snakes.push(b);
  }
  var lead = G.snakes[0];
  G.cam.x = lead.x; G.cam.y = lead.y;
}

/* ---------------- spatial grids ---------------- */
var CELL = 90;
function ckey(cx, cy) { return cx * 100003 + cy; }

function buildBodyGrid() {
  G.bodyGrid.clear();
  for (var i = 0; i < G.snakes.length; i++) {
    var s = G.snakes[i];
    if (!s.alive) continue;
    var r = radius(s), p = s.path, n = Math.min(p.length, bodyPts(s));
    for (var j = 2; j < n; j += 2) {
      var pt = p[p.length - 1 - j];
      var k = ckey(Math.floor(pt.x / CELL), Math.floor(pt.y / CELL));
      var arr = G.bodyGrid.get(k);
      if (!arr) { arr = []; G.bodyGrid.set(k, arr); }
      arr.push({ x: pt.x, y: pt.y, r: r, s: s });
    }
  }
}

function bodyNear(x, y, r, ignore) {
  var cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  for (var i = -1; i <= 1; i++) {
    for (var j = -1; j <= 1; j++) {
      var arr = G.bodyGrid.get(ckey(cx + i, cy + j));
      if (!arr) continue;
      for (var k = 0; k < arr.length; k++) {
        var p = arr[k];
        if (p.s === ignore || !p.s.alive) continue;
        var dx = p.x - x, dy = p.y - y, rr = r + p.r;
        if (dx * dx + dy * dy < rr * rr) return p;
      }
    }
  }
  return null;
}

function buildFoodGrid() {
  G.foodGrid = new Map();
  for (var i = 0; i < G.food.length; i++) {
    var f = G.food[i];
    if (!f.alive) continue;
    var k = ckey(Math.floor(f.x / CELL), Math.floor(f.y / CELL));
    var arr = G.foodGrid.get(k);
    if (!arr) { arr = []; G.foodGrid.set(k, arr); }
    arr.push(f);
  }
  G.foodDirty = false;
}

function foodNear(x, y, r) {
  if (!G.foodGrid) return null;
  var cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), out = [];
  for (var i = -1; i <= 1; i++) {
    for (var j = -1; j <= 1; j++) {
      var arr = G.foodGrid.get(ckey(cx + i, cy + j));
      if (!arr) continue;
      for (var k = 0; k < arr.length; k++) {
        var f = arr[k];
        if (!f.alive) continue;
        var dx = f.x - x, dy = f.y - y, rr = r + f.r;
        if (dx * dx + dy * dy < rr * rr) out.push(f);
      }
    }
  }
  return out;
}

/* ---------------- simulation ---------------- */
function steerAI(s) {
  s.aiTimer--;
  if (s.aiTimer <= 0) {
    s.aiTimer = 26 + ri(40);
    var best = null, bd = 1e12, i;
    for (i = 0; i < 26; i++) {
      var f = G.food[(Math.random() * G.food.length) | 0];
      if (!f || !f.alive) continue;
      var d = (f.x - s.x) * (f.x - s.x) + (f.y - s.y) * (f.y - s.y);
      if (d < bd) { bd = d; best = f; }
    }
    s.aiTarget = best;
    s.boosting = Math.random() < 0.05 && s.mass > 120;
  }
  var want;
  if (s.aiTarget && s.aiTarget.alive) {
    want = Math.atan2(s.aiTarget.y - s.y, s.aiTarget.x - s.x);
  } else {
    want = s.angle + rnd(-0.25, 0.25);
  }
  var dc = Math.hypot(s.x, s.y);
  if (dc > CFG.worldR - 260) {
    want = Math.atan2(-s.y, -s.x) + Math.sin(G.t * 0.7 + s.skin) * 0.5;
  }
  var probe = 62 + (s.boosting ? 46 : 0) + radius(s) * 1.6;
  var offs = [0, 0.42, -0.42, 0.95, -0.95];
  for (var k = 0; k < offs.length; k++) {
    var a = s.angle + offs[k];
    var px = s.x + Math.cos(a) * probe, py = s.y + Math.sin(a) * probe;
    if (bodyNear(px, py, radius(s) + 14, s)) {
      want = s.angle + (offs[k] >= 0 ? 1.35 : -1.35);
      s.boosting = false;
      break;
    }
  }
  s.target = want;
}

function updateSnake(s) {
  if (s.prot > 0) s.prot--;
  var diff = angDiff(s.target, s.angle);
  var maxT = CFG.turn * (s.boosting ? 0.82 : 1);
  s.angle += clamp(diff, -maxT, maxT);
  var canBoost = s.mass > CFG.startMass + 12;
  if (s.boosting && !canBoost) s.boosting = false;
  var sp = s.boosting ? CFG.boostSpeed : CFG.speed;
  s.x += Math.cos(s.angle) * sp;
  s.y += Math.sin(s.angle) * sp;
  s.dash += sp * 0.5;
  var head = s.path[s.path.length - 1];
  var dx = s.x - head.x, dy = s.y - head.y;
  if (dx * dx + dy * dy >= CFG.step * CFG.step) {
    s.path.push({ x: s.x, y: s.y });
    var need = bodyPts(s) + 6;
    if (s.path.length > need + 26) s.path.splice(0, s.path.length - need);
  }
  if (s.boosting) {
    s.mass = Math.max(CFG.startMass, s.mass - 0.085);
    s.boostT++;
    if (s.boostT % 7 === 0) {
      var tp = s.path[Math.max(0, s.path.length - bodyPts(s))] || s.path[0];
      spawnFood(tp.x + rnd(-6, 6), tp.y + rnd(-6, 6), 2, s.c1, 5.5);
    }
  } else {
    s.boostT = 0;
  }
}

function burst(x, y, color, n, pow) {
  if (G.parts.length > 160) return;
  for (var i = 0; i < n; i++) {
    var a = rnd(0, TAU), v = rnd(0.4, 1) * (pow || 2.4);
    G.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: color, r: rnd(1.5, 3.6) });
  }
}

function addFeed(html) {
  G.feed.unshift({ html: html, t: G.t });
  if (G.feed.length > 4) G.feed.pop();
  renderFeed();
}

function killSnake(s, killer) {
  if (!s.alive) return;
  s.alive = false;
  s.boosting = false;
  var n = Math.min(s.path.length, bodyPts(s));
  for (var i = 0; i < n; i += 3) {
    var p = s.path[s.path.length - 1 - i];
    spawnFood(p.x + rnd(-8, 8), p.y + rnd(-8, 8), 3.2 + radius(s) * 0.22, s.c1, clamp(radius(s) * 0.62, 5, 11));
  }
  burst(s.x, s.y, s.glow, 16, 3.4);
  if (killer && killer.alive && killer !== s) {
    killer.kills++;
    if (killer.isPlayer) {
      Snd.kill();
      addFeed('قتلت <b style="color:' + s.c1 + '">' + esc(s.name) + '</b>');
    } else if (s.isPlayer) {
      addFeed('قتلك <b style="color:' + killer.c1 + '">' + esc(killer.name) + '</b>');
    } else {
      addFeed('<b style="color:' + killer.c1 + '">' + esc(killer.name) + '</b> قتل <b style="color:' + s.c1 + '">' + esc(s.name) + '</b>');
    }
  } else {
    if (s.isPlayer) addFeed('خبطت في الحيطة');
  }
  if (s.isPlayer) {
    playerDied();
  } else if (s.isRemote) {
    send({ t: 'end', score: Math.floor(s.mass), len: bodyLen(s), rank: 0 });
    NET.guestSnake = null;
  } else {
    G.respawns.push({ at: G.t + rnd(2.5, 6) });
  }
}

function playerDied() {
  var p = G.player;
  var st = { score: 0, len: 0, kills: 0, rank: '-' };
  if (p) {
    var rank = 1;
    for (var i = 0; i < G.snakes.length; i++) {
      var o = G.snakes[i];
      if (o !== p && o.alive && o.mass > p.mass) rank++;
    }
    st = { score: Math.floor(p.mass), len: bodyLen(p), kills: p.kills, rank: rank };
  }
  G.lastStats = st;
  G.state = 'dead';
  G.player = null;
  if (G.vib && navigator.vibrate) { try { navigator.vibrate([40, 60, 90]); } catch (e) {} }
  Snd.die();
  showOver();
}

function eatCheck(s) {
  var hits = foodNear(s.x, s.y, radius(s) * 0.95);
  for (var i = 0; i < hits.length; i++) {
    var f = hits[i];
    if (!f.alive) continue;
    f.alive = false;
    s.mass += f.v;
    G.foodDirty = true;
    if (s.isPlayer) {
      Snd.eat(f.v > 2);
      if (f.v > 2) burst(f.x, f.y, f.c, 4, 2);
    }
    spawnFood();
  }
}

function simulate() {
  G.t += 1 / 60;
  G.tk++;
  if (G.foodDirty) buildFoodGrid();

  var i, s;
  for (i = 0; i < G.snakes.length; i++) {
    s = G.snakes[i];
    if (!s.alive) continue;
    if (s.isRemote) {
      s.target = s.remoteTarget != null ? s.remoteTarget : s.target;
      s.boosting = !!s.remoteBoost && s.mass > CFG.startMass + 12;
    } else if (!s.isPlayer) {
      steerAI(s);
    }
    updateSnake(s);
  }

  buildBodyGrid();

  for (i = 0; i < G.snakes.length; i++) {
    s = G.snakes[i];
    if (!s.alive) continue;
    var dc = Math.hypot(s.x, s.y);
    if (dc > CFG.worldR - radius(s) * 0.5 && s.prot <= 0 && !(s.isPlayer && G.mockSafe)) {
      if (s.isPlayer) { addFeed('خبطت في الحيطة'); playerDied(); }
      else { s.alive = false; G.respawns.push({ at: G.t + rnd(2, 5) }); }
      continue;
    }
    var hit = (s.prot > 0 || (s.isPlayer && G.mockSafe)) ? null : bodyNear(s.x, s.y, radius(s) * 0.82, s);
    if (hit) { killSnake(s, hit.s); continue; }
    eatCheck(s);
  }

  if (G.tk % 90 === 0) {
    var keep = [];
    for (i = 0; i < G.food.length; i++) if (G.food[i].alive) keep.push(G.food[i]);
    if (keep.length < Q.food) { var add = Q.food - keep.length; for (i = 0; i < add; i++) keep.push(spawnFood()); }
    G.food = keep;
    G.foodDirty = true;
  }

  for (i = G.respawns.length - 1; i >= 0; i--) {
    if (G.t >= G.respawns[i].at) {
      G.respawns.splice(i, 1);
      var alive = 0;
      for (var j = 0; j < G.snakes.length; j++) if (G.snakes[j].alive) alive++;
      if (alive < CFG.botCount) {
        var ns = spawnBot();
        G.snakes.push(ns);
        if (G.snakes.length > CFG.botCount + 6) {
          for (var k = 0; k < G.snakes.length; k++) if (!G.snakes[k].alive && !G.snakes[k].isPlayer) { G.snakes.splice(k, 1); break; }
        }
      }
    }
  }

  for (i = G.parts.length - 1; i >= 0; i--) {
    var p = G.parts[i];
    p.x += p.vx; p.y += p.vy;
    p.vx *= 0.94; p.vy *= 0.94;
    p.life -= 0.028;
    if (p.life <= 0) G.parts.splice(i, 1);
  }

  var focus = G.player && G.player.alive ? G.player : biggestBot();
  if (focus) {
    var k2 = G.player ? 0.16 : 0.045;
    G.cam.x += (focus.x - G.cam.x) * k2;
    G.cam.y += (focus.y - G.cam.y) * k2;
  }
  var shortSide = Math.min(G.W, G.H);
  var growth = G.player ? clamp(1 - (G.player.mass - CFG.startMass) / 9000, 0.6, 1) : 0.9;
  var ts = clamp(shortSide / 430, 0.75, 1.35) * growth;
  G.cam.s += (ts - G.cam.s) * 0.05;

  if (G.netMode === 'host' && NET.connected && G.tk % 5 === 0) snapHost();
  if (G.player && G.state === 'play' && G.tk % 6 === 0) updateHud();
}

function biggestBot() {
  var b = null, m = -1;
  for (var i = 0; i < G.snakes.length; i++) {
    var s = G.snakes[i];
    if (s.alive && s.mass > m) { m = s.mass; b = s; }
  }
  return b;
}

/* ---------------- rendering ---------------- */
var gridPat = null;
function makeGrid() {
  var c = document.createElement('canvas');
  c.width = c.height = 120;
  var g = c.getContext('2d');
  g.fillStyle = '#080a12';
  g.fillRect(0, 0, 120, 120);
  g.strokeStyle = 'rgba(90,130,220,0.10)';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(0.5, 0); g.lineTo(0.5, 120); g.moveTo(0, 0.5); g.lineTo(120, 0.5); g.stroke();
  gridPat = ctx.createPattern(c, 'repeat');
}

function resize() {
  G.W = window.innerWidth;
  G.H = window.innerHeight;
  G.dpr = Math.min(window.devicePixelRatio || 1, Q.dpr);
  cv.width = Math.round(G.W * G.dpr);
  cv.height = Math.round(G.H * G.dpr);
  cv.style.width = G.W + 'px';
  cv.style.height = G.H + 'px';
  makeGrid();
}

var beadCache = {};
function beadSprite(s, r, alt) {
  var rr = Math.max(3, Math.round(r));
  var key = s.skin + '_' + rr + '_' + (alt ? 1 : 0);
  var c = beadCache[key];
  if (c) return c;
  var size = rr * 2 + 6;
  c = document.createElement('canvas');
  c.width = c.height = size;
  var g2 = c.getContext('2d');
  var cx = size / 2, cy = size / 2;
  var grad = g2.createRadialGradient(cx - rr * 0.34, cy - rr * 0.42, rr * 0.08, cx, cy, rr * 1.02);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.26, alt ? s.c2 : s.c1);
  grad.addColorStop(1, alt ? s.c1 : (s.pt === 'solid' ? s.c1 : s.c2));
  g2.beginPath(); g2.arc(cx, cy, rr * 0.95, 0, TAU);
  g2.fillStyle = grad; g2.fill();
  if (s.pt === 'dot') {
    g2.beginPath(); g2.arc(cx, cy, rr * 0.34, 0, TAU);
    g2.fillStyle = alt ? s.c1 : s.c2; g2.fill();
  }
  g2.strokeStyle = 'rgba(10,60,72,0.28)';
  g2.lineWidth = Math.max(1, rr * 0.12);
  g2.stroke();
  beadCache[key] = c;
  return c;
}

function drawSnakeBody(s, isPlayer) {
  var p = s.path, n = Math.min(p.length, bodyPts(s));
  if (n < 2) return;
  var r = radius(s);
  var gap = Math.max(1, Math.round((r * 1.06) / CFG.step));
  var i, pt, idx;
  for (i = n - 1; i >= 0; i -= gap) {
    pt = p[p.length - 1 - i];
    ctx.beginPath();
    ctx.arc(pt.x + 2, pt.y + 3, r * 0.92, 0, TAU);
    ctx.fillStyle = 'rgba(8,70,84,0.10)';
    ctx.fill();
  }
  for (i = n - 1; i >= 0; i -= gap) {
    pt = p[p.length - 1 - i];
    idx = Math.floor(i / gap);
    var sp2 = beadSprite(s, r * 0.95, (idx % 2) === 1);
    ctx.drawImage(sp2, pt.x - sp2.width / 2, pt.y - sp2.height / 2);
  }
  var hr = r * 1.18;
  ctx.beginPath();
  ctx.arc(s.x, s.y, hr, 0, TAU);
  ctx.fillStyle = s.c1;
  ctx.fill();
  if (Q.glow) {
    ctx.strokeStyle = hexA(s.glow, 0.55);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (s.prot > 0) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 10 + Math.sin(G.t * 8) * 3, 0, TAU);
    ctx.strokeStyle = hexA(s.glow, 0.75);
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  var ea = s.angle, er = hr * 0.40, eo = hr * 0.42;
  var ex = Math.cos(ea) * eo, ey = Math.sin(ea) * eo;
  var px2 = Math.cos(ea + Math.PI / 2) * er, py2 = Math.sin(ea + Math.PI / 2) * er;
  for (var k = -1; k <= 1; k += 2) {
    var exx = s.x + ex + px2 * k, eyy = s.y + ey + py2 * k;
    ctx.beginPath(); ctx.arc(exx, eyy, hr * 0.30, 0, TAU);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.beginPath(); ctx.arc(exx + Math.cos(ea) * hr * 0.11, eyy + Math.sin(ea) * hr * 0.11, hr * 0.15, 0, TAU);
    ctx.fillStyle = '#12141c'; ctx.fill();
  }
}

function inView(x, y, pad) {
  var s = G.cam.s;
  var hw = G.W / 2 / s + (pad || 80), hh = G.H / 2 / s + (pad || 80);
  return Math.abs(x - G.cam.x) < hw && Math.abs(y - G.cam.y) < hh;
}

function drawHexGrid() {
  var sc = G.cam.s, R = 30;
  var dx = R * 1.5, dy = R * Math.sqrt(3);
  var hw = G.W / 2 / sc + R * 2, hh = G.H / 2 / sc + R * 2;
  var c0 = Math.floor((G.cam.x - hw) / dx) - 1, c1 = Math.ceil((G.cam.x + hw) / dx) + 1;
  var r0 = Math.floor((G.cam.y - hh) / dy) - 1, r1 = Math.ceil((G.cam.y + hh) / dy) + 1;
  var c, rr, k, a, px, py, cx, cy;
  ctx.beginPath();
  for (c = c0; c <= c1; c++) {
    for (rr = r0; rr <= r1; rr++) {
      cx = c * dx;
      cy = rr * dy + ((c % 2 + 2) % 2 === 1 ? dy / 2 : 0);
      for (k = 0; k < 6; k++) {
        a = k * Math.PI / 3;
        px = cx + Math.cos(a) * R * 0.97;
        py = cy + Math.sin(a) * R * 0.97;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.lineWidth = 1.2 / sc;
  ctx.stroke();
}

function render() {
  var s = G.cam.s, W = G.W, H = G.H, d = G.dpr;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  var bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
  bg.addColorStop(0, '#a3d2d9');
  bg.addColorStop(1, '#7cafc2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.setTransform(d * s, 0, 0, d * s, d * (W / 2 - G.cam.x * s), d * (H / 2 - G.cam.y * s));

  drawHexGrid();

  ctx.beginPath();
  ctx.arc(0, 0, CFG.worldR, 0, TAU);
  ctx.strokeStyle = 'rgba(255,90,90,0.55)';
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, CFG.worldR - 6, 0, TAU);
  ctx.strokeStyle = 'rgba(255,140,120,0.18)';
  ctx.lineWidth = 22;
  ctx.stroke();

  var i, f, sp;
  ctx.globalCompositeOperation = 'source-over';
  for (i = 0; i < G.food.length; i++) {
    f = G.food[i];
    if (!f.alive || !inView(f.x, f.y, 40)) continue;
    var pulse = 1 + Math.sin(G.t * 3 + f.ph) * 0.14;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r * 2.5 * pulse, 0, TAU);
    ctx.fillStyle = f.c;
    ctx.fill();
  }
  for (i = 0; i < G.parts.length; i++) {
    var pa = G.parts[i];
    if (!inView(pa.x, pa.y, 40)) continue;
    ctx.globalAlpha = Math.max(0, pa.life);
    ctx.fillStyle = pa.c;
    ctx.beginPath(); ctx.arc(pa.x, pa.y, pa.r * pa.life, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  var list = G.snakes.slice().sort(function (a, b) { return a.mass - b.mass; });
  for (i = 0; i < list.length; i++) {
    var sn = list[i];
    if (!sn.alive || sn.isPlayer) continue;
    if (!inView(sn.x, sn.y, 900)) continue;
    drawSnakeBody(sn, false);
  }
  if (G.player && G.player.alive) drawSnakeBody(G.player, true);

  ctx.font = '700 15px system-ui,Tahoma,Arial';
  ctx.textAlign = 'center';
  for (i = 0; i < list.length; i++) {
    var nm = list[i];
    if (!nm.alive) continue;
    var dd = Math.hypot(nm.x - G.cam.x, nm.y - G.cam.y);
    if (dd > 700) continue;
    ctx.globalAlpha = clamp(1 - (dd - 450) / 250, 0, 1);
    ctx.save();
    ctx.shadowColor = 'rgba(8,48,60,0.55)';
    ctx.shadowBlur = 7;
    ctx.fillStyle = nm.isPlayer ? '#ffffff' : 'rgba(255,255,255,0.94)';
    ctx.fillText(nm.name, nm.x, nm.y - radius(nm) - 12);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'start';

  ctx.setTransform(d, 0, 0, d, 0, 0);
  var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.8);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,60,80,0.16)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  renderMini();
}

function renderMini() {
  var w = mini.width, h = mini.height, R = w / 2 - 6;
  mctx.clearRect(0, 0, w, h);
  mctx.beginPath(); mctx.arc(w / 2, h / 2, R, 0, TAU);
  mctx.fillStyle = 'rgba(10,14,24,0.5)'; mctx.fill();
  mctx.strokeStyle = 'rgba(120,160,255,0.25)'; mctx.lineWidth = 2; mctx.stroke();
  var k = R / CFG.worldR;
  for (var i = 0; i < G.snakes.length; i++) {
    var s = G.snakes[i];
    if (!s.alive) continue;
    var x = w / 2 + s.x * k, y = h / 2 + s.y * k;
    mctx.beginPath();
    mctx.arc(x, y, s.isPlayer ? 5 : 2.6, 0, TAU);
    mctx.fillStyle = s.isPlayer ? '#ffffff' : hexA(s.c1, 0.85);
    mctx.fill();
  }
}

/* ---------------- HUD ---------------- */
function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

function renderFeed() {
  var el = document.getElementById('feed');
  var out = '';
  for (var i = 0; i < G.feed.length; i++) out += '<div>' + G.feed[i].html + '</div>';
  el.innerHTML = out;
}

function updateHud() {
  var p = G.player;
  if (!p) return;
  document.getElementById('scoreVal').textContent = Math.floor(p.mass);
  document.getElementById('scoreSub').textContent = 'طول ' + bodyLen(p) + ' · قتل ' + p.kills;
  var arr = G.snakes.filter(function (s) { return s.alive; }).sort(function (a, b) { return b.mass - a.mass; });
  var rank = 0;
  for (var i = 0; i < arr.length; i++) if (arr[i] === p) rank = i + 1;
  G.rank = rank;
  var html = '';
  for (var j = 0; j < Math.min(8, arr.length); j++) {
    html += '<li class="' + (arr[j] === p ? 'me' : '') + '"><span>' + (j + 1) + '. ' + esc(arr[j].name) + '</span><span>' + Math.floor(arr[j].mass) + '</span></li>';
  }
  if (rank > 8) html += '<li class="me"><span>' + rank + '. ' + esc(p.name) + '</span><span>' + Math.floor(p.mass) + '</span></li>';
  document.getElementById('lbList').innerHTML = html;
}


/* ---------------- profile ---------------- */
var PROF = loadProf();
function loadProf() {
  var d = null;
  try { d = JSON.parse(localStorage.getItem('snake7adhm_profile') || 'null'); } catch (e) { d = null; }
  if (!d || typeof d !== 'object') d = {};
  if (typeof d.name !== 'string') d.name = localStorage.getItem('snake7adhm_name') || '';
  if (typeof d.coins !== 'number') d.coins = 0;
  if (typeof d.best !== 'number') d.best = +(localStorage.getItem('snake7adhm_best') || 0);
  if (typeof d.kills !== 'number') d.kills = 0;
  if (typeof d.matches !== 'number') d.matches = 0;
  if (!Array.isArray(d.owned) || !d.owned.length) d.owned = [0, 1, 2];
  if (typeof d.skin !== 'number' || d.owned.indexOf(d.skin) < 0) d.skin = d.owned[0];
  return d;
}
function saveProf() {
  localStorage.setItem('snake7adhm_profile', JSON.stringify(PROF));
  localStorage.setItem('snake7adhm_skin', PROF.skin);
  localStorage.setItem('snake7adhm_best', PROF.best);
  localStorage.setItem('snake7adhm_name', PROF.name);
}

var elMenu = document.getElementById('menu');
var elReg = document.getElementById('register');
var elSet = document.getElementById('settings');
var elAbout = document.getElementById('about');
var elOver = document.getElementById('over');
var elLan = document.getElementById('lan');
var elHud = document.getElementById('hud');
var elBoost = document.getElementById('boostBtn');
var elSplash = document.getElementById('splash');
var elToast = document.getElementById('toast');

var toastT = 0;
function toast(msg) {
  elToast.textContent = msg;
  elToast.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(function () { elToast.classList.remove('on'); }, 2200);
}

function refreshProfile() {
  document.getElementById('profName').textContent = PROF.name || 'لاعب';
  document.getElementById('profAv').textContent = (PROF.name || 'ل').slice(0, 1);
  document.getElementById('profStats').textContent = 'أفضل ' + Math.floor(PROF.best) + ' · ' + PROF.matches + ' مباراة';
  document.getElementById('coinVal').textContent = Math.floor(PROF.coins);
  document.getElementById('aboutBest').textContent = Math.floor(PROF.best);
  document.getElementById('aboutKills').textContent = PROF.kills;
  document.getElementById('aboutMatches').textContent = PROF.matches;
}

/* ---------------- skins shop ---------------- */
function buildSkins() {
  var box = document.getElementById('skins');
  box.innerHTML = '';
  for (var i = 0; i < SKINS.length; i++) {
    var sk = SKINS[i];
    var owned = PROF.owned.indexOf(i) >= 0;
    var b = document.createElement('button');
    b.className = 'sk' + (i === PROF.skin ? ' on' : '') + (owned ? '' : ' lock');
    b.setAttribute('data-i', i);
    var dot = document.createElement('div');
    dot.className = 'dot';
    dot.style.background = sk.pt === 'solid'
      ? 'linear-gradient(160deg,' + sk.c1 + ',' + sk.c2 + ')'
      : 'repeating-linear-gradient(120deg,' + sk.c1 + ' 0 7px,' + sk.c2 + ' 7px 13px)';
    dot.style.boxShadow = i === PROF.skin ? '0 0 16px ' + hexA(sk.g, 0.85) : 'none';
    var nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = sk.n;
    b.appendChild(dot);
    b.appendChild(nm);
    if (!owned) {
      var pr = document.createElement('span');
      pr.className = 'pr';
      pr.textContent = sk.p;
      b.appendChild(pr);
    }
    b.addEventListener('click', function () { pickSkin(+this.getAttribute('data-i')); });
    box.appendChild(b);
  }
}

function pickSkin(i) {
  var owned = PROF.owned.indexOf(i) >= 0;
  if (!owned) {
    var price = SKINS[i].p;
    if (PROF.coins >= price) {
      PROF.coins -= price;
      PROF.owned.push(i);
      PROF.skin = i;
      saveProf();
      Snd.kill();
      toast('فتحت ' + SKINS[i].n + ' 🐍');
    } else {
      Snd.click();
      toast('محتاج ' + price + ' عملة، معاك ' + Math.floor(PROF.coins));
      return;
    }
  } else {
    PROF.skin = i;
    saveProf();
    Snd.click();
  }
  G.skin = PROF.skin;
  buildSkins();
  refreshProfile();
}

/* ---------------- match flow ---------------- */
function startGame() {
  var nm = (PROF.name || 'لاعب').slice(0, 12);
  G.feed = [];
  renderFeed();
  if (G.food.length < Q.food * 0.8) fillFood(Q.food);
  var p = makeSnake(nm, PROF.skin, true, CFG.startMass);
  buildBodyGrid();
  var bestX = 0, bestY = 0, found = false;
  for (var t = 0; t < 16; t++) {
    var a = rnd(0, TAU), d = rnd(220, CFG.worldR * 0.6);
    var x = Math.cos(a) * d, y = Math.sin(a) * d;
    if (!bodyNear(x, y, 300, p)) { bestX = x; bestY = y; found = true; break; }
  }
  if (!found) { bestX = 0; bestY = 0; }
  p.x = bestX; p.y = bestY;
  var aa = Math.atan2(-p.y, -p.x);
  p.angle = aa; p.target = aa;
  p.path = [];
  for (var i = 0; i < 240; i++) p.path.push({ x: p.x - Math.cos(aa) * i * CFG.step, y: p.y - Math.sin(aa) * i * CFG.step });
  G.snakes = G.snakes.filter(function (s) { return s.alive && !s.isPlayer; });
  G.snakes.push(p);
  G.player = p;
  G.cam.x = p.x; G.cam.y = p.y;
  G.mockSafe = !!QS.mock;
  G.state = 'play';
  elMenu.classList.add('hide');
  elOver.classList.add('hide');
  elLan.classList.add('hide');
  elHud.classList.remove('hide');
  updateHud();
  Snd.click();
}

function showOver() {
  var st = G.lastStats || { score: 0, len: 0, kills: 0, rank: '-' };
  var earned = Math.floor(st.score / 6) + st.kills * 12;
  PROF.coins += earned;
  PROF.kills += st.kills;
  PROF.matches += 1;
  if (st.score > PROF.best) PROF.best = st.score;
  saveProf();
  refreshProfile();
  document.getElementById('oScore').textContent = st.score;
  document.getElementById('oLen').textContent = st.len;
  document.getElementById('oRank').textContent = st.rank;
  document.getElementById('oKills').textContent = st.kills;
  document.getElementById('oCoins').textContent = earned;
  document.getElementById('overBest').innerHTML = 'أفضل نتيجة: <b>' + Math.floor(PROF.best) + '</b>';
  setTimeout(function () { elOver.classList.remove('hide'); }, 450);
}

function toMenu() {
  G.state = 'menu';
  G.player = null;
  elOver.classList.add('hide');
  elHud.classList.add('hide');
  elLan.classList.add('hide');
  elMenu.classList.remove('hide');
  refreshProfile();
  buildSkins();
}

/* ---------------- input ---------------- */
function playerScreen() {
  var p = G.player;
  if (!p) return null;
  return { x: G.W / 2 + (p.x - G.cam.x) * G.cam.s, y: G.H / 2 + (p.y - G.cam.y) * G.cam.s };
}
function steerTo(cx, cy) {
  var p = G.player;
  if (!p || !p.alive) return;
  var sp = playerScreen();
  var dx = cx - sp.x, dy = cy - sp.y;
  if (dx * dx + dy * dy < 100) return;
  p.target = Math.atan2(dy, dx);
}
function setBoost(on) {
  if (G.player && G.player.alive) {
    if (on && !G.player.boosting) Snd.boost();
    G.player.boosting = on;
  }
  elBoost.classList.toggle('on', !!on);
}

cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
window.addEventListener('pointermove', function (e) {
  if (G.state !== 'play') return;
  if (stickId !== null) return;
  if (e.pointerType === 'mouse' || e.buttons) steerTo(e.clientX, e.clientY);
}, { passive: true });

/* ---- virtual joystick ---- */
var stickEl = document.getElementById('stick');
var knobEl = document.getElementById('knob');
var stickId = null;
function stickCenter() {
  var b = stickEl.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width * 0.30 };
}
function stickApply(cx, cy) {
  var c = stickCenter();
  var dx = cx - c.x, dy = cy - c.y;
  var d = Math.hypot(dx, dy);
  var k = d > c.r ? c.r / d : 1;
  knobEl.style.transform = 'translate(' + (dx * k) + 'px,' + (dy * k) + 'px)';
  if (d > 7) {
    var p = G.player;
    if (p && p.alive) p.target = Math.atan2(dy, dx);
  }
}
function stickEnd() {
  stickId = null;
  if (knobEl) knobEl.style.transform = 'translate(0,0)';
}
if (stickEl && knobEl) {
  stickEl.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    stickId = e.pointerId;
    try { stickEl.setPointerCapture(e.pointerId); } catch (err) {}
    stickApply(e.clientX, e.clientY);
  });
  stickEl.addEventListener('pointermove', function (e) {
    if (stickId !== e.pointerId) return;
    e.preventDefault(); e.stopPropagation();
    stickApply(e.clientX, e.clientY);
  });
  stickEl.addEventListener('pointerup', function (e) { if (stickId === e.pointerId) stickEnd(); });
  stickEl.addEventListener('pointercancel', function (e) { if (stickId === e.pointerId) stickEnd(); });
}
function checkOrient() {
  var rot = document.getElementById('rot');
  if (!rot) return;
  if (window.innerHeight > window.innerWidth * 1.02) rot.classList.remove('hide');
  else rot.classList.add('hide');
}
cv.addEventListener('pointerdown', function (e) {
  if (G.state !== 'play') return;
  steerTo(e.clientX, e.clientY);
  if (e.pointerType === 'mouse') setBoost(true);
});
cv.addEventListener('pointerup', function (e) { if (e.pointerType === 'mouse') setBoost(false); });
cv.addEventListener('pointercancel', function () { setBoost(false); });
elBoost.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); setBoost(true); });
elBoost.addEventListener('pointerup', function (e) { e.stopPropagation(); setBoost(false); });
elBoost.addEventListener('pointerleave', function () { setBoost(false); });
elBoost.addEventListener('pointercancel', function () { setBoost(false); });
window.addEventListener('keydown', function (e) { if (e.code === 'Space') { e.preventDefault(); setBoost(true); } });
window.addEventListener('keyup', function (e) { if (e.code === 'Space') { e.preventDefault(); setBoost(false); } });

/* ---------------- menu buttons ---------------- */
document.getElementById('regBtn').addEventListener('click', function () {
  var v = (document.getElementById('regName').value || '').trim().slice(0, 12);
  if (!v) { toast('اكتب اسمك الأول'); return; }
  PROF.name = v;
  saveProf();
  elReg.classList.add('hide');
  elMenu.classList.remove('hide');
  refreshProfile();
  buildSkins();
  Snd.click();
});
document.getElementById('playBtn').addEventListener('click', startGame);
document.getElementById('againBtn').addEventListener('click', startGame);
document.getElementById('menuBtn').addEventListener('click', toMenu);
document.getElementById('setBtn').addEventListener('click', function () { elSet.classList.remove('hide'); });
document.getElementById('closeSet').addEventListener('click', function () { elSet.classList.add('hide'); });
document.getElementById('aboutBtn').addEventListener('click', function () { elAbout.classList.remove('hide'); });
document.getElementById('closeAbout').addEventListener('click', function () { elAbout.classList.add('hide'); });
document.getElementById('logoutBtn').addEventListener('click', function () {
  if (!confirm('هتغير الاسم وترجع من الأول (العملات والثعابين هتتصفر). متأكد؟')) return;
  localStorage.removeItem('snake7adhm_profile');
  PROF = loadProf();
  PROF.name = '';
  saveProf();
  elSet.classList.add('hide');
  elMenu.classList.add('hide');
  elReg.classList.remove('hide');
  document.getElementById('regName').value = '';
});
document.getElementById('shareBtn').addEventListener('click', function () {
  var txt = 'عملت ' + document.getElementById('oScore').textContent + ' نقطة في 7ADHM SNAKE 🐍 العب وغلّبني: ' + location.href;
  if (navigator.share) { navigator.share({ text: txt }).catch(function () {}); }
  else if (navigator.clipboard) { navigator.clipboard.writeText(txt).then(function () { toast('اتنسخ، ابعته لأصحابك'); }); }
});

/* ---------------- settings ---------------- */
function refreshSound() {
  document.getElementById('swSound').classList.toggle('on', G.sound);
}
document.getElementById('swSound').addEventListener('click', function () {
  G.sound = !G.sound;
  localStorage.setItem('snake7adhm_snd', G.sound ? '1' : '0');
  refreshSound();
  Snd.click();
});
var swVib = document.getElementById('swVib');
swVib.classList.toggle('on', G.vib);
swVib.addEventListener('click', function () {
  G.vib = !G.vib;
  localStorage.setItem('snake7adhm_vib', G.vib ? '1' : '0');
  swVib.classList.toggle('on', G.vib);
  Snd.click();
});
function applyQuality(level) {
  Q.level = level;
  if (level === 'high') { Q.dpr = 2.5; Q.food = 1700; Q.glow = true; }
  else if (level === 'med') { Q.dpr = 1.6; Q.food = 1200; Q.glow = true; }
  else { Q.dpr = 1; Q.food = 850; Q.glow = false; }
  localStorage.setItem('snake7adhm_q', level);
  var bs = document.querySelectorAll('#segQ button');
  for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-q') === level);
  resize();
  var alive = 0, k;
  for (k = 0; k < G.food.length; k++) if (G.food[k].alive) alive++;
  if (alive < Q.food) for (k = 0; k < Q.food - alive; k++) spawnFood();
  G.foodDirty = true;
}
(function () {
  var bs = document.querySelectorAll('#segQ button');
  for (var i = 0; i < bs.length; i++) bs[i].addEventListener('click', function () {
    applyQuality(this.getAttribute('data-q')); Snd.click();
  });
})();

/* ---------------- LAN (WebRTC, no server) ---------------- */
var NET = { pc: null, dc: null, role: null, connected: false, guestSnake: null, guestName: '', guestSkin: 0, started: false, tgt: 0, boost: false };

function b64e(str) { return btoa(unescape(encodeURIComponent(str))); }
function b64d(str) { return decodeURIComponent(escape(atob(str))); }

function resetNet() {
  try { if (NET.dc) NET.dc.close(); } catch (e) {}
  try { if (NET.pc) NET.pc.close(); } catch (e) {}
  NET = { pc: null, dc: null, role: null, connected: false, guestSnake: null, guestName: '', guestSkin: 0, started: false, tgt: 0, boost: false };
  G.netMode = null;
}

function waitIce(pc) {
  return new Promise(function (res) {
    if (pc.iceGatheringState === 'complete') return res();
    var done = false;
    function fin() { if (done) return; done = true; res(); }
    pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') fin(); });
    setTimeout(fin, 3500);
  });
}

function showLanCode(code, label) {
  var box = document.getElementById('lanBox');
  box.classList.remove('hide');
  document.getElementById('lanStep').textContent = label;
  document.getElementById('lanStep').classList.remove('hide');
  var ta = document.getElementById('lanCode');
  ta.classList.remove('hide');
  ta.value = code;
  document.getElementById('lanCopy').classList.remove('hide');
}

function showPaste(label) {
  document.getElementById('lanBox').classList.remove('hide');
  var lbl = document.getElementById('lanPasteLbl');
  lbl.classList.remove('hide');
  lbl.textContent = label;
  var ta = document.getElementById('lanPaste');
  ta.classList.remove('hide');
  ta.value = '';
  document.getElementById('lanSend').classList.remove('hide');
}

function send(o) {
  if (NET.dc && NET.dc.readyState === 'open') {
    if (NET.dc.bufferedAmount > 900000) return;
    try { NET.dc.send(JSON.stringify(o)); } catch (e) {}
  }
}

function wireDC(dc) {
  NET.dc = dc;
  if (NET.pc) {
    NET.pc.onconnectionstatechange = function () { console.log('PC_STATE:' + NET.pc.connectionState); };
    NET.pc.oniceconnectionstatechange = function () { console.log('ICE_STATE:' + NET.pc.iceConnectionState); };
  }
  dc.onopen = function () {
    NET.connected = true;
    toast('اتوصلت ✅');
    if (NET.role === 'host') {
      send({ t: 'hi', n: PROF.name, k: PROF.skin });
      setTimeout(startLanMatch, 400);
    } else {
      send({ t: 'hi', n: PROF.name, k: PROF.skin });
    }
  };
  dc.onmessage = function (ev) {
    var m;
    try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.t === 'hi') {
      NET.guestName = m.n || 'صاحبك';
      NET.guestSkin = m.k || 0;
      if (NET.role === 'host' && NET.started) attachGuest();
    } else if (m.t === 'in') {
      if (NET.guestSnake) { NET.guestSnake.remoteTarget = m.a; NET.guestSnake.remoteBoost = !!m.b; }
    } else if (m.t === 's') {
      applySnapshot(m);
    } else if (m.t === 'start') {
      guestStart(m);
    } else if (m.t === 'end') {
      if (G.netMode === 'guest') { guestOver(m); }
    }
  };
  dc.onclose = function () {
    NET.connected = false;
    if (G.netMode) { toast('الاتصال قطع'); }
  };
}

function lanHost() {
  resetNet();
  NET.role = 'host';
  var pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  NET.pc = pc;
  var dc = pc.createDataChannel('snake', { ordered: true });
  wireDC(dc);
  pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
    .then(function () { return waitIce(pc); })
    .then(function () {
      showLanCode(b64e(JSON.stringify({ s: pc.localDescription.sdp })), 'كود الغرفة — ابعته لصاحبك');
      showPaste('بعد ما يبعتلك كود الرد، الصقه هنا');
    })
    .catch(function () { toast('مش عارف أعمل الغرفة، جرب تاني'); });
}

function lanJoin() {
  resetNet();
  NET.role = 'guest';
  showPaste('الصق كود الغرفة من صاحبك');
}

function lanSubmit() {
  var raw = (document.getElementById('lanPaste').value || '').trim();
  if (!raw) { toast('الصق الكود الأول'); return; }
  var d;
  try { d = JSON.parse(b64d(raw)); } catch (e) { toast('الكود غلط، اتأكد منه'); return; }
  if (NET.role === 'host') {
    NET.pc.setRemoteDescription({ type: 'answer', sdp: d.s }).then(function () { toast('تمام، بنتوصل…'); })
      .catch(function () { toast('الكود مش مظبوط'); });
  } else if (NET.role === 'guest') {
    var pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    NET.pc = pc;
    pc.ondatachannel = function (e) { wireDC(e.channel); };
    pc.setRemoteDescription({ type: 'offer', sdp: d.s })
      .then(function () { return pc.createAnswer(); })
      .then(function (a) { return pc.setLocalDescription(a); })
      .then(function () { return waitIce(pc); })
      .then(function () {
        showLanCode(b64e(JSON.stringify({ s: pc.localDescription.sdp })), 'كود الرد — ابعته للمضيف');
        document.getElementById('lanSend').classList.add('hide');
        document.getElementById('lanPaste').classList.add('hide');
        document.getElementById('lanPasteLbl').classList.add('hide');
      })
      .catch(function () { toast('الكود مش مظبوط'); });
  }
}

function startLanMatch() {
  startGame();
  G.netMode = 'host';
  NET.started = true;
  attachGuest();
}

function attachGuest() {
  if (!G.player) return;
  var g = makeSnake(NET.guestName || 'صاحبك', NET.guestSkin, false, CFG.startMass);
  g.isRemote = true;
  g.isGuest = true;
  g.remoteTarget = 0;
  g.nid = 999;
  var a = rnd(0, TAU), d = 320;
  g.x = G.player.x + Math.cos(a) * d;
  g.y = G.player.y + Math.sin(a) * d;
  g.angle = a; g.target = a;
  g.path = [];
  for (var i = 0; i < 240; i++) g.path.push({ x: g.x - Math.cos(a) * i * CFG.step, y: g.y - Math.sin(a) * i * CFG.step });
  G.snakes.push(g);
  NET.guestSnake = g;
  send({ t: 'start' });
}

function guestStart() {
  G.netMode = 'guest';
  G.state = 'play';
  G.snakes = [];
  G.food = [];
  G.player = null;
  elMenu.classList.add('hide');
  elLan.classList.add('hide');
  elOver.classList.add('hide');
  elHud.classList.remove('hide');
  G.foodDirty = true;
}

function guestOver(m) {
  G.lastStats = { score: m.score || 0, len: m.len || 0, kills: 0, rank: m.rank || '-' };
  G.state = 'dead';
  G.netMode = null;
  showOver();
}

function applySnapshot(m) {
  var arr = m.s || [], i, s, item, map = {};
  for (i = 0; i < G.snakes.length; i++) map[G.snakes[i].nid] = G.snakes[i];
  var out = [];
  for (i = 0; i < arr.length; i++) {
    item = arr[i];
    s = map[item.i];
    if (!s) {
      var sk = SKINS[item.k % SKINS.length];
      s = { nid: item.i, name: item.n, skin: item.k, c1: sk.c1, c2: sk.c2, glow: sk.g, pt: sk.pt, path: [], dash: 0 };
    }
    s.name = item.n;
    var sk2 = SKINS[item.k % SKINS.length];
    s.c1 = sk2.c1; s.c2 = sk2.c2; s.glow = sk2.g; s.pt = sk2.pt;
    s.x = item.x; s.y = item.y; s.angle = item.a; s.mass = item.m; s.alive = true;
    var pts = item.p || [], path = [];
    for (var j = 0; j < pts.length; j += 2) path.push({ x: pts[j], y: pts[j + 1] });
    s.path = path;
    s.isPlayer = !!item.me;
    if (s.isPlayer) G.player = s;
    out.push(s);
  }
  G.snakes = out;
  if (m.f) {
    var f = [];
    for (i = 0; i < m.f.length; i += 4) {
      f.push({ x: m.f[i], y: m.f[i + 1], r: m.f[i + 2], c: FOODC[m.f[i + 3]] || FOODC[0], ph: 0, alive: true, v: 1 });
    }
    G.food = f;
    G.foodDirty = true;
  }
  if (!G.player && G.state === 'play') {
    G.state = 'dead';
    G.netMode = null;
    G.lastStats = { score: 0, len: 0, kills: 0, rank: '-' };
    showOver();
  }
  if (G.player) {
    G.cam.x += (G.player.x - G.cam.x) * 0.25;
    G.cam.y += (G.player.y - G.cam.y) * 0.25;
  }
  updateHud();
}

function guestTick() {
  if (G.player) {
    G.player.target = NET.tgt;
    G.player.boosting = NET.boost;
  }
  if (G.tk % 3 === 0) send({ t: 'in', a: +NET.tgt.toFixed(3), b: NET.boost ? 1 : 0 });
  var shortSide = Math.min(G.W, G.H);
  var growth = G.player ? clamp(1 - (G.player.mass - CFG.startMass) / 9000, 0.6, 1) : 1;
  var ts = clamp(shortSide / 430, 0.75, 1.35) * growth;
  G.cam.s += (ts - G.cam.s) * 0.05;
  G.t += 1 / 60;
  G.tk++;
  if (G.player) G.player.dash += 3;
}

document.getElementById('lanBtn').addEventListener('click', function () {
  elMenu.classList.add('hide');
  elLan.classList.remove('hide');
  document.getElementById('lanBox').classList.add('hide');
  Snd.click();
});
document.getElementById('lanHostBtn').addEventListener('click', lanHost);
document.getElementById('lanJoinBtn').addEventListener('click', lanJoin);
document.getElementById('lanSend').addEventListener('click', lanSubmit);
document.getElementById('lanCopy').addEventListener('click', function () {
  var ta = document.getElementById('lanCode');
  ta.select();
  try { document.execCommand('copy'); toast('اتنسخ ✅'); } catch (e) { toast('انسخه بإيدك'); }
});
document.getElementById('lanClose').addEventListener('click', function () {
  resetNet();
  elLan.classList.add('hide');
  elMenu.classList.remove('hide');
});

/* ---------------- snapshot (host -> guest) ---------------- */
function snapHost() {
  var p = G.player || NET.guestSnake || biggestBot();
  if (!p) return;
  var arr = [], i, s;
  for (i = 0; i < G.snakes.length; i++) {
    s = G.snakes[i];
    if (!s.alive) continue;
    if (Math.hypot(s.x - p.x, s.y - p.y) > 2100) continue;
    if (!s.nid) s.nid = 1000 + i;
    var pts = [], n = Math.min(s.path.length, bodyPts(s)), j;
    for (j = n - 1; j >= 0; j -= 4) {
      var q = s.path[s.path.length - 1 - j];
      pts.push(Math.round(q.x), Math.round(q.y));
    }
    arr.push({ i: s.nid, n: s.name, k: s.skin, x: Math.round(s.x), y: Math.round(s.y), a: +s.angle.toFixed(2), m: Math.round(s.mass), me: (s.isPlayer || s.isGuest) ? 1 : 0, p: pts });
  }
  var msg = { t: 's', s: arr };
  if (G.tk % 4 === 0) {
    var f = [], k;
    for (k = 0; k < G.food.length; k++) {
      var o = G.food[k];
      if (!o.alive) continue;
      if (Math.hypot(o.x - p.x, o.y - p.y) > 1700) continue;
      var ci = FOODC.indexOf(o.c);
      f.push(Math.round(o.x), Math.round(o.y), Math.round(o.r), ci < 0 ? 0 : ci);
    }
    msg.f = f;
  }
  send(msg);
}

/* ---------------- boot ---------------- */
var lastT = 0, acc = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  if (!lastT) lastT = ts;
  var dt = Math.min(0.06, (ts - lastT) / 1000);
  lastT = ts;
  if (document.hidden) return;
  acc += dt;
  var steps = 0;
  while (acc >= 1 / 60 && steps < 3) {
    if (G.netMode === 'guest') guestTick();
    else simulate();
    acc -= 1 / 60;
    steps++;
  }
  if (acc > 0.25) acc = 0;
  render();
}

function boot() {
  var savedQ = localStorage.getItem('snake7adhm_q') || 'med';
  applyQuality(savedQ);
  G.skin = PROF.skin;
  seedArena();
  buildSkins();
  refreshProfile();
  refreshSound();
  resize();
  window.addEventListener('resize', function () { resize(); checkOrient(); });
  checkOrient();
  window.addEventListener('orientationchange', function () { setTimeout(resize, 260); });
  requestAnimationFrame(loop);
  setTimeout(function () {
    elSplash.style.opacity = '0';
    setTimeout(function () { elSplash.classList.add('hide'); }, 520);
    if (!PROF.name) {
      elReg.classList.remove('hide');
    } else {
      elMenu.classList.remove('hide');
    }
  }, 1400);
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
}

window.T3DBG = function () {
  return {
    pc: NET.pc ? NET.pc.connectionState : null,
    ice: NET.pc ? NET.pc.iceConnectionState : null,
    dc: NET.dc ? NET.dc.readyState : null,
    mode: G.netMode, state: G.state, snakes: G.snakes.length
  };
};
boot();
})();
