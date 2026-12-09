// DOM HUD, ticket gacha reveal, codex, start screen, touch controls
// 湯街提燈 × 暖光玻璃 Lantern Glass：暖色玻璃 HUD（白天亮玻璃＋墨色字、夜晚琥珀玻璃＋奶油色字）
import { VIOLATIONS } from '../violations-data.js';
import { SECTOOLS, SECTOOLS_CATS, SECTOOLS_ALL, ST } from '../sectools-data.js';
import * as W from './world.js'; // 命名空間匯入：world.js 少了某個匯出也不會讓整個遊戲載入失敗
import { ACHIEVEMENTS, SKINS, defaultStats, isUnlocked } from './progress.js';
import { Sound } from './audio.js';

const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n) => n.toLocaleString('zh-TW');
const STORE = 'fines.save.v1';

// 手機（粗指標）與小螢幕：通知改為頂部單行膠囊、HUD 縮小
// 1023px 以下的桌面小視窗也走精簡版，避免固定寬度的面板互相重疊
const COMPACT_MQ = matchMedia('(pointer: coarse), (max-width: 1023px), (max-height: 520px)');
const isCompact = () => COMPACT_MQ.matches;
const isTouch = () => document.body.classList.contains('is-touch');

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
const REDUCED_MQ = matchMedia('(prefers-reduced-motion: reduce)');
// 罰單音效：main.js 建立的 Sound 會登記在 Sound.current；沒有音效或靜音時安靜略過
const sfx = (name, ...args) => { try { Sound.current?.[name]?.(...args); } catch { /* 音效失敗不影響畫面 */ } };
const rnd = (a, b) => a + Math.random() * (b - a);

/* 罰單揭曉的粒子：4★ 紫色、5★ 金色紙片從卡片後方噴出（front＝飛在卡片前面的那一半）；5★ 另有閃光 */
const CONFETTI = {
  4: ['#9B6BD6', '#B996EA', '#D9C6F5', '#FFB547', '#FFF3DC'],
  5: ['#E8962E', '#F6C45A', '#FFD98A', '#FFF3DC', '#D9432B', '#F28C28'],
};
function confettiHTML(r, front) {
  const pal = CONFETTI[r];
  if (!pal) return '';
  const R = Math.min(innerWidth, innerHeight);
  const n = (r === 5 ? 26 : 16) / 2;
  let h = '';
  for (let k = 0; k < n; k++) {
    const a = rnd(-172, -8) * Math.PI / 180; // 往上與兩側噴，再受重力落下
    const d = R * rnd(0.3, 0.62);
    const w = rnd(6, 11);
    h += `<i class="cf" style="--x:${(Math.cos(a) * d * 1.3).toFixed(0)}px;--y:${(Math.sin(a) * d).toFixed(0)}px;--f:${(R * rnd(0.3, 0.55)).toFixed(0)}px;--rz:${rnd(-640, 640).toFixed(0)}deg;--rx:${rnd(360, 1080).toFixed(0)}deg;--dl:${rnd(0, 0.12).toFixed(2)}s;--du:${rnd(1.15, 1.7).toFixed(2)}s;width:${w.toFixed(1)}px;height:${(w * rnd(1.2, 1.9)).toFixed(1)}px;background:${pal[k % pal.length]}${k % 4 === 3 ? ';border-radius:50%' : ''}"></i>`;
  }
  if (r === 5 && front) {
    for (let k = 0; k < 9; k++) {
      h += `<i class="spk" style="--x:${(rnd(-0.55, 0.55) * Math.min(innerWidth, 560)).toFixed(0)}px;--y:${(rnd(-0.5, 0.5) * Math.min(innerHeight, 660)).toFixed(0)}px;--s:${rnd(10, 22).toFixed(0)}px;--dl:${rnd(0.15, 2.2).toFixed(2)}s"></i>`;
    }
  }
  return h;
}
/* 「罰」章蓋下時噴出的墨點 */
function inkHTML() {
  let h = '<b></b>';
  for (let k = 0; k < 9; k++) { // 大多噴出後就淡掉，只留兩三點淡淡的印泥
    const a = (k / 9) * Math.PI * 2 + rnd(-0.3, 0.3), d = rnd(38, 52);
    h += `<i style="--x:${(Math.cos(a) * d).toFixed(1)}px;--y:${(Math.sin(a) * d).toFixed(1)}px;--s:${rnd(2.5, 6).toFixed(1)}px;--dl:${rnd(0, 0.05).toFixed(2)}s;--o:${k % 3 ? 0 : 0.32}"></i>`;
  }
  return h;
}

/* ---------------------------------------------------------------- icons (inline SVG, 24×24, stroke = currentColor) */
const svg = (body) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICON = {
  belt: svg('<circle cx="12" cy="4.8" r="2.4"/><path d="M6.6 21v-6.3a5.4 5.4 0 0 1 10.8 0V21"/><path d="m8.4 9.8 8 9"/>'),
  phone: svg('<rect x="7" y="2.6" width="10" height="18.8" rx="2.6"/><path d="M10.6 18.2h2.8"/>'),
  drunk: svg('<path d="M6.6 3.2h10.8l-1.2 7a4.3 4.3 0 0 1-8.4 0z"/><path d="M7.3 7.2h9.4M12 14.6v5.6M8.6 21h6.8"/>'),
  sigL: svg('<path class="f" d="M10.6 4.6 3.4 12l7.2 7.4v-4.3h9.8V8.9h-9.8z"/>'),
  sigR: svg('<path class="f" d="m13.4 4.6 7.2 7.4-7.2 7.4v-4.3H3.6V8.9h9.8z"/>'),
  chevL: svg('<path d="M14.6 5.4 8 12l6.6 6.6"/>'),
  chevR: svg('<path d="M9.4 5.4 16 12l-6.6 6.6"/>'),
  brake: svg('<rect x="4.5" y="7" width="15" height="10" rx="3"/><path d="M8 10.4h8M8 13.6h8"/>'),
  gas: svg('<rect x="7.4" y="3.4" width="9.2" height="17.2" rx="3"/><path d="M10 8h4M10 12h4M10 16h4"/>'),
  hand: svg('<circle cx="12" cy="12" r="6.1"/><path d="M10.3 15.1V8.9h2.3a1.85 1.85 0 0 1 0 3.7h-2.3"/><path d="M4.5 7.7a8.8 8.8 0 0 0 0 8.6M19.5 7.7a8.8 8.8 0 0 1 0 8.6"/>'),
  report: svg('<rect x="2.8" y="7" width="13" height="10" rx="2.6"/><path d="m15.8 10.6 5.4-3v8.8l-5.4-3"/><circle cx="9.3" cy="12" r="2.3"/>'),
  horn: svg('<path d="M3.6 9.6h3.6L13.6 5v14l-6.4-4.6H3.6z"/><path d="M17 9.2a4 4 0 0 1 0 5.6M19.5 6.6a7.6 7.6 0 0 1 0 10.8"/>'),
  cup: svg('<path d="M7.4 4h9.2l-1.1 14.4a2.2 2.2 0 0 1-2.2 2h-2.6a2.2 2.2 0 0 1-2.2-2z"/><path d="M7.8 9h8.4"/>'),
  menu: svg('<rect x="4" y="4" width="6.6" height="6.6" rx="1.8"/><rect x="13.4" y="4" width="6.6" height="6.6" rx="1.8"/><rect x="4" y="13.4" width="6.6" height="6.6" rx="1.8"/><rect x="13.4" y="13.4" width="6.6" height="6.6" rx="1.8"/>'),
  close: svg('<path d="m6.6 6.6 10.8 10.8M17.4 6.6 6.6 17.4"/>'),
  ext: svg('<path d="M14 4.6h5.4V10M19.4 4.6l-8 8M18 14v4.1a1.3 1.3 0 0 1-1.3 1.3H5.9a1.3 1.3 0 0 1-1.3-1.3V7.3A1.3 1.3 0 0 1 5.9 6H10"/>'),
  pin: svg('<path d="M12 21s-6.4-5.6-6.4-11a6.4 6.4 0 0 1 12.8 0C18.4 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/>'),
};
// 現實提醒：暖色三角警示（燈籠橘底、墨色驚嘆號）
const CAUTION = '<svg viewBox="0 0 24 24"><path d="M10.4 3.9a1.85 1.85 0 0 1 3.2 0l8 13.9a1.85 1.85 0 0 1-1.6 2.8H4a1.85 1.85 0 0 1-1.6-2.8z" fill="#FFB547" stroke="#D9681A" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 8.9v5.2" stroke="#3A2A1F" stroke-width="2.3" stroke-linecap="round"/><circle cx="12" cy="17.1" r="1.35" fill="#3A2A1F"/></svg>';
const STAR = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.6 2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.9l-5.8 3.2 1.4-6.4-4.9-4.4 6.5-.7z"/></svg>';

// 觸控裝置上把「按 R」改寫成對應按鈕名稱
const TOUCH_LABEL = { R: '檢舉', B: '安全帶', F: '互動', H: '喇叭', Tab: '選單', Q: '左燈', E: '右燈' };
function touchify(html) {
  if (!html || !isTouch()) return html;
  return html.replace(/按\s*(?:<kbd>)?(Tab|[A-Z])(?:<\/kbd>)?\s*/g, (m, k) => (TOUCH_LABEL[k] ? `點「${TOUCH_LABEL[k]}」` : m));
}
const EMOJI_RE = /^\s*((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:️|‍\p{Extended_Pictographic})*)\s*/u;

