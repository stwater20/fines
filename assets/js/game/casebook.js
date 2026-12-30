import { BY_SLUG } from '../violations-data.js';
import { saveImage, canShare } from './share.js';
import { dayKey, weekly, logTicket, QUIZ, review } from './street-data.js';
const fmt = n=>n.toLocaleString('zh-TW');
const cash = n=>'NT$ '+fmt(n);
const queue=new Set();
// Keep large JPEGs out of the frequent progress saves. Reuse eight slots even
// across reloads. A late encoder callback must never restore a deleted photo.
const photos = new WeakMap();
const erased = new WeakSet();
const slotKey = n=>'fines.evidence.'+n;
function storePhoto(doc) {
  if (doc.slot==null || erased.has(doc)) return;
  try {
    const key=slotKey(doc.slot);
    localStorage.removeItem(key);
    if (photos.has(doc)) localStorage.setItem(key,doc.id+'|'+photos.get(doc));
  } catch { /* storage unavailable or full, keep the in-memory image */ }
}
function readPhoto(doc) {
  if (photos.has(doc)) return photos.get(doc);
  try {
    const raw=localStorage.getItem(slotKey(doc.slot));
    if (raw?.startsWith(doc.id+'|')) return raw.slice(doc.id.length+1);
  } catch { /* the text record remains available */ }
}
export function erasePhotos(files=[]) {
  for (const doc of files) {
    erased.add(doc);
    photos.delete(doc);
    if (doc.slot!=null) try { localStorage.removeItem(slotKey(doc.slot)); } catch {}
  }
}

export function captureTicket(t,p,data) {
  const facts={kmh:Math.round(p.kmh),belt:p.belt,helmet:p.helmet,phone:p.phone,lights:p.lights,
    excess:data.excess,low:!!data.low,role:p.role};
  t.file={id:t.key||crypto.randomUUID(),slug:t.v.slug,place:t.place,charge:t.charge,at:Date.now(),time:t.time,facts};
  queue.add(t.file);
}
// Read the scene immediately after the next render, before the GPU discards the buffer.
// No camera API, continuous recording or transmission of images.
export function captureFrame(canvas) {
  if (!queue.size) return;
  const shot=document.createElement('canvas');
  const k=Math.min(1,512/Math.max(canvas.width,canvas.height));
  shot.width=Math.max(1,Math.round(canvas.width*k)); shot.height=Math.max(1,Math.round(canvas.height*k));
  try {
    shot.getContext('2d').drawImage(canvas,0,0,shot.width,shot.height);
    const docs=[...queue];
    shot.toBlob(blob=>{
      if (!blob || blob.size>96000) return;
      const reader=new FileReader();
      reader.onload=()=>{
        for (const doc of docs) if (!erased.has(doc)) {
          photos.set(doc,reader.result);
          storePhoto(doc);
        }
      };
      reader.readAsDataURL(blob);
    },'image/jpeg',.74);
  } catch { /* facts still available when the browser cannot read a frame */ }
  queue.clear();
}

export function fileTicket(save,t) {
  if (!t.file) return;
  t.file.source=t.enforced || t.tags?.join('、') || '電腦警察';
  const slot=((save.files?.[0]?.slot ?? -1)+1)%8;
  erasePhotos(save.files?.slice(7));
  t.file.slot=slot;
  storePhoto(t.file);
  logTicket(save,dayKey(t.file.at),t.file);
}
export function evidence(h,doc) {
  const {save,render,btn,esc,body,commit}=h, v=BY_SLUG[doc.slug], f=doc.facts;
  const tags=[f.kmh+' km/h', f.role==='car' ? (f.belt?'已繫安全帶':'未繫安全帶') : (f.helmet?'已戴安全帽':'未戴安全帽'),f.lights?'頭燈開':'頭燈關',f.phone?'使用手機':'未使用手機'];
  const opts=['當時沒有違規','金額有誤','重複開單'];
  const summary=()=> doc.review ? '<article><b>模擬申訴結果 · '+opts[doc.review.index]+'</b><p>'+esc(doc.review.reply)+'</p></article>' :
    '<h3>提出模擬申訴</h3><div class="rd-grid">'+opts.map((t,i)=>btn('appeal'+i,t)).join('')+'</div>';
  render('違規證據', '<h3>'+esc(v.name)+'　'+cash(doc.charge)+'</h3><p>'+dayKey(doc.at)+' '+esc(doc.time)+'　'+esc(doc.place)+' · '+esc(doc.source)+'</p>'+
    '<div class="rd-evidence"></div><p>'+tags.join(' · ')+'</p><article>'+esc(v.summary)+' <a href="../violations/'+v.slug+'/" target="_blank" rel="noopener">看情境</a></article>'+
    '<div id="rd-review">'+summary()+'</div><p>只用這台裝置的遊戲紀錄複查，不影響排行，也不會送交機關。</p>', op=>{
      if (!/^appeal[0-2]$/.test(op) || doc.review) return;
      const index=Number(op.slice(-1));
      const duplicate=save().files.filter(d=>d.id===doc.id).length>1;
      doc.review={index,reply:review({...doc,duplicate},v.fine,['facts','amount','duplicate'][index])};
      commit(); body.querySelector('#rd-review').innerHTML=summary();
      body.querySelector('#rd-review').scrollIntoView({block:'nearest'});
    });
  const slot=body.querySelector('.rd-evidence');
  const photo=readPhoto(doc);
  if (photo?.startsWith('data:image/jpeg;base64,')) {
    const im=new Image(); im.alt='違規偵測當下的遊戲實景'; im.src=photo; slot.append(im);
  } else slot.textContent='本次未擷取到畫面，仍可查閱偵測資料。';
}

