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
