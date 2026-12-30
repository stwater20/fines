// Home only. Preserve direct links (including role, mode and map) and never
// load a scene only after the player selects its role and weather.
(() => {
  const picker = document.querySelector('.departure');
  const scene = document.querySelector('.hero .scene');
  const choices = [...picker.querySelectorAll('button')];
  const links = [...document.querySelectorAll('.hero nav a, .nav-play, #how a[href], .drive-btn')]
    .filter(a => /^(play|taipei)\//.test(a.getAttribute('href')));
  let selection, identity = 'car';
  function preview() {
    const src = selection.dataset[identity];
    const status = picker.querySelector('[role="status"]');
    status.textContent = '';
    if (scene.firstElementChild.getAttribute('src') === src) return;
    const subject = { car:'星燈夜市與紅色晴空小車', police:'星燈夜市前的巡邏警車', walk:'行人拿手機拍下人行道違停' };
    const frame = new Image(1920, 1200);
    frame.alt = selection.textContent.trim() + '的晴空市，' + subject[identity] + '，遊戲實景';
    // Rapid taps can finish loading out of order. Check both selectors.
    frame.onload = () => {
      if (selection.dataset[identity] === src) scene.replaceChildren(frame);
    };
    frame.onerror = () => {
      if (selection.dataset[identity] === src) status.textContent = '預覽載入失敗，仍會以選擇的場景出發。';
    };
    frame.src = src;
  }

  function select(choice) {
    if (choice === selection) return;
    selection = choice;
    const { time } = choice.dataset;
    for (const a of links) {
      const url = new URL(a.href);
      url.searchParams.set('time', time);
      a.href = url.href;
    }
    for (const b of choices) b.setAttribute('aria-pressed', String(choice === b));
    preview();
  }
  for (const b of choices) b.addEventListener('click', () => select(b));
  select(choices.find(b => b.getAttribute('aria-pressed') === 'true'));
  picker.hidden = false;
  const roles = document.querySelector('.identities');
  const tips = {
    car: ['準備好吃罰單了嗎？挑戰一路零罰單！', '自由探索', '單機暢遊晴空市'],
    police: ['開警車巡邏，每班找出 3 輛違規車。', '警察巡邏', '單機出勤・模擬開單'],
    walk: ['步行找出 3 輛違停車，用手機拍照檢舉。', '行人檢舉', '單機步行・拍下違停'],
  };
  const free = document.querySelector('.free-drive');
  const online = document.querySelector('.convoy-link');
  const taipei = document.querySelector('.taipei-drive');
  const choose = role => {
    for (const b of roles.children) b.setAttribute('aria-pressed', b.dataset.role === role);
    identity = role;
    const [tip, title, intro] = tips[role];
    document.querySelector('.hero .lead').textContent = tip;
    free.querySelector('strong').textContent = title;
    free.querySelector('span').textContent = intro;
    online.querySelector('span').textContent = { car:'公開地圖・即時罰單榜', police:'開警車・公開巡邏', walk:'一起步行找違停' }[role];
    const cityUrl = new URL(taipei.href);
    if (role === 'police') cityUrl.searchParams.set('role', role);
    else cityUrl.searchParams.delete('role');
    taipei.href = cityUrl.href;
    taipei.querySelector('span').textContent = role === 'police' ? '開警車巡邏信義區' : '坐上駕駛座逛信義區';
    for (const link of [free, online, ...document.querySelectorAll('.nav-play, .drive-btn')]) {
      const url = new URL(link.href);
      if (role === 'car') url.searchParams.delete('role');
      else url.searchParams.set('role', role);
      link.href = url.href;
    }
    preview();
  };
  for (const b of roles.children) b.onclick = () => choose(b.dataset.role);
  document.querySelector('.hero').classList.add('has-picker');
})();
