import {validated,createSQL,addSQL,values} from './schema.js';
export class DailyTotals {
  constructor(ctx) {
    this.sql=ctx.storage.sql;
    this.sql.exec(createSQL);
  }
  fetch(request) {
    if (request.method==='GET') {
      const rows=this.sql.exec('SELECT * FROM usage ORDER BY day DESC,page,device').toArray();
      return Response.json(rows,{headers:{'Cache-Control':'no-store'}});
    }
    return request.json().then(data=>{
      this.sql.exec(addSQL,...values(Date.now(),data));
      return new Response(null,{status:204});
    });
  }
}
export default {
  async fetch(request,env) {
    const u=new URL(request.url);
    const counter=()=>env.COUNTERS.get(env.COUNTERS.idFromName('daily'));
    if (u.pathname==='/report'&&request.method==='GET'&&env.REPORT_TOKEN) {
      const encode=new TextEncoder();
      const expected=encode.encode('Bearer '+env.REPORT_TOKEN);
      const actual=encode.encode(request.headers.get('Authorization')||'');
      if (actual.length===expected.length && crypto.subtle.timingSafeEqual(actual,expected))
        return counter().fetch('https://internal/report');
      return new Response(null,{status:403});
    }
    if (u.pathname!=='/count'||request.method!=='POST')return new Response(null,{status:404});
    if (request.headers.get('Origin')!=='https://fines.sectools.tw')return new Response(null,{status:403});
    const size=Number(request.headers.get('Content-Length'));
    if (!size||size>512||!request.headers.get('Content-Type')?.startsWith('text/plain'))
      return new Response(null,{status:400});
    const body=await request.json().catch(()=>null);
    if (!validated(body))return new Response(null,{status:400});
    const response=await counter().fetch('https://internal/count',{method:'POST',body:JSON.stringify(body)});
    return new Response(null,{status:response.status,headers:{'Access-Control-Allow-Origin':'https://fines.sectools.tw'}});
  }
};
