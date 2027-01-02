import { HEAD, TAIL, makeSkin, makeRider, makeLabel, patrolLights, setIndicators } from './vehicles.js';
import { PATROL_PAINT, ROLES, SKINS, MAX_ONLINE, mapName, playerName, tint, pose, moveToward } from './online-protocol.js';
import { online } from './online.js';
import { BY_SLUG } from '../violations-data.js';
import { animateWalker, makeWalker } from './people.js';
import { samplePeer } from './impact.js';
import { scorched } from './blast.js';

import { trim, releaseTrim } from './trim.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
function model(peer, a, scene) {
  const walk = peer.role === 'walk' || !!peer.park, rider = peer.role === 'scooter';
  const build = b => rider ? makeRider() : makeSkin(b[5] === PATROL_PAINT ? 'police' : SKINS[b[4]], b[5]);
  const body = walk ? makeWalker(peer.officer) : build(a);
  const parked = peer.park && build(peer.park);
  if (parked) {
    const [x,z,h]=peer.park;
    parked.position.set(x,0,z); parked.rotation.y=h; scene.add(parked);
  }
  const head = HEAD.clone(), tail = TAIL.clone();
  body.rotation.order = 'YXZ';
  body.traverse(m => {
    if (m.material === HEAD) m.material = head;
    if (m.material === TAIL) m.material = tail;
  });
  const badge = makeLabel(playerName(peer.id), tint(peer.id), '#101018', .72);
  scene.add(body, badge);
  return {
    r: rider ? .62 : 1.12, half: rider ? .88 : SKINS[a[4]] === 'garbage' ? 3.1 : 2.15,
    peer, body, badge, head, tail, parked, walk, parkKey:peer.park?.join(), skin: a[4], color: a[5], tint: tint(peer.id),
    x: a[0], z: a[1], h: a[2], step: 0,
    remove() {
      const badge = this.badge;
      scene.remove(body, badge);
      releaseTrim(body);
      if (parked) { releaseTrim(parked); parked.removeFromParent(); }
      badge.material.map.dispose();
      badge.material.dispose();
      head.dispose();
      tail.dispose();
      // Geometry created for a remote model may be merged. Shared materials
      // and texture atlases also used by the local game must stay alive.
      body.traverse(o => { if (o.isMesh && o.geometry.isBufferGeometry && o.geometry.type === 'BufferGeometry') o.geometry.dispose(); });
    }
  };
}

function render(v, dt, blink, player, fx, now, burst) {
  const a = v.peer.state, flags = a[3], body = v.body, parts = body.userData;
  samplePeer(v, a, now);
  const dist = moveToward(v, a, dt);
  if(v.parked) {
    v.parked.visible=Math.hypot(v.parked.position.x-player.x,v.parked.position.z-player.z)<200;
    trim(v.parked,v.peer,SKINS[v.skin]);
    if(v.peer.officer) patrolLights(v.parked,now/1000,calm.matches);
  }
  if (!v.walk) trim(body,v.peer,SKINS[v.skin]);
  if(v.peer.host!=null){body.visible=v.badge.visible=false;v.mark=null;return;}
  const wrecked = !v.walk && v.peer.role === 'car' && !!(flags & 16);
  if (wrecked !== !!v.wrecked) {
    v.wrecked = wrecked;
    scorched(body, wrecked);
    if (wrecked && Math.hypot(v.x-player.x,v.z-player.z) < 75) burst(v);
  }
  const range = Math.hypot(v.x - player.x, v.z - player.z);
  const mark = !v.walk && !wrecked && v.peer.marks?.find(m => m.until > now);
  if (mark?.key !== v.mark?.key) {
    const previous = v.badge, name = playerName(v.peer.id);
    v.mark = mark || null;
    v.badge = mark ? makeLabel(name + '・' + BY_SLUG[mark.slug].short, '#c32c44', '#fff', .86)
      : makeLabel(name, v.tint, '#101018', .72);
    previous.parent.add(v.badge);
    previous.removeFromParent();
    previous.material.map.dispose();
    previous.material.dispose();
  }
  body.visible = range < 240;
  v.badge.visible = range < 85;
  if (!body.visible) return;
  body.position.set(v.x, a[6], v.z);
  body.rotation.set(v.wrecked ? .07 : 0, v.h, a[7], 'YXZ');
  const walk = v.walk, rider = v.peer.role === 'scooter';
  v.badge.position.set(v.x, (v.skin === 6 && !walk && !rider ? 3.9 : 2.6) + range * .025, v.z);
  const scale = Math.max(.72, Math.min(2.1, range * .042));
  v.badge.scale.multiplyScalar(scale / v.badge.scale.y);
  fx?.blob(v.x, v.z, v.h, walk ? .5 : rider ? .66 : 1.3, walk ? .6 : rider ? 1.15 : 2.4, .6, a[6] + .095);
  if (v.wrecked) return;
  if (parts.beacon) patrolLights(body, now / (v.peer.sirenUntil>now ? 520 : 1000), calm.matches);
  if (walk) {
    animateWalker(body, Math.min(dist, dt * 5), dt, dist < .01, calm.matches);
    return;
  }
  if (rider) parts.setHelmet(!!(flags & 16));
  setIndicators(body, flags & 2, flags & 4, blink);
  if (flags & 1) v.head.color.copy(HEAD.color); else v.head.color.setRGB(.62, .68, .76);
  if (flags & 8) v.tail.color.setRGB(4.2, .32, .28); else v.tail.color.copy(TAIL.color);
  for (const wheel of parts.wheels) wheel.rotation.x += dist / (parts.wheelRadius || .44);
}

