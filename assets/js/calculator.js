// 只在此瀏覽器試算。表格與計算共用 tools/calculator.py 的期限內金額。
const speedCases = ['speeding', 'highway-speed', 'severe-speeding'];

function integer(value, lower) {
  return /^\d{1,3}$/.test(value) && Number(value) >= lower;
}

export function estimate(data, {key, road, vehicle, limit, measured}) {
  let rate;
  let excess;
  if (key === 'speeding') {
    if (!integer(limit, 1) || !integer(measured, 0)) {
      return {error: '速限請填 1 到 999 的整數，測得時速可從 0 開始。'};
    }
    if (road === 'highway-speed' && vehicle === 0) {
      return {error: '此工具只試算普通重型機車在一般道路的超速。高速或快速公路請選小型車或大型車。'};
    }
    excess = Number(measured) - Number(limit);
    if (excess <= 0) return {clear: true};
    const row = data.speed.find(([id, min, max]) =>
      (id === road || id === 'severe-speeding') && excess >= min && (max === null || excess <= max));
    if (!row) return {error: '這個級距目前沒有可查核的基準。'};
    key = row[0];
    rate = row[3][vehicle];
  }
  const item = data.cases[key];
  if (!item || !Object.hasOwn(data.cases, key)) return {error: '請選擇違規項目。'};
  if (item.rates) rate = item.rates[vehicle];
  if (item.fixed) rate = item.fixed;
  if (rate === null) return {error: '此車種不適用，請檢查車種。'};
  let note = item.note;
  if (excess <= 10) note = '未逾 10 公里仍可開罰。情節輕微且未嚴重危害交通安全、秩序時，才可能勸導免予舉發。';
  if (key === 'severe-speeding') note = '須當場禁止駕駛、吊扣車牌 6 個月並參加道安講習。扣車牌和扣駕照是不同處分。';
  const price = rate === undefined ? item.fine : [rate, rate];
  return {key, item, excess, price, note, exact: rate !== undefined};
}

export function points(base, scene, beginner, prior) {
  const extra = scene && beginner && base > 0 && base < 3 ? 1 : 0;
  const added = scene ? base + extra : 0;
  const total = added + prior;
  return {added, extra, total, threshold: total >= 12 ? 12 : total >= 6 ? 6 : 0};
}

export function reporting(clause, time, proof, named) {
  if (!clause) return {
    title: '未列入民眾檢舉項目',
    text: '僅就所選條款判斷。警方仍可依法取締，其他同時發生的違規要分開確認。'
  };
  const ref = '符合第 7 條之 1 第 1 項第 ' + clause + ' 款。';
  if (!time) return {title: '可檢舉，請先確認期限', text: ref + '行為終了日起逾 7 日，機關不予舉發。'};
  if (!proof || !named) return {title: '可檢舉，還要確認資料', text: ref + '請備妥具體證據及具名聯絡資料，並確認未重複送件。'};
  return {title: '已確認基本檢舉條件', text: ref + '請向公路主管或警察機關提出，由機關查證是否舉發。'};
}

