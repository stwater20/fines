// Static data, no location permissions or remote tiles. Zoom affects the
// presentation only. The paged list always covers the full search.
const pick = id => document.getElementById('cm-' + id);
const names = {local:'一般道路測速', national:'國道固定測速', stop:'交流道與設施'};
const pageSize=5;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const roadName = r => '國道' + r.number + (/^\d+$/.test(r.number) ? '號' : '');
function norm(value) {
  return value.normalize('NFKC').toLowerCase().replace(/台/g, '臺')
    .replace(/國(?:道)?(十|[一二三四五六七八九]|\d+)號?/g, (_, n) =>
      '國' + (Number(n) || '〇一二三四五六七八九十'.indexOf(n)) + '號');
}

// Never link by array offset. The public data can be reordered on refresh.
function recordId(row) {
  if(row.kind==='stop')return 's-'+row.road+'-'+row.m;
  if(row.camera!=null)return 'n-'+row.road+'-'+row.camera+'-'+row.m;
  // The general list and excluded ramps lack a game equipment ID. Give
  // their location and direction a compact, deterministic URL key.
  const text=[row.area||row.road,row.district,row.address,row.direction].join('|');
  let key=2166136261;
  for(let i=0;i<text.length;i++)key=Math.imul(key^text.charCodeAt(i),16777619);
  return 'p-'+(key>>>0).toString(36);
}

export function prepare(data) {
  const records = data.rows.map(r => ({...r,kind:r.road?'national':'local'}));
  for (const [road, r] of Object.entries(data.roads)) {
    for (const [km,address,m,point] of r.places) records.push({kind:'stop',road,address,m,km,point});
  }
  for (const row of records) {
    const r = data.roads[row.road];
    row.id=recordId(row);
    row.label = r ? roadName(r) + ' ' + r.name : row.area + row.district;
    row.search = norm([row.label,row.address,row.direction,row.authority,row.m != null ? (row.m/1000)+'K' : '',
      row.km != null ? row.km+'公里' : '',row.tunnel,row.tunnel==='雪山隧道'?'雪隧':''].join(' '));
  }
  // Interleave camera locations and facilities in route order.
  const collator=new Intl.Collator('en',{numeric:true});
  return records.sort((a,b) => a.road && b.road ?
    collator.compare(a.road,b.road) || (a.m??Infinity)-(b.m??Infinity) :
    Number(!!a.road)-Number(!!b.road));
}

export function filterRows(records,{area='',kind='',limit='',q=''}) {
  const terms = norm(q.trim()).split(/\s+/);
  return records.filter(r => (!kind || r.kind===kind) && (!area || (r.area||r.road)===area) &&
    (!limit || r.limit===Number(limit)) && terms.every(t=>r.search.includes(t)));
}

export function lookupLink(href,{q,area,kind,limit},page,active) {
  const url=new URL(href);
  url.search='';
  if(q?.trim())url.searchParams.set('q',q.trim());
  if(area)url.searchParams.set(/^\d/.test(area)?'road':'city',area);
  if(kind)url.searchParams.set('kind',kind);
  if(limit)url.searchParams.set('limit',limit);
  if(active)url.searchParams.set('id',active.id);
  if(page||active)url.searchParams.set('page',page+1);
  url.hash=active?'cm-card':page?'cm-list':'lookup';
  return url;
}

export function restoreSelection(rows,params) {
  const id=params.get('id'),number=Number(params.get('page'));
  // Resolve only within the filtered results. A stale ID must never select
  // the row now occupying the same place in the list.
  const active=id ? rows.find(r=>r.id===id)||null : rows.length===1?rows[0]:null;
  const page=Number.isInteger(number)&&number>0&&number<=Math.ceil(rows.length/pageSize)
    ? number-1 : active?Math.floor(rows.indexOf(active)/pageSize):0;
  return {active,page};
}

// Use selectable facility metres, including rounded terminal km boards.
// Omit ramps and records flagged for review by the game data importer.
export function practice(row,r) {
  if (!r || row.m == null) return [];
  const stops=r.places;
  function link(from,to) {
    const dir = r.dirs[Number(to[2]<from[2])];
    const query = new URLSearchParams({from:from[2],to:to[2],scale:10,view:'chase',period:'day'});
    return {href:'../freeway/'+row.road+'/?'+query+'#fw-form',label:'練習'+dir+'向 → '+to[1]};
  }
  if (row.kind==='stop') {
    const i=stops.findIndex(s=>s[2]===row.m);
    return [stops[i+1],stops[i-1]].filter(Boolean).map(to=>link(stops[i],to));
  }
  const from = stops.filter(s=>s[2]<row.m).at(-1) || stops[0];
  const to = stops.find(s=>s[2]>row.m) || stops.at(-1);
  return [row.direction.endsWith(r.dirs[0]) ? link(from,to) : link(to,from)];
}

