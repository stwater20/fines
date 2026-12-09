// 罰單物語 交通數據 /stats/ — tiny SVG chart renderer.
// Each <figure class="chart" data-chart="ID"> has a <script type="application/json" id="cd-ID"> spec.
// Charts are drawn at the container's real pixel width (crisp text on phones), redrawn on resize,
// and carry a hover / keyboard tooltip. Every value is also in the figure's <details> table.
const NS = 'http://www.w3.org/2000/svg';
const INK = '#3A2A1F', INK2 = '#6B5444', GRID = 'rgba(138,90,53,.16)', SURF = '#FFFDF8';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let reduce = reduceMotion;              // also true while redrawing on resize (no replayed animation)

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};
const fmt = (v, unit = '') => (v == null ? '—' : Number(v).toLocaleString('zh-TW', { maximumFractionDigits: 1 }) + unit);
const compact = (v) => {
  const a = Math.abs(v);
  if (a >= 1e8) return +(v / 1e8).toFixed(1) + '億';
  if (a >= 1e4) return (+(v / 1e4).toFixed(a >= 1e5 ? 0 : 1)).toLocaleString('zh-TW') + '萬';
  return v.toLocaleString('zh-TW');
};
function niceMax(max, ticks = 4) {
  if (max <= 0) return { top: 1, step: 1 };
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  return { top: Math.ceil(max / step) * step, step };
}

// ---------------------------------------------------------------- tooltip (one per page)
const tip = document.createElement('div');
tip.className = 'chart-tip';
tip.setAttribute('role', 'status');
tip.hidden = true;
document.body.appendChild(tip);
function showTip(x, y, head, rows) {
  tip.replaceChildren();
  const h = document.createElement('div');
  h.className = 'tt-h';
  h.textContent = head;
  tip.appendChild(h);
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = 'tt-r';
    if (r.color) {
      const k = document.createElement('i');
      k.style.background = r.color;
      row.appendChild(k);
    }
    const v = document.createElement('b');
    v.textContent = r.value;
    row.appendChild(v);
    if (r.label) {
      const l = document.createElement('span');
      l.textContent = r.label;
      row.appendChild(l);
    }
    tip.appendChild(row);
  }
  tip.hidden = false;
  const w = tip.offsetWidth, hh = tip.offsetHeight;
  let left = x + 14, top = y - hh - 12;
  if (left + w > innerWidth - 8) left = x - w - 14;
  if (left < 8) left = 8;
  if (top < 8) top = y + 18;
  tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}
const hideTip = () => { tip.hidden = true; };
addEventListener('scroll', hideTip, { passive: true });

