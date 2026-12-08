// DOM HUD, ticket gacha reveal, codex, start screen, touch controls
import { VIOLATIONS, BY_SLUG } from '../violations-data.js';
import { LINES, HALF, RING, ONE_WAY_X } from './world.js';
import { ACHIEVEMENTS, SKINS, defaultStats, isUnlocked } from './progress.js';

const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n) => n.toLocaleString('zh-TW');
const STORE = 'fines.save.v1';

export function loadSave() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STORE)); } catch { /* ignore */ }
  if (!s || !s.collected) s = { collected: {}, total: 0, tickets: 0, best: 0 };
  s.stats = Object.assign(defaultStats(), s.stats || {});
  s.ach = s.ach || {};
  s.skin = s.skin || 'sakura';
  s.color = s.color ?? 0xff8fb1;
  return s;
}
export function storeSave(s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* ignore */ } }

const RARITY_NAME = { 3: '普通', 4: '稀有', 5: '傳說' };

export class UI {
  constructor(root, input) {
    this.root = root;
    this.input = input;
    this.save = loadSave();
    root.innerHTML = `
      <div class="hud hud-tl">
        <div class="panel quest">
          <p class="q-h"><span>◆</span> 任務</p>
          <p class="q-row"><span>收集罰單圖鑑</span><b id="q-codex"></b></p>
          <div class="q-bar"><i id="q-codex-bar"></i></div>
          <p class="q-row"><span>守法連續里程</span><b id="q-clean">0.00 km</b></p>
          <p class="q-row sub"><span>最佳紀錄</span><b id="q-best"></b></p>
        </div>
      </div>
      <div class="hud hud-tr">
        <div class="panel money"><small>累計罰鍰</small><b id="m-total">NT$ 0</b><small id="m-count">0 張罰單</small></div>
        <div class="minimap"><canvas id="minimap" width="200" height="200"></canvas><span class="n">N</span></div>
        <div class="keys-hint"><kbd>Tab</kbd> 選單　<kbd>R</kbd> 檢舉　<kbd>H</kbd> 喇叭　<kbd>N</kbd> 日夜　<kbd>C</kbd> 視角　<kbd>M</kbd> 音效</div>
      </div>
      <div class="hud hud-bl">
        <div class="status">
          <div class="st" id="st-left" title="左方向燈 Q">◀</div>
          <div class="st" id="st-belt" title="安全帶 B"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.5"/><path d="M7 22v-8a5 5 0 0 1 10 0v8M8 10l8 9"/></svg></div>
          <div class="st" id="st-phone" title="手機 P"><svg viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg></div>
          <div class="st" id="st-drunk" title="酒精"><svg viewBox="0 0 24 24"><path d="M7 3h10l-1 7a4 4 0 0 1-8 0zM12 14v6M8 21h8"/></svg></div>
          <div class="st" id="st-right" title="右方向燈 E">▶</div>
        </div>
        <p class="belt-tip" id="belt-tip">按 <kbd>B</kbd> 繫上安全帶</p>
      </div>
      <div class="hud hud-br">
        <div class="limit" id="limit"><span id="limit-v">50</span></div>
        <div class="speedo">
          <svg viewBox="0 0 120 120"><circle class="trk" cx="60" cy="60" r="50"/><circle class="val" id="spd-arc" cx="60" cy="60" r="50"/></svg>
          <div class="spd"><b id="spd">0</b><small>km/h</small></div>
        </div>
        <div class="zone-name" id="zone-small"></div>
      </div>
      <div class="toasts" id="toasts"></div>
      <div class="ach-pops" id="ach-pops"></div>
      <div class="hint" id="hint"></div>
      <div class="zone-banner" id="zone-banner"><small></small><b></b><i></i></div>
      <div class="prompt" id="prompt"><b></b><small></small><div class="pbar"><i></i></div></div>
      <div class="phone-overlay" id="phone-ov"><div class="phone-screen"><p>🔔 3 則新訊息</p><p class="msg">晚餐吃什麼？</p><p class="msg">你到哪了？</p></div></div>
      <div class="flash" id="flash"></div>
      <div class="modal ticket-modal" id="ticket-modal"></div>
      <div class="modal codex-modal" id="codex-modal"></div>
      <div class="modal start" id="start"></div>
      <div class="radio" id="radio"><span class="radio-tag"><i></i>FM 87.6 晴空廣播</span><div class="radio-track"><span id="radio-text"></span></div></div>
      <div class="touch" id="touch">
        <div class="t-left"><button data-k="left">◀</button><button data-k="right">▶</button></div>
        <div class="t-mid"><button data-tap="KeyQ">⇦</button><button data-tap="KeyB">帶</button><button data-tap="KeyR">檢舉</button><button data-tap="KeyH">叭</button><button data-tap="KeyF">喝</button><button data-tap="Tab">選單</button><button data-tap="KeyE">⇨</button></div>
        <div class="t-right"><button data-k="space" class="sm">手煞</button><button data-k="down">煞車</button><button data-k="up" class="gas">油門</button></div>
      </div>`;
    this.el = {
      codex: $('#q-codex', root), codexBar: $('#q-codex-bar', root), clean: $('#q-clean', root), best: $('#q-best', root),
      total: $('#m-total', root), count: $('#m-count', root), spd: $('#spd', root), arc: $('#spd-arc', root),
      limit: $('#limit', root), limitV: $('#limit-v', root), zoneSmall: $('#zone-small', root),
      toasts: $('#toasts', root), banner: $('#zone-banner', root), prompt: $('#prompt', root), flash: $('#flash', root),
      ticket: $('#ticket-modal', root), codexM: $('#codex-modal', root), start: $('#start', root), phone: $('#phone-ov', root),
      beltTip: $('#belt-tip', root), radio: $('#radio', root), radioText: $('#radio-text', root), minimap: $('#minimap', root), achPops: $('#ach-pops', root), hint: $('#hint', root),
    };
    this.st = ['left', 'belt', 'phone', 'drunk', 'right'].reduce((o, k) => (o[k] = $('#st-' + k, root), o), {});
    this.mm = this.el.minimap.getContext('2d');
    this.refreshTotals();
    this.setupTouch();
  }

