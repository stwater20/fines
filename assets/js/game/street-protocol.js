// Only preset phrases and synthetic plates cross the network.
export const PHRASES = ['你好！','一起走吧','我在這裡等你','謝謝讓路','請稍等我一下','方便載我嗎？','我有打方向燈啊','警察先生不好意思','前方有狀況，請慢行','一路平安！'];
export const PLATE = /^[A-Z]{3}-[0-9]{4}$/;
export const MEET = /^[a-f0-9]{24}$/;
export const BOARD_RANGE = 7, WINDOW_RANGE = 5, CALL_LIFE = 20000;
export const isPlate = s => typeof s === 'string' && PLATE.test(s);
export const gap = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
export const speedOK = (p,now) => now-(p.movedAt ?? 0) >= 650;
export const parked = p => !!p.park || p.role === 'walk';
export const validGear = m => isPlate(m.plate) && Number.isInteger(m.rim) && m.rim>=0 && m.rim<=3;
