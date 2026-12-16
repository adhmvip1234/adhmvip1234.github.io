// UIManager — screens, HUD binding, shop, settings, profile, results. Pure DOM, no framework.
import { t, lang, setLang } from './i18n.js?b=20261216063711';
import { WEAPONS, UPGRADES, SKINS, BOOSTS, xpForLevel } from '../core/save.js?b=20261216063711';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(deps) {
    this.settings = deps.settings;
    this.save = deps.save;
    this.audio = deps.audio;
    this.haptics = deps.haptics;
    this.onLangChange = deps.onLangChange || (() => {});
    this.onStart = deps.onStart || (() => {});
    this.onStartAR = deps.onStartAR || (() => {});
    this.onQuit = deps.onQuit || (() => {});
    this.onResume = deps.onResume || (() => {});
    this.screens = ['menu', 'shop', 'settings', 'profile', 'pause', 'results', 'ar-notice', 'help', 'mp'];
    this.current = 'menu';
    this._hudCache = {};
    this._toastTimer = null;
    this._bannerTimer = null;
    this._hitTimer = null;
    this._shopTab = 'weapons';
    this._bind();
    setLang(this.settings.get('lang'));
    this.refreshMenuStats();
  }

  // ---------- screens ----------
  show(name) {
    this.screens.forEach((s) => { const el = $(s); if (el) el.classList.add('hidden'); });
    const el = $(name);
    if (el) el.classList.remove('hidden');
    this.current = name;
    if (name === 'shop') this.renderShop();
    if (name === 'settings') this.renderSettings();
    if (name === 'profile') this.renderProfile();
    if (name === 'help') this.renderHelp();
  }
  hide(name) { const el = $(name); if (el) el.classList.add('hidden'); if (this.current === name) this.current = 'menu'; }
  hideAll() { this.screens.forEach((s) => this.hide(s)); }
  showHud(v) { $('hud').classList.toggle('hidden', !v); }

  _bind() {
    const click = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', () => { if (this.audio) this.audio.play('ui'); fn(); }); };
    click('btn-play', () => this.onStart());
    click('btn-ar', () => this.onStartAR());
    click('btn-shop', () => this.show('shop'));
    click('btn-settings', () => this.show('settings'));
    click('btn-profile', () => this.show('profile'));
    click('btn-help', () => this.show('help'));
    click('btn-mp', () => { this.resetMp(); this.show('mp'); });
    click('btn-host', () => { if (this.onHostRoom) this.onHostRoom(); });
    click('btn-join', () => {
      const inp = $('mp-input');
      const code = inp ? inp.value.trim().toUpperCase() : '';
      if (code.length < 4) { this.mpStatus('الكود لازم ٤ حروف على الأقل', true); return; }
      if (this.onJoinRoom) this.onJoinRoom(code);
    });
    click('btn-mp-start', () => { if (this.onMpStart) this.onMpStart(); });
    click('btn-lang', () => {
      const next = lang() === 'ar' ? 'en' : 'ar';
      this.settings.set('lang', next);
      setLang(next);
      this.onLangChange(next);
      this.refreshMenuStats();
      if (this.current === 'settings') this.renderSettings();
      if (this.current === 'shop') this.renderShop();
      if (this.current === 'profile') this.renderProfile();
    });
    click('btn-pause', () => this.onPause && this.onPause());
    click('btn-resume', () => this.onResume());
    click('btn-pause-settings', () => this.show('settings'));
    click('btn-quit', () => this.onQuit());
    click('btn-retry', () => this.onStart());
    click('btn-to-menu', () => this.onQuit());
    click('btn-ar-training', () => { this.hide('ar-notice'); this.onStart(); });
    click('btn-ar-place', () => { if (this.onPlace) this.onPlace(); });
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.getAttribute('data-close');
        this.hide(name);
        if (this.audio) this.audio.play('ui');
        if (name === 'settings' && this.onSettingsClosed) this.onSettingsClosed();
      });
    });
    // touch fire / reload
    const fire = $('btn-fire');
    if (fire) {
      const down = (e) => { e.preventDefault(); if (this.onTrigger) this.onTrigger(true); };
      const up = (e) => { e.preventDefault(); if (this.onTrigger) this.onTrigger(false); };
      fire.addEventListener('touchstart', down, { passive: false });
      fire.addEventListener('touchend', up);
      fire.addEventListener('touchcancel', up);
      fire.addEventListener('mousedown', down);
      fire.addEventListener('mouseup', up);
      fire.addEventListener('mouseleave', up);
    }
    const reload = $('btn-reload');
    if (reload) reload.addEventListener('click', () => { if (this.onReload) this.onReload(); });
  }

  // ---------- HUD ----------
  updateHud(s) {
    if (!s) return;
    const c = this._hudCache;
    const set = (id, val, key) => { if (c[key] !== val) { const el = $(id); if (el) el.textContent = val; c[key] = val; } };
    set('hud-score', s.score, 'score');
    set('hud-wave', s.wave || 1, 'wave');
    set('hud-enemies', s.enemies, 'enemies');
    set('ammo-mag', s.ammo, 'ammo');
    set('txt-health', s.health, 'hp');
    set('txt-shield', s.shield, 'sh');
    set('weapon-name', s.weapon, 'weapon');
    const hb = $('bar-health'); if (hb) hb.style.width = `${(s.health / Math.max(1, s.maxHealth)) * 100}%`;
    const sb = $('bar-shield'); if (sb) sb.style.width = `${(s.shield / Math.max(1, s.maxShield)) * 100}%`;
    const ht = $('bar-heat'); if (ht) ht.style.width = `${Math.min(100, s.heat * 100)}%`;
    const rh = $('reload-hint'); if (rh) rh.classList.toggle('hidden', !s.reloading);
    const cross = $('crosshair');
    if (cross) cross.style.transform = `translate(-50%,-50%) scale(${1 + s.heat * 0.5})`;
  }

  toast(msg, ms) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.add('hidden'), ms || 2200);
  }

  waveBanner(text) {
    const el = $('wave-banner');
    const tx = $('wave-banner-text');
    if (!el || !tx) return;
    tx.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => el.classList.add('hidden'), 2200);
  }

  hitmarker(kill) {
    const el = $('hitmarker');
    if (!el) return;
    el.classList.add('on');
    el.classList.toggle('kill', !!kill);
    clearTimeout(this._hitTimer);
    this._hitTimer = setTimeout(() => { el.classList.remove('on'); el.classList.remove('kill'); }, 120);
  }

  damageFlash() {
    const el = $('damage-vignette');
    if (!el) return;
    el.style.opacity = '1';
    setTimeout(() => { el.style.opacity = '0'; }, 160);
  }

  setFps(v) {
    const el = $('fps');
    if (!el) return;
    el.classList.toggle('hidden', !this.settings.get('showFps'));
    if (this.settings.get('showFps')) el.textContent = v + ' FPS';
  }

  results(data) {
    $('res-score').textContent = data.score;
    $('res-wave').textContent = data.wave;
    $('res-kills').textContent = data.kills;
    $('res-coins').textContent = '+' + data.coins;
    const xp = $('res-xp');
    if (xp) {
      xp.textContent = data.leveled
        ? (lang() === 'ar' ? `طلعت مستوى ${data.level}!` : `Level up! Now level ${data.level}`)
        : (lang() === 'ar' ? `خبرة: +${Math.round(data.score / 10) + data.kills * 4}` : `XP: +${Math.round(data.score / 10) + data.kills * 4}`);
    }
    this.show('results');
    this.refreshMenuStats();
  }

  // ---------- AR ----------
  arHint(text) {
    const el = $('ar-hint');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('hidden', !text);
  }
  arScanInfo(info) {
    const el = $('ar-scan-info');
    if (!el) return;
    const depthMap = { none: 'بدون', low: 'منخفض', medium: 'متوسط', high: 'عالي' };
    const parts = [];
    parts.push(`أسطح مكتشفة: ${info.surfaces}`);
    if (info.planes) parts.push(`مستويات: ${info.planes}`);
    parts.push(`دقة العمق: ${depthMap[info.depth] || info.depth}`);
    el.textContent = parts.join(' • ');
    const btn = $('btn-ar-place');
    if (btn) btn.classList.toggle('hidden', !(info.surfaces > 0));
  }

  arNotice(title, lines) {
    $('ar-notice-text').textContent = title;
    const ul = $('ar-notice-list');
    ul.innerHTML = '';
    for (const line of lines) {
      const li = document.createElement('li');
      li.textContent = line;
      ul.appendChild(li);
    }
    this.show('ar-notice');
  }

  // ---------- multiplayer ----------
  resetMp() {
    const box = $('mp-code-box');
    if (box) box.classList.add('hidden');
    const st = $('mp-status');
    if (st) st.textContent = '';
    const start = $('btn-mp-start');
    if (start) start.classList.add('hidden');
    const inp = $('mp-input');
    if (inp) inp.value = '';
  }

  mpStatus(text, isError) {
    const st = $('mp-status');
    if (!st) return;
    st.textContent = text || '';
    st.style.color = isError ? '#ff8a95' : '#9fe9ff';
  }

  mpShowCode(code) {
    const box = $('mp-code-box');
    const el = $('mp-code');
    if (el) el.textContent = code;
    if (box) box.classList.remove('hidden');
  }

  mpShowStart(show) {
    const b = $('btn-mp-start');
    if (b) b.classList.toggle('hidden', !show);
  }

  // ---------- menu ----------
  refreshMenuStats() {
    const d = this.save.data;
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set('stat-level', d.level);
    set('stat-coins', d.coins);
    set('stat-best', d.bestWave || 0);
    set('shop-coins', d.coins);
  }

  // ---------- settings ----------
  _row(label, sub, control) {
    const row = document.createElement('div');
    row.className = 'setting';
    const l = document.createElement('label');
    l.textContent = label;
    if (sub) { const s = document.createElement('span'); s.className = 'sub'; s.textContent = sub; l.appendChild(s); }
    row.appendChild(l);
    row.appendChild(control);
    return row;
  }

  _seg(options, value, onChange) {
    const seg = document.createElement('div');
    seg.className = 'seg';
    for (const opt of options) {
      const b = document.createElement('button');
      b.textContent = opt.label;
      if (opt.value === value) b.classList.add('on');
      b.addEventListener('click', () => {
        seg.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        onChange(opt.value);
        if (this.audio) this.audio.play('ui');
      });
      seg.appendChild(b);
    }
    return seg;
  }

  _switch(value, onChange) {
    const el = document.createElement('div');
    el.className = 'switch' + (value ? ' on' : '');
    el.addEventListener('click', () => {
      const next = !el.classList.contains('on');
      el.classList.toggle('on', next);
      onChange(next);
      if (this.audio) this.audio.play('ui');
    });
    return el;
  }

  _range(value, min, max, step, onChange) {
    const el = document.createElement('input');
    el.type = 'range';
    el.min = min; el.max = max; el.step = step; el.value = value;
    el.addEventListener('input', () => onChange(parseFloat(el.value)));
    return el;
  }

  renderSettings() {
    const body = $('settings-body');
    if (!body) return;
    body.innerHTML = '';
    const ar = lang() === 'ar';
    const s = this.settings;

    body.appendChild(this._row(ar ? 'جودة الرسوميات' : 'Graphics quality', ar ? 'تلقائي بيختار حسب جهازك' : 'Auto picks for your device',
      this._seg([
        { label: ar ? 'تلقائي' : 'Auto', value: 'auto' },
        { label: ar ? 'منخفض' : 'Low', value: 'low' },
        { label: ar ? 'متوسط' : 'Med', value: 'medium' },
        { label: ar ? 'عالي' : 'High', value: 'high' }
      ], s.get('quality'), (v) => { s.set('quality', v); this.onQualityChange && this.onQualityChange(); })));

    body.appendChild(this._row(ar ? 'الظلال' : 'Shadows', '', this._seg([
      { label: ar ? 'تلقائي' : 'Auto', value: 'auto' },
      { label: ar ? 'مقفول' : 'Off', value: 'off' },
      { label: ar ? 'خفيف' : 'Low', value: 'low' },
      { label: ar ? 'عالي' : 'High', value: 'high' }
    ], s.get('shadows'), (v) => { s.set('shadows', v); this.onQualityChange && this.onQualityChange(); })));

    body.appendChild(this._row(ar ? 'المؤثرات' : 'Effects', '', this._seg([
      { label: ar ? 'تلقائي' : 'Auto', value: 'auto' },
      { label: ar ? 'خفيف' : 'Low', value: 'low' },
      { label: ar ? 'عالي' : 'High', value: 'high' }
    ], s.get('effects'), (v) => { s.set('effects', v); this.onQualityChange && this.onQualityChange(); })));

    body.appendChild(this._row(ar ? 'حساسية التصويب' : 'Aim sensitivity', `${s.get('sensitivity').toFixed(1)}x`,
      this._range(s.get('sensitivity'), 0.3, 2.5, 0.1, (v) => s.set('sensitivity', v))));

    body.appendChild(this._row(ar ? 'مستوى الصوت' : 'Master volume', '', this._range(s.get('volume'), 0, 1, 0.05, (v) => { s.set('volume', v); if (this.audio) this.audio.applyVolumes(); })));
    body.appendChild(this._row(ar ? 'الموسيقى' : 'Music', '', this._range(s.get('music'), 0, 1, 0.05, (v) => { s.set('music', v); if (this.audio) this.audio.applyVolumes(); })));
    body.appendChild(this._row(ar ? 'الاهتزاز' : 'Vibration', this.haptics && this.haptics.supported ? '' : (ar ? 'الجهاز مش بيدعم الاهتزاز' : 'Not supported on this device'),
      this._switch(s.get('vibration'), (v) => s.set('vibration', v))));
    body.appendChild(this._row(ar ? 'عكس محور Y' : 'Invert Y', '', this._switch(s.get('invertY'), (v) => s.set('invertY', v))));
    body.appendChild(this._row(ar ? 'شبكة الأسطح في AR' : 'AR surface markers', '', this._switch(s.get('arGrid'), (v) => s.set('arGrid', v))));
    body.appendChild(this._row(ar ? 'بيانات العمق في AR' : 'AR depth sensing', ar ? 'بيشتغل لو الجهاز بيدعمه' : 'Used when the device supports it',
      this._switch(s.get('arDepth'), (v) => s.set('arDepth', v))));
    body.appendChild(this._row(ar ? 'عرض FPS' : 'Show FPS', '', this._switch(s.get('showFps'), (v) => s.set('showFps', v))));
    body.appendChild(this._row(ar ? 'اللغة' : 'Language', '', this._seg([
      { label: 'العربية', value: 'ar' }, { label: 'English', value: 'en' }
    ], s.get('lang'), (v) => { s.set('lang', v); setLang(v); this.onLangChange(v); this.renderSettings(); this.refreshMenuStats(); })));

    // developer credit
    const credit = document.createElement('div');
    credit.className = 'setting';
    credit.innerHTML = '<label>7ADHM STUDIOS<span class="sub">' + (ar ? 'تصميم وتطوير: ادهم ياسر محمد' : 'Built by Adhm Yasser Mohamed') + '</span></label>';
    const wa = document.createElement('a');
    wa.className = 'buy';
    wa.href = 'https://wa.me/201097399624';
    wa.target = '_blank';
    wa.rel = 'noopener';
    wa.textContent = ar ? 'واتساب' : 'WhatsApp';
    credit.appendChild(wa);
    body.appendChild(credit);

    // Android APK download (bundled copy of the same game, runs offline)
    const apkRow = document.createElement('div');
    apkRow.className = 'setting';
    const apkLabel = document.createElement('label');
    apkLabel.textContent = ar ? 'تطبيق أندرويد (APK)' : 'Android app (APK)';
    const apkSub = document.createElement('span');
    apkSub.className = 'sub';
    apkSub.textContent = ar ? 'نسخة مثبتة على الموبايل وتشتغل بدون إنترنت' : 'Installs on the phone and runs offline';
    apkLabel.appendChild(apkSub);
    apkRow.appendChild(apkLabel);
    const apkLink = document.createElement('a');
    apkLink.className = 'buy';
    apkLink.href = 'LaserArenaAR-v1.0.1.apk';
    apkLink.setAttribute('download', 'LaserArenaAR-v1.0.1.apk');
    apkLink.textContent = ar ? 'تحميل' : 'Download';
    apkRow.appendChild(apkLink);
    body.appendChild(apkRow);

    const reset = document.createElement('div');
    reset.className = 'setting';
    const rl = document.createElement('label');
    rl.textContent = ar ? 'مسح التقدم' : 'Reset progress';
    reset.appendChild(rl);
    const rb = document.createElement('button');
    rb.className = 'buy';
    rb.textContent = ar ? 'مسح' : 'Reset';
    rb.addEventListener('click', () => {
      this.save.reset();
      this.refreshMenuStats();
      this.toast(ar ? 'التقدم اتمسح' : 'Progress reset');
      this.renderSettings();
    });
    reset.appendChild(rb);
    body.appendChild(reset);
  }

  // ---------- shop ----------
  renderShop() {
    const body = $('shop-body');
    if (!body) return;
    const ar = lang() === 'ar';
    $('shop-coins').textContent = this.save.data.coins;
    body.innerHTML = '';
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.classList.toggle('active', tab.getAttribute('data-tab') === this._shopTab);
      if (!tab._bound) {
        tab._bound = true;
        tab.addEventListener('click', () => { this._shopTab = tab.getAttribute('data-tab'); this.renderShop(); if (this.audio) this.audio.play('ui'); });
      }
    });

    const card = (icon, title, desc, rightEl) => {
      const c = document.createElement('div');
      c.className = 'card';
      c.innerHTML = `<div class="ic">${icon}</div><div class="info"><h4></h4><p></p></div>`;
      c.querySelector('h4').textContent = title;
      c.querySelector('p').textContent = desc;
      c.appendChild(rightEl);
      return c;
    };

    if (this._shopTab === 'weapons') {
      for (const id of Object.keys(WEAPONS)) {
        const w = WEAPONS[id];
        const owned = this.save.data.weapons[id];
        const btn = document.createElement('button');
        btn.className = 'buy' + (owned ? ' owned' : '');
        if (owned) {
          btn.textContent = this.save.data.selectedWeapon === id ? (ar ? 'مختار' : 'Equipped') : (ar ? 'اختار' : 'Equip');
          btn.addEventListener('click', () => {
            this.save.data.selectedWeapon = id; this.save.save(); this.renderShop();
            this.toast(ar ? 'السلاح اتغير' : 'Weapon selected');
          });
        } else {
          btn.textContent = w.price + ' ' + (ar ? 'كوينز' : 'coins');
          btn.addEventListener('click', () => {
            const res = this.save.buyWeapon(id);
            if (res.ok) { if (this.audio) this.audio.play('pickup'); this.toast(ar ? 'اتفتح السلاح!' : 'Weapon unlocked!'); }
            else { if (this.audio) this.audio.play('deny'); this.toast(ar ? 'كوينز مش كفاية' : 'Not enough coins'); }
            this.refreshMenuStats(); this.renderShop();
          });
        }
        body.appendChild(card('🔫', ar ? w.nameAr : w.name, `${ar ? w.desc : w.descEn} — ${w.dmg} dmg / ${w.rpm} rpm`, btn));
      }
    } else if (this._shopTab === 'upgrades') {
      for (const id of Object.keys(UPGRADES)) {
        const u = UPGRADES[id];
        const lvl = this.save.data.upgrades[id] || 0;
        const cost = this.save.upgradeCost(id);
        const btn = document.createElement('button');
        btn.className = 'buy' + (lvl >= u.max ? ' owned' : '');
        btn.textContent = lvl >= u.max ? (ar ? 'أقصى مستوى' : 'MAX') : `${cost} ${ar ? 'كوينز' : 'coins'}`;
        if (lvl < u.max) {
          btn.addEventListener('click', () => {
            const res = this.save.buyUpgrade(id);
            if (res.ok) { if (this.audio) this.audio.play('pickup'); this.toast(ar ? `المستوى ${res.level}` : `Level ${res.level}`); }
            else { if (this.audio) this.audio.play('deny'); this.toast(ar ? 'كوينز مش كفاية' : 'Not enough coins'); }
            this.refreshMenuStats(); this.renderShop();
          });
        }
        body.appendChild(card('⬆️', `${ar ? u.nameAr : u.nameEn} (${lvl}/${u.max})`, ar ? u.descAr : '', btn));
      }
    } else if (this._shopTab === 'skins') {
      for (const id of Object.keys(SKINS)) {
        const sk = SKINS[id];
        const owned = this.save.data.skins[id];
        const btn = document.createElement('button');
        btn.className = 'buy' + (owned ? ' owned' : '');
        btn.textContent = owned ? (this.save.data.skin === id ? (ar ? 'مختار' : 'Equipped') : (ar ? 'اختار' : 'Equip')) : `${sk.price} ${ar ? 'كوينز' : 'coins'}`;
        btn.addEventListener('click', () => {
          const res = this.save.buySkin(id);
          if (res.ok) {
            if (this.audio) this.audio.play('pickup');
            this.toast(ar ? 'السكن اتغير' : 'Skin applied');
            if (this.onSkinChange) this.onSkinChange(sk.color);
          } else { if (this.audio) this.audio.play('deny'); this.toast(ar ? 'كوينز مش كفاية' : 'Not enough coins'); }
          this.refreshMenuStats(); this.renderShop();
        });
        body.appendChild(card('🎨', ar ? sk.nameAr : sk.nameEn, '#' + sk.color.toString(16), btn));
      }
    } else {
      for (const id of Object.keys(BOOSTS)) {
        const b = BOOSTS[id];
        const btn = document.createElement('button');
        btn.className = 'buy';
        btn.textContent = `${b.price} ${ar ? 'كوينز' : 'coins'}`;
        btn.addEventListener('click', () => {
          const res = this.save.buyBoost(id);
          if (res.ok) { if (this.audio) this.audio.play('pickup'); this.toast(ar ? 'اتضاف للمباراة الجاية' : 'Added for next match'); }
          else { if (this.audio) this.audio.play('deny'); this.toast(ar ? 'كوينز مش كفاية' : 'Not enough coins'); }
          this.refreshMenuStats(); this.renderShop();
        });
        body.appendChild(card('⚡', ar ? b.nameAr : b.nameEn, ar ? b.descAr : '', btn));
      }
      const box = document.createElement('button');
      box.className = 'buy';
      box.textContent = `500 ${ar ? 'كوينز' : 'coins'}`;
      box.addEventListener('click', () => {
        const res = this.save.openBox();
        if (res.ok) {
          if (this.audio) this.audio.play('pickup');
          this.toast(ar ? `كسبت ${res.result.amount} كوينز` : `You won ${res.result.amount} coins`);
        } else { if (this.audio) this.audio.play('deny'); this.toast(ar ? 'كوينز مش كفاية' : 'Not enough coins'); }
        this.refreshMenuStats(); this.renderShop();
      });
      body.appendChild(card('🎁', ar ? 'صندوق مكافآت' : 'Reward box', ar ? 'جواه كوينز' : 'Contains coins', box));
    }
  }

  // ---------- profile ----------
  renderProfile() {
    const body = $('profile-body');
    if (!body) return;
    const ar = lang() === 'ar';
    const d = this.save.data;
    body.innerHTML = '';
    const need = xpForLevel(d.level);
    const stat = (label, value) => {
      const row = document.createElement('div');
      row.className = 'setting';
      const l = document.createElement('label');
      l.textContent = label;
      const b = document.createElement('b');
      b.textContent = value;
      row.appendChild(l); row.appendChild(b);
      return row;
    };
    body.appendChild(stat(ar ? 'المستوى' : 'Level', d.level));
    body.appendChild(stat(ar ? 'الخبرة' : 'XP', `${d.xp} / ${need}`));
    body.appendChild(stat(ar ? 'أعلى موجة' : 'Best wave', d.bestWave || 0));
    body.appendChild(stat(ar ? 'أعلى نتيجة' : 'Best score', d.bestScore || 0));
    body.appendChild(stat(ar ? 'إجمالي القتلات' : 'Total kills', d.totalKills || 0));
    body.appendChild(stat(ar ? 'الكوينز' : 'Coins', d.coins));

    const dailyRow = document.createElement('div');
    dailyRow.className = 'setting';
    const dl = document.createElement('label');
    dl.textContent = ar ? 'مكافأة يومية' : 'Daily reward';
    dailyRow.appendChild(dl);
    const db = document.createElement('button');
    db.className = 'buy';
    const avail = this.save.dailyAvailable();
    db.textContent = avail ? (ar ? 'استلم' : 'Claim') : (ar ? 'استلمتها النهاردة' : 'Claimed today');
    if (avail) {
      db.addEventListener('click', () => {
        const res = this.save.claimDaily();
        if (res.ok) { if (this.audio) this.audio.play('pickup'); this.toast(`+${res.reward} ${ar ? 'كوينز' : 'coins'}`); }
        this.refreshMenuStats(); this.renderProfile();
      });
    } else { db.classList.add('owned'); }
    dailyRow.appendChild(db);
    body.appendChild(dailyRow);
  }

  renderHelp() {
    const body = $('help-body');
    if (!body) return;
    const ar = lang() === 'ar';
    const rows = ar ? [
      ['الحركة', 'W A S D'], ['التصويب', 'الماوس'], ['إطلاق', 'زر الفأرة الشمال'],
      ['تلقيم', 'R'], ['إيقاف مؤقت', 'ESC'], ['موبايل', 'عصا حركة + سحب للتصويب + زر إطلاق'],
      ['AR', 'حرّك الموبايل على الأرض ثم اضغط «ثبّت الساحة هنا»']
    ] : [
      ['Move', 'W A S D'], ['Aim', 'Mouse'], ['Fire', 'Left click'],
      ['Reload', 'R'], ['Pause', 'ESC'], ['Mobile', 'Stick to move, drag to aim, fire button'],
      ['AR', 'Move the phone over the floor, then tap "Place arena here"']
    ];
    body.innerHTML = '';
    for (const [k, v] of rows) {
      const div = document.createElement('div');
      const s = document.createElement('span'); s.textContent = k;
      const kk = document.createElement('kbd'); kk.textContent = v;
      div.appendChild(s); div.appendChild(kk);
      body.appendChild(div);
    }
  }
}
