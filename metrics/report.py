"""Private, read-only report. The deployment secret never enters site assets."""
from pathlib import Path
import datetime as dt
import collections, json, os, sys, urllib.request

def report(rows):
    daily = collections.defaultdict(collections.Counter)
    group = collections.defaultdict(collections.Counter)
    for row in rows:
        counts = {k:v for k,v in row.items() if isinstance(v,int)}
        daily[row["day"]].update(counts)
        group[row["device"]+" / "+row["page"]].update(counts)
    def pct(a,b):
        return f"{a*100/b:.1f}%" if b else "—"
    print("台灣日期　瀏覽　估計獨立瀏覽器　Google 來源　新增　隔日回訪　七日回訪")
    today=dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()
    for day in sorted(daily, reverse=True)[:31]:
        n=daily[day]
        def retention(k):
            end=dt.date.fromisoformat(day)+dt.timedelta(days=k)
            if end>=today:return '觀察中'
            return pct(daily[end.isoformat()]['d'+str(k)],n['first'])
        print(day,n['views'],n['unique'],n['google'],n['first'],retention(1),retention(7))
    print("累計　裝置／頁面　瀏覽　遊戲入口點擊率　載入次數　成功率　失敗次數　平均等待秒　啟玩　平均移動秒　慢幀比　完成　分享")
    for name,n in sorted(group.items()):
        print(name,n['views'],pct(n['entry'],n['views']),n['attempt'],pct(n['ready'],n['attempt']),n['failed'],
              round(n['load']/1000/n['ready'],2) if n['ready'] else '—',n['start'],
              round(n['active']/n['start'],1) if n['start'] else '—',pct(n['slow'],n['frames']),n['complete'],n['share'])
    if not rows:print("目前還沒有彙總資料。")

if __name__=='__main__':
    if '--local' in sys.argv:
        url='http://127.0.0.1:8796/report'
        secret=os.environ['LOCAL_REPORT_TOKEN']
    else:
        url='https://fines-metrics.54sakuramiku.workers.dev/report'
        secret=json.loads((Path(__file__).parent/'.dev.vars.json').read_text())['REPORT_TOKEN']
    req=urllib.request.Request(url, headers={'User-Agent':'FinesReport/1.0'})
    req.add_unredirected_header('Authorization','Bearer '+secret)
    with urllib.request.urlopen(req,timeout=15) as response:
        rows=json.load(response)
    if '--json' in sys.argv: print(json.dumps(rows))
    else: report(rows)
