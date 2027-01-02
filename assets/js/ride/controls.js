// Each thumb owns the group it started on. Sliding to a sibling is intentional,
// drifting off the group releases it, and another thumb can keep holding a key.
export function bindRidePad(pad, held, running, changeLane) {
  const doc = pad.ownerDocument;
  const touches = new Map();
  let pending = null;
  function steer(button) {
    if (button.id === 'left') changeLane(-1);
    if (button.id === 'right') changeLane(1);
  }
  function move(contact, button, released = false) {
    const old = contact.button;
    if (old === button) return;
    contact.button = button;
    if (!released && pending?.owner === contact) pending = null;
    if (old && ![...touches.values()].some(t => t.button === old)) {
      old.classList.remove('pressed');
      held.delete(old.id);
    }
    if (!button) return;
    button.classList.add('pressed');
    if (button.id === 'gas' || button.id === 'brake') {
      if (!held.has(button.id)) pending = { owner:contact, pedal:button.id };
      held.add(button.id);
    } else if (contact.lastDirection !== button) {
      // No repeat when a long press drifts out of a button and back in.
      contact.lastDirection = button;
      steer(button);
    }
  }
  function release(id, released = false) {
    const contact = touches.get(id);
    if (!contact) return;
    move(contact, null, released);
    touches.delete(id);
  }
  pad.addEventListener('contextmenu', e => e.preventDefault());
  pad.addEventListener('pointerdown', e => {
    const button = e.target.closest('button');
    if (!button || e.button !== 0 || !running()) return;
    e.preventDefault();
    release(e.pointerId);
    const contact = { group: button.parentElement };
    touches.set(e.pointerId, contact);
    // Document listeners still catch the release if capture is unavailable.
    try { button.setPointerCapture(e.pointerId); } catch { /* Already released. */ }
    move(contact, button);
  });
  doc.addEventListener('pointermove', e => {
    const contact = touches.get(e.pointerId);
    if (!contact) return;
    if (!running() || (e.pointerType === 'mouse' && !(e.buttons & 1))) {
      release(e.pointerId);
      return;
    }
    const hit = doc.elementFromPoint(e.clientX, e.clientY)?.closest('button');
    move(contact, hit?.parentElement === contact.group ? hit : null);
  }, true);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    doc.addEventListener(type, e => release(e.pointerId, type === 'pointerup'), true);
  }
  // Pointer presses already acted on contact. Retain keyboard/AT activation.
  pad.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button || !running() || e.detail || e.pointerType) return;
    if (button.id === 'gas' || button.id === 'brake') pending = { pedal:button.id };
    else steer(button);
  });
  function reset() {
    for (const id of touches.keys()) release(id);
    pending = null;
  }
  // A quick tap between frames must still disengage cruise once. An ongoing
  // press is sampled directly from held, without adding a frame on release.
  reset.takeTap = () => {
    const tap = pending?.pedal;
    pending = null;
    return tap;
  };
  return reset;
}