/* ---------------------------------------------------------------- radar palettes */
// type codes: 0 地面 1 街廓 2 人行道 3 道路 4 路口 5 快速道路 6 路肩 7 其他
const MM_DAY = {
  types: ['#F1E5CC', '#F8EFDF', '#E8DAC2', '#C9B49D', '#BEA88F', '#F28C28', '#F8BD7E', '#D9C7B1'],
  school: [255, 198, 40, 0.36], market: [232, 104, 136, 0.30],
  oneway: '#3E8ED0', car: '#8E7867', sanbao: '#D9432B', garbage: '#E3A91A', reporter: '#E8962E',
  drink: '#E0638A', temple: '#D9681A', player: '#D9432B', rim: '#FFFFFF', label: '#5E4433', halo: 'rgba(255,250,242,.9)', vignette: 'rgba(120,70,30,.10)',
};
const MM_NIGHT = {
  types: ['#2A1E16', '#34261B', '#413024', '#7F6A5A', '#8A7464', '#FF9E40', '#B97A3E', '#5A4636'],
  school: [255, 200, 60, 0.26], market: [255, 110, 150, 0.26],
  oneway: '#6FB1F0', car: '#CDB7A2', sanbao: '#FF6A4D', garbage: '#FFC93A', reporter: '#FFB547',
  drink: '#FF86AA', temple: '#FFA24A', player: '#FF5A3C', rim: '#FFF3E0', label: '#FFE7C9', halo: 'rgba(30,20,14,.85)', vignette: 'rgba(0,0,0,.25)',
};
const MM = 320; // radar canvas backing size (px)
const ARC = 235.6; // 270° of r=50 circle

function typeCode(info) {
  const t = info && info.type;
  if (!t || t === 'offroad') return 0;
  if (t === 'block') return 1;
  if (t === 'sidewalk') return 2;
  if (t === 'intersection') return 4;
  if (t === 'ring' || /free|high|express|fwy|hwy|nat/.test(t)) return info.shoulder ? 6 : 5;
  if (/road|ramp|bridge|street|lane|spur/.test(t)) return 3;
  return 7;
}
// 任何 CSS 顏色（#hex、rgb()、色名）或 0xRRGGBB 數字；透明度一律交給 globalAlpha
const cssColor = (c) => {
  if (typeof c === 'number') return '#' + (c & 0xffffff).toString(16).padStart(6, '0');
  return (typeof c === 'string' && c) || '#F28C28';
};

/* ---------------------------------------------------------------- start-screen lanterns (inline SVG) */
const LANTERN_DEFS = `<defs>
  <radialGradient id="lt-body" cx="40%" cy="34%" r="72%"><stop offset="0" stop-color="#FFE7AE"/><stop offset=".34" stop-color="#FFB547"/><stop offset=".74" stop-color="#F28C28"/><stop offset="1" stop-color="#D9432B"/></radialGradient>
  <radialGradient id="lt-glow"><stop offset="0" stop-color="rgb(255,196,110)" stop-opacity=".78"/><stop offset=".45" stop-color="rgb(255,170,80)" stop-opacity=".32"/><stop offset="1" stop-color="rgb(255,158,64)" stop-opacity="0"/></radialGradient>
</defs>`;
function lanternString(mirror) {
  const X = (x) => (mirror ? 420 - x : x);
  const one = (x, y, len, s, delay, ch) => `<g transform="translate(${X(x)} ${y})"><g class="sway" style="animation-delay:${delay}s">
    <path class="cord" d="M0 0V${len}"/>
    <g transform="translate(0 ${len}) scale(${s})">
      <circle class="halo" cy="31" r="60" style="animation-delay:${delay * 1.7}s"/>
      <rect class="cap" x="-12" y="0" width="24" height="7" rx="2.5"/>
      <ellipse class="body" cy="31" rx="25" ry="26"/>
      <path class="rib" d="M-24.4 31h48.8M-23 22.5h46M-23 39.5h46M-18.6 14h37.2M-18.6 48h37.2"/>
      <ellipse class="shine" cx="-9" cy="25" rx="5.5" ry="12.5"/>
      ${ch ? `<text class="ch" y="38.5">${ch}</text>` : ''}
      <rect class="cap" x="-12" y="55" width="24" height="6.5" rx="2.5"/>
      <path class="tas" d="M0 61.5v8"/><rect class="tas-b" x="-3.2" y="68.5" width="6.4" height="13" rx="2.4"/>
    </g></g></g>`;
  return `<svg class="lanterns ${mirror ? 'r' : 'l'}" viewBox="0 0 420 200" preserveAspectRatio="${mirror ? 'xMaxYMin' : 'xMinYMin'} meet" aria-hidden="true">
    ${mirror ? '' : LANTERN_DEFS}
    <path class="string" d="${mirror ? 'M430 8Q210 70-10 18' : 'M-10 8Q210 70 430 18'}"/>
    ${one(70, 27, 18, 1, -0.6, mirror ? '湯' : '罰')}${one(185, 40.5, 40, 0.8, -2.1, '')}${one(298, 39, 22, 0.9, -1.3, mirror ? '' : '單')}
  </svg>`;
}

