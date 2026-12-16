// Player progress: coins, XP, unlocks, upgrades. Stored locally.
const KEY = 'laserarena.save.v1';

export const WEAPONS = {
  pulse: { id: 'pulse', name: 'PULSE RIFLE', nameAr: 'بندقية النبض', dmg: 22, rpm: 430, mag: 30, reload: 1.55,
    spread: 0.0055, heat: 0.055, color: 0x33e1ff, price: 0, desc: 'متوازنة في كل شيء', descEn: 'Balanced all-rounder' },
  arc: { id: 'arc', name: 'ARC SMG', nameAr: 'رشاش القوس', dmg: 12, rpm: 780, mag: 48, reload: 1.35,
    spread: 0.013, heat: 0.035, color: 0xa855f7, price: 1200, desc: 'سريعة جداً وخفيفة الضرر', descEn: 'Very fast, low damage' },
  lance: { id: 'lance', name: 'LANCE CANNON', nameAr: 'مدفع الرمح', dmg: 88, rpm: 105, mag: 8, reload: 2.25,
    spread: 0.0015, heat: 0.19, color: 0xff4d6d, price: 2600, pierce: true, desc: 'ضربة ثقيلة تخترق هدفين', descEn: 'Heavy shot, pierces two targets' }
};

export const UPGRADES = {
  damage:  { id: 'damage',  nameAr: 'قوة الضرر',   nameEn: 'Damage',      max: 8, base: 300, step: 0.08, descAr: '+8% ضرر لكل مستوى' },
  reload:  { id: 'reload',  nameAr: 'سرعة التلقيم', nameEn: 'Reload speed', max: 6, base: 260, step: 0.07, descAr: '-7% زمن تلقيم' },
  mag:     { id: 'mag',     nameAr: 'سعة الذخيرة', nameEn: 'Magazine',    max: 6, base: 240, step: 0.10, descAr: '+10% ذخيرة' },
  armor:   { id: 'armor',   nameAr: 'الدروع',      nameEn: 'Armor',       max: 6, base: 340, step: 12,   descAr: '+12 درع' }
};

export const SKINS = {
  cyan:   { id: 'cyan',   nameAr: 'سماوي',   nameEn: 'Cyan',   color: 0x33e1ff, price: 0 },
  crimson:{ id: 'crimson',nameAr: 'قرمزي',   nameEn: 'Crimson',color: 0xff2d78, price: 700 },
  toxic:  { id: 'toxic',  nameAr: 'سام',     nameEn: 'Toxic',  color: 0x7dff5e, price: 700 },
  gold:   { id: 'gold',   nameAr: 'ذهبي',    nameEn: 'Gold',   color: 0xffc23d, price: 1500 }
};

export const BOOSTS = {
  repair:  { id: 'repair',  nameAr: 'إصلاح فوري',      nameEn: 'Instant repair', price: 150, descAr: 'يرجع صحتك كاملة في المباراة القادمة' },
  ammo:    { id: 'ammo',    nameAr: 'ذخيرة مضاعفة',    nameEn: 'Double ammo',    price: 200, descAr: 'سعة ذخيرة x2 في المباراة القادمة' },
  shield:  { id: 'shield',  nameAr: 'درع إضافي',       nameEn: 'Extra shield',   price: 250, descAr: '+50 درع في المباراة القادمة' }
};

function defaults() {
  return {
    coins: 300,
    xp: 0,
    level: 1,
    bestWave: 0,
    bestScore: 0,
    totalKills: 0,
    weapons: { pulse: true, arc: false, lance: false },
    upgrades: { damage: 0, reload: 0, mag: 0, armor: 0 },
    skin: 'cyan',
    skins: { cyan: true, crimson: false, toxic: false, gold: false },
    boosts: {},
    selectedWeapon: 'pulse',
    lastDaily: null,
    boxesOpened: 0
  };
}

export function xpForLevel(level) { return 400 + (level - 1) * 250; }