// ---------------------------------------------------------------- line / column over years
function drawYears(box, spec) {
  const W = box.clientWidth;
  const narrow = W < 520;
  const H = spec.height || (narrow ? 230 : 290);
  const multi = spec.series.length > 1 && spec.type === 'line';
  const m = { t: 22, r: multi ? (narrow ? 86 : 104) : (narrow ? 54 : 76), b: 30, l: narrow ? 42 : 56 };
  const xs = spec.x;
  const series = spec.series;
  const all = series.flatMap((s) => s.values.filter((v) => v != null));
  const { top, step } = niceMax(Math.max(...all) * 1.04);
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const n = xs.length;
  const isCol = spec.type === 'col';
  const band = iw / n;
  const X = (i) => m.l + (isCol ? band * (i + 0.5) : (n === 1 ? iw / 2 : (iw * i) / (n - 1)));
  const Y = (v) => m.t + ih - (v / top) * ih;

  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', 'aria-hidden': 'true' });
  // grid + y ticks
  for (let v = 0; v <= top + 1e-9; v += step) {
    const y = Math.round(Y(v)) + 0.5;
    el('line', { x1: m.l, x2: W - m.r + (isCol ? 0 : 6), y1: y, y2: y, stroke: GRID, 'stroke-width': 1 }, svg);
    const t = el('text', { x: m.l - 8, y, 'text-anchor': 'end', 'dominant-baseline': 'central', class: 'ax' }, svg);
    t.textContent = compact(v);
  }
  // x labels (thin out on narrow screens)
  const every = n > 8 && narrow ? 2 : 1;
  xs.forEach((x, i) => {
    if ((n - 1 - i) % every) return;
    const t = el('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', class: 'ax' }, svg);
    t.textContent = spec.xFmt ? spec.xFmt.replace('{}', x) : x;
  });
  // annotations (vertical marker + label)
  for (const a of spec.notes || []) {
    const i = xs.indexOf(a.x);
    if (i < 0) continue;
    const ax = Math.round(X(i)) + 0.5;
    el('line', { x1: ax, x2: ax, y1: m.t - 4, y2: m.t + ih, stroke: 'rgba(94,59,34,.42)', 'stroke-width': 1 }, svg);
    const t = el('text', { x: ax + (a.side === 'left' ? -8 : 8), y: m.t + (isCol ? ih * 0.28 : 6), 'text-anchor': a.side === 'left' ? 'end' : 'start', class: 'note' }, svg);
    t.textContent = a.label;
  }
  if (isCol) {
    const s = series[0];
    const bw = Math.min(24, band * 0.62);
    s.values.forEach((v, i) => {
      if (v == null) return;
      const x = X(i) - bw / 2, y = Y(v), h = m.t + ih - y;
      const r = Math.min(4, h);
      const hl = spec.highlight === xs[i] || (spec.highlight === 'last' && i === n - 1);
      el('path', {
        d: `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${y + h}Z`,
        fill: hl ? (s.hl || s.color) : s.color, opacity: hl || !spec.highlight ? 1 : 0.55, class: 'mk',
      }, svg);
    });
    // label the max and the last column only
    const vals = s.values.map((v) => v ?? -Infinity);
    const iMax = vals.indexOf(Math.max(...vals));
    for (const i of new Set([iMax, n - 1])) {
      if (s.values[i] == null) continue;
      const t = el('text', { x: X(i), y: Y(s.values[i]) - 7, 'text-anchor': 'middle', class: 'val' }, svg);
      t.textContent = compact(s.values[i]);
    }
  } else {
    series.forEach((s) => {
      const pts = s.values.map((v, i) => (v == null ? null : [X(i), Y(v)]));
      let d = '';
      let pen = false;
      pts.forEach((p) => { if (!p) { pen = false; return; } d += (pen ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); pen = true; });
      if (series.length === 1) {
        const first = pts.findIndex(Boolean);
        const last = pts.length - 1 - [...pts].reverse().findIndex(Boolean);
        el('path', { d: `${d}L${pts[last][0]},${m.t + ih}L${pts[first][0]},${m.t + ih}Z`, fill: s.color, opacity: 0.1 }, svg);
      }
      const path = el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
      if (!reduce) {
        const len = path.getTotalLength ? path.getTotalLength() : 0;
        if (len) { path.style.strokeDasharray = len; path.style.strokeDashoffset = len; path.getBoundingClientRect(); path.style.transition = 'stroke-dashoffset 1.1s cubic-bezier(.3,.7,.2,1)'; requestAnimationFrame(() => { path.style.strokeDashoffset = 0; }); }
      }
      // end dot + end label
      const li = s.values.length - 1 - [...s.values].reverse().findIndex((v) => v != null);
      el('circle', { cx: X(li), cy: Y(s.values[li]), r: 4.5, fill: s.color, stroke: SURF, 'stroke-width': 2 }, svg);
      const t = el('text', { x: X(li) + 9, y: Y(s.values[li]) + (s.dy || 0), 'dominant-baseline': 'central', class: 'val' }, svg);
      t.textContent = compact(s.values[li]);
      if (multi && s.short) {   // direct label: value + short name on one line, beside the end dot
        const t2 = el('tspan', { class: 'ax', dx: 5 }, t);
        t2.textContent = s.short;
      }
      // extreme (peak) label for single series
      if (series.length === 1 && spec.peak !== false) {
        const vals = s.values.map((v) => v ?? -Infinity);
        const pi = vals.indexOf(Math.max(...vals));
        if (pi !== li && pi > 0) {
          el('circle', { cx: X(pi), cy: Y(s.values[pi]), r: 4, fill: s.color, stroke: SURF, 'stroke-width': 2 }, svg);
          const tp = el('text', { x: X(pi), y: Y(s.values[pi]) - 11, 'text-anchor': 'middle', class: 'val' }, svg);
          tp.textContent = compact(s.values[pi]);
        }
      }
    });
  }
  // hover layer: crosshair snaps to nearest year
  const cross = el('line', { y1: m.t, y2: m.t + ih, stroke: 'rgba(58,42,31,.35)', 'stroke-width': 1, visibility: 'hidden' }, svg);
  const dots = isCol ? [] : series.map((s) => el('circle', { r: 5, fill: s.color, stroke: SURF, 'stroke-width': 2, visibility: 'hidden' }, svg));
  const hit = el('rect', { x: m.l - band / 2, y: 0, width: iw + band, height: H, fill: 'transparent', class: 'hit' }, svg);
  const pick = (clientX) => {
    const r = svg.getBoundingClientRect();
    const px = clientX - r.left;
    let best = 0, bd = Infinity;
    xs.forEach((_, i) => { const d = Math.abs(X(i) - px); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const show = (i, cx, cy) => {
    const x = X(i);
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', isCol ? 'hidden' : 'visible');
    dots.forEach((d, k) => { const v = series[k].values[i]; if (v == null) { d.setAttribute('visibility', 'hidden'); return; } d.setAttribute('cx', x); d.setAttribute('cy', Y(v)); d.setAttribute('visibility', 'visible'); });
    svg.querySelectorAll('.mk').forEach((b, k) => b.classList.toggle('on', k === i));
    showTip(cx, cy, (spec.xFmt ? spec.xFmt.replace('{}', xs[i]) : xs[i]) + (spec.xSuffix || ''),
      series.map((s) => ({ color: series.length > 1 ? s.color : null, value: fmt(s.values[i], spec.unit), label: series.length > 1 ? s.name : '' })));
  };
  const clear = () => { cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); svg.querySelectorAll('.mk.on').forEach((b) => b.classList.remove('on')); hideTip(); };
  hit.addEventListener('pointermove', (ev) => show(pick(ev.clientX), ev.clientX, ev.clientY));
  hit.addEventListener('pointerdown', (ev) => show(pick(ev.clientX), ev.clientX, ev.clientY));
  hit.addEventListener('pointerleave', clear);
  // keyboard: the plot box is focusable; ←/→ step through years
  let ki = n - 1;
  box.onkeydown = (ev) => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    ev.preventDefault();
    ki = Math.max(0, Math.min(n - 1, ki + (ev.key === 'ArrowRight' ? 1 : -1)));
    const r = svg.getBoundingClientRect();
    const v = series[0].values[ki];
    show(ki, r.left + X(ki), r.top + (v == null ? m.t : Y(v)));
  };
  box.onfocus = () => { const r = svg.getBoundingClientRect(); const v = series[0].values[ki]; show(ki, r.left + X(ki), r.top + (v == null ? m.t : Y(v))); };
  box.onblur = clear;
  return svg;
}

