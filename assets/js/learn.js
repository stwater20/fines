// 交通學院：迷思翻牌 + 「罰多少？」測驗
import { VIOLATIONS } from './violations-data.js';

const fmt = (n) => n.toLocaleString('zh-TW');
const range = (v) => v.fine[0] === v.fine[1] ? `NT$ ${fmt(v.fine[0])}` : `NT$ ${fmt(v.fine[0])}–${fmt(v.fine[1])}`;
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- 迷思翻牌 ---------- */
document.querySelectorAll('.myth').forEach((card) => {
  const flip = (e) => {
    if (e.target.closest('a')) return;
    const on = card.classList.toggle('flipped');
    card.setAttribute('aria-pressed', String(on));
  };
  card.addEventListener('click', flip);
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(e); } });
});

/* ---------- 罰多少？ ---------- */
const RANKS = [
  [0, '三寶候選人', '對罰單金額毫無概念。建議先到晴空市，用遊戲裡的罰單繳點學費。'],
  [2, '路上新手', '有點感覺了，但荷包可能還是會痛。'],
  [4, '老練駕駛', '你很清楚違規的代價，相信你也開得很穩。'],
  [6, '交通部長', '全對！你對罰鍰的敏感度，連監理站都想挖角。'],
];
const app = document.getElementById('quiz-app');
const N = 6;
let qs = [], idx = 0, score = 0;
function reveal(element) {
  const rect = element.getBoundingClientRect();
  const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0;
  if (rect.top >= top && rect.bottom <= innerHeight - 12) return;
  element.scrollIntoView({
    block: rect.height > innerHeight - top - 24 ? 'start' : 'nearest',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
}

function start() {
  qs = shuffle(VIOLATIONS.slice()).slice(0, N);
  idx = 0; score = 0;
  render();
}

function render() {
  if (idx >= qs.length) return result();
  const v = qs[idx];
  const correct = range(v);
  const others = shuffle([...new Set(VIOLATIONS.filter(x => x !== v).map(range))].filter(r => r !== correct)).slice(0, 3);
  const opts = shuffle([correct, ...others]);
  app.innerHTML = `
    <div class="q-card r${v.rarity}">
      <div class="q-top"><span>Q${idx + 1} / ${qs.length}</span><span class="q-dots">${qs.map((_, k) => `<i class="${k < idx ? 'done' : k === idx ? 'cur' : ''}"></i>`).join('')}</span><span>得分 ${score}</span></div>
      <p class="q-cat">${v.categoryName} · ${'★'.repeat(v.rarity)}</p>
      <h3 class="q-name">${v.name}</h3>
      <p class="q-sum">${v.summary}</p>
      <p class="q-ask">法定罰鍰是多少？</p>
      <div class="q-opts">${opts.map((o, k) => `<button type="button" data-o="${o}"><b>${'ABCD'[k]}</b>${o}</button>`).join('')}</div>
      <div class="q-reveal" hidden></div>
    </div>`;
  app.querySelectorAll('[data-o]').forEach(b => b.addEventListener('click', () => answer(b, correct, v)));
  if (idx > 0) app.querySelector('.q-opts button')?.focus({ preventScroll: true });
}

function answer(btn, correct, v) {
  const ok = btn.dataset.o === correct;
  if (ok) score++;
  app.querySelectorAll('[data-o]').forEach(b => {
    b.disabled = true;
    if (b.dataset.o === correct) b.classList.add('right');
    else if (b === btn) b.classList.add('wrong');
  });
  const r = app.querySelector('.q-reveal');
  r.hidden = false;
  r.innerHTML = `<p class="q-verdict ${ok ? 'ok' : 'ng'}">${ok ? '答對了！' : '差一點！'}</p>
    <p>${v.name}依道路交通管理處罰條例 <b>${v.article}</b>，處 <b>${correct.replace('NT$ ', '新臺幣 ')} 元</b>罰鍰。${v.extra ? `${/^(另|可能另)/.test(v.extra) ? '' : '另'}${v.extra}。` : ''}</p>
    <div class="q-act"><a href="../violations/${v.slug}/">看完整解說 →</a><button type="button" class="btn-primary sm" data-act="next"><span>${idx < qs.length - 1 ? '下一題' : '看結果'}</span></button></div>`;
  r.querySelector('[data-act="next"]').focus({ preventScroll: true });
  reveal(r);
}

function result() {
  const [, title, text] = RANKS.filter(([n]) => score >= n).pop();
  app.innerHTML = `
    <div class="q-card q-result">
      <svg class="q-seal" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><use href="#seal"/></svg>
      <p class="q-cat">RESULT · 你的駕駛稱號</p>
      <h3 class="q-name">${title}</h3>
      <p class="q-score"><b>${score}</b> / ${qs.length}</p>
      <p class="q-sum">${text}</p>
      <div class="q-act center"><button type="button" class="btn-ghost sm" data-act="start">再測一次</button><a class="btn-primary sm" href="../play/"><span>去晴空市實戰</span></a></div>
    </div>`;
}

app?.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]');
  if (!a) return;
  if (a.dataset.act === 'start') start();
  else if (a.dataset.act === 'next') { idx++; render(); }
  else return;
  reveal(app);
});
