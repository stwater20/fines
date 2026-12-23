// Ticket cards as pictures: drawn on a canvas in the browser, then saved or handed to the system's share sheet.
// Nothing is uploaded, and every card says that it comes from a game.
const W = 1080, H = 1350;
const SANS = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const TONE = { 3: ['#1b5fd6', '#dfeafc', '普通'], 4: ['#7a47bd', '#efe5fb', '稀有'], 5: ['#d99400', '#fff1c9', '傳說'] };

/** break text into lines that fit; CJK breaks anywhere, but never before closing punctuation */
export function wrapText(measure, str, max, lines = 3) {
  const out = []; let line = '';
  for (const ch of str) {
    if (line && measure(line + ch) > max && !/[，。、；：！？」）]/.test(ch)) { out.push(line); line = ''; }
    line += ch;
  }
  if (line) out.push(line);
  if (out.length <= lines) return out;
  const cut = out.slice(0, lines);
  while (measure(cut[lines - 1] + '…') > max) cut[lines - 1] = cut[lines - 1].slice(0, -1);
  cut[lines - 1] = cut[lines - 1].replace(/[，、；：]$/, '') + '…';
  return cut;
}

const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

/** ticket: { v, charge, place, time, tags } */
export async function ticketCard({ v, charge, place, time }) {
  await Promise.all([document.fonts?.load(`900 80px "Noto Sans TC"`, v.name), document.fonts?.load(`500 30px "Noto Sans TC"`, v.summary)]).catch(() => {});
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), [ink, tint, rank] = TONE[v.rarity] || TONE[3];
  const put = (str, x, y, size, color, weight = 700, align = 'left', max = 0) => {
    g.textAlign = align; g.fillStyle = color; g.font = `${weight} ${size}px ${SANS}`;
    while (max && g.measureText(str).width > max && size > 20) g.font = `${weight} ${size -= 2}px ${SANS}`;
    g.fillText(str, x, y); return g.measureText(str).width;
  };
  g.textBaseline = 'alphabetic';
  // backdrop: asphalt with a signal-yellow edge
  g.fillStyle = '#1b2333'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffc21a'; g.fillRect(0, 0, W, 18);
  put('罰單物語', 72, 108, 52, '#ffffff', 900); put('FINES', 292, 108, 34, '#ffc21a', 800);
  put('我在晴空市收到一張罰單', W - 72, 104, 30, '#c9d6ea', 500, 'right');
  // card
  const x = 72, y = 156, w = W - 144, h = 985;
  g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 50; g.shadowOffsetY = 20; g.fillStyle = '#fffdf6'; round(g, x, y, w, h, 34); g.fill(); g.restore();
  g.save(); round(g, x, y, w, h, 34); g.clip();
  g.fillStyle = ink; g.fillRect(x, y, w, 84); g.fillStyle = tint; g.fillRect(x, y + 84, w, 350);
  g.restore();
  put('遊戲模擬舉發單', x + 44, y + 56, 34, '#ffffff', 800); put(`${'★'.repeat(v.rarity)}  ${rank}`, x + w - 44, y + 56, 32, '#ffffff', 700, 'right');
  g.font = `900 78px ${SANS}`;
  const name = wrapText(s => g.measureText(s).width, v.name, w - 300, 2);
  name.forEach((s, k) => put(s, x + 44, y + 190 + k * 92, 78, '#14213d', 900));
  put(`道路交通管理處罰條例 ${v.article}`, x + 44, y + 396, 30, '#3d4b68', 600, 'left', w - 88);
  // seal
  g.save(); g.translate(x + w - 142, y + 226); g.rotate(-0.2); g.globalAlpha = 0.9; g.strokeStyle = '#c9302c'; g.lineWidth = 9; round(g, -80, -80, 160, 160, 26); g.stroke(); put('罰', 0, 40, 112, '#c9302c', 900, 'center'); g.restore();
  put('遊戲模擬罰鍰', x + 44, y + 498, 30, '#5b6780', 600);
  const nt = put('NT$', x + 44, y + 604, 52, '#14213d', 800); put(charge.toLocaleString('zh-TW'), x + 58 + nt, y + 606, 112, '#c9302c', 900);
  const [lo, hi] = v.fine.map(n => n.toLocaleString('zh-TW'));
  put(`法定範圍 ${lo === hi ? lo : `${lo}–${hi}`} 元`, x + 44, y + 660, 30, '#3d4b68', 500);
  g.strokeStyle = '#d5dbe6'; g.lineWidth = 3; g.setLineDash([12, 12]); g.beginPath(); g.moveTo(x + 44, y + 700); g.lineTo(x + w - 44, y + 700); g.stroke(); g.setLineDash([]);
  const para = (str, top, weight, color) => { g.font = `${weight} 30px ${SANS}`; wrapText(s => g.measureText(s).width, str, w - 88, 2).forEach((s, k) => put(s, x + 44, y + top + k * 44, 30, color, weight)); };
  para(v.summary, 752, 500, '#3d4b68');
  if (v.remind) para(v.remind, 852, 700, ink === TONE[5][0] ? '#8a5a00' : ink);
  put(`${place} · ${time}`, x + 44, y + h - 28, 28, '#5b6780', 500, 'left', w - 88);
  put('這是遊戲畫面，不是真的罰單', W / 2, 1202, 40, '#ffc21a', 800, 'center');
  put('邊玩邊認識台灣的交通規則', W / 2, 1254, 32, '#c9d6ea', 500, 'center');
  put('fines.sectools.tw', W / 2, 1308, 34, '#ffffff', 700, 'center');
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
}

export const fileName = (v) => `fines-${v.slug}.png`;
/** can this browser hand a picture to another app? */
export function canShare() {
  try { return !!navigator.canShare?.({ files: [new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' })] }); } catch { return false; }
}
export function saveImage(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
/** opens the share sheet; resolves false if the player closed it */
export async function shareImage(blob, v) {
  const data = { files: [new File([blob], fileName(v), { type: 'image/png' })], title: `罰單物語：${v.name}`, text: `我在「罰單物語」收到「${v.name}」的遊戲罰單。https://fines.sectools.tw/violations/${v.slug}/` };
  try { await navigator.share(data); return true; } catch (e) { if (e.name === 'AbortError') return false; throw e; }
}