// ---------------------------------------------------------------- horizontal ranked bars
function drawBars(box, spec) {
  const W = box.clientWidth;
  const narrow = W < 520;
  const rows = spec.rows;                       // [{label, value, hl?}]
  // wide: label column on the left; narrow: label sits above its bar so long names never clip
  const rowH = narrow ? 48 : 34;
  const labW = narrow ? 0 : Math.min(190, Math.max(...rows.map((r) => r.label.length)) * 14.5 + 14);
  const m = { t: 6, r: narrow ? 56 : 84, b: 6, l: labW };
  const H = m.t + m.b + rows.length * rowH;
  const iw = W - m.l - m.r;
  const max = Math.max(...rows.map((r) => r.value));
  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', 'aria-hidden': 'true' });
  if (!narrow) el('line', { x1: m.l + 0.5, x2: m.l + 0.5, y1: m.t, y2: H - m.b, stroke: 'rgba(94,59,34,.4)', 'stroke-width': 1 }, svg);
  const marks = [];
  rows.forEach((r, i) => {
    const bh = narrow ? 14 : 18;
    const y = narrow ? m.t + i * rowH + 30 + bh / 2 : m.t + i * rowH + rowH / 2;
    const w = Math.max(2, (r.value / max) * iw);
    const lab = narrow
      ? el('text', { x: 1, y: m.t + i * rowH + 15, 'dominant-baseline': 'central', class: r.hl ? 'lab hl' : 'lab' }, svg)
      : el('text', { x: m.l - 10, y, 'text-anchor': 'end', 'dominant-baseline': 'central', class: r.hl ? 'lab hl' : 'lab' }, svg);
    lab.textContent = r.label;
    const rr = Math.min(4, w);
    const x0 = m.l + (narrow ? 0 : 1), y0 = y - bh / 2;
    const color = r.hl ? (spec.hl || spec.color) : spec.color;
    const p = el('path', {
      d: `M${x0},${y0}H${x0 + w - rr}Q${x0 + w},${y0} ${x0 + w},${y0 + rr}V${y0 + bh - rr}Q${x0 + w},${y0 + bh} ${x0 + w - rr},${y0 + bh}H${x0}Z`,
      fill: color, opacity: spec.anyHl && !r.hl ? 0.5 : 1, class: 'mk',
    }, svg);
    if (!reduce) { p.style.transformOrigin = `${x0}px ${y}px`; p.style.transform = 'scaleX(0)'; p.style.transition = `transform .8s cubic-bezier(.3,.7,.2,1) ${i * 40}ms`; requestAnimationFrame(() => requestAnimationFrame(() => { p.style.transform = 'none'; })); }
    const v = el('text', { x: x0 + w + 8, y, 'dominant-baseline': 'central', class: 'val' }, svg);
    v.textContent = spec.share ? r.share : compact(r.value);
    const hit = el('rect', { x: 0, y: m.t + i * rowH, width: W, height: rowH, fill: 'transparent', class: 'hit' }, svg);
    const show = (cx, cy) => {
      marks.forEach((q, k) => q.classList.toggle('on', k === i));
      showTip(cx, cy, r.label, [{ value: fmt(r.value, spec.unit), label: r.share ? `占 ${r.share}` : '' }]);
    };
    hit.addEventListener('pointermove', (ev) => show(ev.clientX, ev.clientY));
    hit.addEventListener('pointerdown', (ev) => show(ev.clientX, ev.clientY));
    hit.addEventListener('pointerleave', () => { p.classList.remove('on'); hideTip(); });
    marks.push(p);
  });
  return svg;
}

// ---------------------------------------------------------------- mount
const DRAW = { line: drawYears, col: drawYears, bars: drawBars };
const figs = [...document.querySelectorAll('[data-chart]')];
function render(fig) {
  const spec = JSON.parse(document.getElementById('cd-' + fig.dataset.chart).textContent);
  const box = fig.querySelector('.chart-plot');
  const svg = DRAW[spec.type](box, spec);
  box.replaceChildren(svg);
  fig.classList.add('drawn');
}
const io = new IntersectionObserver((ents) => {
  for (const en of ents) if (en.isIntersecting) { io.unobserve(en.target); render(en.target); en.target._w = en.target.clientWidth; }
}, { rootMargin: '120px' });
figs.forEach((f) => io.observe(f));
let rt;
addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(() => {
    reduce = true;
    figs.forEach((f) => { if (f.classList.contains('drawn') && f._w !== f.clientWidth) { f._w = f.clientWidth; render(f); } });
    reduce = reduceMotion;
  }, 150);
});
