// Separate from player admission. No raw rows or client identifiers are stored.
const pages = new Set('home play online taipei ride freeway violations learn ranking stats guides practice calculator cameras passport other'.split(' '));
const counters = ['views','unique','first','d1','d7','google','entry','attempt','ready','failed','load','active','slow','frames','start','complete','share'];
export function validated(data) {
  if (!data || !pages.has(data.page) || !['mobile','desktop'].includes(data.device)) return null;
  for (const [key,value] of Object.entries(data)) {
    if (key==='device'||key==='page') continue;
    if (!counters.includes(key)||!Number.isInteger(value)||value<0) return null;
    const max = {load:120000,active:300,frames:100000,slow:100000,complete:100,share:100}[key] || 1;
    if (value>max) return null;
  }
  if ((data.slow||0)>(data.frames||0) || (data.load && !data.ready)) return null;
  if ((data.first||0)+(data.d1||0)+(data.d7||0)>(data.unique||0)) return null;
  return data;
}
export const dateAt = ms => new Date(ms+8*3600000).toISOString().slice(0,10);
export const createSQL = 'CREATE TABLE IF NOT EXISTS usage(day TEXT,page TEXT,device TEXT,'+
  counters.map(k=>'"'+k+'" INTEGER').join(',')+', PRIMARY KEY(day,page,device))';
export const addSQL = 'INSERT INTO usage VALUES ('+Array(3+counters.length).fill('?').join(',')+
  ') ON CONFLICT(day,page,device) DO UPDATE SET '+counters.map(k=>'"'+k+'"="'+k+'"+excluded."'+k+'"').join(',');
export const values = (ms, data) => [dateAt(ms),data.page,data.device,...counters.map(k=>data[k]||0)];
