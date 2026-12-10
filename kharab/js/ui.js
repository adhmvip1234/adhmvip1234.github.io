// KHARAB — DOM screens, HUD, settings wiring
import { settings, saveSettings, TIERS } from './quality.js';

const $ = id => document.getElementById(id);

export const ui = {
  show(id){ $(id).classList.add('on'); },
  hide(id){ $(id).classList.remove('on'); },
  hideAll(){ ['loader','menu','settings','about','lobby','pause','end'].forEach(i=>$(i).classList.remove('on')); },
  hud(on){ $('hud').classList.toggle('on', on); const t = $('touch'); if(t) t.classList.toggle('on', on && ui.touch); const cr = document.querySelector('.credit'); if(cr) cr.style.display = on ? 'none' : 'block'; },
  setLoading(p, txt){ $('loadbar').style.width = Math.round(p*100)+'%'; if(txt) $('loadtxt').textContent = txt; },
  setHealth(h){ const v = Math.max(0, Math.round(h)); $('hpLab').textContent = v; $('hpFill').style.width = v+'%'; },
  setAmmo(a, r){ $('ammoLab').innerHTML = a + '<small>/'+r+'</small>'; },
  setWave(w, solo){ $('waveLab').textContent = solo ? ('الموجة ' + w) : 'ماتش'; },
  setScore(s){ $('scoreLab').textContent = s; },
  setPerf(t){ $('perf').textContent = t; },
  hitmarker(kill){
    const h = $('hitmark');
    h.style.opacity = '1';
    h.style.filter = kill ? 'drop-shadow(0 0 6px #ff2a10)' : 'none';
    clearTimeout(ui._hm); ui._hm = setTimeout(()=>{ h.style.opacity = '0'; }, 110);
  },
  damage(amount){
    const d = $('dmg');
    const a = Math.min(0.85, 0.18 + amount/100);
    d.style.boxShadow = 'inset 0 0 140px rgba(255,20,10,'+a+')';
    clearTimeout(ui._dmgT); ui._dmgT = setTimeout(()=>{ d.style.boxShadow = 'inset 0 0 120px rgba(255,20,10,0)'; }, 220);
  },
  killfeed(text){
    const k = $('killfeed');
    const d = document.createElement('div');
    d.textContent = text;
    k.appendChild(d);
    setTimeout(()=>{ d.style.opacity = '0'; d.style.transition = 'opacity .4s'; }, 3200);
    setTimeout(()=>{ d.remove(); }, 3800);
    while(k.children.length > 5) k.firstChild.remove();
  },
  setPlayers(list, myId){
    const box = $('plist');
    box.innerHTML = '';
    for(const [id, p] of list){
      const d = document.createElement('div');
      const tag = (id === myId) ? ' (انت)' : (p.host ? ' (المضيف)' : '');
      d.innerHTML = '<span>' + (p.name || 'لاعب') + tag + '</span><span style="color:#7d8b9c">' + (id===myId?'جاهز':'متصل') + '</span>';
      box.appendChild(d);
    }
  },
  setCode(code){ $('roomCode').textContent = code || '----'; },
  setNetStatus(s){
    const map = {
      'ready':'الغرفة جاهزة، ابعت الكود لأصحابك',
      'connecting':'بيتصل…',
      'joined':'دخلت الغرفة',
      'disconnected':'الاتصال اتقطع',
      'code-taken':'الكود مستخدم، جرّب غرفة تانية'
    };
    $('netStatus').textContent = map[s] || (s && s.startsWith('error:') ? 'مشكلة في الاتصال ('+s.slice(6)+')' : (s||''));
  },
  toast(msg){
    let t = $('toast');
    if(!t){
      t = document.createElement('div'); t.id = 'toast';
      t.style.cssText = 'position:fixed;left:50%;top:76px;transform:translateX(-50%);z-index:30;background:rgba(10,14,20,.92);border:1px solid rgba(255,106,26,.5);color:#ffd9b8;padding:9px 14px;border-radius:10px;font-size:13px;transition:opacity .3s';
      document.body.appendChild(t);
    }
    t.textContent = msg; t.style.opacity = '1';
    clearTimeout(ui._toast); ui._toast = setTimeout(()=>{ t.style.opacity = '0'; }, 2600);
  },
  touch: ('ontouchstart' in window) || navigator.maxTouchPoints > 0
};

