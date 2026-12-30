import { ACTION_DELAY, MARK_LIFE, PATROL_PAINT, withinReach } from '../assets/js/game/online-protocol.js';
import { WINDOW_RANGE, speedOK, gap } from '../assets/js/game/street-protocol.js';
import { validFine } from './scores.js';

// Only the offending vehicle can open an event, using the same game rules
// and fine ranges as a normal ticket. Other clients can only claim its key.
export function canAct(p) {
  return p.enforce && p.host==null && (p.role === 'walk' || (p.officer && p.role === 'car' && p.state?.[5] === PATROL_PAINT));
}

function usable(p, now) {
  return p.state && now - (p.poseAt ?? p.last) <= 35000 && !(p.role === 'car' && (p.state[3] & 16));
}

export function openCase(p, m, now) {
  if (!p.enforce || p.park || p.host!=null || p.role === 'walk' || !validFine(m) || !p.state ||
      typeof m.key !== 'string' || !/^[a-f0-9]{32}$/.test(m.key)) return false;
  const events = p.cases = (p.cases || []).filter(e => e.until > now);
  // Keep attachments small even during a chain of many different violations.
  if (events.length >= 6 || events.some(e => e.key === m.key || e.slug === m.slug) ||
      p.taken?.includes(m.key)) return false;
  events.push({key:m.key, slug:m.slug, amount:m.amount, until:now + MARK_LIFE});
  return true;
}

export function marks(p, now) {
  return (p.cases || []).filter(e => e.until > now)
    .map(e => ({key:e.key, slug:e.slug, ms:e.until-now}));
}

export function closeCase(p, key) {
  const i = p.cases?.findIndex(e => e.key === key) ?? -1;
  if (i < 0) return false;
  p.cases.splice(i,1);
  return true;
}

// All changes are synchronous in the single map object. Do not take the
// reporter-supplied amount, offence or role, even when included in the packet.
export function claim(actor, target, key, now) {
  if (!canAct(actor) || !target || target === actor || !actor.visible.has(target) ||
      target.park || target.host!=null || target.taipei !== actor.taipei || target.role === 'walk' || !usable(actor,now) ||
      !usable(target,now) || !withinReach(actor.role === 'walk', actor.state, target.state)) return null;
  if (actor.pulling===key && !actor.park) return null;
  if (actor.park && (gap(actor.state,target.state)>WINDOW_RANGE || !speedOK(target,now))) return null;
  if (actor.actedAt != null && now - actor.actedAt < ACTION_DELAY) return null;
  const event = target.cases?.find(e => e.key === key && e.until > now);
  if (!event) return null;
  actor.actedAt = now;
  closeCase(target,key);
  // Ignore an auto-ticket crossing the network at the same instant.
  target.taken = [...(target.taken || []),key].slice(-8);
  target.seq ??= target.tickets;
  target.total += event.amount;
  target.tickets++;
  return event;
}
