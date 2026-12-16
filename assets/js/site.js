// 罰單物語 site-wide helpers (loaded with defer on every site page).
// GitHub 按星星：從 GitHub API 取星星數，快取 6 小時；失敗或 0 顆時只顯示按鈕本身。
(() => {
  const btns = document.querySelectorAll('[data-gh-repo]');
  if (!btns.length) return;
  const repo = btns[0].dataset.ghRepo;
  const KEY = 'fines.ghstars';
  const TTL = 6 * 3600 * 1000;
  const show = (n) => {
    if (!(n > 0)) return;
    const txt = n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n);
    btns.forEach((b) => {
      const el = b.querySelector('.gh-n');
      if (!el) return;
      el.querySelector('b').textContent = txt;
      el.hidden = false;
      b.setAttribute('aria-label', `到 GitHub 為罰單物語按星星（目前 ${n} 顆星）`);
    });
  };
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { /* private mode */ }
  if (cached && cached.repo === repo) show(cached.n);
  if (cached && cached.repo === repo && Date.now() - cached.t < TTL) return;
  fetch(`https://api.github.com/repos/${repo}`, { headers: { Accept: 'application/vnd.github+json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j || typeof j.stargazers_count !== 'number') return;
      show(j.stargazers_count);
      try { localStorage.setItem(KEY, JSON.stringify({ repo, n: j.stargazers_count, t: Date.now() })); } catch (_) { /* ignore */ }
    })
    .catch(() => {});
})();

(() => {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.querySelector('#main-nav');
  if (!toggle || !nav) return;
  toggle.hidden = false;
  const close = () => toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', toggle.getAttribute('aria-expanded') !== 'true');
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || toggle.getAttribute('aria-expanded') !== 'true') return;
    close();
    toggle.focus();
  });
  document.addEventListener('click', event => { if (!toggle.contains(event.target)) close(); });
  document.addEventListener('focusin', event => {
    if (event.target !== toggle && !nav.contains(event.target)) close();
  });
})();

(() => {
  const hero = document.querySelector('.home .hero');
  if (!hero) return;
  const toggle = hero.querySelector('.motion-toggle');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const syncMotion = () => { toggle.hidden = preference.matches; };
  syncMotion();
  preference.addEventListener('change', syncMotion);
  toggle.addEventListener('click', () => {
    const paused = hero.classList.toggle('paused');
    const label = paused ? '播放動畫' : '暫停動畫';
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    toggle.querySelector('path').setAttribute('d', paused ? 'M6 4L20 12L6 20Z' : 'M6 4h4v16H6zm8 0h4v16h-4z');
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => hero.classList.toggle('offscreen', !entry.isIntersecting)).observe(hero);
  }

  const guide = document.querySelector('#how');
  const dialog = document.createElement('dialog');
  if (!guide || !dialog.showModal) return;
  dialog.id = guide.id;
  dialog.setAttribute('aria-labelledby', 'how-title');
  dialog.append(...guide.childNodes);
  guide.replaceWith(dialog);
  const close = dialog.querySelector('.close-how');
  const modes = dialog.querySelector('.modes');
  close.hidden = modes.hidden = false;
  const select = id => {
    for (const button of modes.querySelectorAll('button')) {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      panel.hidden = panel.id !== id;
      button.setAttribute('aria-pressed', !panel.hidden);
    }
  };
  modes.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => select(button.getAttribute('aria-controls')));
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  const open = () => {
    select(matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard');
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  document.querySelector('[data-how]').addEventListener('click', event => {
    event.preventDefault();
    open();
  });
  if (location.hash === '#how') open();
})();

// Search the existing cards in place, including colloquial aliases from violations_data.py.
(() => {
  const finder = document.querySelector('.finder');
  if (!finder) return;
  const field = finder.querySelector('input');
  const filter = finder.querySelector('button');
  const status = finder.querySelector('[role="status"]');
  const groups = [...document.querySelectorAll('.vgroup[id]')];
  const chips = document.querySelector('.chips');
  const table = document.querySelector('.vgroup:not([id])');
  const normalize = text => text.normalize('NFKC').replace(/\s/g, '');
  const cards = [...document.querySelectorAll('.vcard[data-slug]')].map(el => ({
    el, keywords: normalize(el.textContent + el.dataset.aliases)
  }));

  function update() {
    const query = normalize(field.value);
    const collected = filter.getAttribute('aria-pressed') === 'true';
    chips.hidden = table.hidden = collected || !!query;
    let count = 0;
    for (const { el, keywords } of cards) {
      el.hidden = !keywords.includes(query) || (collected && !el.classList.contains('collected'));
      if (!el.hidden) count++;
    }
    for (const group of groups) {
      const visible = group.querySelectorAll('.vcard:not([hidden])').length;
      group.hidden = visible === 0;
      group.querySelector('h2 small').textContent = visible + ' 項';
    }
    status.textContent = count === cards.length ? '' : count ? `找到 ${count} 種違規`
      : collected && !query ? '尚未在這個瀏覽器收集罰單。再點一次「遊戲收藏」查看全部。'
        : '找不到符合的違規，請換個關鍵字或清除篩選。';
  }

  function sync() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem('fines.save.v1'))?.collected; }
    catch { /* The full index remains available when storage is disabled. */ }
    let count = 0;
    for (const { el } of cards) {
      const got = saved?.[el.dataset.slug] > 0;
      el.classList.toggle('collected', got);
      if (got) count++;
    }
    filter.querySelector('b').textContent = `${count}/${cards.length}`;
    update();
  }

  finder.hidden = false;
  field.addEventListener('input', update);
  filter.addEventListener('click', () => {
    filter.setAttribute('aria-pressed', filter.getAttribute('aria-pressed') !== 'true');
    update();
  });
  window.addEventListener('pageshow', sync);
  window.addEventListener('storage', e => { if (!e.key || e.key === 'fines.save.v1') sync(); });
  sync();
})();

(() => {
  const picker = document.querySelector('.view-picker');
  if (!picker) return;
  const image = document.querySelector('.game-still');
  const captions = { game: '白天的晴空市', night: '夜晚的晴空市', garage: '車庫與車輛選擇' };
  picker.hidden = false;
  for (const button of picker.querySelectorAll('button')) {
    button.addEventListener('click', () => {
      const id = button.dataset.shot;
      image.src = 'docs/screenshots/' + id + '.jpg';
      image.alt = captions[id] + '遊戲畫面';
      for (const choice of picker.children) choice.setAttribute('aria-pressed', String(choice === button));
    });
  }
})();