export function syncSettingsUI(){
  document.querySelectorAll('#segQ b').forEach(b=>b.classList.toggle('on', b.dataset.q === settings.quality));
  $('swAuto').classList.toggle('on', settings.auto);
  $('swBattery').classList.toggle('on', settings.battery);
  $('swMotion').classList.toggle('on', settings.reduceMotion);
  $('rngFov').value = settings.fov; $('fovVal').textContent = settings.fov;
  $('rngSens').value = settings.sens;
  $('rngVol').value = settings.volume;
  $('selWeather').value = settings.weather;
  $('segQ').style.opacity = settings.auto ? '.45' : '1';
  $('segQ').style.pointerEvents = settings.auto ? 'none' : 'auto';
}

export function initUI(cb){
  // settings
  document.querySelectorAll('#segQ b').forEach(b=>{
    b.addEventListener('click', ()=>{ settings.quality = b.dataset.q; settings.auto = false; saveSettings(); syncSettingsUI(); cb.onQuality(); });
  });
  $('swAuto').addEventListener('click', ()=>{ settings.auto = !settings.auto; saveSettings(); syncSettingsUI(); cb.onQuality(); });
  $('swBattery').addEventListener('click', ()=>{ settings.battery = !settings.battery; saveSettings(); syncSettingsUI(); cb.onQuality(); });
  $('swMotion').addEventListener('click', ()=>{ settings.reduceMotion = !settings.reduceMotion; saveSettings(); syncSettingsUI(); });
  $('rngFov').addEventListener('input', e=>{ settings.fov = +e.target.value; $('fovVal').textContent = settings.fov; saveSettings(); cb.onQuality(); });
  $('rngSens').addEventListener('input', e=>{ settings.sens = +e.target.value; saveSettings(); });
  $('rngVol').addEventListener('input', e=>{ settings.volume = +e.target.value; saveSettings(); cb.onVolume(); });
  $('selWeather').addEventListener('change', e=>{ settings.weather = e.target.value; saveSettings(); cb.onQuality(); });

  $('btnSolo').addEventListener('click', ()=>cb.onSolo());
  $('btnLan').addEventListener('click', ()=>{ ui.hideAll(); ui.show('lobby'); cb.onLobbyOpen(); });
  $('btnSettings').addEventListener('click', ()=>{ ui.hideAll(); ui.show('settings'); syncSettingsUI(); });
  $('btnAbout').addEventListener('click', ()=>{ ui.hideAll(); ui.show('about'); });
  $('btnBackMenu').addEventListener('click', ()=>{ ui.hideAll(); ui.show('menu'); });
  $('btnBackMenu2').addEventListener('click', ()=>{ ui.hideAll(); ui.show('menu'); });
  $('btnHost').addEventListener('click', ()=>cb.onHost());
  $('btnJoin').addEventListener('click', ()=>cb.onJoin($('inpCode').value.trim()));
  $('btnStartMatch').addEventListener('click', ()=>cb.onStartMatch());
  $('btnLeave').addEventListener('click', ()=>{ ui.hideAll(); ui.show('menu'); cb.onLeave(); });
  $('btnResume').addEventListener('click', ()=>cb.onResume());
  $('btnQuit').addEventListener('click', ()=>cb.onQuit());
  $('btnAgain').addEventListener('click', ()=>cb.onAgain());
  $('btnEndMenu').addEventListener('click', ()=>{ ui.hideAll(); ui.show('menu'); cb.onQuit(); });

  syncSettingsUI();
}