export class UI {
  constructor(root, input) {
    this.root = root;
    this.input = input;
    this.save = loadSave();
    this.notes = [];
    this._night = false;
    this._pOn = false;
    root.innerHTML = `
      <div class="hud hud-tl">
        <div class="gl plate quest" id="quest">
          <button type="button" class="q-chip" id="q-chip" aria-expanded="false" aria-label="任務進度（點一下展開）">
            <span class="qc-a"><small>圖鑑</small><b id="q-codex-c">0/0</b></span><i aria-hidden="true"></i><span class="qc-b"><small>守法</small><b id="q-clean-c">0.00 km</b></span>
          </button>
          <div class="q-full">
            <p class="q-h"><i class="lamp" aria-hidden="true"></i>任務<small>QUEST</small></p>
            <p class="q-row"><span>收集罰單圖鑑</span><b id="q-codex"></b></p>
            <div class="q-bar"><i id="q-codex-bar"></i></div>
            <p class="q-row"><span>守法連續里程</span><b id="q-clean">0.00 km</b></p>
            <p class="q-row sub"><span>最佳紀錄</span><b id="q-best"></b></p>
          </div>
        </div>
      </div>
      <div class="hud hud-tr">
        <div class="gl plate money" id="money">
          <small class="m-lab">累計罰鍰</small>
          <p class="m-total"><span class="cur">NT$</span><b id="m-total">0</b></p>
          <small class="m-count" id="m-count">0 張罰單</small>
          <div class="wanted" id="wanted" role="img" aria-label="通緝等級 0"><span class="w-lab">通緝</span><span class="stars">${STAR.repeat(5)}</span></div>
        </div>
        <div class="keys-hint"><span><kbd>Tab</kbd>選單</span><span><kbd>R</kbd>檢舉</span><span><kbd>H</kbd>喇叭</span><span><kbd>N</kbd>日夜</span><span><kbd>C</kbd>視角</span><span><kbd>M</kbd>音效</span></div>
      </div>
      <div class="hud hud-bl">
        <p class="belt-tip" id="belt-tip"><i aria-hidden="true"></i><span>${'按 <kbd>B</kbd> 繫上安全帶'}</span></p>
        <div class="gl plate radar">
          <div class="radar-map"><canvas id="minimap" width="${MM}" height="${MM}" aria-label="小地圖"></canvas><span class="north" aria-hidden="true">北</span></div>
          <div class="status">
            <div class="st" id="st-left" title="左方向燈 Q">${ICON.sigL}</div>
            <div class="st" id="st-belt" title="安全帶 B">${ICON.belt}</div>
            <div class="st" id="st-phone" title="手機 P">${ICON.phone}</div>
            <div class="st" id="st-drunk" title="酒精">${ICON.drunk}</div>
            <div class="st" id="st-right" title="右方向燈 E">${ICON.sigR}</div>
          </div>
        </div>
      </div>
      <div class="hud hud-br">
        <div class="gl zone-card" id="zone-card" aria-live="polite"><small><span class="zc-tag">進入區域</span><span class="zc-en"></span></small><b></b><i></i></div>
        <div class="gl plate cluster" id="cluster">
          <div class="street" id="street"><p class="sn on"><b></b><small></small></p><p class="sn"><b></b><small></small></p></div>
          <div class="dash">
            <div class="speedo">
              <svg class="gauge" viewBox="0 0 120 120" aria-hidden="true">
                <defs><linearGradient id="spd-grad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FFB547"/><stop offset="1" stop-color="#F28C28"/></linearGradient></defs>
                <circle class="trk" cx="60" cy="60" r="50"/>
                <circle class="glo" id="spd-glo" cx="60" cy="60" r="50"/>
                <circle class="val" id="spd-arc" cx="60" cy="60" r="50"/>
                <g class="ticks">${Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * 1.5 * Math.PI; return `<circle cx="${(60 + Math.cos(a) * 40).toFixed(1)}" cy="${(60 + Math.sin(a) * 40).toFixed(1)}" r="${i % 2 ? 1 : 1.6}"/>`; }).join('')}</g>
              </svg>
              <div class="spd"><b id="spd">0</b><small>km/h</small></div>
              <span class="drive-ind" id="drive-ind" aria-hidden="true"></span>
            </div>
            <div class="signs">
              <div class="limit" id="limit" title="最高速限"><span id="limit-v">50</span></div>
              <div class="minsp" id="minsp" title="最低速限"><span id="minsp-v">60</span></div>
            </div>
          </div>
        </div>
      </div>
      <div class="topstack" id="topstack">
        <div class="gl prompt" id="prompt" role="status">
          <i class="pl pl-a" aria-hidden="true"></i><i class="pl pl-b" aria-hidden="true"></i>
          <span class="p-ico" aria-hidden="true"></span>
          <div class="p-txt"><b></b><small></small></div>
          <div class="pbar"><i></i></div>
        </div>
        <div class="lane" id="lane" aria-live="polite"></div>
        <div class="gl hud-hint" id="hint" role="status"><i class="h-dot" aria-hidden="true"></i><span class="h-txt"></span></div>
        <div class="gl radio" id="radio"><span class="radio-tag"><i aria-hidden="true"></i>FM 87.6<span class="rt-name"> 晴空廣播</span></span><div class="radio-track"><span id="radio-text"></span></div></div>
      </div>
      <div class="phone-overlay" id="phone-ov" aria-hidden="true"><div class="phone-screen"><p class="ps-time">12:08</p><p class="ps-head">🔔 3 則新訊息</p><p class="msg">晚餐吃什麼？</p><p class="msg">你到哪了？</p><p class="msg me">快到了（開車中）</p></div></div>
      <div class="flash" id="flash"></div>
      <div class="modal ticket-modal" id="ticket-modal"></div>
      <div class="modal codex-modal" id="codex-modal"></div>
      <div class="modal start" id="start"></div>
      <div class="touch" id="touch">
        <div class="t-side t-left">
          <div class="t-acts" role="group" aria-label="方向燈與功能">
            <button type="button" class="tb act" data-tap="KeyQ" aria-label="左方向燈">${ICON.sigL}<span>左燈</span></button>
            <button type="button" class="tb act" data-tap="KeyB" aria-label="安全帶">${ICON.belt}<span>安全帶</span></button>
            <button type="button" class="tb act" data-tap="KeyR" aria-label="檢舉三寶">${ICON.report}<span>檢舉</span></button>
          </div>
          <div class="t-steer">
            <button type="button" class="tb big" data-k="left" aria-label="向左轉">${ICON.chevL}</button>
            <button type="button" class="tb big" data-k="right" aria-label="向右轉">${ICON.chevR}</button>
          </div>
        </div>
        <div class="t-side t-right">
          <div class="t-acts" role="group" aria-label="喇叭、互動、選單與方向燈">
            <button type="button" class="tb act" data-tap="KeyH" aria-label="喇叭">${ICON.horn}<span>喇叭</span></button>
            <button type="button" class="tb act" data-tap="KeyF" aria-label="互動">${ICON.cup}<span>互動</span></button>
            <button type="button" class="tb act" data-tap="Tab" aria-label="選單">${ICON.menu}<span>選單</span></button>
            <button type="button" class="tb act" data-tap="KeyE" aria-label="右方向燈">${ICON.sigR}<span>右燈</span></button>
          </div>
          <div class="t-pedals">
            <button type="button" class="tb hb" data-k="space" aria-label="手煞車">${ICON.hand}<span>手煞</span></button>
            <button type="button" class="tb big brake" data-k="down" aria-label="煞車">${ICON.brake}<span>煞車</span></button>
            <button type="button" class="tb gas" data-k="up" aria-label="油門">${ICON.gas}<span>油門</span></button>
          </div>
        </div>
      </div>`;
    this.el = {
      quest: $('#quest', root), qChip: $('#q-chip', root), codexC: $('#q-codex-c', root), cleanC: $('#q-clean-c', root),
      codex: $('#q-codex', root), codexBar: $('#q-codex-bar', root), clean: $('#q-clean', root), best: $('#q-best', root),
      drive: $('#drive-ind', root), brakeLab: $('.tb.brake span', root),
      money: $('#money', root), total: $('#m-total', root), count: $('#m-count', root), wanted: $('#wanted', root),
      spd: $('#spd', root), arc: $('#spd-arc', root), glo: $('#spd-glo', root), cluster: $('#cluster', root),
      limit: $('#limit', root), limitV: $('#limit-v', root), minsp: $('#minsp', root), minspV: $('#minsp-v', root),
      street: $('#street', root), zone: $('#zone-card', root),
      lane: $('#lane', root), prompt: $('#prompt', root), flash: $('#flash', root),
      ticket: $('#ticket-modal', root), codexM: $('#codex-modal', root), start: $('#start', root), phone: $('#phone-ov', root),
      beltTip: $('#belt-tip', root), radio: $('#radio', root), radioText: $('#radio-text', root), minimap: $('#minimap', root), hint: $('#hint', root),
    };
    this.el.pTitle = $('.p-txt b', this.el.prompt);
    this.el.pSub = $('.p-txt small', this.el.prompt);
    this.el.pIco = $('.p-ico', this.el.prompt);
    this.el.pBar = $('.pbar', this.el.prompt);
    this.el.pFill = $('.pbar i', this.el.prompt);
    this.el.hintTxt = $('.h-txt', this.el.hint);
    this.el.stars = [...this.el.wanted.querySelectorAll('.star')];
    this.st = ['left', 'belt', 'phone', 'drunk', 'right'].reduce((o, k) => (o[k] = $('#st-' + k, root), o), {});
    this.mm = this.el.minimap.getContext('2d');
    this._measureRadar();
    addEventListener('resize', () => {
      this._measureRadar();
      this._gvo = null;
      if (this.isMenuOpen()) this._segThumb(false);
    });
    this.el.qChip.addEventListener('click', () => this._toggleQuest());
    this.refreshTotals();
    this.setupTouch();
    if (isTouch()) $('#belt-tip span', root).innerHTML = '點「安全帶」繫上';
  }

