// A thumb may slide from left to right or from gas to brake, but never
// acquire controls on the other side of the screen during the same gesture.
const steering = key => key === 'left' || key === 'right';
const opposite = { left:'right', right:'left', up:'down', down:'up' };
function inside(button, e, margin) {
  const box = button.getBoundingClientRect();
  return box.width > 0 && box.height > 0 &&
    e.clientX >= box.left - margin && e.clientX <= box.right + margin &&
    e.clientY >= box.top - margin && e.clientY <= box.bottom + margin;
}

export function bindDrivingPads(pads, keys) {
  const fingers = new Map(), taps = new Map();
  function pulse(key) {
    // Brief steering taps should also work on a busy frame. Count the time
    // already spent holding the button so a long press has no trailing input.
    taps.delete(opposite[key]);
    if (!keys[opposite[key]]) taps.set(key, steering(key) ? .045 : 0);
  }
  function move(id, button, cancelled = false) {
    const previous = fingers.get(id);
    fingers.set(id, button);
    if (button === previous) return;
    if (previous && ![...fingers.values()].includes(previous)) {
      const key = previous.dataset.k;
      if (cancelled || button) taps.delete(key);
      keys[key] = false;
      previous.classList.remove('on');
    }
    if (button) {
      const key = button.dataset.k;
      if (!keys[key]) pulse(key);
      keys[key] = true;
      button.classList.add('on');
    }
  }
  function release(id, cancelled) {
    if (!fingers.has(id)) return;
    move(id, null, cancelled);
    fingers.delete(id);
  }
  for (const pad of pads.querySelectorAll('[data-k]')) {
    pad.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      pad.setPointerCapture(e.pointerId);
      move(e.pointerId, pad);
    });
    pad.addEventListener('pointermove', e => {
      if (!fingers.has(e.pointerId)) return;
      const hit = pads.ownerDocument.elementFromPoint(e.clientX, e.clientY)?.closest('[data-k]');
      const target = hit && pads.contains(hit) && steering(hit.dataset.k) === steering(pad.dataset.k);
      const previous = fingers.get(e.pointerId);
      // Bridge narrow gutters and the rounded edges of the active button.
      if (!target && previous && inside(previous, e, 10)) return;
      move(e.pointerId, target ? hit : null, true);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      pad.addEventListener(event, e => release(e.pointerId, event !== 'pointerup'));
    }
    pad.addEventListener('click', e => {
      if (e.detail === 0) pulse(pad.dataset.k);
    });
  }
  function reset() {
    for (const id of fingers.keys()) release(id, true);
    taps.clear();
  }
  reset.sample = dt => {
    if (!taps.size) return keys;
    const sampled = { ...keys };
    for (const [key, time] of taps) {
      // Use only the remaining fraction of the last steering frame. A short
      // tap should turn by the same amount at 30 and 120 Hz.
      sampled[key] = !keys[key] && steering(key) && dt > time ? time / dt : true;
      if (dt > 0 && time <= dt) taps.delete(key);
      else taps.set(key, time - dt);
    }
    return sampled;
  };
  return reset;
}

// Activate toggles on release. A cancelled drag, a button changing function
// (e.g. repair finished) or a menu opening mid-gesture must not fire the tap.
export function bindActions(pads, activate) {
  const pending = new Map();
  for (const button of pads.querySelectorAll('[data-tap]')) {
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0 || pending.has(button)) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      pending.set(button, { id:e.pointerId, action:button.dataset.tap });
      button.classList.add('on');
    });
    function end(e) {
      const press = pending.get(button);
      if (press?.id !== e.pointerId) return;
      pending.delete(button);
      button.classList.remove('on');
      if (e.type === 'pointerup' && press.action === button.dataset.tap && inside(button, e, 4)) {
        activate(press.action);
      }
    }
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, end);
    button.addEventListener('click', e => { if (e.detail === 0) activate(button.dataset.tap); });
  }
  return () => {
    for (const button of pending.keys()) button.classList.remove('on');
    pending.clear();
  };
}
