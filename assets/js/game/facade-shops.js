// 騎樓店面。白天與夜晚共用櫥窗、玻璃門和店內陳設的位置，只有透光的區域會亮。
import { rng, text } from './kit.js';

const bottles = ['#e76639', '#8bc8de', '#94ad43', '#ffd983', '#eeeef2', '#e3a2a2', '#5185a9'];

function windowShop(type, night) {
  return g => {
    const R = rng(259), grocery = type === 'store' || type === 'shopGoods';
    const fill = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const metal = night ? '#100e14' : '#344253', warm = night ? '#ffc47e' : '#ffe8c9';
    const background = g.createLinearGradient(0, 0, 0, 128);
    background.addColorStop(0, night ? '#3f3946' : '#556175');
    background.addColorStop(.32, night ? '#cb9563' : '#dbc49e');
    background.addColorStop(1, night ? '#211d2b' : '#536073');
    fill(background, 0, 0, 128, 128);

    if (grocery) {
      for (let k = 0; k < 4; k++) {
        const y = 44 + k * 18;
        fill(metal, 5, y, 118, 4);
        fill('#efe5bf', 5, y, 118, 1);
        for (let x = 8; x < 118; x += 7) {
          const h = R.int(7, 13), col = R.pick(bottles);
          fill(col, x, y - h, 6, h);
          fill('#fff8', x, y - h + 2, 5, 2);
          fill('#14192f44', x + 4, y - h, 2, h);
        }
      }
      fill(type === 'store' ? '#036d61' : '#ae3533', 3, 100, 122, 17);
      fill('#ffe7ac', 3, 101, 122, 2);
    } else if (type === 'motor') {
      // Spare wheels, tools and a small scooter on the repair stand.
      fill('#24303f', 6, 23, 116, 92);
      const wheel = (x, y, r) => {
        for (const [scale, color] of [[1, '#121824'], [.67, '#c9d2de'], [.5, '#58606a'], [.18, '#d4d4db']]) {
          g.beginPath(); g.arc(x, y, r * scale, 0, Math.PI * 2);
          g.fillStyle = color; g.fill();
        }
      };
      for (const x of [18, 41, 86, 109]) wheel(x, 37, 10);
      fill('#646d81', 5, 48, 118, 2);
      for (const x of [11, 103]) {
        fill('#923826', x, 70, 15, 31);
        for (let y = 73; y < 99; y += 5) fill('#df8268', x + 2, y, 11, 1);
      }
      wheel(42, 96, 11); wheel(88, 96, 11);
      fill('#cf5633', 32, 73, 29, 15);
      fill('#f57749', 49, 84, 34, 6);
      fill('#111b2c', 33, 69, 26, 5);
      fill('#ffc152', 74, 62, 12, 27);
      fill('#d8dfe9', 70, 60, 19, 4);
      fill('#a3adb5', 22, 107, 83, 4);
    } else if (type === 'shopFood') {
      fill('#972622', 4, 26, 120, 19);
      text(g, '牛肉麵 · 滷肉飯 · 燙青菜', 64, 36, 114, 14, '#fff7cd');
      for (const x of [22, 64, 106]) {
        fill(metal, x, 45, 1, 13);
        g.fillStyle = '#aa3525'; g.beginPath(); g.arc(x, 59, 8, Math.PI, Math.PI * 2); g.fill();
        fill(warm, x - 7, 59, 14, 3);
        fill('#f2e6d5', x - 6, 73, 12, 6);
        fill('#f26d3e', x - 5, 73, 10, 2);
      }
      fill('#522c24', 3, 80, 122, 43);
      for (let x = 6; x < 126; x += 5) fill('#98623d', x, 81, 2, 39);
      fill('#db9654', 0, 79, 128, 4);
    } else {
      fill('#3b4e6499', 7, 24, 114, 92);
      for (const x of [10, 100]) {
        fill('#fff8de', x, 32, 20, 32);
        fill(x === 10 ? '#cf5133' : '#307488', x + 2, 35, 16, 18);
        fill('#92898a', x + 2, 56, 12, 2);
        for (let i = 0; i < 15; i++) {
          g.beginPath(); g.ellipse(x + 10 + R.range(-8, 8), R.range(82, 99), 3, 10, R.range(-1, 1), 0, 7);
          g.fillStyle = R.pick(['#366451', '#598455', '#26432f']); g.fill();
        }
        fill('#ad7652', x, 100, 20, 14);
      }
      fill('#fff8de88', 41, 52, 44, 2);
      for (const x of [58, 68]) fill('#c7cacf', x, 65, 2, 15);
    }

    // Street reflections, transom, frames, ceiling lights and a recessed threshold.
    fill(night ? '#12102140' : '#25345055', 0, 0, 128, 128);
    g.fillStyle = night ? '#fff8dc0d' : '#e6fcff2e';
    for (const x of [46, 65, 121]) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x - 65, 128); g.lineTo(x - 54, 128); g.lineTo(x + 11, 0); g.fill();
    }
    for (const x of [0, 62, 123]) fill(metal, x, 0, 5, 128);
    if (type === 'shopGlass') for (const x of [33, 92]) fill(metal, x, 20, 3, 108);
    fill(metal, 0, 18, 128, 4); fill(metal, 0, 118, 128, 10);
    fill(night ? '#302834' : '#a1aab1', 0, 118, 128, 2);
    fill(metal, 0, 0, 128, 5);
    for (const x of [10, 73]) fill(type === 'store' ? '#d5f7ff' : warm, x, 10, 45, 3);
  };
}
export const shopPanel = type => [128, 128, windowShop(type, false), windowShop(type, true)];
