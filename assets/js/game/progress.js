// Achievements & car skins
import { GOAL } from './challenge.js';
import { VIOLATIONS } from '../violations-data.js';

const collectedCount = (s) => Object.keys(s.collected).length;

export const ACHIEVEMENTS = [
  { id: 'tunnel-quiz', icon: '🏅', name: '雪隧達人', desc: '在頭城答對三道不同的雪隧行車題', check: s => s.stats.tunnelAnswers >= 3 },
  { id: 'tunnel', icon: '⛰️', name: '雪隧好駕駛', desc: '全程繫安全帶，在速限內保持車道與車距通過雪山隧道', check: s => s.stats.tunnelTrips > 0 },
  { id: 'walker', icon: '📷', name: '街角觀察員', desc: '在行人模式完成一輪 3 件模擬檢舉', check: s => s.stats.patrols > 0 },
  { id: 'first-drive', icon: '🚗', name: '初次上路', desc: '在晴空市開出第一段 100 公尺', check: (s) => s.stats.drive > 100 },
  { id: 'belt-first', icon: '🔒', name: '安全第一', desc: '起步前就繫好安全帶', check: (s) => s.stats.beltFirst },
  { id: 'first-ticket', icon: '🎫', name: '罰單初體驗', desc: '收到人生第一張罰單', check: (s) => s.tickets >= 1 },
  { id: 'collector-10', icon: '📒', name: '罰單收藏家', desc: '收集 10 種不同罰單', check: (s) => collectedCount(s) >= 10, reward: 'itasha' },
  { id: 'collector-all', icon: '👑', name: '罰單全圖鑑', desc: `收集全部 ${VIOLATIONS.length} 種罰單`, check: (s) => collectedCount(s) >= VIOLATIONS.length, reward: 'gold' },
  { id: 'sectools', icon: '🧭', name: '晴空市的鄰居', desc: '在選單「設定與更多」逛一個 SecTools.tw 作品', check: (s) => (s.stats.stVisit || 0) >= 1 },
  { id: 'star-tour', icon: '⭐', name: '晴空之旅', desc: '在晴空集星模式依序收集三顆星', check: s => s.stats.starTrips > 0, reward: 'mikan' },
  { id: 'clean-run', icon: '🏁', name: '晴空好駕駛', desc: `完成 ${GOAL} 公尺守法挑戰`, check: s => s.stats.cleanRun, reward: 'sky' },
  { id: 'clean-2', icon: '😇', name: '模範駕駛', desc: '連續守法行駛 2 公里', check: (s) => (s.best || 0) >= 2, reward: 'taxi' },
  { id: 'clean-10', icon: '🏅', name: '交通部長', desc: '連續守法行駛 10 公里', check: (s) => (s.best || 0) >= 10 },
  { id: 'signal-10', icon: '💡', name: '方向燈大師', desc: '打方向燈正確轉彎 10 次', check: (s) => s.stats.signalTurns >= 10 },
  { id: 'yield-5', icon: '🚶', name: '禮讓之心', desc: '在斑馬線前停讓行人 5 次', check: (s) => s.stats.yields >= 5 },
  { id: 'reporter-5', icon: '📹', name: '檢舉達人', desc: '用行車紀錄器檢舉三寶 5 次', check: (s) => s.stats.reports >= 5, reward: 'pickup' },
  { id: 'reported', icon: '📸', name: '被檢舉了！', desc: '在檢舉魔人面前違規', check: (s) => s.stats.reportedBy >= 1 },
  { id: 'sanbao-10', icon: '⚠️', name: '三寶目擊者', desc: '遇見 10 位三寶', check: (s) => s.stats.sanbaoSeen >= 10 },
  { id: 'rich-100k', icon: '💸', name: '繳不完', desc: '累計罰鍰超過 NT$100,000', check: (s) => s.total >= 100000 },
  { id: 'speed-150', icon: '⚡', name: '速度與罰單', desc: '車速突破 150 km/h', check: (s) => s.stats.maxKmh >= 150 },
  { id: 'camera', icon: '📷', name: '笑一個', desc: '被測速照相拍到', check: (s) => s.stats.camFlash >= 1 },
  { id: 'mailed', icon: '📮', name: '逃得了和尚逃不了廟', desc: '甩掉警車，罰單照樣寄到家', check: (s) => s.stats.mailed >= 1 },
  { id: 'good-citizen', icon: '🫡', name: '配合臨檢', desc: '警察要求後 3 秒內停車', check: (s) => s.stats.quickStop >= 1 },
  { id: 'grand-slam', icon: '🎰', name: '違規大滿貫', desc: '一次攔查就收到 5 張以上罰單', check: (s) => s.stats.maxBatch >= 5 },
  { id: 'taipei', icon: '🗼', name: '信義區導航員', desc: '在真實台北模式抵達 3 個目的地', check: (s) => (s.stats.taipei || 0) >= 3 },
  { id: 'ring', icon: '🛣️', name: '國道繞一圈', desc: '開過國道1號晴空環線的四個邊', check: (s) => (s.stats.ringSides || []).length >= 4 },
  { id: 'market', icon: '🏮', name: '夜市巡禮', desc: '來到星燈夜市', check: (s) => s.stats.market },
  { id: 'temple', icon: '⛩️', name: '求張平安符', desc: '開車經過晴空宮', check: (s) => s.stats.temple },
  { id: 'garbage', icon: '🎵', name: '少女的祈禱', desc: '跟著垃圾車聽完一段音樂', check: (s) => s.stats.garbage >= 6, reward: 'garbage' },
  { id: 'ambulance', icon: '🚑', name: '生命通道', desc: '成功避讓救護車', check: (s) => s.stats.ambulanceYield >= 1 },
  { id: 'knock-20', icon: '🎳', name: '路邊保齡球', desc: '撞倒 20 個三角錐、路燈或路樹（現實中請勿模仿）', check: (s) => (s.stats.knocked || 0) >= 20 },
  { id: 'oldst', icon: '🧱', name: '老街散步', desc: '開進晴空老街，記得慢行 30', check: (s) => s.stats.oldst },
  { id: 'stops', icon: '🚦', name: '線後停好停滿', desc: '紅燈時停在停止線與機慢車停等區後方 10 次', check: (s) => s.stats.goodStops >= 10 },
  { id: 'lanes', icon: '🔀', name: '國道紳士', desc: '在國道先打方向燈再變換車道 10 次', check: (s) => s.stats.laneChanges >= 10 },
  { id: 'hook', icon: '🛵', name: '待轉達人', desc: '騎機車完成 3 次兩段式左轉', check: (s) => s.stats.hookTurns >= 3 },
  { id: 'breath', icon: '🚔', name: '開車不喝酒', desc: '在酒測攔檢站停車受檢，酒測值 0', check: (s) => s.stats.breathTests >= 1 },
  { id: 'rain', icon: '☔', name: '雨天慢慢開', desc: '雨天開著頭燈行駛 1 公里', check: (s) => s.stats.rainLit >= 1000 },
  { id: 'stamps', icon: '📅', name: '集章七格', desc: '完成 7 個每日任務', check: (s) => s.stats.stamps >= 7, reward: 'camper' },
  { id: 'night', icon: '🌙', name: '夜行者', desc: '在夜晚開 1 公里', check: (s) => s.stats.nightDrive >= 1000 },
];