const money = new Intl.NumberFormat('zh-TW');
function start(data) {
  const el = id => document.getElementById('c-' + id);
  const set = (id, value) => {
    if (el(id).textContent !== value) el(id).textContent = value;
  };
  const requested = new URLSearchParams(location.search).get('case')
    || (location.hash === '#report' ? 'pedestrian-yield' : 'speeding');
  if (Object.hasOwn(data.cases, requested)) {
    el('case').value = speedCases.includes(requested) ? 'speeding' : requested;
    if (requested === 'highway-speed') {
      el('road').value = requested;
      el('limit').value = '100';
      el('measured').value = '115';
    }
    if (requested === 'severe-speeding') el('measured').value = '95';
  }

  function show() {
    const key = el('case').value;
    const speed = key === 'speeding';
    const vehicle = el('vehicle');
    const rates = data.cases[key].rates;
    el('vehicle-row').hidden = !speed && !rates;
    el('car-fields').hidden = el('vehicle-row').hidden;
    el('speeds').hidden = el('road-row').hidden = !speed;
    vehicle.options[0].disabled = rates?.[0] === null;
    if (vehicle.options[0].disabled && vehicle.value === '0') vehicle.value = '1';
    for (const [id, min] of [['limit', 1], ['measured', 0]]) {
      el(id).setAttribute('aria-invalid', String(speed && !integer(el(id).value, min)));
    }

    const result = estimate(data, {
      key, road: el('road').value, vehicle: Number(vehicle.value),
      limit: el('limit').value, measured: el('measured').value
    });
    const {item, excess, price, note, exact} = result;
    const caseLabel = item ? (excess ? '超速 ' + excess + ' km/h' : item.name) : '';
    el('detail').hidden = !item;
    el('checklist').hidden = !item?.report;
    if (!item) {
      const heading = result.clear ? '未超過最高速限' : '請檢查輸入';
      const detail = result.clear ? '只比較最高速限，未檢查最低速限或其他違規。' : result.error;
      set('event', heading);
      set('amount', result.clear ? '0 元' : '—');
      set('note', detail);
      for (const id of ['type', 'added', 'eligible', 'reason', 'report-text', 'point-case', 'report-case']) set(id, '');
      set('total', result.clear ? '未超速，不增加點數' : heading);
      set('report-title', result.clear ? '此例未超速' : heading);
      return;
    }
    const scene = el('mode').value === 'scene';
    const prior = Number(el('prior').value);
    const p = points(item.points, scene, el('new').checked, prior);
    const range = price[0] !== price[1];
    set('event', caseLabel);
    set('type', exact ? '期限內罰鍰試算' : range ? '法定範圍' : '法定金額');
    set('amount', money.format(price[0]) + (range ? '–' + money.format(price[1]) : '') + ' 元');
    set('added', (scene ? '當場' : '逕行') + '舉發 · ' + p.added + ' 點');
    set('eligible', item.report ? '列入民眾檢舉' : '未列入民眾檢舉');
    set('note', note || (range ? '實際金額會依適用情節及到案時間而異。' : '罰鍰以外的處分請參閱條文。'));
    set('law', item.article);
    el('law').href = data.act + item.flno;
    el('guide').href = '../violations/' + result.key + '/';

    set('point-case', caseLabel + ' · ' + el('mode').selectedOptions[0].text);
    set('total', '原有 ' + prior + ' 點 ＋ 本次 ' + p.added + ' 點 ＝ ' + p.total + ' 點');
    let reason = !scene ? '逕行舉發不記點。' : !item.points ? '所選情境不另記點。'
      : p.extra ? '初領駕照未滿一年，原記 ' + item.points + ' 點再加 1 點。'
      : '本項當場舉發記 ' + item.points + ' 點。';
    if (p.threshold === 12) reason += '已達吊扣駕照門檻。';
    else if (p.threshold === 6) reason += '已達申請自費講習門檻。';
    set('reason', reason);
    set('report-case', caseLabel + ' · ' + item.article);
    const report = reporting(item.report, el('time').checked, el('proof').checked, el('name').checked);
    set('report-title', report.title);
    set('report-text', report.text);
  }

  // Keep form state only in this browser's current history entry. Do not add
  // speed or reporting answers to the URL, a save file or an analytics event.
  const fields=['case','vehicle','road','limit','measured','mode','prior','new','time','proof','name'];
  function remember(){
    const form={};
    for(const id of fields)form[id]=el(id).type==='checkbox'?el(id).checked:el(id).value;
    try{history.replaceState({...history.state,fineForm:form},'');}catch{}
  }
  function restore(){
    const form=history.state?.fineForm;
    if(form&&Object.hasOwn(data.cases,form.case)){
      for(const id of fields){
        const field=el(id);
        if(field.type==='checkbox')field.checked=form[id]===true;
        else if(field.type==='number'||[...field.options].some(o=>o.value===form[id]))field.value=form[id];
      }
    }
    show();
  }
  document.querySelector('.calc').addEventListener('input', event => {
    if (event.target === el('case')) {
      for (const id of ['time', 'proof', 'name']) el(id).checked = false;
    }
    show();
    remember();
  });
  addEventListener('pageshow',restore);
  addEventListener('popstate',restore);
  restore();
}

if (typeof document !== 'undefined') start(JSON.parse(document.getElementById('c-data').textContent));
