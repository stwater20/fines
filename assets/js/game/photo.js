// The viewfinder copies a rendered frame before WebGL releases the drawing buffer.
// No camera permission, upload, persistent album or permanent extra render pass.
import { canShare, saveImage } from './share.js';
import { PORTAL, EXIT, BORE } from './hsuehshan.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const formats = [
  ['橫式', 1600, 900], ['直式', 900, 1600], ['方形', 1200, 1200],
];

export function photoSize(index, light) {
  const [, w, h] = formats[index];
  const k = light ? .8 : 1;
  return [w * k, h * k];
}

// Offsets are relative to the subject, so the same controls work on both maps.
// Adjust the lens for portrait photos instead of cropping a landscape screenshot.
export function photoPose(player, pose, aspect, isCity, clearView) {
  const { x, z, h, role } = player;
  const car = role === 'car';
  const base = car ? Math.max(1, player.half / 2.15) : role === 'walk' ? .57 : .69;
  const tube = isCity && x > PORTAL - 12 && x < EXIT + 12 && Math.abs(z) < 17;
  const yaw = h + pose.angle;
  const distance = base * (aspect < .8 ? 8.8 : 6.9);
  let dx = Math.sin(yaw) * distance, dz = Math.cos(yaw) * distance;
  const target = (car ? 1.24 : 1.1) * base + (car ? 0 : .39);
  let height = clamp(pose.height * base, .56, tube ? 3.9 : 8);
  if (tube) {
    const centre = Math.sign(z) * BORE;
    dz = clamp(z + dz, centre - 5.15, centre + 5.15) - z;
  } else {
    const free = clearView(x, z, x + dx, z + dz, height);
    dx *= free;
    dz *= free;
    if (free < .63) height = Math.max(height, target + (1 - free) * 3.3);
  }
  const space = Math.hypot(dx, dz, height - target);
  const halfWidth = Math.max(car ? 3.25 : 2.9, 1.99 * aspect);
  const frameHeight = Math.max(base * halfWidth / aspect, car ? 0 : 1.45);
  const lens = 360 / Math.PI * Math.atan2(frameHeight, space * pose.zoom);
  return { x: x + dx, y: height, z: z + dz, target, fov: clamp(lens, 21, 94) };
}

function caption(g, { city, street, light, taipei }, frame, brand) {
  const { width: w, height: h } = g.canvas;
  const unit = Math.min(w, h) / 900;
  g.save();
  g.translate(0, h); g.scale(unit, unit);
  const width = w / unit, bottom = taipei ? -59 : -32;
  if (frame) {
    const fade = g.createLinearGradient(0, -243, 0, 0);
    fade.addColorStop(0, 'rgba(5, 6, 19, 0)');
    fade.addColorStop(1, 'rgba(5, 6, 19, .92)');
    g.fillStyle = fade; g.fillRect(0, -243, width, 243);
    g.fillStyle = '#ffe137';
    g.fillRect(41, bottom - 73, 6, 71);
    g.font = '900 43px "Noto Sans TC", sans-serif';
    g.fillStyle = 'white'; g.fillText(street || city, 65, bottom - 37, width - 415);
    g.fillStyle = '#ffe137';
    g.font = '700 23px "Noto Sans TC", sans-serif';
    g.fillText((street ? city + '  /  ' : '') + light, 65, bottom, width - 410);
    if (brand.naturalWidth) g.drawImage(brand, width - 325, bottom - 82, 289, 85);
  }
  if (taipei) {
    g.fillStyle = 'rgba(7, 8, 14, .83)'; g.fillRect(0, -38, width, 38);
    g.font = '500 19px sans-serif'; g.fillStyle = '#fff';
    g.fillText('© OpenStreetMap contributors  ·  openstreetmap.org/copyright', 40, -12);
  }
  g.restore();
}

