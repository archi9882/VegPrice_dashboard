"""把公開專案整理的農業部批發行情轉成面板用的兩個檔案。
來源：mina201199/veggie-price-tw 的 data/raw/YYYY-MM.json（全台加權均價、交易量）
national.json：近 45 個日期、仍有交易的全部蔬菜，每日一列
history.json：同一批蔬菜 2021-09 起的每週加權均價與交易量，每品項一列
用法：python3 build.py <veggie-price-tw 資料夾> <輸出資料夾>"""
import json, sys, collections, glob, datetime as dt
repo, out = sys.argv[1:3]
DAYS, MIN_DAYS = 45, 8
nat = collections.defaultdict(lambda: [0.0, 0.0])
for path in sorted(glob.glob(f"{repo}/data/raw/????-??.json")):
    for key, days in json.load(open(path, encoding="utf8")).items():
        kind, code, name = key.split("|", 2)
        if kind != "N04" or name.startswith("其他"): continue
        for d, (price, kg) in days.items():
            if price > 0 and kg > 0: nat[d, name][0] += price * kg; nat[d, name][1] += kg
dates = sorted({d for d, _ in nat})
recent = set(dates[-DAYS:])
seen = collections.Counter(n for d, n in nat if d in recent)
active = {n for n, c in seen.items() if c >= MIN_DAYS}
A = [{"交易日期": d, "作物名稱": n, "平均價": round(pv / kg, 2), "交易量": round(kg)} for (d, n), (pv, kg) in sorted(nat.items()) if d in recent and n in active]
def day(d): y, m, x = map(int, d.split(".")); return dt.date(y + 1911, m, x)
week = collections.defaultdict(lambda: [0.0, 0.0])
for (d, n), (pv, kg) in nat.items():
    if n in active:
        t = day(d); w = week[n, t - dt.timedelta(t.weekday())]; w[0] += pv; w[1] += kg
first, last = day(dates[0]), day(dates[-1])
start = first + dt.timedelta(-first.weekday() % 7)
weeks = []
w = start
while w + dt.timedelta(6) <= last: weeks.append(w); w += dt.timedelta(7)
B = []
for n in sorted(active):
    c = [week.get((n, w)) for w in weeks]
    B.append({"作物名稱": n, "起始週": start.isoformat(), "每週均價": ",".join(f"{x[0]/x[1]:.2f}" if x else "" for x in c), "每週公噸": ",".join(f"{x[1]/1000:.2f}" if x else "" for x in c)})
src = open(__file__, encoding="utf8").read()
for name, rows in (("national", A), ("history", B)):
    json.dump({"rows": rows, "meta": [{"label": "build.py", "value": src, "type": "code", "lang": "python"}, {"label": "Input", "value": "github.com/mina201199/veggie-price-tw data/raw"}]}, open(f"{out}/{name}.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
    print(name, len(rows))
print("dates", dates[-1], "weeks", len(weeks), weeks[0], weeks[-1])