const cash = amount => 'NT$ ' + amount.toLocaleString('zh-TW');
const place = rank => rank ? '第 ' + rank + ' 名' : '未上榜';

function panel(ui, input) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'crew-chip';
  button.setAttribute('aria-haspopup','dialog');
  button.innerHTML = '<span></span><b>罰單排行 ›</b><small hidden></small>';
  ui.root.querySelector('.hud-tl').append(button);
  const dialog = document.createElement('dialog');
  dialog.className = 'crew-dialog';
  dialog.setAttribute('aria-labelledby','crew-title');
  const taipei = online.map === 'taipei';
  const solo = taipei ? '../taipei/' : './';
  const path = './?mode=online' + (taipei ? '&map=taipei' : '');
  const identity = ui.officer ? 'police' : online.role;
  const modes = Object.entries({...ROLES,police:'警察'}).filter(([r]) => r !== 'walk' || !taipei)
    .map(([r,label]) => r === identity ? '<strong>'+label+'</strong>' : '<a href="'+path+'&role='+r+'">'+label+'</a>').join('');
  dialog.innerHTML = `<header>
    <button class="crew-close" aria-label="關閉排行">×</button>
    <small class="where"></small>
    <h2 id="crew-title">即時<span>罰單排行</span></h2>
    </header><div class="crew-scroll">
    <p class="my-rank" role="status"></p>
    <div class="board-head"><span>名次</span><span>玩家</span><span>張數</span><span>模擬罰鍰</span></div>
    <ol></ol><p class="no-fines"></p>
    <button class="crew-retry" hidden>重新連線</button>
    <p class="rules">本次上線累計金額由高到低，金額相同再比張數，兩者相同並列。顯示同地圖前 10 位，離線即下榜。零罰單也能盡情探索。</p>
    <nav aria-label="變更地圖或身分">${modes}<a href="./?mode=online&map=${taipei ? 'city' : 'taipei'}&role=${identity === 'walk' ? 'car' : identity}">去${taipei ? '晴空市' : '真實台北'} ↗</a></nav>
    <p class="rules">換地圖或身分會重新計算。警察可在 40 公尺內開單，晴空市的行人須在 16 公尺內面向車輛檢舉。靠近紅標車友${input.touch?'點「開單」或「檢舉」':'按 R'}。同一筆違規只計一次。</p>
    <footer><a href="${solo}?role=${identity}">切換單機版</a><a href="../privacy/" target="_blank" rel="noopener">隱私權政策 ↗</a></footer>
    </div>`;
  if (taipei) {
    dialog.querySelector('.crew-scroll').insertAdjacentHTML('beforeend', '<p class="attribution">街道與建物 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap 貢獻者</a>（ODbL）</p>');
  }
  document.body.append(dialog);
  const q = s => dialog.querySelector(s);
  button.onclick = () => {
    input.release();
    dialog.showModal();
    board.update();
    q('.crew-scroll').scrollTop = 0;
  };
  q('.crew-close').onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  dialog.onclose = () => { input.release(); button.blur(); };
  q('.crew-retry').onclick = () => { online.attempt = 0; online.connect(); };

  const board = {
    get open() { return dialog.open; },
    update() {
      const b = online.board;
      const full = online.status === 'full';
      const status = full ? '全站已滿' : online.status === 'offline' ? '已離線' : '連線中';
      const total = b ? online.count + ' 人在線' : status;
      button.querySelector('span').textContent = total;
      button.querySelector('b').textContent = full ? '單機中 ›' : '罰單排行 ›';
      button.classList.toggle('lost', !b);
      const lead = button.querySelector('small');
      lead.hidden = !b?.top.length;
      if (!lead.hidden) lead.textContent = '1　' + playerName(b.top[0].id) + '　' + cash(b.top[0].total);
      // Leave the full ranking out of the frame budget while driving.
      if (!dialog.open) return;
      q('.where').textContent = mapName(online.map) + '　' + total + (b ? '　全站 ' + b.siteCount + '/' + MAX_ONLINE : '');
      q('.crew-retry').hidden = !full && online.status !== 'offline';
      q('.my-rank').textContent = b
        ? playerName(online.id) + '（你）　' + place(b.rank) + '　' + b.tickets + ' 張　' + cash(b.total)
        : full ? '全站 ' + MAX_ONLINE + ' 人已滿，已切換為單機。可以繼續玩，稍後再試。'
        : '連線恢復前仍可單機遊玩，期間的罰單不列入排行。';
      q('.no-fines').hidden = !!b?.top.length;
      q('.no-fines').textContent = b ? '目前大家都是零罰單' : full ? '單機罰單不列入排行' : '等待同步排行';
      const rows = (b?.top || []).map(row => {
        const li = document.createElement('li');
        li.classList.toggle('is-me', row.id === online.id);
        li.style.setProperty('--badge', tint(row.id));
        for (const text of [row.rank, playerName(row.id), row.tickets, cash(row.total)]) {
          const cell = document.createElement('span');
          cell.textContent = text;
          li.append(cell);
        }
        return li;
      });
      q('ol').replaceChildren(...rows);
    }
  };
  if (location.hash === '#rank') button.click();
  return board;
}