  setupTouch() {
    const t = $('#touch', this.root);
    if (!matchMedia('(pointer: coarse)').matches) { t.remove(); return; }
    document.body.classList.add('is-touch');
    t.addEventListener('contextmenu', (e) => e.preventDefault());
    t.querySelectorAll('[data-k]').forEach(b => {
      const k = b.dataset.k;
      const on = (e) => { e.preventDefault(); this.input.keys[k] = true; b.classList.add('on'); };
      const off = (e) => { e.preventDefault(); this.input.keys[k] = false; b.classList.remove('on'); };
      b.addEventListener('pointerdown', (e) => { b.releasePointerCapture?.(e.pointerId); on(e); });
      // 手指從 ◀ 滑到 ▶ 也能直接切換
      b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse' && e.buttons & 1) on(e); });
      b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    });
    t.querySelectorAll('[data-tap]').forEach(b => b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); this.input.tap(b.dataset.tap);
      b.classList.add('on'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('on'), 180);
    }));
    // 觸控按鈕同步顯示方向燈／安全帶狀態
    this._tbState = { L: $('[data-tap="KeyQ"]', t), R: $('[data-tap="KeyE"]', t), B: $('[data-tap="KeyB"]', t) };
  }

  /* ------------------------------------------------------------ HUD values */
  refreshTotals() {
    const s = this.save;
    const got = Object.keys(s.collected).length;
    this.el.codex.textContent = `${got} / ${VIOLATIONS.length}`;
    this.el.codexC.textContent = `${got}/${VIOLATIONS.length}`;
    this.el.codexBar.style.transform = `scaleX(${got / VIOLATIONS.length})`;
    this.el.total.textContent = fmt(s.total);
    this.el.count.textContent = `${s.tickets} 張罰單`;
    this.el.best.textContent = (s.best || 0).toFixed(2) + ' km';
  }

  setClean(km) {
    const t = km.toFixed(2) + ' km';
    if (t === this._clean) return;
    this._clean = t;
    this.el.clean.textContent = t;
    this.el.cleanC.textContent = t;
  }

  /** 煞車／倒車狀態：儀表上方亮「煞車」或「R 倒車」，觸控的煞車鍵停住時改叫「倒車」 */
  setDrive(brake, rev, stopped) {
    const k = rev ? 'rev' : brake ? 'brake' : '';
    if (k !== this._drv) {
      this._drv = k;
      this.el.drive.textContent = rev ? 'R 倒車' : brake ? '煞車' : '';
      this.el.drive.className = 'drive-ind' + (k ? ' on ' + k : '');
    }
    const lab = rev || stopped ? '倒車' : '煞車';
    if (lab !== this._brLab && this.el.brakeLab) { this._brLab = lab; this.el.brakeLab.textContent = lab; }
  }

  setSpeed(kmh, zone) {
    const v = Math.round(kmh);
    if (v !== this._v) {
      this._v = v;
      this.el.spd.textContent = v;
      const len = (ARC * Math.min(1, kmh / 160)).toFixed(1);
      this.el.arc.style.strokeDasharray = `${len} 400`;
      this.el.glo.style.strokeDasharray = `${len} 400`;
    }
    const over = kmh > zone.limit + 3;
    if (over !== this._over) { this._over = over; this.el.cluster.classList.toggle('over', over); }
    if (this._lim !== zone.limit || this._min !== zone.min) {
      const first = this._lim == null;
      this._lim = zone.limit; this._min = zone.min;
      this.el.limitV.textContent = zone.limit;
      this.el.minsp.classList.toggle('on', !!zone.min);
      if (zone.min) this.el.minspV.textContent = zone.min;
      if (!first) { const l = this.el.limit; l.classList.remove('pop'); void l.offsetWidth; l.classList.add('pop'); }
    }
    if (this._zs !== zone.name) {
      this._zs = zone.name; this._zone = zone;
      if (!this._streetInfo) this._showStreet(zone.name, zone.en || '');
    }
  }

  /** 目前所在道路 { zh, en }；null 則顯示區域名稱 */
  setStreet(info) {
    const key = info ? `${info.zh}|${info.en || ''}` : '';
    if (key === this._streetKey) return;
    this._streetKey = key;
    this._streetInfo = info || null;
    if (info) this._showStreet(info.zh, info.en || '');
    else if (this._zone) this._showStreet(this._zone.name, this._zone.en || '');
  }

  _showStreet(zh, en) {
    const box = this.el.street;
    const cur = box.querySelector('.sn.on');
    if (cur && cur.querySelector('b').textContent === zh && cur.querySelector('small').textContent === en) return;
    const nxt = cur?.nextElementSibling || box.firstElementChild;
    nxt.querySelector('b').textContent = zh || '';
    nxt.querySelector('small').textContent = en || '';
    cur?.classList.remove('on');
    nxt.classList.add('on');
  }

  setStatus({ belt, phone, sigL, sigR, blink, drunk }) {
    const key = `${+!!belt}${+!!phone}${+!!sigL}${+!!sigR}${+!!blink}${+(drunk > 0)}`;
    if (key === this._stKey) return;
    this._stKey = key;
    this.st.belt.classList.toggle('warn', !belt); this.st.belt.classList.toggle('ok', !!belt);
    this.st.phone.classList.toggle('warn', !!phone);
    this.st.drunk.classList.toggle('warn', drunk > 0);
    this.st.left.classList.toggle('armed', !!sigL); this.st.left.classList.toggle('blink', !!(sigL && blink));
    this.st.right.classList.toggle('armed', !!sigR); this.st.right.classList.toggle('blink', !!(sigR && blink));
    this.el.beltTip.classList.toggle('show', !belt);
    this.el.phone.classList.toggle('on', !!phone);
    const tb = this._tbState;
    if (tb) {
      tb.L.classList.toggle('armed', !!sigL); tb.L.classList.toggle('blink', !!(sigL && blink));
      tb.R.classList.toggle('armed', !!sigR); tb.R.classList.toggle('blink', !!(sigR && blink));
      tb.B.classList.toggle('warn', !belt); tb.B.classList.toggle('ok', !!belt);
    }
  }

  /** 夜晚模式：琥珀色暗玻璃＋奶油色字（main.js 依時段呼叫） */
  setNight(on) {
    on = !!on;
    if (on === this._night) return;
    this._night = on;
    this.root.classList.toggle('night', on);
    document.body.classList.toggle('hud-night', on);
  }

  /** 通緝星等 0–5；chasing 時亮起的星星會閃爍 */
  setWanted(level, chasing = false) {
    level = Math.max(0, Math.min(5, Math.round(+level || 0)));
    chasing = !!chasing && level > 0;
    if (level === this._wl && chasing === this._wc) return;
    const prev = this._wl || 0;
    this._wl = level; this._wc = chasing;
    this.el.money.classList.toggle('is-wanted', level > 0);
    this.el.wanted.classList.toggle('chase', chasing);
    this.el.wanted.setAttribute('aria-label', `通緝等級 ${level}`);
    this.el.stars.forEach((s, i) => {
      s.classList.toggle('lit', i < level);
      if (i >= prev && i < level) { s.classList.remove('pop'); void s.getBoundingClientRect(); s.classList.add('pop'); }
    });
  }

  /* ------------------------------------------------------------ notifications (one lane, FLIP-animated) */
  _flip(mutate) {
    const lane = this.el.lane;
    const first = new Map();
    for (const n of lane.children) first.set(n, n.getBoundingClientRect().top);
    mutate();
    for (const n of lane.children) {
      const f = first.get(n);
      if (f == null || n.classList.contains('leaving')) continue;
      const dy = f - n.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5 && n.animate) n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.25,1)' });
    }
  }

  _note({ kind, html, key, life, cls = '', chars = 0 }) {
    const compact = isCompact();
    const max = compact ? 2 : 3;
    // 手機：壽命短（約 2.5 秒）；較長的提示文字依字數略為延長，最多 4.2 秒
    if (compact) life = kind === 'ach' ? Math.min(life, 3200) : kind === 'info' ? Math.max(2500, Math.min(4200, 1500 + chars * 80)) : Math.min(life, 2500);
    if (key) {
      const ex = this.notes.find(n => n.key === key);
      if (ex) { // 合併重複通知：顯示 ×2 並重新計時（地點膠囊只重新計時，不顯示次數）
        if (kind !== 'zone') {
          ex.count++;
          let c = ex.el.querySelector('.n-count');
          if (!c) { c = document.createElement('span'); c.className = 'n-count'; ex.el.append(c); }
          c.textContent = '×' + ex.count;
          ex.el.classList.remove('bump'); void ex.el.offsetWidth; ex.el.classList.add('bump');
        }
        clearTimeout(ex.t); ex.t = setTimeout(() => this._dismiss(ex), life);
        return ex;
      }
    }
    const el = document.createElement('div');
    el.className = `gl note n-${kind} ${cls}`;
    el.innerHTML = html;
    const n = { el, key, count: 1, t: 0 };
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); this._dismiss(n); });
    this._flip(() => this.el.lane.prepend(el));
    this.notes.unshift(n);
    for (const x of this.notes.slice(max)) this._dismiss(x, true);
    n.t = setTimeout(() => this._dismiss(n), life);
    return n;
  }

  _dismiss(n, fast = false) {
    if (n.gone) return;
    n.gone = true;
    clearTimeout(n.t);
    this.notes = this.notes.filter(x => x !== n);
    const el = n.el;
    if (!el.isConnected) return;
    this._flip(() => {
      const top = el.offsetTop, left = el.offsetLeft, w = el.offsetWidth;
      el.style.top = top + 'px'; el.style.left = left + 'px'; el.style.width = w + 'px';
      el.classList.add('leaving');
      if (fast) el.classList.add('fast');
    });
    setTimeout(() => el.remove(), fast ? 180 : 320);
  }

  toast(v, sub) {
    const html = `<span class="n-ico" aria-hidden="true">!</span><div class="n-txt"><small>違規偵測 · ${v.article}</small><b>${v.short}</b>${sub ? `<em>${sub}</em>` : ''}</div><span class="n-rar" aria-label="${v.rarity} 星">${'★'.repeat(v.rarity)}</span>`;
    this._note({ kind: 'vio', cls: 'r' + v.rarity, html, key: 'v:' + v.slug, life: 3400 });
    const f = this.el.flash;
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  }

  info(text) {
    const t = touchify(String(text ?? ''));
    const m = t.match(EMOJI_RE);
    const body = m ? t.slice(m[0].length) : t;
    this._note({ kind: 'info', chars: body.replace(/<[^>]*>/g, '').length, html: `<span class="n-ico${m ? ' emo' : ''}" aria-hidden="true">${m ? m[1] : 'i'}</span><div class="n-txt"><b>${body}</b></div>`, key: 'i:' + t, life: 3000 });
  }

  achievement(a) {
    this._note({
      kind: 'ach', key: 'a:' + (a.id || a.name), life: 4600,
      html: `<span class="n-medal" aria-hidden="true">${a.icon}</span><div class="n-txt"><small>成就達成 · ACHIEVEMENT</small><b>${a.name}</b><em>${a.desc}</em></div>`,
    });
  }

  zoneBanner(zone) {
    // 同一區域 3 秒內重複觸發（開場連呼兩次、在邊界來回）就不再跳出
    const now = performance.now();
    if (this._zLast === zone.name && now - this._zAt < 3000) return;
    this._zLast = zone.name; this._zAt = now;
    const lim =zone.highway ? `最高 ${zone.limit}・最低 ${zone.min} km/h` : `速限 ${zone.limit} km/h`;
    if (isCompact()) {
      this._note({ kind: 'zone', key: 'z:' + zone.name, life: 2600, html: `<span class="n-ico emo" aria-hidden="true">${ICON.pin}</span><div class="n-txt"><b>${zone.name}</b><em>${lim}</em></div>` });
      return;
    }
    const z = this.el.zone;
    z.querySelector('.zc-en').textContent = zone.en || '';
    z.querySelector('b').textContent = zone.name;
    z.querySelector('i').textContent = lim;
    z.classList.remove('show'); void z.offsetWidth; z.classList.add('show');
    clearTimeout(this._zoneT);
    this._zoneT = setTimeout(() => z.classList.remove('show'), 3600);
  }

  prompt(title, sub, progress, kind = 'police') {
    const p = this.el.prompt;
    if (!this._pOn || this._pk !== kind) {
      this._pOn = true; this._pk = kind;
      p.className = `gl prompt show k-${kind}`;
      this.root.classList.add('prompting');
    }
    if (title !== this._pt) {
      this._pt = title;
      const m = String(title).match(EMOJI_RE);
      this.el.pIco.textContent = m ? m[1] : ({ police: '🚨', amb: '🚑', interact: '🏮' }[kind] || '•');
      this.el.pTitle.textContent = m ? title.slice(m[0].length) : title;
    }
    const s = touchify(sub || '');
    if (s !== this._ps) { this._ps = s; this.el.pSub.textContent = s; }
    const bar = progress != null;
    if (bar !== this._pb) { this._pb = bar; this.el.pBar.style.display = bar ? '' : 'none'; }
    if (bar) {
      const q = Math.round(Math.max(0, Math.min(1, progress)) * 400) / 400;
      if (q !== this._pq) { this._pq = q; this.el.pFill.style.transform = `scaleX(${q})`; }
    }
  }
  hidePrompt() {
    if (!this._pOn) return;
    this._pOn = false; this._pk = null; this._pt = null; this._ps = null; this._pb = null; this._pq = null;
    this.el.prompt.classList.remove('show');
    this.root.classList.remove('prompting');
  }

  setDrunk(level) {
    const f = level > 0 ? `blur(${Math.min(2, level * 0.05)}px) saturate(1.4) hue-rotate(${Math.sin(performance.now() / 700) * 18}deg)` : '';
    if (f === this._drunkF) return;
    this._drunkF = f;
    (this._scene ||= document.getElementById('scene')).style.filter = f;
  }

  hint(text) {
    if (this._hint === text) return;
    this._hint = text;
    // 提示膠囊已有自己的紅點，開頭的 ⚠ 等符號去掉，避免重複
    this.el.hintTxt.innerHTML = touchify(text || '').replace(EMOJI_RE, '');
    this.el.hint.classList.toggle('show', !!text);
  }

  radio(text) {
    const r = this.el.radio;
    this.el.radioText.textContent = text;
    r.classList.remove('show'); void r.offsetWidth; r.classList.add('show');
    clearTimeout(this._radioT);
    this._radioT = setTimeout(() => r.classList.remove('show'), 14000);
  }

  _toggleQuest(force) {
    const q = this.el.quest;
    const open = force ?? !q.classList.contains('open');
    q.classList.toggle('open', open);
    this.root.classList.toggle('quest-open', open); // 展開時任務面板浮到通知膠囊之上
    this.el.qChip.setAttribute('aria-expanded', String(open));
    clearTimeout(this._qT);
    if (open) this._qT = setTimeout(() => this._toggleQuest(false), 5000);
  }

  /* ------------------------------------------------------------ ticket gacha */
  /** tickets: [{v, charge, place, time, tags}] ; mailed: bool
   *  揭曉流程（第一張）：紅藍警示燈掃過畫面邊緣 → 罰單落桌＋震動 → 罰鍰跳動 → 「罰」章蓋下＋墨點 → 現實提醒 → 按鈕。
   *  同一次攔停的後續罰單省略警示燈、節奏更快；點畫面或按任意鍵直接跳到定格。 */
  showTickets(tickets, mailed = false) {
    return new Promise((resolve) => {
      const m = this.el.ticket;
      let i = 0;
      const results = [];
      this.root.classList.add('modal-open');
      const prevFocus = document.activeElement;
      let cur = null; // 目前這張卡的狀態：{ settled, at, settle(), go() }

      // 揭曉中：點任何地方（含按鈕）只會跳到定格，不會誤按「收下」
      const onClick = (e) => {
        if (!cur || cur.settled) return;
        e.preventDefault(); e.stopPropagation();
        cur.settle(true);
      };
      const onKey = (e) => {
        if (!cur || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
        if (/^(Shift|Control|Alt|Meta|OS|Tab|CapsLock|Fn)/.test(e.code)) return;
        if (!cur.settled) { e.preventDefault(); cur.settle(true); return; }
        const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
        if (enter && e.target?.closest?.('a')) return; // 焦點在「查看法條」連結上：讓 Enter 正常開啟
        if ((enter || e.code === 'Space') && performance.now() - cur.at > 250) { e.preventDefault(); cur.go(); }
      };
      m.addEventListener('click', onClick, true);
      window.addEventListener('keydown', onKey);

      const next = () => {
        cur?.dispose();
        cur = null;
        if (i >= tickets.length) {
          m.removeEventListener('click', onClick, true);
          window.removeEventListener('keydown', onKey);
          m.className = 'modal ticket-modal'; m.innerHTML = ''; m.removeAttribute('style');
          if (!this.isMenuOpen()) this.root.classList.remove('modal-open');
          restoreFocus(prevFocus);
          resolve(results); return;
        }
        const tk = tickets[i];
        const v = tk.v;
        const isNew = !this.save.collected[v.slug];
        this.save.collected[v.slug] = (this.save.collected[v.slug] || 0) + 1;
        this.save.total += tk.charge;
        this.save.tickets += 1;
        storeSave(this.save);
        this.refreshTotals();
        results.push(tk);

        const calm = REDUCED_MQ.matches;
        const first = i === 0;
        // 時間軸（秒）：land＝罰單落桌、count＝罰鍰跳動、stamp＝印章落下、remind＝現實提醒、act＝按鈕、settle＝定格
        const T = first
          ? { land: 0.62, count: 0.66, dur: 0.6, stamp: 1.32, remind: 1.42, act: 1.52, settle: 1.9 }
          : { land: 0.36, count: 0.4, dur: 0.46, stamp: 0.94, remind: 1.02, act: 1.08, settle: 1.4 };
        const no = 'TW-' + Math.floor(100000 + Math.random() * 899999);
        const multi = tickets.length > 1;
        const last = i === tickets.length - 1;
        const pips = multi && tickets.length <= 12 ? `<span class="pips">${tickets.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'cur' : ''}"></i>`).join('')}</span>` : '';
        const range = `${fmt(v.fine[0])}${v.fine[0] === v.fine[1] ? '' : '–' + fmt(v.fine[1])}`;
        const edge = calm ? '' : mailed ? (first ? '<i class="cam"></i>' : '') : first ? '<i class="pol pol-l"></i><i class="pol pol-r"></i><i class="pol-sw s1"></i><i class="pol-sw s2"></i>' : '';
        m.className = `modal ticket-modal show r${v.rarity}${first ? ' first' : ' again'}${mailed ? ' mailed' : ''}${calm ? ' calm settled' : ''}`;
        m.style.cssText = `--tl:${T.land}s;--ts:${T.stamp}s;--tr:${T.remind}s;--ta:${T.act}s`;
        m.innerHTML = `
          <div class="tk-stage">
            <div class="tk-fx" aria-hidden="true">${edge}</div>
            <div class="tk" role="dialog" aria-modal="true" aria-label="罰單：${v.name}">
              ${multi || mailed ? `<p class="tk-count">${mailed ? '<span class="tk-mail">📮 逕行舉發</span>' : ''}${multi ? `<span>第 <b>${i + 1}</b> 張・共 ${tickets.length} 張</span>${pips}` : ''}</p>` : ''}
              <div class="tc-wrap">
                <div class="tc-fx back" aria-hidden="true"><i class="halo"></i><i class="rays"></i><i class="flash"></i>${calm ? '' : confettiHTML(v.rarity, 0)}</div>
                <i class="shock" aria-hidden="true"></i>
                <article class="tcard r${v.rarity}">
                  <i class="tc-band" aria-hidden="true"></i>
                  <div class="tc-body">
                    <header class="tc-top"><span>${mailed ? '逕行舉發 · 罰單已寄送到府' : '交通違規舉發通知單'}</span><span class="tc-no">${no}</span></header>
                    <div class="tc-head">
                      <div class="tc-rar"><span class="tc-stars" role="img" aria-label="${v.rarity} 星">${Array.from({ length: v.rarity }, (_, k) => `<i style="--k:${k}">★</i>`).join('')}</span><small>${RARITY_NAME[v.rarity]}</small>${isNew ? '<span class="tc-new">NEW!</span>' : ''}</div>
                      <h2>${v.name}</h2>
                      <p class="tc-art">道路交通管理處罰條例 ${v.article}</p>
                      <div class="stamp-wrap" aria-hidden="true"><div class="stamp">${mailed ? '寄' : '罰'}</div><div class="ink">${calm ? '' : inkHTML()}</div></div>
                    </div>
                    <div class="tc-fine"><small>本次罰鍰</small><b class="tc-amt"><span class="cur">NT$</span><span class="num">${calm ? fmt(tk.charge) : '0'}</span></b><small>法定範圍 ${range} 元</small></div>
                    <div class="tc-info">
                      ${v.extra ? `<p class="tc-extra">附加：${v.extra}</p>` : ''}
                      <p class="tc-sum">${v.summary}</p>
                    </div>
                    <footer class="tc-meta">${(tk.tags || []).map(x => `<span class="tc-tag">${x}</span>`).join('')}<span class="tc-where">地點：${tk.place}</span><span class="tc-when">${tk.time}</span></footer>
                  </div>
                  ${v.remind ? `<aside class="tc-remind" aria-label="現實提醒"><span class="rm-ico" aria-hidden="true">${CAUTION}</span><div class="rm-txt"><b>現實提醒</b><p>${v.remind}</p></div></aside>` : ''}
                  <div class="tc-holo" aria-hidden="true"><i></i></div>
                </article>
                <div class="tc-fx front" aria-hidden="true">${calm ? '' : confettiHTML(v.rarity, 1)}</div>
              </div>
              <div class="tk-act">
                <a class="gbtn" href="../violations/${v.slug}/" target="_blank" rel="noopener">查看法條與情境${ICON.ext}</a>
                <button type="button" class="gbtn primary btn-go">${last ? '收下罰單' : `下一張（${i + 1}/${tickets.length}）`}</button>
              </div>
            </div>
          </div>`;
        m.classList.add('show');

        const btn = m.querySelector('.btn-go');
        const fine = m.querySelector('.tc-fine');
        const num = m.querySelector('.tc-amt .num');
        const timers = [];
        const at = (sec, fn) => timers.push(setTimeout(fn, sec * 1000));
        let raf = 0, stamped = false, done = false;
        const card = {
          settled: false, at: 0,
          settle(skipped) {
            if (card.settled) return;
            card.settled = true; card.at = performance.now();
            timers.forEach(clearTimeout); timers.length = 0;
            cancelAnimationFrame(raf);
            num.textContent = fmt(tk.charge);
            if (skipped) {
              // 把所有「一次性」的進場動畫直接快轉到最後一格；循環動畫（光束旋轉、閃卡流光）保留
              for (const a of m.getAnimations?.({ subtree: true }) || []) {
                try { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); } catch { /* ignore */ }
              }
              if (!stamped) { stamped = true; sfx('ticketStamp'); }
            }
            m.classList.add('settled');
            if (btn.isConnected) btn.focus({ preventScroll: true });
          },
          go() { if (done) return; done = true; i++; next(); },
          dispose() { timers.forEach(clearTimeout); cancelAnimationFrame(raf); },
        };
        cur = card;
        btn.addEventListener('click', () => { if (card.settled) card.go(); });

        if (calm) { // 減少動態：不跳數字、不震動、不掃燈，整張淡入
          sfx('ticketStamp');
          card.settle(false);
          return;
        }
        if (first) sfx('ticketIntro', mailed);
        at(T.land, () => sfx('ticketLand', v.rarity));
        at(T.count, () => {
          const t0 = performance.now(), to = tk.charge, dur = T.dur * 1000;
          const step = (now) => {
            const p = Math.min(1, (now - t0) / dur);
            num.textContent = fmt(p < 1 ? Math.round(to * (1 - (1 - p) ** 3)) : to);
            if (p < 1) raf = requestAnimationFrame(step);
            else { fine.classList.add('counted'); sfx('ticketCash'); }
          };
          raf = requestAnimationFrame(step);
        });
        at(T.stamp, () => { stamped = true; sfx('ticketStamp'); });
        at(T.settle, () => card.settle(false));
      };
      next();
    });
  }

  /* ------------------------------------------------------------ menu: codex / achievements / garage */
  isMenuOpen() { return this.el.codexM.classList.contains('show'); }

  _menuSkeleton() {
    const m = this.el.codexM;
    m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="menu-title">
      <header class="sh-head">
        <div class="sh-title"><small>選單 · MENU</small><h2 id="menu-title"></h2></div>
        <div class="seg" role="tablist" aria-label="選單分頁"><i class="seg-thumb" aria-hidden="true"></i>
          <button type="button" role="tab" data-tab="codex"></button><button type="button" role="tab" data-tab="ach"></button><button type="button" role="tab" data-tab="garage"></button><button type="button" role="tab" data-tab="more"></button>
        </div>
        <button type="button" class="gbtn icon x" aria-label="關閉選單">${ICON.close}</button>
      </header>
      <div class="sh-body" id="menu-body"></div>
      <footer class="sh-foot"><button type="button" class="gbtn danger sm reset">清除紀錄</button><span class="sh-help"><span class="kb"><kbd>Tab</kbd> / <kbd>Esc</kbd> 關閉　·　</span><a href="../violations/" target="_blank" rel="noopener">完整違規圖鑑 ↗</a></span></footer>
    </div>`;
    m.querySelector('.x').onclick = () => this.toggleMenu(null, false);
    m.querySelectorAll('.seg [data-tab]').forEach(b => (b.onclick = () => this.toggleMenu(b.dataset.tab, true)));
    // 分段控制的滑塊：視窗旋轉、縮放、字型載入後重新對齊
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => { if (this.isMenuOpen()) this._segThumb(false); this._gvo = null; });
      ro.observe(m.querySelector('.seg'));
      m.querySelectorAll('.seg [data-tab]').forEach(b => ro.observe(b));
      ro.observe(m.querySelector('.sheet'));
    }
    m.addEventListener('pointerdown', (e) => { if (e.target === m) this.toggleMenu(null, false); });
    m.querySelector('.reset').onclick = () => {
      if (!confirm('確定要清除所有罰單、成就與車庫紀錄？')) return;
      this.save = loadSaveFresh(); storeSave(this.save); this.refreshTotals(); this.onSkin?.('sakura', this.save.color); this.toggleMenu(this.menuTab, true);
    };
    this._menuBuilt = true;
  }

  _segThumb(animate) {
    const seg = this.el.codexM.querySelector('.seg');
    const b = seg?.querySelector('[aria-selected="true"]');
    if (!b) return;
    const th = seg.querySelector('.seg-thumb');
    th.classList.toggle('anim', !!animate);
    th.style.width = b.offsetWidth + 'px';
    th.style.transform = `translateX(${b.offsetLeft}px)`;
  }

  toggleMenu(tab, force) {
    const m = this.el.codexM;
    const wasOpen = this.isMenuOpen();
    const open = force ?? (!wasOpen || (tab && tab !== this.menuTab));
    this._gvo = null;
    if (!open) {
      m.classList.remove('show', 'garage');
      this.root.classList.remove('garage-open');
      if (!this.el.ticket.classList.contains('show')) this.root.classList.remove('modal-open');
      if (wasOpen) { restoreFocus(this._menuFocus); this._menuFocus = null; }
      this.onMenu?.(false);
      return false;
    }
    if (!wasOpen) this._menuFocus = document.activeElement;
    if (!this._menuBuilt) this._menuSkeleton();
    const prevTab = this.menuTab;
    this.menuTab = tab || this.menuTab || 'codex';
    const s = this.save;
    const got = Object.keys(s.collected).length;
    const achGot = ACHIEVEMENTS.filter(a => s.ach[a.id]).length;
    const labels = { codex: `罰單圖鑑 <b>${got}/${VIOLATIONS.length}</b>`, ach: `成就 <b>${achGot}/${ACHIEVEMENTS.length}</b>`, garage: '車庫', more: '更多遊戲' };
    m.querySelector('#menu-title').textContent = { codex: '罰單圖鑑', ach: '成就', garage: '車庫', more: 'SecTools 其他作品' }[this.menuTab];
    m.querySelectorAll('.seg [data-tab]').forEach(b => { b.innerHTML = labels[b.dataset.tab]; b.setAttribute('aria-selected', String(b.dataset.tab === this.menuTab)); });
    let body = '';
    if (this.menuTab === 'codex') {
      body = `<p class="menu-sum">收集進度 <b>${got}</b> / ${VIOLATIONS.length}　·　累計 NT$ ${fmt(s.total)}　·　${s.tickets} 張</p><div class="cgrid">${VIOLATIONS.map((v, k) => {
        const c = s.collected[v.slug];
        const no = `No.${String(k + 1).padStart(2, '0')} · ${v.categoryName}`;
        return c ? `<a class="cc r${v.rarity}" href="../violations/${v.slug}/" target="_blank" rel="noopener"><small>${no}</small><b>${v.name}</b><span class="cst">${'★'.repeat(v.rarity)}</span><em class="seal-n" aria-label="收集 ${c} 張">×${c}</em></a>`
          : `<div class="cc locked"><small>${no}</small><b>？？？</b><span class="cst">${'★'.repeat(v.rarity)}</span><em class="cc-hint">${hintFor(v)}</em></div>`;
      }).join('')}</div>`;
    } else if (this.menuTab === 'ach') {
      body = `<p class="menu-sum">已達成 <b>${achGot}</b> / ${ACHIEVEMENTS.length}　·　部分成就會解鎖車庫造型</p><div class="agrid">${ACHIEVEMENTS.map(a => {
        const done = s.ach[a.id];
        const reward = a.reward ? SKINS.find(k => k.id === a.reward) : null;
        return `<div class="ac ${done ? 'done' : ''}"><span class="ai" aria-hidden="true">${done ? a.icon : '🔒'}</span><div><b>${a.name}</b><small>${a.desc}</small>${reward ? `<em>獎勵：${reward.name}</em>` : ''}</div></div>`;
      }).join('')}</div>`;
    } else if (this.menuTab === 'more') {
      // 晴空市的鄰居：SecTools.tw 的其他作品（另開分頁；選單開著時遊戲是暫停的）
      body = `<p class="menu-sum">罰單物語由 <a href="https://sectools.tw/" target="_blank" rel="noopener">SecTools.tw</a> 製作。開完車還沒玩夠？下面這些也是我們做的，會在新分頁打開，遊戲先幫你暫停。</p>${SECTOOLS_CATS.map(c => `<h3 class="stc-h">${c.name}</h3><div class="stg">${SECTOOLS.filter(t => t.cat === c.id).map(t => `<a class="stc c-${t.cat}" href="${t.url}" target="_blank" rel="noopener" data-st="${t.id}"><span class="st-seal" aria-hidden="true">${t.seal}</span><span class="st-m"><b>${t.name}</b><small>${t.host}</small><em>${t.desc}</em></span></a>`).join('')}</div>`).join('')}<p class="st-all"><a class="gbtn sm" href="${SECTOOLS_ALL}" target="_blank" rel="noopener" data-st="all">看 SecTools.tw 全部作品 ↗</a></p>`;
    } else {
      body = `<p class="menu-sum">選擇你的座駕　·　達成成就解鎖更多造型</p><div class="ggrid2">${SKINS.map(k => {
        const ok = isUnlocked(s, k);
        const ach = k.unlock ? ACHIEVEMENTS.find(a => a.id === k.unlock) : null;
        const sel = s.skin === k.id;
        const sw = k.colors && ok ? `<div class="sw">${k.colors.map(c => `<button type="button" data-color="${c}" style="--sw:#${c.toString(16).padStart(6, '0')}" class="${sel && s.color === c ? 'on' : ''}" aria-label="車身顏色 #${c.toString(16).padStart(6, '0')}"></button>`).join('')}</div>` : '';
        return `<div class="gk ${ok ? '' : 'locked'} ${sel ? 'sel' : ''}" data-skin="${k.id}"><b>${k.name}</b><small>${ok ? k.desc : `🔒 達成「${ach.name}」解鎖：${ach.desc}`}</small>${sw}${ok ? (sel ? '<span class="using">✓ 使用中</span>' : '<button type="button" class="gbtn primary sm use">駕駛這台</button>') : ''}</div>`;
      }).join('')}</div>`;
    }
    const bodyEl = m.querySelector('#menu-body');
    bodyEl.innerHTML = body;
    if (prevTab !== this.menuTab) bodyEl.scrollTop = 0;
    m.classList.toggle('garage', this.menuTab === 'garage');
    // 從開始畫面進車庫：先把開始畫面收起來，讓車子露出來（關閉時自動回來）
    this.root.classList.toggle('garage-open', this.menuTab === 'garage');
    m.classList.add('show');
    this.root.classList.add('modal-open');
    this._segThumb(wasOpen && prevTab !== this.menuTab);
    this.onMenu?.(true, this.menuTab);
    m.querySelectorAll('#menu-body [data-st]').forEach(a => a.addEventListener('click', () => { // 成就「晴空市的鄰居」
      s.stats.stVisit = (s.stats.stVisit || 0) + 1; storeSave(s);
    }));
    m.querySelectorAll('.gk:not(.locked)').forEach(card => {
      const id = card.dataset.skin;
      card.querySelector('.use')?.addEventListener('click', () => { this.onSkin?.(id, s.color); this.toggleMenu('garage', true); this._refocus(`.gk[data-skin="${id}"] .using, .gk[data-skin="${id}"] [data-color].on`); });
      card.querySelectorAll('[data-color]').forEach(b => b.addEventListener('click', () => { const c = b.dataset.color; this.onSkin?.(id, Number(c)); this.toggleMenu('garage', true); this._refocus(`.gk[data-skin="${id}"] [data-color="${c}"]`); }));
    });
    // 焦點移進選單（目前分頁的分段按鈕），鍵盤使用者才看得到焦點環
    const act = document.activeElement;
    if (!m.contains(act) || !act.isConnected) m.querySelector('.seg [aria-selected="true"]')?.focus({ preventScroll: true });
    return true;
  }

  _refocus(sel) { // 重繪內容後把焦點放回剛剛按的色票／卡片
    const el = this.el.codexM.querySelector(sel);
    if (el) el.focus({ preventScroll: true });
  }

  /**
   * 車庫開啟時，面板蓋住了畫面的一側；回傳讓車子落在未遮蔽區中央所需的
   * camera.setViewOffset(W, H, x, y, W, H) 位移（CSS px），車庫未開啟時回傳 null。
   */
  garageViewOffset() {
    if (this.menuTab !== 'garage' || !this.isMenuOpen()) return null;
    if (this._gvo) return this._gvo;
    const sh = this.el.codexM.querySelector('.sheet');
    if (!sh) return null;
    const W = innerWidth, H = innerHeight;
    const L = sh.offsetLeft, T = sh.offsetTop, w = sh.offsetWidth;
    let x = 0, y = 0;
    if (w < W * 0.8 && L > W * 0.25) x = Math.round(W / 2 - L / 2); // 面板在右側：車子移到左邊空白處中央
    else if (T > H * 0.25) y = Math.round(H / 2 - T / 2);           // 面板在下方：車子移到上方空白處中央
    this._gvo = { x, y };
    return this._gvo;
  }

  /* ------------------------------------------------------------ start screen */
  startScreen() {
    return new Promise((resolve) => {
      const s = this.el.start;
      const touch = isTouch();
      const keys = [['W A S D', '駕駛'], ['Space', '手煞車'], ['Q E', '方向燈'], ['B', '安全帶'], ['P', '手機'], ['F', '互動'], ['R', '檢舉三寶'], ['H', '喇叭'], ['N', '日夜切換'], ['Tab', '選單']];
      s.innerHTML = `
        <div class="st-sky" aria-hidden="true">${lanternString(false)}${lanternString(true)}<div class="steam"><i></i><i></i><i></i><i></i><i></i></div></div>
        <div class="start-inner">
          <p class="eyebrow"><span>OPEN WORLD</span><i></i><span>台灣交通法規</span></p>
          <h1 class="st-title"><span class="t"><span class="tt">罰單物語</span><span class="seal" aria-hidden="true">罰</span></span><small>FINES</small></h1>
          <p class="tag">歡迎來到晴空市。這裡的警察，眼睛很尖。</p>
          <div class="start-btns"><button type="button" class="gbtn primary lg btn-start">開始駕駛</button><button type="button" class="gbtn lg btn-garage">車庫・成就</button></div>
          ${touch ? '<p class="start-touch">左手 ◀ ▶ 轉向，右手油門與煞車；拇指上方的小按鈕可以打方向燈、繫安全帶、按喇叭與檢舉三寶。</p>'
            : `<div class="start-keys">${keys.map(([k, l]) => `<span>${k.split(' ').map(x => `<kbd>${x}</kbd>`).join('')}<em>${l}</em></span>`).join('')}</div>`}
          <nav class="start-nav"><a class="gbtn sm" href="../">回首頁</a><a class="gbtn sm" href="../violations/">違規圖鑑</a><a class="gbtn sm gh" href="https://github.com/stwater20/fines" target="_blank" rel="noopener" aria-label="到 GitHub 為罰單物語按星星"><svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 .9l2.2 4.5 4.9.7-3.6 3.5.9 4.9L8 12.2l-4.4 2.3.9-4.9L.9 6.1l4.9-.7z"/></svg>GitHub 按星星</a></nav>
          <p class="start-credit">由 <a href="https://sectools.tw/" target="_blank" rel="noopener">SecTools.tw</a> 維護・開源於 GitHub</p>
          <p class="start-more"><span>也玩玩</span>${['train', 'car', 'airplane', 'evo'].map(id => ST[id]).filter(Boolean).map(t => `<a href="${t.url}" target="_blank" rel="noopener">${t.sign || t.name}</a>`).join('')}</p>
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

  /* ------------------------------------------------------------ radar */
  _measureRadar() {
    const w = this.el.minimap.clientWidth || 184;
    this._mmU = MM / w; // backing px per CSS px
    this._mmSpan = isCompact() ? 250 : 320; // meters across (100 m blocks)
  }

  // 依 world.roadInfo / zoneAt 取樣預先繪製底圖：道路網怎麼改，小地圖都會跟著對
  _mapStep() {
    if (this._mapDone || typeof W.roadInfo !== 'function') return;
    if (!this._map) {
      // 取樣範圍：優先用 world.js 的 MAP_EXTENT，否則以國道環線外緣＋40 m 估計（避免取樣大片空地）
      const ring = +(W.RING_OUT || W.RING) || 0;
      const ext = Math.max(200, Math.min(900, +(W.MAP_EXTENT || W.WORLD_EXTENT || (ring ? ring + 40 : 0)) || 760));
      const step = 2, n = Math.ceil((ext * 2) / step);
      this._map = { x0: -ext, z0: -ext, step, n, size: n * step, row: 0, types: new Uint8Array(n * n), zones: new Uint8Array(n * n) };
    }
    const m = this._map, t0 = performance.now();
    try {
      while (m.row < m.n && performance.now() - t0 < 5) {
        const z = m.z0 + (m.row + 0.5) * m.step, base = m.row * m.n;
        for (let i = 0; i < m.n; i++) m.types[base + i] = typeCode(W.roadInfo(m.x0 + (i + 0.5) * m.step, z));
        if (typeof W.zoneAt === 'function' && (m.row & 1) === 0) {
          for (let i = 0; i < m.n; i += 2) {
            const id = W.zoneAt(m.x0 + (i + 0.5) * m.step, z).id;
            const zc = id === 'school' ? 1 : id === 'market' ? 2 : 0;
            if (zc) { const j = base + i; m.zones[j] = m.zones[j + 1] = zc; if (m.row + 1 < m.n) m.zones[j + m.n] = m.zones[j + m.n + 1] = zc; }
          }
        }
        m.row++;
      }
    } catch (e) { this._mapDone = true; this._map = null; console.warn('radar map sampling failed', e); return; }
    if (m.row >= m.n) { this._mapDone = true; this._paintMap(); }
  }

  _paintMap() {
    const m = this._map;
    if (!m) return;
    const pal = this._night ? MM_NIGHT : MM_DAY;
    const c = m.canvas || (m.canvas = document.createElement('canvas'));
    c.width = c.height = m.n;
    const g = c.getContext('2d');
    const img = g.createImageData(m.n, m.n), d = img.data;
    const rgb = pal.types.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    const tint = [null, pal.school, pal.market];
    for (let j = 0, p = 0; j < m.types.length; j++, p += 4) {
      const t = m.types[j], col = rgb[t];
      let r = col[0], gg = col[1], b = col[2];
      const z = m.zones[j];
      if (z && t !== 5 && t !== 6) { const tc = tint[z], a = tc[3]; r += (tc[0] - r) * a; gg += (tc[1] - gg) * a; b += (tc[2] - b) * a; }
      d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    m.night = this._night;
  }

  _mmVector(g, pal) { // 底圖尚未取樣完成時的備援：以 world.js 匯出的格線繪製
    const L = W.LINES || [], HALF = W.HALF ?? 6, CITY = W.CITY ?? 146, RING = W.RING;
    g.strokeStyle = pal.types[3]; g.lineWidth = HALF * 2; g.lineCap = 'butt';
    g.beginPath();
    for (const c of L) { g.moveTo(c, -CITY); g.lineTo(c, CITY); g.moveTo(-CITY, c); g.lineTo(CITY, c); }
    if (RING) { g.moveTo(0, -RING); g.lineTo(0, RING); g.moveTo(-RING, 0); g.lineTo(RING, 0); }
    g.stroke();
    if (RING) { g.strokeStyle = pal.types[5]; g.lineWidth = 12; g.strokeRect(-RING, -RING, RING * 2, RING * 2); }
  }

  drawMinimap(p, police, cars, drink, extra = {}) {
    const g = this.mm, pal = this._night ? MM_NIGHT : MM_DAY;
    const S = MM, u = this._mmU || 1.7, k = S / (this._mmSpan || 270);
    const now = performance.now();
    this._mapStep();
    if (this._mapDone && this._map && this._map.night !== this._night) this._paintMap();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = pal.types[0];
    g.fillRect(0, 0, S, S);
    // world space: x → right, z → down (north = −z = up)
    g.setTransform(k, 0, 0, k, S / 2 - p.x * k, S / 2 - p.z * k);
    const map = this._mapDone && this._map;
    if (map && map.canvas) { g.imageSmoothingEnabled = true; g.drawImage(map.canvas, map.x0, map.z0, map.size, map.size); }
    else this._mmVector(g, pal);
    const dist = extra.districts;
    if (Array.isArray(dist)) { // 區域：淡淡的色塊＋細虛線外框（不會被誤認成國道）
      const fa = this._night ? 0.2 : 0.15, sa = this._night ? 0.55 : 0.5;
      g.lineWidth = 1.3 * u / k; g.setLineDash([4 * u / k, 3 * u / k]);
      for (const d of dist) {
        if (d == null || d.x0 == null) continue;
        const x = Math.min(d.x0, d.x1), z = Math.min(d.z0, d.z1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.z1 - d.z0);
        const col = cssColor(d.color);
        g.fillStyle = col; g.globalAlpha = fa; g.fillRect(x, z, w, h);
        g.strokeStyle = col; g.globalAlpha = sa; g.strokeRect(x, z, w, h);
      }
      g.globalAlpha = 1; g.setLineDash([]);
    }
    if (W.ONE_WAY_X != null && map) {
      g.strokeStyle = pal.oneway; g.lineWidth = 1.6 * u / k; g.setLineDash([5 * u / k, 5 * u / k]);
      g.beginPath(); g.moveTo(W.ONE_WAY_X, -(W.CITY ?? 146)); g.lineTo(W.ONE_WAY_X, W.CITY ?? 146); g.stroke(); g.setLineDash([]);
    }
    // markers in screen space (sizes in CSS px × u)
    g.setTransform(1, 0, 0, 1, 0, 0);
    const P = (x, z) => [S / 2 + (x - p.x) * k, S / 2 + (z - p.z) * k];
    const R = S / 2 + 12 * u;
    const near = (x, z) => Math.abs(x - p.x) * k < R && Math.abs(z - p.z) * k < R;
    const dot = (x, z, r, fill, rim) => { const [sx, sy] = P(x, z); g.beginPath(); g.arc(sx, sy, r * u, 0, 7); if (rim) { g.lineWidth = 1.4 * u; g.strokeStyle = rim; g.stroke(); } g.fillStyle = fill; g.fill(); };
    const sq = (x, z, r, fill) => { const [sx, sy] = P(x, z); g.fillStyle = fill; g.beginPath(); g.roundRect ? g.roundRect(sx - r * u, sy - r * u, 2 * r * u, 2 * r * u, r * u * 0.4) : g.rect(sx - r * u, sy - r * u, 2 * r * u, 2 * r * u); g.fill(); };
    if (Array.isArray(dist) && dist.length) { // district labels
      g.font = `400 ${11 * u}px Huninn, "Noto Sans TC", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = 3 * u; g.strokeStyle = pal.halo; g.fillStyle = pal.label;
      for (const d of dist) {
        if (!d || !d.label) continue;
        const cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2;
        if (!near(cx, cz)) continue;
        const [sx, sy] = P(cx, cz);
        g.strokeText(d.label, sx, sy); g.fillText(d.label, sx, sy);
      }
    }
    if (drink && near(drink.x, drink.z)) dot(drink.x, drink.z, 3.6, pal.drink, pal.rim);
    if (extra.temple && near(extra.temple.x, extra.temple.z)) dot(extra.temple.x, extra.temple.z, 3.8, pal.temple, pal.rim);
    for (const c of cars || []) {
      if (!near(c.x, c.z)) continue;
      if (c.sanbao) dot(c.x, c.z, 3.6, pal.sanbao, pal.rim);
      else if (c.kind === 'garbage') sq(c.x, c.z, 3.4, pal.garbage);
      else if (c.kind === 'car') sq(c.x, c.z, 1.7, pal.car);
    }
    for (const r of extra.reporters || []) if (r.placed !== false && near(r.x, r.z)) sq(r.x, r.z, 2.6, pal.reporter);
    const flash = (now / 220 | 0) % 2;
    if (extra.amb && near(extra.amb.x, extra.amb.z)) dot(extra.amb.x, extra.amb.z, 4.2, flash ? '#E8402A' : '#FFFFFF', flash ? '#FFFFFF' : '#E8402A');
    if (police) {
      const [sx, sy] = P(police.x, police.z);
      const col = (now / 250 | 0) % 2 ? '#E8402A' : '#3E7FD9';
      if (near(police.x, police.z)) {
        const ph = (now % 1000) / 1000;
        g.beginPath(); g.arc(sx, sy, (5 + ph * 9) * u, 0, 7); g.strokeStyle = col; g.globalAlpha = 1 - ph; g.lineWidth = 2 * u; g.stroke(); g.globalAlpha = 1;
        dot(police.x, police.z, 4.4, col, '#FFFFFF');
      } else { // 畫面外的警車：在雷達邊緣顯示方向箭頭
        const a = Math.atan2(sy - S / 2, sx - S / 2), rr = S / 2 - 12 * u;
        g.save(); g.translate(S / 2 + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr); g.rotate(a);
        g.fillStyle = col; g.strokeStyle = '#FFFFFF'; g.lineWidth = 1.4 * u;
        g.beginPath(); g.moveTo(6 * u, 0); g.lineTo(-4 * u, -5 * u); g.lineTo(-4 * u, 5 * u); g.closePath(); g.fill(); g.stroke(); g.restore();
      }
    }
    // player arrow
    g.save(); g.translate(S / 2, S / 2); g.rotate(-p.h + Math.PI);
    g.shadowColor = 'rgba(80,30,10,.35)'; g.shadowBlur = 4 * u;
    g.fillStyle = pal.player; g.strokeStyle = pal.rim; g.lineWidth = 2 * u; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -8 * u); g.lineTo(6 * u, 6.5 * u); g.lineTo(0, 3.4 * u); g.lineTo(-6 * u, 6.5 * u); g.closePath(); g.stroke(); g.fill();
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

function restoreFocus(el) { // 關閉對話框後把焦點還回去（元素已不在畫面上就交給 body）
  const a = document.activeElement;
  if (a && a !== document.body && a.closest && !a.closest('.modal')) return; // 使用者已把焦點移到別處
  if (el && el.isConnected && el !== document.body && typeof el.focus === 'function' && !el.closest('.modal:not(.show)')) el.focus({ preventScroll: true });
  else if (a && a !== document.body && typeof a.blur === 'function') a.blur();
}

function loadSaveFresh() {
  try { localStorage.removeItem(STORE); } catch { /* ignore */ }
  return loadSave();
}
