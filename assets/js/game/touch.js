// Capture only gestures that started on a driving button. A finger may slide
// across the gap between buttons without cancelling a different finger.
export function bindDrivingPads(pads, keys) {
  const fingers = new Map();
  function move(id, button) {
    const previous = fingers.get(id);
    fingers.set(id, button);
    if (button === previous) return;
    if (previous && ![...fingers.values()].includes(previous)) {
      keys[previous.dataset.k] = false;
      previous.classList.remove('on');
    }
    if (button) {
      keys[button.dataset.k] = true;
      button.classList.add('on');
    }
  }
  function release(id) {
    if (!fingers.has(id)) return;
    move(id, null);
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
      move(e.pointerId, hit && pads.contains(hit) ? hit : null);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      pad.addEventListener(event, e => release(e.pointerId));
    }
  }
  return () => { for (const id of fingers.keys()) release(id); };
}
