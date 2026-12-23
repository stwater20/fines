// Taiwan road signage: every street plate, guide sign, shield, speed sign and kilometre post is painted
// into one canvas atlas and merged into a single mesh (one draw call for all signs in the city).
import * as THREE from 'three';
import { Atlas, Geo, TW, rr, text, arrow, plum, provShield, speedMax, speedMin, box } from './kit.js';

const BROWN = '#7a4422'; // 觀光地區 tourist destination brown
/** equilateral triangle, apex up, top at y0, side s */
function tri(g, cx, y0, s, col) {
  const h = s * Math.sqrt(3) / 2;
  g.fillStyle = col; g.beginPath(); g.moveTo(cx, y0); g.lineTo(cx + s / 2, y0 + h); g.lineTo(cx - s / 2, y0 + h); g.closePath(); g.fill();
}
function oct(g, cx, cy, r, col) {
  g.fillStyle = col; g.beginPath();
  for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  g.closePath(); g.fill();
}

export class RoadSigns {
  constructor() {
    this.atlas = new Atlas(2048, 3072, { pad: 6 }); // Includes both route 5 portals. Cropped on upload.
    this.geo = new Geo();
    this.cache = new Map();
    this.metal = this.atlas.swatch('#8e959e');
  }
  region(key, w, h, draw) {
    if (!this.cache.has(key)) this.cache.set(key, this.atlas.add(w, h, draw));
    return this.cache.get(key);
  }