export function connectWorld(scene, ui, player, sound, input, burst) {
  const vehicles = new Map(), board = panel(ui, input);
  let lastSend = -Infinity, lastState = '', lastHorn = -Infinity, previousCount = 0;
  online.horn = id => {
    const v = vehicles.get(id), now = performance.now();
    if (v && Math.hypot(v.x - player.x, v.z - player.z) < 55 && now - lastHorn > 800) {
      lastHorn = now;
      sound.horn();
    }
  };
  online.refresh = () => {
    for (const [id,v] of vehicles) if (online.peers.get(id) !== v.peer) {
      v.remove();
      vehicles.delete(id);
    }
  };
  online.changed = () => {
    if (!previousCount || previousCount === 1 && online.count > 1) lastState = '';
    previousCount = online.count;
    board.update();
  };
  online.changed();
  ui.onTicket = (slug, amount, key) => online.ticket(slug, amount, key);
  ui.info(online.status === 'full' ? '全站已滿，已切換單機。點「單機中」可重新連線。'
    : online.enforce && online.role === 'walk' ? '面向 16 公尺內的紅標車友即可檢舉。違停巡查另計。'
    : '公開連線・點「罰單排行」看本次名次，或切換地圖與身分。');
  return {
    vehicles,
    get open() { return board.open; },
    act(v, mesh) {
      return online.act(v.peer.id, v.mark.key, pose(player, ui.save.skin, ui.save.color, mesh));
    },
    update(now, dt, mesh, blink, fx) {
      if (online.status !== 'live') return;
      // Adapt the update rate to the number driving. Idle drivers don't
      // produce a stream of identical poses.
      const interval = online.count < 2 ? 2500 : Math.max(120, Math.min(500, online.count * 4));
      if (now - lastSend >= interval || !lastState) {
        lastSend = now;
        const position = pose(player, ui.save.skin, ui.save.color, mesh);
        const key = position.join(',');
        if (online.host==null && (key !== lastState || now - (this.refresh || 0) > 15000) && online.send(position)) {
          lastState = key;
          this.refresh = now;
        }
      }
      for (const [id,peer] of online.peers) {
        const a = peer.state;
        let v = vehicles.get(id);
        if (!v || v.parkKey!==peer.park?.join() || (peer.role === 'car' && (v.skin !== a[4] || v.color !== a[5]))) {
          v?.remove();
          v = model(peer, a, scene);
          vehicles.set(id, v);
        }
        render(v, dt, blink, player, fx, now, burst);
      }
    }
  };
}
