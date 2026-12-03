#!/usr/bin/env python3
"""把 SSA 年度文件聚合成前端可直接消费的 names.json。

产出字段（尽量短，控制体积）：
  n  名字        g  性别倾向 F/M/U     t  累计使用量
  r  近十年用量   py 流行峰值年          pc 峰值年用量
  fy 首次出现年   ly 最近出现年          tr 近期趋势 -1..1
  sk 性别纯度     rk 近年排名(0=近年无记录)  h  每十年用量直方图
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

RAW = Path(__file__).resolve().parent / "raw" / "ssa"
OUT = Path(__file__).resolve().parent.parent / "public" / "data" / "names.json"

MIN_TOTAL = 300          # 低于此累计量的名字过于冷僻，直接丢掉
MIN_RECENT = 5           # 近年至少有这么多人用，才进入候选池
HIST_MIN_TOTAL = 10000   # 只有够常见的名字才附带十年直方图
DECADE0 = 1880
DECADES = 15             # 1880 -> 2029


def main() -> None:
    files = sorted(RAW.glob("yob*.txt"))
    if not files:
        sys.exit(f"没找到数据：{RAW}\n先执行 python3 data-pipeline/fetch_ssa.py")

    years_available = []
    for f in files:
        m = re.search(r"yob(\d{4})", f.name)
        if m:
            years_available.append(int(m.group(1)))
    max_year = max(years_available)
    recent_cut = max_year - 10
    mid_cut = max_year - 5

    totals: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    yearly: dict[str, dict[int, int]] = defaultdict(lambda: defaultdict(int))

    for f in files:
        year = int(re.search(r"yob(\d{4})", f.name).group(1))
        with f.open(encoding="utf-8") as fh:
            for line in fh:
                parts = line.rstrip("\n").split(",")
                if len(parts) != 3:
                    continue
                name, sex, raw = parts
                try:
                    cnt = int(raw)
                except ValueError:
                    continue
                totals[name][sex] += cnt
                yearly[name][year] += cnt

    records = []
    for name, sx in totals.items():
        total = sum(sx.values())
        if total < MIN_TOTAL:
            continue

        ys = yearly[name]
        years = sorted(ys)
        peak_year = max(years, key=lambda y: ys[y])
        recent10 = sum(c for y, c in ys.items() if y > recent_cut)
        recent5 = sum(c for y, c in ys.items() if y > mid_cut)
        prev5 = sum(c for y, c in ys.items() if recent_cut < y <= mid_cut)

        if prev5:
            ratio = recent5 / prev5
        else:
            ratio = 8.0 if recent5 else 1.0
        trend = max(-1.0, min(1.0, (ratio - 1) / (ratio + 1)))

        female = sx.get("F", 0)
        male = sx.get("M", 0)
        skew = max(female, male) / total
        gender = ("F" if female > male else "M") if skew >= 0.9 else "U"

        rec = {
            "n": name,
            "g": gender,
            "t": total,
            "r": recent10,
            "py": peak_year,
            "pc": ys[peak_year],
            "fy": years[0],
            "ly": years[-1],
            "tr": round(trend, 2),
            "sk": round(skew, 2),
        }
        if total >= HIST_MIN_TOTAL:
            hist = [0] * DECADES
            for y, c in ys.items():
                d = (y - DECADE0) // 10
                if 0 <= d < DECADES:
                    hist[d] += c
            rec["h"] = hist
        records.append(rec)

    records = [r for r in records if r["r"] >= MIN_RECENT or r["t"] >= 5000]

    buckets: dict[str, list] = defaultdict(list)
    for r in records:
        buckets[r["g"]].append(r)
    for arr in buckets.values():
        arr.sort(key=lambda x: -x["r"])
        for i, r in enumerate(arr, 1):
            r["rk"] = i if r["r"] > 0 else 0

    records.sort(key=lambda x: -x["t"])

    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "meta": {
            "source": "US Social Security Administration",
            "yearRange": [years_available[0], max_year],
            "generated": __import__("datetime").date.today().isoformat(),
            "count": len(records),
        },
        "names": records,
    }
    with OUT.open("w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))

    size = OUT.stat().st_size / 1e6
    females = sum(1 for r in records if r["g"] == "F")
    males = sum(1 for r in records if r["g"] == "M")
    unisex = len(records) - females - males
    print(f"wrote {OUT}  {size:.1f} MB  {len(records)} names")
    print(f"  female {females}  male {males}  unisex {unisex}")
    print(f"  years {years_available[0]}-{max_year}, recent window >{recent_cut}")


if __name__ == "__main__":
    main()