  setupTouch() {
    const t = $('#touch', this.root);
    if (!matchMedia('(pointer: coarse)').matches) { t.remove(); return; }
    document.body.classList.add('is-touch');
    t.querySelectorAll('[data-k]').forEach(b => {
      const k = b.dataset.k;
      const on = (e) => { e.preventDefault(); this.input.keys[k] = true; b.classList.add('on'); };
      const off = (e) => { e.preventDefault(); this.input.keys[k] = false; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    });
    t.querySelectorAll('[data-tap]').forEach(b => b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.input.tap(b.dataset.tap); }));
  }

  refreshTotals() {
    const s = this.save;
    const got = Object.keys(s.collected).length;
    this.el.codex.textContent = `${got} / ${VIOLATIONS.length}`;
    this.el.codexBar.style.width = (got / VIOLATIONS.length * 100) + '%';
    this.el.total.textContent = 'NT$ ' + fmt(s.total);
    this.el.count.textContent = `${s.tickets} 張罰單`;
    this.el.best.textContent = (s.best || 0).toFixed(2) + ' km';
  }

  setClean(km) { this.el.clean.textContent = km.toFixed(2) + ' km'; }

  setSpeed(kmh, zone) {
    const v = Math.round(kmh);
    this.el.spd.textContent = v;
    const frac = Math.min(1, kmh / 160);
    this.el.arc.style.strokeDashoffset = String(314 * (1 - frac));
    const over = kmh > zone.limit + 3;
    this.el.arc.classList.toggle('over', over);
    this.el.spd.classList.toggle('over', over);
    if (this._lim !== zone.limit) { this._lim = zone.limit; this.el.limitV.textContent = zone.limit; this.el.limit.classList.add('pop'); setTimeout(() => this.el.limit.classList.remove('pop'), 400); }
    if (this._zs !== zone.name) { this._zs = zone.name; this.el.zoneSmall.textContent = zone.name; }
  }

  setStatus({ belt, phone, sigL, sigR, blink, drunk }) {
    this.st.belt.classList.toggle('warn', !belt); this.st.belt.classList.toggle('ok', belt);
    this.st.phone.classList.toggle('warn', phone);
    this.st.drunk.classList.toggle('warn', drunk > 0);
    this.st.left.classList.toggle('blink', sigL && blink);
    this.st.right.classList.toggle('blink', sigR && blink);
    this.el.beltTip.style.display = belt ? 'none' : '';
    this.el.phone.classList.toggle('on', phone);
  }

  toast(v, sub) {
    const d = document.createElement('div');
    d.className = 'toast r' + v.rarity;
    d.innerHTML = `<span class="t-ico">!</span><div><small>違規偵測 · ${v.article}</small><b>${v.short}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
    this.el.toasts.prepend(d);
    setTimeout(() => d.classList.add('out'), 3200);
    setTimeout(() => d.remove(), 3800);
    this.el.flash.classList.remove('go'); void this.el.flash.offsetWidth; this.el.flash.classList.add('go');
  }

  info(text) {
    const d = document.createElement('div');
    d.className = 'toast info';
    d.innerHTML = `<span class="t-ico">i</span><div><b>${text}</b></div>`;
    this.el.toasts.prepend(d);
    setTimeout(() => d.classList.add('out'), 3000);
    setTimeout(() => d.remove(), 3600);
  }

  zoneBanner(zone) {
    const b = this.el.banner;
    b.querySelector('small').textContent = zone.en;
    b.querySelector('b').textContent = zone.name;
    b.querySelector('i').textContent = zone.highway ? `最高速限 ${zone.limit}　最低速限 ${zone.min}` : `速限 ${zone.limit} km/h`;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }

  prompt(title, sub, progress, kind = 'police') {
    const p = this.el.prompt;
    p.className = 'prompt show ' + kind;
    p.querySelector('b').textContent = title;
    p.querySelector('small').textContent = sub || '';
    p.querySelector('.pbar').style.display = progress == null ? 'none' : '';
    if (progress != null) p.querySelector('.pbar i').style.width = (progress * 100) + '%';
  }
  hidePrompt() { this.el.prompt.className = 'prompt'; }

  setDrunk(level) {
    document.getElementById('scene').style.filter = level > 0 ? `blur(${Math.min(2, level * 0.05)}px) saturate(1.4) hue-rotate(${Math.sin(performance.now() / 700) * 18}deg)` : '';
  }

  /** tickets: [{v, charge, place, time}] ; mailed: bool */
  showTickets(tickets, mailed = false) {
    return new Promise((resolve) => {
      const m = this.el.ticket;
      let i = 0;
      const results = [];
      const next = () => {
        if (i >= tickets.length) { m.classList.remove('show'); m.innerHTML = ''; resolve(results); return; }
        const tk = tickets[i];
        const v = tk.v;
        const isNew = !this.save.collected[v.slug];
        this.save.collected[v.slug] = (this.save.collected[v.slug] || 0) + 1;
        this.save.total += tk.charge;
        this.save.tickets += 1;
        storeSave(this.save);
        this.refreshTotals();
        results.push(tk);
        const no = 'TW-' + Math.floor(100000 + Math.random() * 899999);
        m.innerHTML = `
          <div class="reveal r${v.rarity}"><div class="beam"></div><div class="burst"></div></div>
          <div class="tcard r${v.rarity}">
            <div class="tc-top"><span>${mailed ? '逕行舉發 · 罰單已寄送到府' : '交通違規舉發通知單'}</span><span>${no}</span></div>
            ${isNew ? '<div class="tc-new">NEW!</div>' : ''}
            <div class="tc-rar">${'★'.repeat(v.rarity)}<small>${RARITY_NAME[v.rarity]}</small></div>
            <h2>${v.name}</h2>
            <p class="tc-art">道路交通管理處罰條例 ${v.article}</p>
            <div class="tc-fine"><small>本次罰鍰</small><b>NT$ ${fmt(tk.charge)}</b><small>法定範圍 ${fmt(v.fine[0])}${v.fine[0] === v.fine[1] ? '' : '–' + fmt(v.fine[1])} 元</small></div>
            ${v.extra ? `<p class="tc-extra">附加：${v.extra}</p>` : ''}
            <p class="tc-sum">${v.summary}</p>
            ${tk.tags && tk.tags.length ? `<div class="tc-tags">${tk.tags.map(x => `<span>${x}</span>`).join('')}</div>` : ''}
            <div class="tc-meta"><span>地點：${tk.place}</span><span>${tk.time}</span></div>
            <div class="tc-act">
              <a href="../violations/${v.slug}/" target="_blank" rel="noopener">查看法條與情境 ↗</a>
              <button class="btn-go">${i < tickets.length - 1 ? `下一張（${i + 1}/${tickets.length}）` : '收下罰單'}</button>
            </div>
            <div class="stamp">${mailed ? '寄' : '罰'}</div>
          </div>`;
        m.classList.add('show');
        const btn = m.querySelector('.btn-go');
        const go = () => { window.removeEventListener('keydown', key); i++; next(); };
        const key = (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); go(); } };
        btn.addEventListener('click', go);
        setTimeout(() => window.addEventListener('keydown', key), 700);
      };
      next();
    });
  }

  radio(text) {
    const r = this.el.radio;
    this.el.radioText.textContent = text;
    r.classList.remove('show'); void r.offsetWidth; r.classList.add('show');
    clearTimeout(this._radioT);
    this._radioT = setTimeout(() => r.classList.remove('show'), 14000);
  }

  isMenuOpen() { return this.el.codexM.classList.contains('show'); }

  toggleMenu(tab, force) {
    const m = this.el.codexM;
    const open = force ?? (!this.isMenuOpen() || (tab && tab !== this.menuTab));
    if (!open) { m.classList.remove('show'); this.onMenu?.(false); return false; }
    this.menuTab = tab || this.menuTab || 'codex';
    const s = this.save;
    const got = Object.keys(s.collected).length;
    const achGot = ACHIEVEMENTS.filter(a => s.ach[a.id]).length;
    const tabs = [['codex', `罰單圖鑑 ${got}/${VIOLATIONS.length}`], ['ach', `成就 ${achGot}/${ACHIEVEMENTS.length}`], ['garage', '車庫']];
    let body = '';
    if (this.menuTab === 'codex') {
      body = `<p class="menu-sum">收集進度 <b>${got}</b> / ${VIOLATIONS.length}　·　累計 NT$ ${fmt(s.total)}　·　${s.tickets} 張</p><div class="cgrid">${VIOLATIONS.map((v, k) => {
        const c = s.collected[v.slug];
        return c ? `<a class="cc r${v.rarity}" href="../violations/${v.slug}/" target="_blank" rel="noopener"><small>No.${String(k + 1).padStart(2, '0')} · ${v.categoryName}</small><b>${v.name}</b><span class="st">${'★'.repeat(v.rarity)}</span><em>×${c}</em></a>`
          : `<div class="cc locked"><small>No.${String(k + 1).padStart(2, '0')} · ${v.categoryName}</small><b>？？？</b><span class="st">${'★'.repeat(v.rarity)}</span><em class="hint">${hintFor(v)}</em></div>`;
      }).join('')}</div>`;
    } else if (this.menuTab === 'ach') {
      body = `<p class="menu-sum">已達成 <b>${achGot}</b> / ${ACHIEVEMENTS.length}　·　部分成就會解鎖車庫造型</p><div class="agrid">${ACHIEVEMENTS.map(a => {
        const done = s.ach[a.id];
        const reward = a.reward ? SKINS.find(k => k.id === a.reward) : null;
        return `<div class="ac ${done ? 'done' : ''}"><span class="ai">${done ? a.icon : '🔒'}</span><div><b>${a.name}</b><small>${a.desc}</small>${reward ? `<em>獎勵：${reward.name}</em>` : ''}</div></div>`;
      }).join('')}</div>`;
    } else {
      body = `<p class="menu-sum">選擇你的座駕　·　達成成就解鎖更多造型</p><div class="ggrid2">${SKINS.map(k => {
        const ok = isUnlocked(s, k);
        const ach = k.unlock ? ACHIEVEMENTS.find(a => a.id === k.unlock) : null;
        const sw = k.colors && ok ? `<div class="sw">${k.colors.map(c => `<button data-color="${c}" style="background:#${c.toString(16).padStart(6, '0')}" class="${s.skin === k.id && s.color === c ? 'on' : ''}" aria-label="顏色"></button>`).join('')}</div>` : '';
        return `<div class="gk ${ok ? '' : 'locked'} ${s.skin === k.id ? 'sel' : ''}" data-skin="${k.id}"><b>${k.name}</b><small>${ok ? k.desc : `🔒 達成「${ach.name}」解鎖：${ach.desc}`}</small>${sw}${ok ? `<button class="use">${s.skin === k.id ? '使用中' : '駕駛這台'}</button>` : ''}</div>`;
      }).join('')}</div>`;
    }
    m.innerHTML = `<div class="codex">
      <header><div><small>MENU</small><h2>${{ codex: '罰單圖鑑', ach: '成就', garage: '車庫' }[this.menuTab]}</h2></div>
        <nav class="mtabs">${tabs.map(([id, l]) => `<button data-tab="${id}" class="${id === this.menuTab ? 'on' : ''}">${l}</button>`).join('')}</nav>
        <button class="x" aria-label="關閉">✕</button></header>
      ${body}
      <footer><button class="reset">清除紀錄</button><span>Tab / Esc 關閉　·　<a href="../violations/" target="_blank" rel="noopener">完整違規圖鑑 ↗</a></span></footer></div>`;
    m.classList.add('show');
    this.onMenu?.(true, this.menuTab);
    m.querySelector('.x').onclick = () => this.toggleMenu(null, false);
    m.querySelectorAll('[data-tab]').forEach(b => (b.onclick = () => this.toggleMenu(b.dataset.tab, true)));
    m.querySelectorAll('.gk:not(.locked)').forEach(card => {
      const id = card.dataset.skin;
      card.querySelector('.use')?.addEventListener('click', () => { this.onSkin?.(id, s.color); this.toggleMenu('garage', true); });
      card.querySelectorAll('[data-color]').forEach(b => b.addEventListener('click', () => { this.onSkin?.(id, Number(b.dataset.color)); this.toggleMenu('garage', true); }));
    });
    m.querySelector('.reset').onclick = () => {
      if (!confirm('確定要清除所有罰單、成就與車庫紀錄？')) return;
      this.save = loadSaveFresh(); storeSave(this.save); this.refreshTotals(); this.onSkin?.('sakura', this.save.color); this.toggleMenu(this.menuTab, true);
    };
    return true;
  }

  achievement(a) {
    const d = document.createElement('div');
    d.className = 'ach-pop';
    d.innerHTML = `<span class="ai">${a.icon}</span><div><small>成就達成 ACHIEVEMENT</small><b>${a.name}</b><em>${a.desc}</em></div>`;
    this.el.achPops.append(d);
    setTimeout(() => d.classList.add('out'), 4200);
    setTimeout(() => d.remove(), 4800);
  }

  hint(text) {
    if (this._hint === text) return;
    this._hint = text;
    this.el.hint.innerHTML = text || '';
    this.el.hint.classList.toggle('show', !!text);
  }

  startScreen() {
    return new Promise((resolve) => {
      const s = this.el.start;
      s.innerHTML = `<div class="start-inner">
        <p class="eyebrow">OPEN WORLD · TAIWAN TRAFFIC LAW</p>
        <h1><span>罰單物語</span><small>FINES</small></h1>
        <p class="tag">歡迎來到晴空市。這裡的警察，眼睛很尖。</p>
        <div class="start-btns"><button class="btn-start">開始駕駛</button><button class="btn-garage">車庫・成就</button></div>
        <div class="start-keys">
          <span><kbd>W A S D</kbd> 駕駛</span><span><kbd>Space</kbd> 手煞車</span><span><kbd>Q</kbd><kbd>E</kbd> 方向燈</span>
          <span><kbd>B</kbd> 安全帶</span><span><kbd>P</kbd> 手機</span><span><kbd>F</kbd> 互動</span><span><kbd>R</kbd> 檢舉三寶</span><span><kbd>H</kbd> 喇叭</span><span><kbd>N</kbd> 日夜切換</span><span><kbd>Tab</kbd> 選單</span>
        </div>
        <nav><a href="../">回首頁</a> · <a href="../violations/">違規圖鑑</a></nav>
      </div>`;
      s.classList.add('show');
      this.root.classList.add('pre');
      const go = () => { window.removeEventListener('keydown', key); s.classList.remove('show'); this.root.classList.remove('pre'); resolve(); };
      const key = (e) => { if (e.code === 'Enter' && !this.isMenuOpen()) go(); };
      s.querySelector('.btn-start').addEventListener('click', go);
      s.querySelector('.btn-garage').addEventListener('click', () => this.toggleMenu('garage', true));
      window.addEventListener('keydown', key);
    });
  }

  drawMinimap(p, police, cars, drink, extra = {}) {
    const g = this.mm, W = 200, sc = 200 / 260; // 260m across
    g.clearRect(0, 0, W, W);
    g.save();
    g.beginPath(); g.arc(100, 100, 98, 0, 7); g.clip();
    g.fillStyle = 'rgba(28,36,72,.82)'; g.fillRect(0, 0, W, W);
    g.translate(100, 100); g.scale(sc, sc); g.translate(-p.x, -p.z);
    g.strokeStyle = '#8f96c4'; g.lineWidth = HALF * 2; g.lineCap = 'butt';
    g.beginPath();
    for (const c of LINES) { g.moveTo(c, -146); g.lineTo(c, 146); g.moveTo(-146, c); g.lineTo(146, c); }
    g.moveTo(0, -200); g.lineTo(0, 200); g.moveTo(-200, 0); g.lineTo(200, 0);
    g.stroke();
    g.strokeStyle = '#b9a6ff'; g.lineWidth = 12; g.strokeRect(-RING, -RING, RING * 2, RING * 2);
    g.fillStyle = 'rgba(255,214,120,.22)'; g.fillRect(-6, -76, 82, 82);
    g.strokeStyle = '#ffd36b'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -146); g.lineTo(0, 146); g.moveTo(-146, 0); g.lineTo(146, 0); g.stroke();
    g.strokeStyle = '#7fd0ff'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(ONE_WAY_X, -146); g.lineTo(ONE_WAY_X, 146); g.stroke(); g.setLineDash([]);
    if (drink) { g.fillStyle = '#ff6b8b'; g.beginPath(); g.arc(drink.x, drink.z, 5, 0, 7); g.fill(); }
    g.fillStyle = '#ffffff';
    for (const c of cars) {
      if (c.sanbao) { g.fillStyle = '#ff4f6d'; g.beginPath(); g.arc(c.x, c.z, 5, 0, 7); g.fill(); g.fillStyle = '#ffffff'; }
      else if (c.kind === 'garbage') { g.fillStyle = '#ffc21f'; g.fillRect(c.x - 4, c.z - 4, 8, 8); g.fillStyle = '#ffffff'; }
      else if (c.kind === 'car') g.fillRect(c.x - 2, c.z - 2, 4, 4);
    }
    if (extra.amb) { g.fillStyle = (performance.now() / 200 | 0) % 2 ? '#ff4060' : '#ffffff'; g.beginPath(); g.arc(extra.amb.x, extra.amb.z, 6, 0, 7); g.fill(); }
    if (extra.temple) { g.fillStyle = '#ff9a3a'; g.beginPath(); g.arc(extra.temple.x, extra.temple.z, 5, 0, 7); g.fill(); }
    for (const r of extra.reporters || []) { g.fillStyle = '#ffcf3a'; g.fillRect(r.x - 3, r.z - 3, 6, 6); }
    if (police) { g.fillStyle = (performance.now() / 250 | 0) % 2 ? '#ff4060' : '#4f8bff'; g.beginPath(); g.arc(police.x, police.z, 6, 0, 7); g.fill(); }
    g.translate(p.x, p.z); g.rotate(-p.h + Math.PI);
    g.fillStyle = '#ffd36b'; g.strokeStyle = '#2a2546'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
}

function hintFor(v) {
  const h = {
    signal: '路口的燈號……', speed: '油門踩到底？', pedestrian: '斑馬線上的人們', marking: '注意地上的線與標誌',
    parking: '路邊的紅色', behavior: '駕駛座上的小動作', highway: '城市外圍的環狀道路', accident: '碰撞與警察',
  };
  return h[v.category] || '';
}

function loadSaveFresh() {
  try { localStorage.removeItem(STORE); } catch { /* ignore */ }
  return loadSave();
}
