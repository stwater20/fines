import { VIOLATIONS } from '../assets/js/violations-data.js';
import { NEARBY } from '../assets/js/game/online-protocol.js';

// Only count individual simulated ticket events from this connection.
// No profile, save, location history or lifetime total is accepted.
const fines = new Map(VIOLATIONS.map(v => [v.slug, v.fine]));
export function validFine({ slug, amount }) {
  const range = fines.get(slug);
  return !!range && Number.isSafeInteger(amount) && amount % 100 === 0 &&
    amount >= range[0] && amount <= range[1];
}

export function recordTicket(p, message, now) {
  const { seq, amount } = message;
  if (p.role === 'walk' || !validFine(message) ||
      seq !== (p.seq ?? p.tickets) + 1 || (p.lastTicket != null && now - p.lastTicket < 250)) return false;
  // A citation from another player changes the board, not the sender's sequence.
  p.seq = seq;
  p.total += amount;
  p.tickets++;
  p.lastTicket = now;
  return true;
}

export function ranking(players) {
  let rank = 0, prev;
  return players.filter(p => p.tickets > 0)
    .sort((a,b) => b.total - a.total || b.tickets - a.tickets || a.id - b.id)
    .map((p, index) => {
      if (!prev || p.total !== prev.total || p.tickets !== prev.tickets) rank = index + 1;
      prev = p;
      return { id:p.id, tickets:p.tickets, total:p.total, rank };
    });
}

export function nearest(me, active) {
  if (!me.state) return [];
  const [x,z] = me.state;
  const distance = p => (p.state[0] - x) ** 2 + (p.state[1] - z) ** 2;
  // Keep the best eight without sorting the whole map for each viewer.
  const best = [];
  for (const p of active) {
    if (p === me || !p.state) continue;
    const d = distance(p);
    let i = best.length;
    while (i && d < best[i - 1].d) i--;
    if (i >= NEARBY) continue;
    best.splice(i, 0, { p, d });
    if (best.length > NEARBY) best.pop();
  }
  return best.map(item => item.p);
}