const project = ([lon,lat]) => [(lon-120)*.915,25.4-lat];
const maxZoom=28000;
function mapView(data,select) {
  const canvas=pick('canvas'), ctx=canvas.getContext('2d');
  const path = (lines,closed) => {
    const p=new Path2D();
    for(const line of lines) {
      p.moveTo(...project(line[0]));
      for (let i=1;i<line.length;i++) p.lineTo(...project(line[i]));
      if(closed)p.closePath();
    }
    return p;
  };
  const counties=Object.entries(data.areas).map(([name,lines])=>[name,path(lines,true)]);
  const roads=Object.entries(data.roads).map(([key,r])=>[key,path([r.path],false)]);
  let w=0,h=0,x=0,y=0,z=1,centerX=0,centerY=0,frame=0;
  let points=[],active=null,groups=[],area='';
  const bounds=[[118.1,25.4],[122.05,21.85]].map(project);
  const screen = ([a,b])=>[centerX+(a-x)*z,centerY+(b-y)*z];
  // Place labels only in free space beside a marker. A label identifies
  // the first record there, never the full extent of an administrative area.
  function labels() {
    const used=new Set(),boxes=[];
    ctx.font='600 12px system-ui';ctx.textAlign='left';
    for(const g of groups) {
      if(used.size>=12)break;
      const row=g.active?active:g.items[0].row;
      const text=row.road ? roadName(data.roads[row.road]) : (z>1000&&row.district)||row.area;
      if(used.has(text)||g.y<42||g.y>h-45)continue;
      const width=ctx.measureText(text).width;
      for(const left of [g.x+24,g.x-24-width]) {
        const right=left+width;
        if(left<8||right>w-(g.y<173?68:8))continue;
        if(groups.some(p=>p.x>left-22 && p.x<right+22 && Math.abs(p.y-g.y)<26))continue;
        if(boxes.some(b=>b.right>left-10 && b.left<right+10 && Math.abs(b.y-g.y)<24))continue;
        boxes.push({left,right,y:g.y});used.add(text);
        ctx.lineWidth=3;ctx.strokeStyle='#0d242c';ctx.strokeText(text,left,g.y);
        ctx.fillStyle='#d2edeb';ctx.fillText(text,left,g.y);
        break;
      }
    }
  }
  function draw() {
    frame=0;
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.translate(centerX-x*z,centerY-y*z);
    ctx.scale(z,z);
    for (const [key,p] of counties) {
      ctx.fillStyle=key===area?'#32685e':'#204953';
      ctx.strokeStyle='#508083';ctx.lineWidth=.8/z;
      ctx.fill(p,'evenodd');ctx.stroke(p);
    }
    for (const [key,p] of roads) {
      ctx.lineWidth=(key===area?3:1.5)/z;
      ctx.strokeStyle=key===area?'#fff':'#76bcc0';ctx.stroke(p);
    }
    ctx.restore();
    // Bin nearby markers in screen pixels. Keep coincident records selectable
    // as a group, including opposite camera directions at the same coordinate.
    const cells=new Map(),size=40;
    groups=[];
    for(const p of points) {
      const [a,b]=screen(p.xy);
      if(a<0||b<0||a>w||b>h)continue;
      const i=Math.floor(a/size), j=Math.floor(b/size);
      let g;
      for(let u=i-1;u<=i+1&&!g;u++)for(let v=j-1;v<=j+1&&!g;v++) {
        g=cells.get(u+','+v)?.find(c=>(c.x-a)**2+(c.y-b)**2<size*size);
      }
      if(!g) {
        g={x:a,y:b,items:[],cameras:0};
        const key=i+','+j;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(g);
        groups.push(g);
      }
      g.items.push(p);
      if(p.row.kind!=='stop')g.cameras++;
      if(active===p.row)g.active=true;
    }
    ctx.font='bold 13px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const g of groups) {
      const n=g.items.length;
      ctx.beginPath();
      ctx.arc(g.x,g.y,n>1?Math.min(18,12+Math.log10(n)*2.5):7,0,Math.PI*2);
      ctx.fillStyle=g.cameras?'#ffc13b':'#73f1de';ctx.fill();
      ctx.lineWidth=g.active?3:1.6;ctx.strokeStyle=g.active?'white':'#102435';ctx.stroke();
      if(n>1){ctx.fillStyle='#101a26';ctx.fillText(String(n),g.x,g.y);}
    }
    labels();
    ctx.fillStyle='#c8dfe6';ctx.font='bold 11px system-ui';ctx.textAlign='left';
    const km=[100,50,20,10,5,2,1,.5,.2,.1].find(k=>k*z/111<76) || .1;
    ctx.fillText(km>=1?km+' km':Math.round(km*1000)+' m',14,h-25);
    ctx.fillRect(14,h-15,km*z/111,2);
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
  function fit(sub=points){
    const coords=sub.length?sub.map(p=>p.xy):bounds;
    const xs=coords.map(c=>c[0]),ys=coords.map(c=>c[1]);
    const left=Math.min(...xs),top=Math.min(...ys);
    const dx=Math.max(...xs)-left,dy=Math.max(...ys)-top;
    x=left+dx/2; y=top+dy/2;
    z=Math.max(1,Math.min(4500,(w-112)/(dx||.001),(h-76)/(dy||.001)));
    schedule();
  }
  function zoom(factor) {
    z=clamp(z*factor,Math.min(w,h)/8,maxZoom);schedule();
  }
  function resize(){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height||(w===width&&h===height))return;
    w=width;h=height;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    canvas.width=w*dpr;canvas.height=h*dpr;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    centerX=w/2-19;centerY=h/2-4;
    // A longer detail card can change the map height. Preserve the user's
    // selection and zoom when the panel reflows.
    if(!active)fit();else schedule();
  }
  new ResizeObserver(resize).observe(canvas);
  pick('plus').onclick=()=>zoom(2);
  pick('minus').onclick=()=>zoom(.5);
  pick('fit').onclick=()=>fit();
  let drag;
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    drag={x,y,a:e.clientX,b:e.clientY};
  };
  canvas.onpointermove=e=>{
    if(!e.isPrimary||!drag)return;
    const dx=e.clientX-drag.a,dy=e.clientY-drag.b;
    if(!drag.moved&&Math.hypot(dx,dy)<6)return;
    drag.moved=true;
    x=drag.x-dx/z;y=drag.y-dy/z;schedule();
  };
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.isPrimary)drag=null;};
  canvas.onpointerup=e=>{
    if(!e.isPrimary||!drag)return;
    const tap=!drag.moved;drag=null;
    if(!tap)return;
    const rect=canvas.getBoundingClientRect();
    const distance=g=>Math.hypot(g.x+rect.left-e.clientX,g.y+rect.top-e.clientY);
    const g=groups.filter(g=>distance(g)<22).sort((a,b)=>distance(a)-distance(b))[0];
    if(!g)return;
    if(g.items.length>1&&z<maxZoom) {
      const old=z;
      fit(g.items);
      z=Math.min(maxZoom,Math.max(z,old*3));
      return;
    }
    const at=g.items.findIndex(p=>p.row===active);
    select(g.items[(at+1)%g.items.length].row);
  };
  return {
    update(rows,key){
      points=rows.filter(r=>r.point).map(row=>({row,xy:project(row.point)}));
      area=key;active=null;
      pick('empty').hidden=!!points.length;
      resize();fit();
    },
    focus(row){
      active=row;
      if(row.point){[x,y]=project(row.point);z=Math.max(z,2600);}
      schedule();
    }
  };
}

