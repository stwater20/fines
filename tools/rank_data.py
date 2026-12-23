"""/ranking/ 排行榜的資料：白天、夜晚、雨天的肇事原因，與全年罰單排行。

件數來自 accidents_2025.json（由 accident_rank.py 從警政署逐案資料算出，不手動修改）。
這裡只決定怎麼顯示：官方名稱太長的給短名、對應到哪一頁違規圖鑑、哪些原因看不出是什麼行為而不列入排名。
"""
import json
import pathlib

from stats_data import TOP_2025

RAW = json.loads(pathlib.Path(__file__).with_name("accidents_2025.json").read_text(encoding="utf-8"))
YEAR, CASES = RAW["year"], RAW["cases"]
UPDATED = "2026-12-23"
SOURCE = {"name": "內政部警政署「114年傷亡道路交通事故資料」", "org": "內政部警政署", "url": "https://data.gov.tw/dataset/177136"}

CONDITIONS = [
    ("day", "白天", "06:00–17:59，不含雨天"),
    ("night", "夜晚", "18:00–05:59，不含雨天"),
    ("rain", "雨天", "天候記錄為「雨」，不分日夜"),
]

# 看不出是什麼行為的分類：不列入排名，頁面上會說明占多少
SKIP = {
    "其他不當駕車行為",
    "尚未發現肇事因素",
    "相關跡證不足且無具體影像紀錄，當事人各執一詞，經分析後無法釐清肇事原因",
    "肇事逃逸未查獲，無法查明肇因",
}

SHORT = {  # 官方名稱 → (短名, 圖鑑頁)
    "未保持行車安全距離": ("未保持安全距離", None),
    "恍神、緊張、心不在焉分心駕駛": ("恍神、分心駕駛", None),
    "有號誌路口，轉彎車未讓直行車先行": ("有號誌路口，轉彎未讓直行", None),
    "無號誌路口，支線道未讓幹線道先行": ("無號誌路口，支線未讓幹線", None),
    "無號誌路口，轉彎車未讓直行車先行": ("無號誌路口，轉彎未讓直行", None),
    "無號誌路口，左方車未讓右方車先行": ("無號誌路口，左方未讓右方", None),
    "未保持行車安全間隔": ("未保持左右安全間隔", None),
    "闖紅燈直行": ("闖紅燈直行", "red-light"),
    "迴轉未依規定": ("迴轉未依規定", "illegal-u-turn"),
    "車輛或機械操作不當(慎)": ("車輛操作不當", None),
    "酒醉(後)駕駛": ("酒後駕駛", "drunk-driving"),
    "打瞌睡或疲勞駕駛(包括連續駕車8小時)": ("打瞌睡、疲勞駕駛", None),
    "車輛未依規定暫停讓行人先行": ("沒停讓行人", "pedestrian-yield"),
    "橫越道路不慎": ("橫越道路不慎", None),
}


def share(cond, cause):
    c = RAW["conditions"][cond]
    return c["causes"].get(cause, 0) / c["cases"]


def row(cond, cause):
    name, slug = SHORT.get(cause, (cause, None))
    return {"name": name, "official": cause, "n": RAW["conditions"][cond]["causes"].get(cause, 0), "share": share(cond, cause), "slug": slug}


def top(cond, n=8):
    return [row(cond, c) for c in RAW["conditions"][cond]["causes"] if c not in SKIP][:n]


def stands_out(cond, n=3, least=500):
    """占比比對照組高最多的原因。夜晚、雨天和白天比，白天和夜晚比；件數太少的不列。"""
    base = "night" if cond == "day" else "day"
    out = [{**row(cond, c), "base": share(base, c), "times": share(cond, c) / share(base, c)}
           for c, k in RAW["conditions"][cond]["causes"].items() if c not in SKIP and k >= least and share(base, c)]
    return sorted(out, key=lambda r: -r["times"])[:n]


def skipped(cond):
    return sum(share(cond, c) for c in SKIP)


def cases(cond):
    return RAW["conditions"][cond]["cases"]


def fatal_per_1000(cond):
    c = RAW["conditions"][cond]
    return c["fatal"] / c["cases"] * 1000


TICKETS = TOP_2025[:10]

TITLE = f"白天、夜晚、雨天最常見的肇事原因排行榜（{YEAR}）"
DESC = (f"把警政署 {YEAR} 年 {CASES:,} 件傷亡事故依白天、夜晚、雨天重新排名：各有哪些違規最常釀成事故，"
        "再和全年最常被開的罰單、你在罰單物語收到的罰單對照。")


def js():
    """遊戲選單「排行」用的精簡版"""
    return {"year": YEAR, "cases": CASES, "source": SOURCE["name"], "conditions": {
        k: {"cases": cases(k), "span": span,
            "top": [[r["name"], r["n"], round(r["share"] * 100, 1), r["slug"]] for r in top(k, 6)],
            "more": [[r["name"], round(r["times"], 1)] for r in stands_out(k)]}
        for k, _, span in CONDITIONS}}