  /* ---------------------------------------------------------------- painters */
  /** 路名標誌「指25」 (§99, green): Chinese name + pinyin */
  plate(st) {
    return this.region('plate:' + st.zh, 288, 96, (g) => {
      g.fillStyle = TW.plate; rr(g, 1, 1, 286, 94, 12); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 3; rr(g, 7, 7, 274, 82, 8); g.stroke();
      text(g, st.zh, 144, 39, 250, 46, '#fff');
      text(g, st.en, 144, 75, 250, 21, '#fff', { weight: 700 });
    });
  }
  /** split plate where a road changes its name at this crossing: ← left | right → */
  splitPlate(left, right) {
    return this.region(`split:${left.zh}|${right.zh}`, 512, 96, (g) => {
      g.fillStyle = TW.plate; rr(g, 1, 1, 510, 94, 12); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 3; rr(g, 7, 7, 498, 82, 8); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(255, 18, 2, 60);
      arrow(g, 36, 48, 17, -Math.PI / 2, '#fff', 0.34);
      arrow(g, 476, 48, 17, Math.PI / 2, '#fff', 0.34);
      text(g, left.zh, 148, 39, 170, 40, '#fff'); text(g, left.en, 148, 74, 170, 18, '#fff', { weight: 700 });
      text(g, right.zh, 364, 39, 170, 40, '#fff'); text(g, right.en, 364, 74, 170, 18, '#fff', { weight: 700 });
    });
  }
  /** 地名方向指示標誌「指22」 (§96, green) with three columns: [{ ang, zh, en, dest }] */
  guide(key, cols) {
    return this.region('guide:' + key, 576, 216, (g, w) => {
      g.fillStyle = TW.city; rr(g, 1, 1, w - 2, 214, 16); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 4; rr(g, 8, 8, w - 16, 200, 10); g.stroke();
      const cw = (w - 16) / cols.length;
      cols.forEach((c, k) => {
        const cx = 8 + cw * (k + 0.5);
        if (k) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(8 + cw * k - 1, 24, 2, 168); }
        arrow(g, cx, 48, 24, c.ang, '#fff', 0.3);
        text(g, c.zh, cx, 108, cw - 22, 38, '#fff');
        text(g, c.en, cx, 140, cw - 18, 16, '#fff', { weight: 700 });
        if (c.dest) {
          g.font = `900 22px ${'"Noto Sans TC", "PingFang TC", sans-serif'}`;
          const tw = Math.min(cw - 24, g.measureText(c.dest).width + 22);
          g.fillStyle = BROWN; rr(g, cx - tw / 2, 160, tw, 36, 7); g.fill();
          g.strokeStyle = '#fff'; g.lineWidth = 2; rr(g, cx - tw / 2 + 3, 163, tw - 6, 30, 5); g.stroke();
          text(g, c.dest, cx, 179, tw - 14, 22, '#fff');
        }
      });
    });
  }
  /** green freeway advance-exit sign: 出口 n · destination · via road · brown tourist tag */
  fwyAdvance(no, zh, en, road, dist = '1 km', dest = null) {
    return this.region('fadv:' + no, 512, 232, (g, w, h) => {
      g.fillStyle = TW.fwy; rr(g, 1, 1, w - 2, h - 2, 16); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 4; rr(g, 8, 8, w - 16, h - 16, 10); g.stroke();
      g.fillStyle = '#fff'; rr(g, 22, 20, 156, 46, 8); g.fill();
      text(g, `出口 ${no}`, 100, 44, 140, 32, TW.fwy);
      text(g, 'EXIT', 214, 44, 60, 18, '#fff', { weight: 700 });
      text(g, dist, 440, 44, 110, 30, '#fff');
      text(g, zh, w / 2, 106, w - 60, 58, '#fff');
      text(g, en, w / 2, 148, w - 60, 24, '#fff', { weight: 700 });
      const rw = dest ? 196 : w - 184, rx = dest ? 30 : 92;
      g.strokeStyle = '#fff'; g.lineWidth = 2; rr(g, rx, 172, rw, 40, 8); g.stroke();
      text(g, road, rx + rw / 2, 193, rw - 16, 22, '#fff');
      if (dest) {
        g.fillStyle = BROWN; rr(g, 246, 170, 236, 44, 8); g.fill();
        g.strokeStyle = '#fff'; g.lineWidth = 2; rr(g, 250, 174, 228, 36, 6); g.stroke();
        text(g, dest, 364, 193, 210, 24, '#fff');
      }
    });
  }
  /** green exit-now sign over the exit lane: big ↙ arrow */
  fwyExit(no, zh, en, road) {
    return this.region('fexit:' + no, 512, 232, (g, w, h) => {
      g.fillStyle = TW.fwy; rr(g, 1, 1, w - 2, h - 2, 16); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 4; rr(g, 8, 8, w - 16, h - 16, 10); g.stroke();
      arrow(g, 84, 128, 56, -Math.PI * 0.75, '#fff', 0.3);
      g.fillStyle = '#fff'; rr(g, 168, 20, 156, 46, 8); g.fill();
      text(g, `出口 ${no}`, 246, 44, 140, 32, TW.fwy);
      text(g, 'EXIT', 368, 44, 60, 18, '#fff', { weight: 700 });
      text(g, zh, 324, 106, 300, 58, '#fff');
      text(g, en, 324, 148, 300, 24, '#fff', { weight: 700 });
      g.strokeStyle = '#fff'; g.lineWidth = 2; rr(g, 214, 172, 220, 40, 8); g.stroke();
      text(g, road, 324, 193, 200, 22, '#fff');
    });
  }
  /** green through-route panel: shield + 晴空環線 + arrow */
  fwyThrough() {
    return this.region('fthru', 384, 232, (g, w, h) => {
      g.fillStyle = TW.fwy; rr(g, 1, 1, w - 2, h - 2, 16); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 4; rr(g, 8, 8, w - 16, h - 16, 10); g.stroke();
      plum(g, 86, 92, 54, 1);
      text(g, '晴空環線', 250, 78, 210, 50, '#fff');
      text(g, 'Qingkong Ring', 250, 120, 210, 22, '#fff', { weight: 700 });
      arrow(g, 250, 182, 26, 0, '#fff', 0.3);
      text(g, '國道1號', 86, 176, 120, 22, '#fff');
    });
  }
  /** gore sign at the exit: 出口 n ↖ */
  fwyGore(no) {
    return this.region('fgore:' + no, 256, 176, (g, w, h) => {
      g.fillStyle = TW.fwy; rr(g, 1, 1, w - 2, h - 2, 14); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 4; rr(g, 8, 8, w - 16, h - 16, 9); g.stroke();
      text(g, `出口 ${no}`, w / 2, 52, w - 40, 54, '#fff');
      text(g, `EXIT ${no}`, w / 2, 94, w - 40, 22, '#fff', { weight: 700 });
      arrow(g, w / 2, 136, 26, -Math.PI / 4, '#fff', 0.3);
    });
  }
  /** route confirmation: shield + name */
  fwyConfirm() {
    return this.region('fconf', 320, 176, (g, w, h) => {
      g.fillStyle = TW.fwy; rr(g, 1, 1, w - 2, h - 2, 14); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 4; rr(g, 8, 8, w - 16, h - 16, 9); g.stroke();
      plum(g, 72, 88, 50, 1);
      text(g, '晴空環線', 210, 66, 180, 44, '#fff');
      text(g, 'Qingkong Ring', 210, 104, 180, 20, '#fff', { weight: 700 });
      text(g, '國道1號 Freeway 1', 210, 140, 180, 18, '#fff', { weight: 700 });
    });
  }
  /** green kilometre post */
  km(n) {
    return this.region('km:' + n, 64, 96, (g, w, h) => {
      g.fillStyle = TW.fwy; rr(g, 1, 1, w - 2, h - 2, 8); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 2.5; rr(g, 5, 5, w - 10, h - 10, 5); g.stroke();
      text(g, String(n), w / 2, 38, w - 14, 40, '#fff');
      text(g, 'K', w / 2, 74, w - 14, 24, '#fff');
    });
  }
  etc() {
    return this.region('etc', 320, 96, (g, w, h) => {
      g.fillStyle = TW.fwy; rr(g, 1, 1, w - 2, h - 2, 12); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 3; rr(g, 6, 6, w - 12, h - 12, 8); g.stroke();
      text(g, '國道計程收費', 128, 48, 200, 34, '#fff');
      g.fillStyle = '#fff'; rr(g, 236, 24, 66, 48, 8); g.fill();
      text(g, 'ETC', 269, 49, 56, 28, TW.fwy);
    });
  }
  /** green freeway entrance sign over the connector (city end) */
  entrance() {
    return this.region('fent', 512, 192, (g, w, h) => {
      g.fillStyle = TW.fwy; rr(g, 1, 1, w - 2, h - 2, 16); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 4; rr(g, 8, 8, w - 16, h - 16, 10); g.stroke();
      plum(g, 86, 96, 58, 1);
      text(g, '國道1號 入口', 300, 64, 300, 48, '#fff');
      text(g, 'Freeway No.1 Entrance', 300, 104, 300, 22, '#fff', { weight: 700 });
      text(g, '晴空環線 Qingkong Ring', 300, 146, 300, 22, '#fff');
    });
  }
  /** lantern-warm city welcome sign on the connectors (inbound) */
  welcome() {
    return this.region('welcome', 512, 192, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#e7772a'); gr.addColorStop(1, '#c8501e');
      g.fillStyle = gr; rr(g, 1, 1, w - 2, h - 2, 18); g.fill();
      g.strokeStyle = '#fff4dc'; g.lineWidth = 4; rr(g, 9, 9, w - 18, h - 18, 11); g.stroke();
      for (const lx of [52, w - 52]) {
        g.fillStyle = '#ffe2a8'; g.beginPath(); g.ellipse(lx, 92, 20, 26, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#8a3a14'; g.fillRect(lx - 11, 62, 22, 6); g.fillRect(lx - 11, 116, 22, 6);
        g.strokeStyle = 'rgba(200,90,30,.6)'; g.lineWidth = 2;
        for (const dx of [-10, 0, 10]) { g.beginPath(); g.moveTo(lx + dx, 68); g.quadraticCurveTo(lx + dx * 1.6, 92, lx + dx, 116); g.stroke(); }
      }
      text(g, '歡迎光臨 晴空市', w / 2, 76, w - 150, 50, '#fff8ec');
      text(g, 'Welcome to Qingkong City', w / 2, 124, w - 150, 24, '#fff8ec', { weight: 700 });
      text(g, '開車守法・罰單遠離', w / 2, 158, w - 150, 20, '#ffe2a8');
    });
  }
  /** 輔助標誌 plate under a regulatory sign: 前方 n 公尺 (black on white) */
  aheadPlate(m) {
    return this.region('ahead:' + m, 192, 70, (g, w, h) => {
      g.fillStyle = '#fff'; rr(g, 1, 1, w - 2, h - 2, 8); g.fill();
      g.strokeStyle = TW.ink; g.lineWidth = 4; rr(g, 6, 6, w - 12, h - 12, 6); g.stroke();
      text(g, `前方 ${m} 公尺`, w / 2, h / 2 + 2, w - 28, 34, TW.ink);
    });
  }
  speedMax(n) { return this.region('smax:' + n, 96, 96, (g) => speedMax(g, 48, 48, 46, n)); }
  speedMin(n) { return this.region('smin:' + n, 96, 96, (g) => speedMin(g, 48, 48, 46, n)); }
  discBack() {
    return this.region('discback', 96, 96, (g) => { g.fillStyle = '#8e959e'; g.beginPath(); g.arc(48, 48, 46, 0, Math.PI * 2); g.fill(); });
  }
  prov(n) {
    return this.region('prov:' + n, 96, 112, (g, w, h) => provShield(g, w / 2, h / 2, h - 6, n));
  }
  provBack() {
    return this.region('provback', 96, 112, (g, w, h) => { provShield(g, w / 2, h / 2, h - 6, ''); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#8e959e'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; });
  }
  /** octagonal 停 stop sign and its silhouette back */
  stop() {
    return this.region('stop', 128, 128, (g) => { oct(g, 64, 64, 62, '#ffffff'); oct(g, 64, 64, 56, TW.red); text(g, '停', 64, 68, 90, 76, '#fff'); });
  }
  stopBack() { return this.region('stopback', 128, 128, (g) => oct(g, 64, 64, 62, '#8e959e')); }
  /** 禁止進入「禁1」 (§73): red disc, white bar 43 × 10 cm on a 65 cm sign */
  noEntry() {
    return this.region('noentry', 96, 96, (g) => { g.fillStyle = TW.red; g.beginPath(); g.arc(48, 48, 46, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.fillRect(48 - 30.4, 48 - 7.1, 60.8, 14.2); });
  }
  /** 單行道標誌「遵16」 (§63): 遵行標誌, blue with white arrow */
  oneWay(left = false) {
    return this.region('oneway' + (left ? 'L' : ''), 256, 128, (g, w, h) => {
      if (left) { g.translate(w, 0); g.scale(-1, 1); } // mirror the arrow only; the text is drawn upright below
      g.fillStyle = TW.reg; rr(g, 1, 1, w - 2, h - 2, 10); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 3; rr(g, 6, 6, w - 12, h - 12, 7); g.stroke();
      g.save(); if (left) { g.translate(w, 0); g.scale(-1, 1); } text(g, '單行道', w / 2, 40, 200, 38, '#fff'); g.restore();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(40, 86); g.lineTo(184, 86); g.lineTo(184, 70); g.lineTo(222, 94); g.lineTo(184, 118); g.lineTo(184, 102); g.lineTo(40, 102); g.closePath(); g.fill();
    });
  }
  /** 機慢車兩段左轉標誌「遵20」 (§65): blue, white text over the path — across the junction, wait, then left */
  hookTurn() {
    return this.region('hookturn', 160, 208, (g, w, h) => {
      g.fillStyle = TW.reg; rr(g, 1, 1, w - 2, h - 2, 10); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 3; rr(g, 6, 6, w - 12, h - 12, 7); g.stroke();
      text(g, '機慢車', w / 2, 36, 132, 36, '#fff'); text(g, '兩段左轉', w / 2, 76, 136, 33, '#fff');
      g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 11; g.lineJoin = 'miter'; g.lineCap = 'butt';
      g.beginPath(); g.moveTo(112, 192); g.lineTo(112, 126); g.lineTo(58, 126); g.stroke();
      g.beginPath(); g.moveTo(32, 126); g.lineTo(62, 106); g.lineTo(62, 146); g.closePath(); g.fill();
      g.beginPath(); g.arc(112, 126, 11, 0, Math.PI * 2); g.fill();
    });
  }
  /** 測速取締標誌「警52」 (§55-2): warning triangle (§23 白底、紅邊、黑色圖案) with a flashing camera */
  camWarn() {
    return this.region('cam', 128, 112, (g, w, h) => {
      tri(g, w / 2, 4, 120, '#ffffff');
      tri(g, w / 2, 6, 116, TW.red);
      tri(g, w / 2, 25, 84, '#ffffff');
      g.fillStyle = TW.ink;
      rr(g, 44, 66, 40, 26, 3); g.fill(); g.fillRect(56, 60, 16, 7);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 79, 7.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = TW.ink; g.lineWidth = 3; g.lineCap = 'round';
      for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) { const s = Math.sin(a), c = Math.cos(a); g.beginPath(); g.moveTo(64 + s * 11, 56 - c * 11); g.lineTo(64 + s * 19, 56 - c * 19); g.stroke(); }
    });
  }
  triBack() { return this.region('triback', 128, 112, (g) => tri(g, 64, 4, 120, '#8e959e')); }
  /** painted road-surface words (白色變體字; 速度限制標字 are yellow, §179) */
  paint(t, col = '#ffffff') {
    const n = [...t].length;
    return this.region('paint:' + t + col, 128, 128, (g) => { g.clearRect(0, 0, 128, 128); text(g, t, 64, 68, 120, n > 2 ? 40 : n > 1 ? 58 : 110, col); });
  }
  /** generic text panel (used for small plates: 單行道 etc.) */
  label(key, w, h, bg, lines) {
    return this.region('label:' + key, w, h, (g) => {
      g.fillStyle = bg; rr(g, 1, 1, w - 2, h - 2, 10); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 3; rr(g, 6, 6, w - 12, h - 12, 7); g.stroke();
      for (const [s, y, px, col] of lines) text(g, s, w / 2, y, w - 24, px, col || '#fff');
    });
  }

  /* ---------------------------------------------------------------- placement */
  /** rectangular sign: textured front (local +z), metal back and edges; ry = atan2(-dx, -dz) faces traffic moving (dx,dz) */
  rect(x, y, z, w, h, ry, region, depth = 0.1) {
    const m = { uv: this.metal };
    box(this.geo, x, y, z, w, h, depth, 0xffffff, ry, { pz: { uv: region.uv }, nz: m, px: m, nx: m, py: m, ny: m });
  }
  /** cut-out sign (round / shield): front + shaped back, no edges */
  shape(x, y, z, w, h, ry, region, back) {
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const T = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
    const a = w / 2, b = h / 2, e = 0.02;
    this.geo.quad(T(-a, -b, e), T(a, -b, e), T(a, b, e), T(-a, b, e), region.uv, 0xffffff);
    this.geo.quad(T(a, -b, -e), T(-a, -b, -e), T(-a, b, -e), T(a, b, -e), back.flip, 0xffffff);
  }
  /** two-sided text panel (both faces readable, e.g. shop lightbox) */
  both(x, y, z, w, h, ry, region, depth = 0.12) {
    const m = { uv: this.metal };
    box(this.geo, x, y, z, w, h, depth, 0xffffff, ry, { pz: { uv: region.uv }, nz: { uv: region.uv }, px: m, nx: m, py: m, ny: m });
  }

  build() {
    const tex = this.atlas.texture({ crop: true });
    const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5 });
    const mesh = this.geo.mesh(mat, { receive: false });
    return { mesh, mat };
  }
}