function element(tag,text,cls='') {
  const el=document.createElement(tag);el.textContent=text;el.className=cls;return el;
}
function start(data) {
  const all=prepare(data);
  const form=pick('form'),area=pick('area'),kind=pick('kind'),limit=pick('limit'),q=pick('query');
  const list=pick('list'),card=pick('card'),share=pick('share');
  let rows=[],active=null,page=0,timeout,filters;
  const map=mapView(data,select);
  function group(label,options){
    const g=document.createElement('optgroup');g.label=label;
    for(const [key,name] of options)g.append(new Option(name,key));
    area.append(g);
  }
  group('一般道路',[...Object.keys(data.areas),'臺2己線'].map(c=>[c,c]));
  group('國道',Object.entries(data.roads).map(([key,r])=>[key,roadName(r)]));
  for (const speed of [...new Set(data.rows.map(r=>r.limit))].sort((a,b)=>a-b))
    limit.append(new Option(String(speed),String(speed)));
  const params=new URLSearchParams(location.search);
  const set=(el,v)=>{if([...el.options].some(o=>o.value===v))el.value=v;};
  set(area,params.get('road')||norm(params.get('city')||''));
  set(kind,params.get('kind'));set(limit,params.get('limit'));
  q.value=(params.get('q')||'').slice(0,60);
  const url=()=>lookupLink(location.href,filters,page,active);
  function sync(){
    share.textContent='複製查詢';
    history.replaceState(history.state,'',url());
  }
  function describe(row){
    return [row.label,row.tunnel,row.kind==='stop'?row.km+'K':row.direction].filter(Boolean).join(' · ');
  }
  function details(row){
    map.focus(row);
    card.replaceChildren(element('small',names[row.kind]+'　'+(row.limit?row.limit+' km/h':'')),
      element('strong',row.address),element('p',describe(row)));
    if(row.authority)card.append(element('p',row.authority));
    if(row.note)card.append(element('p',row.note,'cm-note'));
    if(row.point && row.kind==='local'){
      const [lon,lat]=row.point;
      const a=element('a','在 OpenStreetMap 查看周邊 ↗','cm-external');
      a.href='https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lon+'#map=17/'+lat+'/'+lon;
      a.target='_blank';a.rel='noopener noreferrer';card.append(a);
    }
    for(const {href,label} of practice(row,data.roads[row.road])) {
      const a=element('a',label,'cm-practice');a.href=href;card.append(a);
    }
  }
  function select(row,byList=false){
    active=row;page=Math.floor(rows.indexOf(row)/pageSize);
    details(row);
    sync();
    if(byList) {
      for(const button of list.children)button.setAttribute('aria-pressed',String(button.dataset.index===String(rows.indexOf(row))));
      if(matchMedia('(max-width: 820px)').matches)card.scrollIntoView({block:'nearest'});
    } else {
      render();
      card.scrollIntoView({block:'nearest'});
    }
  }
  function render(){
    list.replaceChildren();
    if(!rows.length)list.append(element('p','清冊查無符合資料。請試試其他縣市、縮短路名或重設條件。'));
    rows.slice(page*pageSize,(page+1)*pageSize).forEach((row,i)=>{
      const btn=element('button','','cm-result');
      btn.type='button';btn.setAttribute('aria-pressed',String(row===active));
      btn.dataset.index=page*pageSize+i;
      const body=element('span','');
      body.append(element('strong',row.address),element('small',describe(row)+(row.note?' · 有附註':'')));
      btn.append(element('b',row.limit||'設施',row.limit?'cm-speed':'cm-stop'),body);
      btn.onclick=()=>select(row,true);list.append(btn);
    });
    const pages=Math.ceil(rows.length/pageSize);
    pick('pages').hidden=pages<2;
    pick('page').textContent=(page+1)+' / '+pages;
    pick('prev').disabled=!page;pick('next').disabled=page+1>=pages;
  }
  function search(source){
    clearTimeout(timeout);timeout=null;
    if(area.value && kind.value && Boolean(data.roads[area.value])===(kind.value==='local')){
      if(source===kind)area.value='';else kind.value='';
    }
    limit.disabled=kind.value==='stop';
    if(limit.disabled)limit.value='';
    filters={area:area.value,kind:kind.value,limit:limit.value,q:q.value};
    rows=filterRows(all,filters);
    ({active,page}=restoreSelection(rows,source?new URLSearchParams():params));
    const cameras=rows.filter(r=>r.kind!=='stop').length;
    pick('count').textContent='測速 '+cameras.toLocaleString('zh-TW')+' 筆 · 設施 '+(rows.length-cameras)+' 處';
    share.textContent='複製查詢';
    map.update(rows,area.value);render();
    card.replaceChildren(element('strong','點選地點查看方向、速限與練習路段'),
      element('p','按數字放大，拖曳移動。重疊地點放大後可連按切換，也可從清單選取。'));
    if(active)details(active);
    if(source||params.has('id')||params.has('page'))sync();
    if(!source && location.hash==='#cm-card' && active)card.scrollIntoView({block:'nearest'});
    if(!source && location.hash==='#cm-list' && page)list.scrollIntoView({block:'nearest'});
  }
  for(const el of [kind,limit,area])el.onchange=()=>search(el);
  q.oninput=()=>{clearTimeout(timeout);timeout=setTimeout(()=>search(q),220);};
  form.onsubmit=e=>{e.preventDefault();clearTimeout(timeout);q.blur();search(q);};
  form.onreset=e=>{
    e.preventDefault();clearTimeout(timeout);
    q.value=area.value=kind.value=limit.value='';search(form);
  };
  for(const [id,n] of [['prev',-1],['next',1]])pick(id).onclick=()=>{
    page+=n;render();sync();list.scrollIntoView({block:'nearest'});
  };
  share.onclick=async()=>{
    if(timeout)search(q);
    const link=url().href;
    try{await navigator.clipboard.writeText(link);share.textContent='已複製';}
    catch{window.prompt('複製這組查詢網址',link);}
  };
  form.hidden=false;pick('body').hidden=false;pick('loading').hidden=true;
  search();
}
if(typeof document!=='undefined') {
  const panel=document.getElementById('lookup');
  fetch(panel.dataset.file).then(res=>{
    if(!res.ok)throw Error('資料載入失敗');
    return res.json();
  }).then(start).catch(()=>{
    pick('form').hidden=pick('body').hidden=true;
    const status=pick('loading');status.hidden=false;
    const retry=element('button','重新載入');retry.onclick=()=>location.reload();
    status.replaceChildren('暫時無法載入地圖。可先查閱下方的政府資料。 ',retry);
  });
}
