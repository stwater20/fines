#!/usr/bin/env python3
"""把警政署「傷亡道路交通事故資料」逐案資料整理成白天、夜晚、雨天的肇事原因件數。

用法：python3 tools/accident_rank.py 114年傷亡道路交通事故資料.zip
來源：https://data.gov.tw/dataset/177136（每年更新，換年度時下載新檔重跑即可）
輸出：tools/accidents_2025.json（檔名跟著資料年度），由 tools/rank_data.py 讀取。原始檔不放進版本庫。

- 原始檔一列是一位當事人；只取「當事者順位＝1」，一件事故只算一次。
- 雨天：天候名稱為「雨」，不分日夜。其餘依發生時間分成白天 06:00–17:59、夜晚 18:00–05:59，三類不重疊。
- 原因採「肇因研判子類別名稱－主要」，也就是警方初步研判的主要肇因。
"""
import csv
import io
import json
import pathlib
import sys
import zipfile
from collections import Counter

COLS = {"rank": "當事者順位", "date": "發生日期", "time": "發生時間", "weather": "天候名稱", "cause": "肇因研判子類別名稱-主要", "kind": "事故類別名稱"}


def condition(time, weather):
    if weather == "雨":
        return "rain"
    return "day" if 6 <= int(time[:2]) < 18 else "night"


def read(path):
    with zipfile.ZipFile(path) as z:
        for info in z.infolist():
            if info.file_size < 10000:  # manifest 與欄位說明
                continue
            with z.open(info) as raw:
                rows = csv.reader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""))
                head = next(rows)
                at = {k: head.index(v) for k, v in COLS.items()}
                for r in rows:
                    if len(r) == len(head) and r[at["rank"]] == "1":  # 檔尾有幾列說明文字，欄數不同
                        yield {k: r[i] for k, i in at.items()}


def main(path):
    out = {k: {"cases": 0, "fatal": 0, "causes": Counter()} for k in ("day", "night", "rain")}
    years = Counter()
    for r in read(path):
        c = out[condition(r["time"], r["weather"])]
        c["cases"] += 1
        c["fatal"] += r["kind"] == "A1"
        c["causes"][r["cause"]] += 1
        years[r["date"][:4]] += 1
    (year, _), = years.most_common(1)
    if len(years) != 1:
        sys.exit(f"資料含多個年度：{dict(years)}")
    for c in out.values():
        c["causes"] = dict(sorted(c["causes"].items(), key=lambda kv: (-kv[1], kv[0])))
    dest = pathlib.Path(__file__).with_name(f"accidents_{year}.json")
    dest.write_text(json.dumps({"year": int(year), "cases": sum(c["cases"] for c in out.values()), "conditions": out}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(dest.name, {k: (c["cases"], c["fatal"]) for k, c in out.items()})


if __name__ == "__main__":
    main(sys.argv[1])
