// Picture quality: four tiers, chosen by hand or by a governor that watches real frame times. No three.js in the
// governor, so its decisions are tested in Node (tools/quality.test.mjs).

/** dpr: pixel-ratio cap · samples: MSAA · shadow: map size · bloom: glow resolution (0 = off) · rain: particle share · reach: how far small detail is drawn */
export const TIERS = [
  { id: 'low', dpr: 1, samples: 0, shadow: 1024, bloom: 0, rain: 0.35, reach: 0.5 },
  { id: 'fair', dpr: 1.15, samples: 2, shadow: 1024, bloom: 0.5, rain: 0.6, reach: 0.7 },
  { id: 'mid', dpr: 1.4, samples: 4, shadow: 2048, bloom: 0.5, rain: 0.8, reach: 0.85 },
  { id: 'high', dpr: 1.75, samples: 4, shadow: 2048, bloom: 1, rain: 1, reach: 1 },
];
export const CHOICES = [['auto', '自動'], ['high', '高'], ['mid', '中'], ['low', '低']];
export const tierOf = (id) => Math.max(0, TIERS.findIndex(t => t.id === id));

const WINDOW = 80;              // frames per verdict
const SLOW = 23, FAST = 18.5;   // median ms: below ~43 fps step down, near 60 fps consider stepping up
const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };

/**
 * Steps the tier down after two slow windows in a row, and carefully back up after a long smooth stretch. A tier
 * that turned out too heavy is not tried again for a while (twice as long each time). If stepping down does not
 * make frames any faster, the limit is outside the game (battery saver, a 30 Hz display): undo it and stop.
 */
export class AutoQuality {
  constructor(tier = TIERS.length - 1) { this.tier = tier; this.reset(); this.fails = 0; this.locked = false; }
  reset() { this.buf = []; this.slow = 0; this.good = 0; this.wait = 1; }
  /** feed one frame time in ms; returns the tier to use */
  frame(ms) {
    if (this.locked || ms > 400) return this.tier; // a tab switch or a loading hitch says nothing about speed
    this.buf.push(ms);
    if (this.buf.length < WINDOW) return this.tier;
    const m = median(this.buf); this.buf = [];
    if (this.wait > 0) { this.wait--; return this.tier; } // ignore the window right after a change
    if (this.trial) { // verdict on the last step down
      const { from, before } = this.trial; this.trial = null;
      if (m > SLOW && m > before * 0.93) { this.locked = true; return (this.tier = from); }
    }
    if (m > SLOW) {
      this.good = 0;
      if (++this.slow >= 2 && this.tier > 0) {
        if (this.raised) { this.fails++; this.raised = false; }
        this.trial = { from: this.tier, before: m };
        this.tier--; this.slow = 0; this.wait = 1;
      }
    } else {
      this.slow = 0; this.good = m < FAST ? this.good + 1 : 0;
      if (this.good >= 10 * 2 ** this.fails && this.tier < TIERS.length - 1) { this.tier++; this.good = 0; this.wait = 1; this.raised = true; }
    }
    return this.tier;
  }
}