function reportImage(w) {
  const canvas=document.createElement('canvas'); canvas.width=900; canvas.height=1100;
  const c=canvas.getContext('2d'), acid='#ffe137', fg='#f8f8fc', muted='#c4c6d7';
  function text(s,x,y,size,color=fg,weight=800,max=778) {
    c.fillStyle=color; c.font=weight+' '+size+'px "Noto Sans TC",sans-serif'; c.fillText(s,x,y,max);
  }
  c.fillStyle='#15161e'; c.fillRect(0,0,900,1100);
  c.fillStyle=acid; c.fillRect(56,56,12,65);
  text('罰單物語   /   七日週報',92,104,46);
  text(w.days[0].date+'    —    '+w.days[6].date,56,178,29,muted);
  text(cash(w.cost),56,310,92,acid,900,605); text(w.count+' 張',693,305,42,fg,900,156);
  text('遊戲模擬罰鍰',57,364,26,muted);
  const max=Math.max(1,...w.days.map(d=>d.n));
  w.days.forEach((d,i)=>{
    const x=60+i*113,h=Math.max(4,164*d.n/max);
    c.fillStyle=d.n?acid:'#444656'; c.fillRect(x,620-h,82,h);
    text(String(d.n),x,604-h,27); text(d.date.slice(5).replace('-','/'),x,662,24,muted);
  });
  text('本週常見狀況',56,752,32,acid);
  if (!w.top.length) text('這七天零罰單，繼續保持！',56,832,39);
  w.top.forEach(([k,n],i)=>{ text(BY_SLUG[k]?.short||k,56,811+i*53,33); text(n+' 張',706,811+i*53,32,muted,700,134); });
  c.fillStyle='#30313b'; c.fillRect(56,958,788,2);
  text('罰單留在遊戲裡，現實上路請守法。',56,1016,32);
  text('fines.sectools.tw    •    個人遊戲紀錄',56,1061,22,muted);
  return canvas;
}
export function journal(h) {
  const {save,render,btn,body}=h, s=save(), w=weekly(s);
  const list=(s.files||[]).filter(d=>BY_SLUG[d.slug]);
  render('罰單週報', '<div class="rd-report"><div></div><section><b>'+w.count+' 張 · '+cash(w.cost)+'</b><p>含今天共七天，從這版開始累計。圖片不含車牌、位置和違規照片。</p>'+
    btn('png','儲存週報圖片',true)+(canShare()?btn('share','分享週報'):'')+'</section></div>'+
    '<h3>違規證據與模擬申訴</h3><p>最近 8 張，僅存在這台裝置。'+(list.length?'':'還沒有新的罰單。')+'</p>'+
    list.map((d,i)=>btn('file'+i,dayKey(d.at).slice(5)+'　'+BY_SLUG[d.slug].short+'　'+cash(d.charge)+(d.review?' · 已複查':''))).join('')+
    (list.length?btn('erase','清除證據照片'):''),
    async op=>{
      if(op.startsWith('file')) return evidence(h,list[Number(op.slice(4))]);
      if (op==='erase') {
        if (!confirm('清除這台裝置上的違規照片？將保留文字紀錄。')) return;
        erasePhotos(list); h.commit(); return h.tell('照片已清除。');
      }
      if (!image) return h.tell('圖片準備中，請再按一次。');
      if (op==='share') {
        try { await navigator.share({files:[new File([image],'fines-week.png',{type:'image/png'})],title:'我的罰單週報'}); }
        catch(e) { if(e.name!=='AbortError') h.tell('無法分享，請先儲存圖片。'); }
      } else if (op==='png') saveImage(image,'fines-week.png');
    });
  const c=reportImage(w); let image;
  c.setAttribute('aria-label','七日罰單長條圖'); body.querySelector('.rd-report div').append(c);
  c.toBlob(blob=>{image=blob;});
}

