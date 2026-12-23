// 排行榜 /ranking/：從這台裝置的遊戲存檔讀出白天、夜晚、雨天的罰單與檢舉，畫成和官方資料同樣的排行。
import { BY_SLUG } from './violations-data.js';
import { CONDITIONS, rankOf, totalOf, untimed } from './game/conditions.js';

let save = null;
try { save = JSON.parse(localStorage.getItem('fines.save.v1')); } catch { /* 沒有存檔或瀏覽器不允許讀取 */ }

const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

for (const { id, name } of CONDITIONS) {
  const box = document.querySelector(`.rk-mine[data-when="${id}"]`);
  const got = rankOf(save, id, 'got').filter(([slug]) => BY_SLUG[slug]).slice(0, 5), seen = rankOf(save, id, 'seen').slice(0, 3);
  box.replaceChildren();
  if (got.length) {
    const list = node('ol', 'rk-list'), all = totalOf(save, id, 'got');
    for (const [slug, n] of got) {
      const li = node('li'), b = node('b'), a = node('a', '', BY_SLUG[slug].name), v = node('span', 'rk-n', `${n} 張`), bar = node('i');
      a.href = `../violations/${slug}/`;
      b.append(a); v.append(node('small', '', `${Math.round(n / all * 100)}%`));
      bar.style.setProperty('--w', `${n / got[0][1] * 100}%`);
      li.append(b, v, bar); list.append(li);
    }
    box.append(list);
  } else box.append(node('p', 'rk-none', `${name}還沒收過罰單。`));
  if (seen.length) {
    const more = node('div', 'rk-more'), ul = node('ul');
    for (const [what, n] of seen) { const li = node('li'); li.append(node('b', '', what), node('em', '', `${n} 次`)); ul.append(li); }
    more.append(node('h4', '', '你檢舉過的'), ul);
    box.append(more);
  }
}

const totals = CONDITIONS.map(c => [c.name, totalOf(save, c.id, 'got')]), most = [...totals].sort((a, b) => b[1] - a[1])[0], old = untimed(save);
const sum = document.getElementById('mine-sum');
if (most[1]) sum.prepend(`你在${most[0]}收到最多罰單，共 ${most[1]} 張。`);
if (old) sum.append(`另有 ${old} 張是加入這項統計之前收到的，沒有時段紀錄。`);