// Keep the last position of both thumbs so lifting one resumes orbiting
// from the remaining thumb, without a jump in angle or camera height.
export function bindPhotoGesture(canvas, move, range, updateZoom) {
  const points = new Map();
  let initialDistance, initialZoom;
  function distance() {
    const [a, b] = points.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }
  canvas.onpointerdown = e => {
    if (e.button !== 0 || points.size === 2) return;
    canvas.setPointerCapture(e.pointerId);
    points.set(e.pointerId, e);
    if (points.size === 2) {
      initialDistance = Math.max(12, distance());
      initialZoom = range.valueAsNumber;
    }
  };
  canvas.onpointermove = e => {
    const previous = points.get(e.pointerId);
    if (!previous) return;
    points.set(e.pointerId, e);
    if (points.size === 1) return move(e.clientX - previous.clientX, e.clientY - previous.clientY);
    const zoom = clamp(Math.round(initialZoom * distance() / initialDistance / 5) * 5, +range.min, +range.max);
    if (zoom === range.valueAsNumber) return;
    range.value = String(zoom);
    updateZoom();
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = e => points.delete(e.pointerId);
  return () => points.clear();
}

export function makePhotoMode({ paint, leave, lightDevice, click }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'photo-mode';
  dialog.setAttribute('aria-labelledby', 'photo-title');
  dialog.innerHTML = `
    <header><h2 id="photo-title">街景拍照</h2><span class="photo-place"></span>
      <button type="button" data-exit autofocus>返回遊戲 <b aria-hidden="true">×</b></button>
    </header>
    <div class="photo-stage">
      <canvas tabindex="0" aria-label="拖曳或用方向鍵轉動鏡頭，雙指或滾輪調整遠近"></canvas>
    </div>
    <section class="photo-controls" aria-label="相機控制">
      <p class="photo-help">拖曳畫面轉動鏡頭，雙指或滾輪縮放</p>
      <div class="photo-formats" role="group" aria-label="照片比例">
        ${formats.map(([name], index) => `<button type="button" data-format="${index}">${name}</button>`).join('')}
      </div>
      <div class="photo-tools">
        <button type="button" data-flip>前後視角</button>
        <button type="button" data-caption aria-pressed="true">地名</button>
        <button type="button" data-reset>重設</button>
      </div>
      <label>遠近<input type="range" min="70" max="170" step="5" value="100"><output>1×</output></label>
      <div class="photo-actions">
        <button type="button" data-download>儲存照片</button>
        <button type="button" data-share>分享</button>
      </div>
      <div class="photo-msg" role="status"></div>
    </section>`;
  document.body.append(dialog);
  const get = s => dialog.querySelector(s);
  const canvas = get('canvas'), ctx = canvas.getContext('2d', { alpha: false });
  const share = get('[data-share]'), download = get('[data-download]'), range = get('input');
  const status = get('.photo-msg'), badge = get('[data-caption]');
  share.hidden = !canShare();
  const brand = new Image();
  let info, index, pose, dirty, revision = 0, image, encodeTimer;
  function invalidate() {
    clearTimeout(encodeTimer);
    image = null; revision++;
    download.disabled = share.disabled = true;
    status.textContent = '';
    dirty = true;
  }
  brand.onload = () => { if (dialog.open) invalidate(); };
  brand.src = '../assets/img/wordmark.svg';
  function format(value) {
    index = value;
    for (const b of dialog.querySelectorAll('[data-format]')) {
      b.setAttribute('aria-pressed', String(+b.dataset.format === index));
    }
    invalidate();
  }
  function updateZoom() {
    pose.zoom = range.valueAsNumber / 100;
    get('output').textContent = pose.zoom.toFixed(2).replace(/0$/, '') + '×';
    invalidate();
  }
  function reset() {
    pose = { angle: -.63, height: 1.74 };
    range.value = '100';
    updateZoom();
  }
  range.oninput = updateZoom;
  for (const b of dialog.querySelectorAll('[data-format]')) b.onclick = () => format(+b.dataset.format);
  get('[data-reset]').onclick = reset;
  get('[data-flip]').onclick = () => { pose.angle += Math.PI; invalidate(); };
  badge.onclick = () => {
    badge.setAttribute('aria-pressed', String(badge.getAttribute('aria-pressed') !== 'true'));
    invalidate();
  };
  function move(dx, dy) {
    pose.angle -= dx * .009;
    pose.height = clamp(pose.height + dy * .022, .62, 8);
    invalidate();
  }
  const release = bindPhotoGesture(canvas, move, range, updateZoom);
  addEventListener('blur', release);
  addEventListener('resize', release);
  canvas.onwheel = e => {
    if (e.ctrlKey) return;
    e.preventDefault();
    range.value = String(range.valueAsNumber - Math.sign(e.deltaY) * 5); updateZoom();
  };
  canvas.onkeydown = e => {
    const step = { ArrowUp: [0, 17], ArrowDown: [0, -17], ArrowLeft: [-14, 0], ArrowRight: [14, 0] }[e.key];
    if (step) { e.preventDefault(); move(...step); }
  };
  function close() {
    if (!dialog.open) return;
    clearTimeout(encodeTimer);
    release();
    dialog.close(); image = null; revision++;
    canvas.width = canvas.height = 1;
    leave();
  }
  dialog.oncancel = e => { e.preventDefault(); close(); };
  get('[data-exit]').onclick = close;
  const filename = () => 'fines-' + (info.taipei ? 'taipei' : 'city') + '-' + Date.now() + '.png';
  download.onclick = () => {
    if (!image) return;
    saveImage(image, filename()); click();
    status.textContent = '已送出下載';
  };
  share.onclick = async () => {
    if (!image) return;
    const version = revision;
    try {
      await navigator.share({ title: '罰單物語', files: [new File([image], filename(), { type: 'image/png' })] });
    } catch (e) {
      if (version === revision && e.name !== 'AbortError') status.textContent = '無法分享，請先儲存照片。';
    }
  };
  const failure = () => { status.textContent = '照片產生失敗，請重設鏡頭或返回遊戲。'; };
  return {
    close,
    get open() { return dialog.open; },
    start(place) {
      info = place;
      get('.photo-place').textContent = [place.city, place.street, place.light].filter(Boolean).join(' / ');
      reset(); format(innerWidth < innerHeight ? 1 : 0);
      dialog.showModal();
    },
    render() {
      if (!dirty) return;
      dirty = false;
      const [w, h] = photoSize(index, lightDevice());
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      try {
        ctx.drawImage(paint(w, h, pose), 0, 0, w, h);
        caption(ctx, info, badge.getAttribute('aria-pressed') === 'true', brand);
        const version = revision;
        // Keep the live preview responsive: encode once after a drag settles.
        encodeTimer = setTimeout(() => {
          try {
            canvas.toBlob(blob => {
              if (version !== revision) return;
              if (!blob) return failure();
              image = blob; download.disabled = share.disabled = false;
            }, 'image/png');
          } catch { failure(); }
        }, 110);
      } catch (e) { console.error(e); failure(); }
    },
  };
}
