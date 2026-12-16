// Arabic / English UI strings for LASER ARENA AR
export const STRINGS = {
  ar: {
    'loading.text': 'جارٍ التحميل…',
    'menu.tagline': 'لعبة تصويب ليزر بالواقع المعزز — 7ADHM STUDIOS',
    'menu.play': 'ابدأ المعركة',
    'menu.ar': 'وضع الواقع المعزز',
    'menu.shop': 'المتجر',
    'menu.settings': 'الإعدادات',
    'menu.profile': 'الملف',
    'menu.level': 'مستوى',
    'menu.coins': 'كوينز',
    'menu.best': 'أعلى موجة',
    'menu.help': 'التحكم',
    'menu.mp': 'لعب مع صديق',
    'mp.title': 'لعب مع صديق',
    'mp.note': 'الغرفة بينك وبين صاحبك عن طريق كود. واحد يعمل غرفة ويبعت الكود للتاني.',
    'mp.host': 'إنشاء غرفة',
    'mp.code': 'كود الغرفة',
    'mp.join': 'انضم',
    'mp.start': 'ابدأ المعركة',
    'hud.score': 'النقاط', 'hud.wave': 'الموجة', 'hud.enemies': 'أعداء',
    'hud.health': 'صحة', 'hud.shield': 'درع', 'hud.heat': 'حرارة',
    'hud.fire': 'إطلاق', 'hud.reload': 'تلقيم', 'hud.pause': 'إيقاف مؤقت',
    'hud.reloading': 'جارٍ التلقيم…',
    'shop.title': 'المتجر', 'shop.weapons': 'الأسلحة', 'shop.upgrades': 'التطوير',
    'shop.skins': 'السكنات', 'shop.boosts': 'التعزيزات',
    'settings.title': 'الإعدادات', 'profile.title': 'الملف الشخصي',
    'pause.title': 'توقف مؤقت', 'pause.resume': 'استمرار', 'pause.quit': 'خروج للقائمة',
    'results.over': 'انتهت اللعبة', 'results.score': 'النقاط', 'results.wave': 'الموجة',
    'results.kills': 'قتلات', 'results.coins': 'كوينز', 'results.retry': 'إعادة اللعب',
    'results.menu': 'القائمة الرئيسية',
    'ar.notice.title': 'وضع الواقع المعزز',
    'ar.notice.training': 'العب وضع التدريب',
    'ar.notice.close': 'رجوع',
    'ar.place': 'ثبّت الساحة هنا',
    'help.title': 'التحكم'
  },
  en: {
    'loading.text': 'Loading…',
    'menu.tagline': 'AR laser shooter — 7ADHM STUDIOS',
    'menu.play': 'Start Battle',
    'menu.ar': 'AR Mode',
    'menu.shop': 'Shop',
    'menu.settings': 'Settings',
    'menu.profile': 'Profile',
    'menu.level': 'Level',
    'menu.coins': 'Coins',
    'menu.best': 'Best Wave',
    'menu.help': 'Controls',
    'menu.mp': 'Play with a friend',
    'mp.title': 'Play with a friend',
    'mp.note': 'A room is shared by code. One of you creates the room and sends the code to the other.',
    'mp.host': 'Create room',
    'mp.code': 'Room code',
    'mp.join': 'Join',
    'mp.start': 'Start battle',
    'hud.score': 'Score', 'hud.wave': 'Wave', 'hud.enemies': 'Enemies',
    'hud.health': 'HP', 'hud.shield': 'Shield', 'hud.heat': 'Heat',
    'hud.fire': 'FIRE', 'hud.reload': 'RELOAD', 'hud.pause': 'Pause',
    'hud.reloading': 'RELOADING…',
    'shop.title': 'Shop', 'shop.weapons': 'Weapons', 'shop.upgrades': 'Upgrades',
    'shop.skins': 'Skins', 'shop.boosts': 'Boosts',
    'settings.title': 'Settings', 'profile.title': 'Profile',
    'pause.title': 'Paused', 'pause.resume': 'Resume', 'pause.quit': 'Quit to menu',
    'results.over': 'Game Over', 'results.score': 'Score', 'results.wave': 'Wave',
    'results.kills': 'Kills', 'results.coins': 'Coins', 'results.retry': 'Play Again',
    'results.menu': 'Main Menu',
    'ar.notice.title': 'AR Mode',
    'ar.notice.training': 'Play Training Mode',
    'ar.notice.close': 'Back',
    'ar.place': 'Place arena here',
    'help.title': 'Controls'
  }
};

let current = 'ar';
export function setLang(lang) {
  current = STRINGS[lang] ? lang : 'ar';
  document.documentElement.lang = current;
  document.documentElement.dir = current === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    const s = STRINGS[current][k];
    if (s) el.textContent = s;
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const k = el.getAttribute('data-i18n-aria');
    const s = STRINGS[current][k];
    if (s) el.setAttribute('aria-label', s);
  });
  const langBtn = document.getElementById('btn-lang');
  if (langBtn) langBtn.textContent = current === 'ar' ? 'EN' : 'ع';
}
export function t(key, fallback) {
  return STRINGS[current][key] || fallback || key;
}
export function lang() { return current; }