export const SKINS = [
  { id: 'sakura', name: '晴空小車', desc: '低車頂斜背轎跑，可自由換色。', colors: [0xff4238, 0xff8fb1, 0x8fd3ff, 0xffd36b, 0x9be3a8, 0xc6a8ff, 0xffffff, 0xff7a59, 0x3d4a7a] },
  { id: 'mikan', name: '橘子汽水號', desc: '橘色車身，奶油白車頂配上貓耳和星星。', unlock: 'star-tour' },
  { id: 'sky', name: '晴空特仕版', desc: '晴空藍車身，搭配黃黑賽車條紋。', unlock: 'clean-run' },
  { id: 'taxi', name: '計程車小黃', desc: '台灣街頭的黃色風景。', unlock: 'clean-2' },
  { id: 'pickup', name: '發財車', desc: '載滿高麗菜的國民貨車。', unlock: 'reporter-5' },
  { id: 'garbage', name: '垃圾車', desc: '按 H 播放《給愛麗絲》，全城的人都會追著你跑。', unlock: 'garbage' },
  { id: 'camper', name: '露營車', desc: '帶著衝浪板和小窗簾，開到哪就住到哪。', unlock: 'stamps' },
  { id: 'itasha', name: '痛車', desc: '貼滿閃亮貼紙的應援車，附彩虹底盤燈。', unlock: 'collector-10' },
  { id: 'gold', name: '黃金罰單號', desc: '用罰單堆出來的榮耀。', unlock: 'collector-all' },
];

export function defaultStats() {
  return { tunnelTrips: 0, tunnelAnswers: 0, patrols: 0, walkReports: 0, starTrips: 0, cleanRun: false, stVisit: 0, drive: 0, beltFirst: false, signalTurns: 0, yields: 0, reports: 0, reportedBy: 0, sanbaoSeen: 0, maxKmh: 0, camFlash: 0, mailed: 0, quickStop: 0, maxBatch: 0, ringSides: [], market: false, temple: false, garbage: 0, ambulanceYield: 0, nightDrive: 0, knocked: 0, oldst: false,
    goodStops: 0, laneChanges: 0, hookTurns: 0, breathTests: 0, nightLit: 0, rainLit: 0, stamps: 0 };
}

export function isUnlocked(save, skin) {
  return !skin.unlock || !!save.ach[skin.unlock];
}