export class SaveManager {
  constructor() {
    this.data = defaults();
    this.load();
  }
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.data = { ...this.data, ...parsed };
        this.data.weapons = { ...defaults().weapons, ...(parsed.weapons || {}) };
        this.data.upgrades = { ...defaults().upgrades, ...(parsed.upgrades || {}) };
        this.data.skins = { ...defaults().skins, ...(parsed.skins || {}) };
      }
    } catch (e) {}
    return this.data;
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {}
  }
  get coins() { return this.data.coins; }
  addCoins(n) { this.data.coins = Math.max(0, this.data.coins + n); this.save(); return this.data.coins; }
  spend(n) {
    if (this.data.coins < n) return false;
    this.data.coins -= n; this.save(); return true;
  }
  addXp(n) {
    this.data.xp += n;
    let leveled = 0;
    while (this.data.xp >= xpForLevel(this.data.level)) {
      this.data.xp -= xpForLevel(this.data.level);
      this.data.level += 1;
      leveled += 1;
    }
    this.save();
    return leveled;
  }
  upgradeCost(kind) {
    const u = UPGRADES[kind];
    const lvl = this.data.upgrades[kind] || 0;
    return Math.round(u.base * Math.pow(1.55, lvl));
  }
  buyUpgrade(kind) {
    const u = UPGRADES[kind];
    const lvl = this.data.upgrades[kind] || 0;
    if (lvl >= u.max) return { ok: false, reason: 'max' };
    const cost = this.upgradeCost(kind);
    if (!this.spend(cost)) return { ok: false, reason: 'coins' };
    this.data.upgrades[kind] = lvl + 1;
    this.save();
    return { ok: true, level: lvl + 1 };
  }
  buyWeapon(id) {
    const w = WEAPONS[id];
    if (!w) return { ok: false };
    if (this.data.weapons[id]) return { ok: false, reason: 'owned' };
    if (!this.spend(w.price)) return { ok: false, reason: 'coins' };
    this.data.weapons[id] = true;
    this.data.selectedWeapon = id;
    this.save();
    return { ok: true };
  }
  buySkin(id) {
    const s = SKINS[id];
    if (!s) return { ok: false };
    if (this.data.skins[id]) { this.data.skin = id; this.save(); return { ok: true, equipped: true }; }
    if (!this.spend(s.price)) return { ok: false, reason: 'coins' };
    this.data.skins[id] = true; this.data.skin = id; this.save();
    return { ok: true };
  }
  buyBoost(id) {
    const b = BOOSTS[id];
    if (!b) return { ok: false };
    if (!this.spend(b.price)) return { ok: false, reason: 'coins' };
    this.data.boosts[id] = (this.data.boosts[id] || 0) + 1;
    this.save();
    return { ok: true };
  }
  consumeBoosts() {
    const used = { ...this.data.boosts };
    this.data.boosts = {};
    this.save();
    return used;
  }
  // Daily reward: one claim per calendar day (local time)
  dailyAvailable() {
    const today = new Date().toISOString().slice(0, 10);
    return this.data.lastDaily !== today;
  }
  claimDaily() {
    if (!this.dailyAvailable()) return { ok: false };
    const today = new Date().toISOString().slice(0, 10);
    const reward = 120 + Math.floor(Math.random() * 80);
    this.data.lastDaily = today;
    this.addCoins(reward);
    this.save();
    return { ok: true, reward };
  }
  openBox() {
    const cost = 500;
    if (!this.spend(cost)) return { ok: false, reason: 'coins' };
    this.data.boxesOpened += 1;
    const roll = Math.random();
    let result;
    if (roll < 0.05) { const r = 900; this.addCoins(r); result = { type: 'coins', amount: r }; }
    else if (roll < 0.35) { const r = 220; this.addCoins(r); result = { type: 'coins', amount: r }; }
    else { const r = 90; this.addCoins(r); result = { type: 'coins', amount: r }; }
    this.save();
    return { ok: true, result };
  }
  // Derived combat stats from upgrades
  stats() {
    const u = this.data.upgrades;
    return {
      damageMul: 1 + u.damage * UPGRADES.damage.step,
      reloadMul: 1 - u.reload * UPGRADES.reload.step,
      magMul: 1 + u.mag * UPGRADES.mag.step,
      bonusShield: u.armor * UPGRADES.armor.step
    };
  }
  reset() {
    this.data = defaults();
    this.save();
  }
}