function diagram(kind) {
  const car=(x,y,c,t,rotate=0)=>'<g transform="translate('+x+' '+y+') rotate('+rotate+')"><rect x="-18" y="-27" width="36" height="54" rx="8" fill="'+c+'" stroke="#101523" stroke-width="3"/><path d="M-14 -11L-11 -20H11L14 -11M-13 13H13L10 21H-10Z" fill="#233049"/><text y="7" font-size="20" fill="#111"><tspan>'+t+'</tspan></text></g>';
  const edge=kind==='curb'||kind==='walk',zebra=kind==='cross';
  return '<svg class="rd-scene" viewBox="0 0 340 145" aria-hidden="true" text-anchor="middle" font-weight="900"><rect width="340" height="145" fill="#94998b"/><path fill="#393e4a" d="M68 0H272V145H68Z"/><path stroke="#eee" stroke-dasharray="17 11" d="M170 0V145"/>'+
    (edge?'<path stroke="#ef5544" stroke-width="5" d="M270 4V145"/><rect x="80" y="38" width="62" height="90" rx="3" fill="none" stroke="#fff" stroke-width="2"/>':'')+
    (zebra||kind==='stop'?'<path stroke="white" stroke-width="23" stroke-dasharray="9 7" d="M69 38H270"/><path stroke="white" stroke-width="4" d="M68 64H270"/>':'')+
    (zebra?'<circle cx="183" cy="38" r="10" fill="#ffc364"/><circle cx="183" cy="36" r="6" fill="#493121"/>':'')+
    (kind==='stop'?'<rect x="20" y="7" width="28" height="68" rx="10" fill="#101720"/><circle cx="34" cy="22" r="10" fill="#ff4937"/>':'')+
    (kind==='fast'?'<circle cx="35" cy="42" r="25" stroke="#ef5544" stroke-width="5" fill="white"/><text x="35" y="49" font-size="20">50</text><text x="112" y="39" fill="white">45 km/h</text><text x="223" y="39" fill="white">70 km/h</text>':'')+
    car(kind==='walk'?310:112,kind==='stop'?30:94,'#ffdf44','A',kind==='turn'?45:0)+car(kind==='walk'?111:kind==='curb'?245:222,zebra?45:94,'#73d8ff','B',kind==='turn'?45:0)+'</svg>';
}
export function judge(h,i=0,score=0) {
  const {render,btn,body,esc}=h;
  if (i===QUIZ.length) return render('本輪結算','<h3>判對 '+score+' / '+i+' 件</h3><p>這是遊戲情境練習。真實處罰請依政府現行法規與個案認定。</p>'+btn('again','再挑戰一次',true),()=>judge(h));
  const [scene,car,slug,kind]=QUIZ[i],v=BY_SLUG[slug];
  let chosen='',done=false;
  const options=[slug,QUIZ[(i+2)%QUIZ.length][2],QUIZ[(i+4)%QUIZ.length][2]];
  const rows=()=>'<h3>哪輛車違規？</h3><div class="rd-grid">'+['A','B'].map(t=>btn(t,t+' 車',t===chosen)).join('')+'</div>'+
    (chosen?'<h3>該開哪張罰單？</h3>'+[1,2,0].map(k=>options[(k+i)%3]).map(k=>btn('v-'+k,BY_SLUG[k].short)).join(''):'');
  render('換你當裁判 · '+(i+1)+' / '+QUIZ.length,diagram(kind)+'<p>'+scene+'</p><section>'+rows()+'</section>',op=>{
    if(op==='next') return judge(h,i+1,score);
    if(done) return;
    if(op==='A'||op==='B'){chosen=op;body.querySelector('section').innerHTML=rows();return;}
    if(!chosen||!op.startsWith('v-'))return;
    done=true;
    const right=chosen===car&&op==='v-'+slug;
    if(right) score++;
    body.querySelector('section').innerHTML='<h3>'+(right?'答對了！':'再看一次')+'　'+car+' 車 · '+esc(v.name)+'</h3><p>'+esc(v.summary)+'</p>'+btn('next',i===5?'看結果':'下一題',true);
    body.querySelector('section').scrollIntoView({block:'nearest'});
  });
}
