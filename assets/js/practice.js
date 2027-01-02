// All questions and diagrams are local. Sharing transmits a route and seed, never answers.
function sequence(seed) {
  let n = seed >>> 0;
  return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function shuffled(items, random) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function makePaper(bank, role, seed) {
  if (role !== 'car' && role !== 'scooter') throw Error('未知車種');
  const random = sequence(seed);
  const draw = (group, count) => shuffled(Object.keys(bank).filter(k => bank[k].role === group), random).slice(0, count);
  const ids = shuffled([...draw(role, 4), ...draw('both', 6)], random);
  return ids.map(id => ({ id, order: shuffled([0, 1, 2], random) }));
}

export const dialTasks = {
  speed: [
    { where:'第一段', ask:'外側車道，車流順暢。依標誌設定合適車速。', low:60, high:100, start:55 },
    { where:'前方降速', ask:'前方速限改變了。進入新路段前，先設定合適車速。', low:60, high:80, start:95 },
  ],
  gap: [
    { where:'壅塞停車', ask:'雪隧內因壅塞而停車。至少要和前車相隔多遠？', low:20, start:10 },
    { where:'小型車', ask:'車流恢復，現在開小型車正常行駛。至少需留多遠？', low:50, start:35 },
    { where:'大型車', ask:'換成獲准通行的大型車正常行駛。至少需留多遠？', low:100, start:70 },
  ],
};
export function judgeDial(kind, step, value) {
  const task = dialTasks[kind][step];
  if (kind === 'gap') {
    const short = value < task.low;
    return { ok:!short, note:`你留了 ${value} 公尺，${task.where}至少需 ${task.low} 公尺。` +
      (short ? `還差 ${task.low-value} 公尺。` : '實際駕駛可依路況增加距離。') };
  }
  const ok = value >= task.low && value <= task.high;
  return { ok, note:`設定 ${value} km/h，標誌範圍 ${task.low}–${task.high} km/h。` +
    (ok ? '通過。' : value > task.high ? '超過最高速限。' : '低於最低速限。') };
}

// Constant initial velocity, then uniform braking. World units are metres
// and seconds. Position is evaluated against elapsed time, not frame count.
export function streetFrame(kind, t, brakingAt = null, warning = 1) {
  const signal = kind === 'signal', v = signal ? 10 : 8, decel = signal ? 4 : 3.6;
  const coast = Math.min(t, brakingAt ?? t);
  const braking = Math.min(v / decel, t - coast);
  const distance = 38 - v * (coast + braking) + decel * braking * braking / 2;
  const stopped = braking >= v / decel;
  return { distance, stopped, failed:distance < -1e-8, speed:Math.round((v - braking * decel)*3.6),
    light:t < warning ? '綠燈' : t < warning + 2.1 ? '黃燈' : '紅燈',
    crossing:Math.min(1, t / 5.6) };
}

const extra = {
  question:'警方的初步分析研判表列出雙方可能的肇因。從這張表能直接認定賠償比例嗎？',
  choices:['不能，應綜合現場資料與其他事證釐清', '只要雙方都有列出就各付一半', '名字排第一的一方負全部責任'],
  note:'初步分析可作為參考。實際責任須依個案事證釐清，不能靠表上順序或違規項目推算比例。'
};
const turnSteps = [
  { question:'面向畫面上方，直行綠燈亮起。路口設有兩段式左轉標誌，你往哪裡走？',
    choices:['直行進入右前方待轉區', '直接左轉穿越對向車道', '向左逆向駛入待轉區'],
    note:'依原方向的通行號誌直行，進入右前方待轉區。' },
  { question:'已在待轉區轉向左方，新方向仍是紅燈。現在呢？',
    choices:['留在待轉區等候', '跟著原本方向的綠燈走', '先跨過停止線等候'],
    note:'進入待轉區後，依新方向的號誌等候。' },
  { question:'新方向直行綠燈亮起，行人已通過。下一步呢？',
    choices:['確認路口安全後向前直行', '原地迴轉回到來車道', '騎上人行道繞過路口'],
    note:'確認新方向允許直行，也要留意行人和轉彎車。' },
];

function car(x, y, color, id='') {
  return `<g ${id ? `id="${id}"` : ''} transform="translate(${x} ${y})">
    <rect x="-11" y="2" width="26" height="45" rx="8" fill="#0c1821" opacity=".6"/>
    <rect x="-12" width="24" height="45" rx="7" fill="${color}" stroke="#172233" stroke-width="1.5"/>
    <path fill="#18344a" d="M-10 10 Q0 8 10 10L8 17H-8ZM-9 31H9L10 36H-10Z"/>
    <path fill="#fff" opacity=".36" d="M-8 11L8 10L-2 15H-7ZM-8 19H8L-5 29H-8Z"/>
    <path stroke="#fffbd6" stroke-width="3" d="M-9 4h6m6 0h6"/><path stroke="#dd403a" stroke-width="3" d="M-9 41h6m6 0h6"/>
    <path stroke="${color}" stroke-width="3" d="M-15 15h4m22 0h4"/>
  </g>`;
}

const stripes = (x, y, w, h, n, interval) => Array.from({length:n}, (_, i) =>
  `<rect x="${x + i * interval}" y="${y}" width="${w}" height="${h}"/>`).join('');
function road(inner) {
  return `<svg viewBox="0 0 400 265" width="400" height="265" aria-hidden="true" class="pr-map">
    <defs><pattern id="pavers" width="20" height="12" patternUnits="userSpaceOnUse"><rect width="20" height="12" fill="#9fa8a4"/><path d="M0 0H20V12" stroke="#c5cdca" fill="none"/></pattern>
    <pattern id="reflector" width="15" height="45" patternUnits="userSpaceOnUse"><rect width="15" height="45" fill="#222834"/><rect x="3" y="4" width="9" height="5" fill="#ffe062"/></pattern>
    </defs>
    <rect width="400" height="265" fill="url(#pavers)"/>
    <rect x="101" width="198" height="265" fill="#fefefa"/>
    <rect x="105" width="190" height="265" fill="#47505a"/>
    <path stroke="#3c444a" stroke-width="11" d="M130 0V265M168 0V265M229 0V265M266 0V265"/>
    ${inner}
  </svg>`;
}

function lamp(x, y) {
  return `<g transform="translate(${x} ${y})"><rect width="46" height="107" rx="10" fill="#11212b" stroke="#ebf3f5" stroke-width="2"/>
  ${[0,1,2].map(i=>`<circle cx="23" cy="${22+i*31}" r="12" fill="#47515d" stroke="#080f17" id="pr-light-${i}"/>`).join('')}</g>`;
}
function showLight(value) {
  const colors = ['#ff5148','#ffe249','#5fecad'];
  ['紅燈','黃燈','綠燈'].forEach((name, i)=>{
    byId('pr-light-'+i).setAttribute('fill', name===value ? colors[i] : '#384151');
  });
}
function stopScene(pedestrian) {
  return road(`<path d="M197 0V15M203 0V15M197 60V265M203 60V265" stroke="#f5c447" stroke-width="3"/>
  <path d="M204 72H295" stroke="white" stroke-width="6"/>
  <g fill="#fff">${stripes(109,19,9,38,12,16)}</g>
  <text x="307" y="78" fill="#101922" font-weight="900" font-size="16">停止線</text>
  <g fill="#385a49"><circle cx="298" cy="205" r="20"/><circle cx="370" cy="234" r="35"/><circle cx="32" cy="61" r="43"/></g>
  <g fill="#5d9364"><circle cx="34" cy="51" r="35"/><circle cx="363" cy="227" r="31"/></g>
  ${pedestrian ? `<g id="pr-person"><ellipse rx="11" ry="7" cx="4" cy="5" opacity=".25"/>
    <path stroke="#193246" stroke-width="6" d="M-10 -4V6M9 -6V6"/>
    <rect width="16" height="26" x="-8" y="-13" rx="6" fill="#fda33e" stroke="#3d2b21" stroke-width="2"/><circle r="7" fill="#302e33"/></g>` : lamp(31,125)}
  ${car(249,208,'#ffdd35','pr-vehicle')}`);
}
function dialScene(speed){
  return road(`<rect x="0" width="99" height="265" fill="#748169"/><rect x="300" width="100" height="265" fill="#748169"/>
    <path stroke="#fff" stroke-width="3" d="M200 0V265" class="pr-dashes" stroke-dasharray="20 19"/>
    ${speed ? `<g transform="translate(344 58)"><circle r="32" fill="#fff" stroke="#db422c" stroke-width="7"/>
    <text id="pr-limit" y="9" font-size="27" font-weight="900" text-anchor="middle"/>
    <circle cy="84" r="29" fill="#105794" stroke="#fff" stroke-width="3"/><text x="0" y="92" fill="#fff" font-size="24" font-weight="900" text-anchor="middle">60</text></g>
    <rect x="34" y="38" width="39" height="51" rx="3" fill="#ffdf32" stroke="#263034" stroke-width="2"/>
    <rect x="36" y="39" width="35" height="27" fill="#dbdfe3"/><circle cx="54" cy="53" r="11" fill="#142b40"/><circle cx="51" cy="50" r="3" fill="#889ab9"/>
    <path d="M49 89h10v61H49" fill="#e1e4d8"/>
    ${car(151,51,'#74b3df')}` : `<path fill="#36383f" d="M0 0h87v265H0ZM313 0h87v265h-87Z"/>
    <rect x="87" width="15" height="265" fill="url(#reflector)"/><rect x="298" width="15" height="265" fill="url(#reflector)"/>
    ${car(246,30,'#c0e1ea','pr-front')}
    <path stroke="#ffe750" stroke-width="3" id="pr-tape" fill="none"/>`}
    ${car(246,208,'#ffdd35')}`);
}
function turnScene() {
  return road(`<rect x="0" y="65" width="400" height="130" fill="#47505a"/>
    <path stroke="#f5c447" stroke-width="6" d="M0 130H102M310 130H400M200 0V65M200 195V265"/>
    <path d="M0 65H101V0M298 0V65H400M400 195H298V265M101 265V195H0" stroke="#fff" stroke-width="4" fill="none"/>
    <path d="M202 202H294M351 67V127" stroke="white" stroke-width="5"/>
    <rect x="295" y="74" width="49" height="48" rx="4" fill="#f8db5a55" stroke="#fff" stroke-width="2"/>
    <text x="350" y="48" font-size="16" font-weight="900" text-anchor="middle">待轉區</text>
    <path id="pr-path" d="M268 226V148Q268 98 320 98" stroke-width="4" stroke="#ffe137" fill="none" stroke-dasharray="8 6"/>
    ${lamp(33,8)}
    <g id="pr-bike"><rect x="-6" y="-21" width="12" height="42" rx="6" fill="#141b21"/>
    <rect x="-8" y="-18" width="16" height="36" rx="6" fill="#ffcf36"/><path d="M-13 -8H13" stroke="#121d22" stroke-width="4"/>
    <circle r="10" fill="#f45437" stroke="#fff" stroke-width="2"/><path d="M-6 -5H6" stroke="#1f354a" stroke-width="4"/></g>`);
}

const byId = id => document.getElementById(id);

const complete = (id, passed) => document.dispatchEvent(new CustomEvent('fines:practice', {detail:{id, passed}}));
const guide = (id, name) => `<a href="../violations/${id}/">查圖鑑 · ${name} ↗</a>`;
const panel = () => byId('pr-panel');
const controls = () => byId('pr-controls');

function shareLink(url, title) {
  byId('pr-share').onclick = async () => {
    try {
      if (navigator.share) {
        await navigator.share({title, url});
      } else {
        await navigator.clipboard.writeText(url);
        byId('pr-share').textContent = '連結已複製';
      }
      window.finesStats?.shared();
    } catch (error) {
      if (error.name === 'AbortError') return;
      const field = byId('pr-link');
      field.value = url;
      field.hidden = false;
      field.select();
    }
  };
}

function choices(item, order, select) {
  const root = byId('pr-choices');
  root.innerHTML = order.map((index, i) =>
    `<button type="button"><b>${'ABC'[i]}</b> ${item.choices[index]}</button>`).join('');
  const options = [...root.children];
  options.forEach((button, i) => {
    button.onclick = () => {
      for (const other of options) other.disabled = true;
      const chosen = order[i];
      options[order.indexOf(0)].classList.add('is-right');
      if (chosen) button.classList.add('is-wrong');
      select(chosen);
    };
  });
}

function focusResult() {
  const result = byId('pr-result');
  result.focus({preventScroll:true});
  if (result.getBoundingClientRect().bottom > window.innerHeight) result.scrollIntoView({block:'nearest'});
}

function exam(bank, role, seed) {
  const paper = makePaper(bank, role, seed);
  let queue = paper, misses = [], i = 0, review = false;
  function question() {
    const {id, order} = queue[i];
    const item = bank[id];
    panel().innerHTML = `<div class="pr-quiz"><div class="pr-meta">${review?'錯題重練':'自編練習 · 非官方考題'} <span>${i+1} / ${queue.length}</span></div>
      <progress max="${queue.length}" value="${i+1}" aria-label="答題進度"></progress>
      <h2 tabindex="-1">${item.question}</h2><div id="pr-choices"></div>
      <div id="pr-result" hidden tabindex="-1"></div></div>`;
    if (i || review) panel().querySelector('h2').focus();
    choices(item, order, chosen => {
      if (chosen) misses.push({id, chosen});
      const result = byId('pr-result');
      result.hidden = false;
      result.innerHTML = `<strong>${chosen ? '答錯了，正解是「'+item.choices[0]+'」' : '答對了'}</strong>
        <p>${item.note}</p><button class="pr-primary" id="pr-next">${i+1===queue.length?'看成績':'下一題'}　→</button>`;
      focusResult();
      byId('pr-next').onclick = () => ++i === queue.length ? score() : question();
    });
  }
  function score() {
    const correct = queue.length - misses.length;
    const passed = correct >= 8;
    panel().innerHTML = `<div class="pr-quiz"><div class="pr-meta">${review?'本次複習':'自編練習 · 非官方考題'}</div>
      <h2 tabindex="-1">答對 ${correct} / ${queue.length} 題</h2>
      <p>${review ? (misses.length ? '再練一次，釐清容易混淆的觀念。' : '這次錯題都答對了！')
          : (passed ? '達成' : '尚未達成')+'本站 8 題的練習目標。此成績與正式考試無關。'}</p>
      <div class="pr-actions">${misses.length?'<button class="pr-primary" id="pr-redo">重練錯題</button>':''}
      <a class="pr-ghost" href="?exam=${role}">再抽 10 題</a>
      <a href="../play/?${role==='scooter'?'role=scooter':'mode=challenge'}">上路試試 →</a></div>
      ${misses.length ? '<h3>錯題解析</h3>' : ''}${misses.map(({id,chosen})=>{
        const a = bank[id];
        return `<article class="pr-miss"><strong>${a.question}</strong><p>你的答案　${a.choices[chosen]}<br>
          <b>正解　${a.choices[0]}</b></p><p>${a.note}</p>
          <div class="pr-actions">${guide(id,a.name)}<a href="?case=${id}">情境練習 →</a></div></article>`;
      }).join('')}</div>`;
    panel().querySelector('h2').focus();
    if (misses.length) byId('pr-redo').onclick = () => {
      queue = misses.map(({id}) => ({id, order:shuffled([0,1,2], Math.random)}));
      review = true;
      misses = [];
      i = 0;
      question();
    };
    if (!review) complete('exam-'+role, passed);
  }
  question();
}

function practice(id, item) {
  const kind = item.kind;
  const finish = (ok, note) => {
    panel().classList.add('is-done');
    controls().querySelectorAll('input,button').forEach(el => el.disabled = true);
    const result = byId('pr-result');
    result.hidden = false;
    result.innerHTML = `<h2>${ok?'練習完成！':'再試一次'}</h2><p>${note}</p>
      <div class="pr-actions"><a class="pr-primary" href="?case=${id}">再挑戰</a>
      <a class="pr-ghost" href="../${item.game}">${item.label} →</a>
      ${guide(id,item.name)}</div>`;
    focusResult();
    complete(id, ok);
  };
  const visual = {
    signal:()=>stopScene(false), ped:()=>stopScene(true), speed:()=>dialScene(true),
    gap:()=>dialScene(false), turn:turnScene
  }[kind];
  panel().innerHTML = `<div class="${visual?'pr-stage':'pr-quiz'}">
    ${visual?`<div class="pr-board">${visual()}</div>`:''}
    <div id="pr-controls"></div>
    </div><div id="pr-result" hidden tabindex="-1"></div>`;
  if (kind==='signal' || kind==='ped') return braking(kind, finish);
  if (kind==='speed' || kind==='gap') return dial(kind, finish);
  const steps = kind==='turn' ? turnSteps : kind==='crash' ? [item, extra] : [item];
  function next(i) {
    const step = steps[i];
    const light = i===1?'紅燈':'綠燈';
    if (kind==='turn') {
      showLight(light);
      if (i) {
        byId('pr-bike').style.transform = 'translate(320px,98px) rotate(-90deg)';
        byId('pr-path').setAttribute('d','M320 98H50');
      }
    }
    controls().innerHTML = `<div class="pr-meta">${kind==='turn'?light:item.category} <span>${i+1} / ${steps.length}</span></div>
      <h2 tabindex="-1">${step.question}</h2><div id="pr-choices"></div>`;
    if (i) controls().querySelector('h2').focus({preventScroll:kind==='turn'});
    choices(step, shuffled([0,1,2],Math.random), chosen=>{
      if (chosen) return finish(false, '正解是「'+step.choices[0]+'」。'+step.note);
      if (i+1 < steps.length) {
        if (kind==='crash') {
          const explanation = document.createElement('div');
          explanation.className = 'pr-between';
          explanation.innerHTML = `<p>${step.note}</p><button class="pr-primary">下一步，釐清責任 →</button>`;
          controls().append(explanation);
          const button = explanation.querySelector('button');
          button.onclick = () => next(i+1);
          button.focus();
          return;
        }
        return next(i+1);
      }
      if (kind==='turn') byId('pr-bike').style.transform = 'translate(50px,98px) rotate(-90deg)';
      finish(true,step.note);
    });
  }
  next(0);
}

function dial(kind, finish) {
  const speed = kind==='speed', unit = speed?'km/h':'公尺';
  const stages = dialTasks[kind];
  function next(i, note='') {
    const task = stages[i];
    if (speed) byId('pr-limit').textContent = task.high;
    const label = speed?'調整時速':'調整車距';
    controls().innerHTML = `<div class="pr-meta">${task.where} <span>${i+1} / ${stages.length}</span></div>
      <h2>${task.ask}</h2>
      ${speed?`<p>標誌　最低 60 · 最高 ${task.high} km/h</p>`:''}
      <label for="pr-range">${label}　<output id="pr-value" for="pr-range"></output></label>
      <input id="pr-range" type="range" min="${speed?40:5}" max="120" step="5" value="${task.start}">
      <button class="pr-primary" id="pr-set">${speed?'通過測速點':'確認間距'}</button>
      ${note?`<p class="pr-ok" role="status">上一段已通過。${note}</p>`:''}`;
    const range = byId('pr-range');
    if (i) range.focus({preventScroll:true});
    range.oninput = () => {
      const value = range.valueAsNumber;
      byId('pr-value').textContent = value+' '+unit;
      range.setAttribute('aria-valuetext', value+' '+unit);
      const dashes = panel().querySelector('.pr-dashes');
      if (speed) {
        dashes.style.animationDuration = (25/value)+'s';
      } else {
        const y = 163-value*1.25;
        byId('pr-front').setAttribute('transform', `translate(246 ${y})`);
        byId('pr-tape').setAttribute('d',`M230 ${y+45}H262M246 ${y+45}V208M230 208H262`);
        dashes.style.animationPlayState = i ? 'running' : 'paused';
      }
    };
    range.oninput();
    byId('pr-set').onclick = () => {
      const result = judgeDial(kind,i,range.valueAsNumber);
      if (!result.ok || i+1===stages.length) {
        controls().querySelector('.pr-ok')?.remove();
        return finish(result.ok, result.note);
      }
      next(i+1, result.note);
    };
  }
  next(0);
}

function braking(kind, finish) {
  const ped = kind==='ped';
  controls().innerHTML = `<div class="pr-meta">${ped?'行人穿越道':'號誌反應'} <span id="pr-state"></span></div>
    <h2>${ped?'煞停禮讓行人，等他走完再起步。':'等綠燈轉黃時煞車，在停止線前停穩。'}</h2>
    <div class="pr-meter"><b id="pr-distance"></b>　<span id="pr-speed"></span></div>
    <button id="pr-brake" class="pr-primary">開始接近</button>
    <p id="pr-hint" role="status">${ped?'先停好，再觀察行人的位置。':'按一次煞車即可。這是反應練習，實際上路請預先減速。'}</p>`;
  const button = byId('pr-brake'), hint = byId('pr-hint');
  const warning = 0.75+Math.random()*0.7;
  let start = null, pausedAt = null, brake = null, raf = null, ended = false;
  function pause() {
    if (start===null || ended) return;
    if (document.hidden && pausedAt===null) {
      pausedAt = performance.now();
      cancelAnimationFrame(raf);
    } else if (!document.hidden && pausedAt!==null) {
      start += performance.now() - pausedAt;
      pausedAt = null;
      raf = requestAnimationFrame(draw);
    }
  }
  document.addEventListener('visibilitychange',pause);
  const elapsed = ()=>start===null ? 0 : ((pausedAt ?? performance.now())-start)/1000;
  function end(ok, message) {
    cancelAnimationFrame(raf);
    ended = true;
    document.removeEventListener('visibilitychange',pause);
    hint.hidden = true;
    button.classList.remove('is-braking');
    button.textContent = ok ? (ped?'安全起步':'停穩等候') : '練習結束';
    finish(ok, message);
  }
  function draw() {
    if (ended) return;
    const state = streetFrame(kind, elapsed(), brake, warning);
    byId('pr-vehicle').setAttribute('transform',`translate(249 ${75+3.5*state.distance})`);
    if (ped) byId('pr-person').setAttribute('transform',`translate(${316-232*state.crossing} 38)`);
    else showLight(state.light);
    const clear = state.crossing>=1;
    const label = ped ? (clear?'已走完':'行人穿越中') : state.light;
    const status = byId('pr-state');
    if (status.textContent!==label) status.textContent = label;
    const dist = Math.max(0,state.distance).toFixed(1);
    const distance = '距線 '+dist+' m', speed = state.speed+' km/h';
    if (byId('pr-distance').textContent!==distance) byId('pr-distance').textContent = distance;
    if (byId('pr-speed').textContent!==speed) byId('pr-speed').textContent = speed;
    if (state.failed) return end(false,'已超過停止線。煞車需要距離，下次提早反應。');
    if (state.stopped) {
      if (!ped) return end(true, `變燈後 ${(brake-warning).toFixed(2)} 秒煞車，停在停止線前 ${dist} 公尺。紅燈時繼續等候放行。`);
      button.disabled = false;
      button.textContent = '確認安全，起步';
      const tip = clear ? '行人已走完，確認周遭安全再起步。' : '車已停穩，請繼續觀察。';
      if (hint.textContent!==tip) hint.textContent = tip;
      if (clear) return;
    }
    if (start!==null) raf = requestAnimationFrame(draw);
  }
  button.onclick = () => {
    const t = elapsed();
    if (start===null) {
      start = performance.now();
      button.textContent = '煞車';
      button.classList.add('is-braking');
      hint.textContent = ped?'看到行人，及早煞車。':'綠燈轉黃立刻按煞車。';
      draw();
    } else if (brake===null) {
      if (!ped && t<warning) {
        cancelAnimationFrame(raf);
        start = null;
        button.classList.remove('is-braking');
        button.textContent = '重新開始';
        hint.textContent = '仍是綠燈。這題要量變燈後的反應時間，請重新開始。';
        draw();
        return;
      }
      brake = t;
      button.disabled = true;
      button.textContent = '煞車中…';
      button.classList.remove('is-braking');
      hint.textContent = '留意車輛滑行的距離。';
    } else if (streetFrame(kind,t,brake,warning).stopped && ped) {
      const clear = streetFrame(kind,t,brake,warning).crossing>=1;
      end(clear,clear?'停穩禮讓，再確認安全起步。實際通行也請留意兩側其他行人。':'行人還在穿越。保持停車，等這位行人通過後再起步。');
    }
  };
  draw();
}

function mount() {
  const bank = JSON.parse(byId('pr-data').textContent);
  const url = new URL(location.pathname, location.href);
  const search = new URLSearchParams(location.search);
  const role = search.get('exam'), id = search.get('case');
  const test = role==='car' || role==='scooter';
  if (!test && !Object.hasOwn(bank, id)) return;
  const title = test ? (role==='car'?'汽車':'機車')+'模擬考' : bank[id].title;
  const session = byId('pr-session');
  byId('pr-hub').hidden = true;
  session.hidden = false;
  session.innerHTML = `<div class="pr-head"><a href="./">← 全部練習</a>
    <button id="pr-share">${test?'分享同一份試題':'分享這題'} ↗</button></div>
    <input type="text" readonly hidden id="pr-link" aria-label="手動複製分享網址">
    <h1>${title}</h1><div id="pr-panel"></div>`;
  document.title = title+'｜交通學院｜罰單物語';
  if (test) {
    const raw = search.get('seed');
    const seed = /^\d{1,10}$/.test(raw) ? Number(raw)>>>0 : Math.floor(Math.random()*4294967296);
    url.searchParams.set('exam',role);
    url.searchParams.set('seed',seed);
    history.replaceState(history.state,'',url);
    exam(bank,role,seed);
  } else {
    url.searchParams.set('case',id);
    practice(id,bank[id]);
  }
  shareLink(url.href,title);
}
if (typeof document!=='undefined') mount();
