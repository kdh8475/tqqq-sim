# -*- coding: utf-8 -*-
"""data.js에 야후 최근 일봉을 이어 붙임 (GitHub Actions가 매일 실행).
- QQQ·TQQQ·PSQ·QID·SQQQ 다섯 개가 모두 있는 날만 붙임. 미국장이 열려 있는 날(장중)은 뺌.
- 원/달러 환율은 야후 KRW=X 종가(그날 값이 없으면 바로 전 값).
- 액면분할·병합으로 야후 과거 가격이 바뀌었으면(겹치는 날 전부 같은 비율로 다름) 그 종목의 예전 가격 전체를 같은 비율로 맞춤.
  겹치는 날끼리 비율이 제각각이면 이상한 자료로 보고 아무것도 안 바꿈."""
import datetime, json, os, statistics, sys, time, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, "data.js")
r7 = lambda v: float(f"{v:.7g}")


def fetch(t, skip_live=True):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.request.quote(t)}?range=3mo&interval=1d"
    for k in range(3):
        try:
            d = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=20).read())["chart"]["result"][0]
            break
        except Exception:
            if k == 2: raise
            time.sleep(5)
    q = d["indicators"]["quote"][0]
    rows = {datetime.datetime.utcfromtimestamp(ts).strftime("%Y-%m-%d"): (o, c) for ts, o, c in zip(d["timestamp"], q["open"], q["close"]) if o and c}
    reg = d.get("meta", {}).get("currentTradingPeriod", {}).get("regular", {})
    if skip_live and reg and time.time() < reg.get("end", 0) + 600 and d["timestamp"][-1] >= reg.get("start", 0):
        rows.pop(datetime.datetime.utcfromtimestamp(d["timestamp"][-1]).strftime("%Y-%m-%d"), None)  # 장중 가격은 뺌
    return rows


s = open(PATH, encoding="utf-8").read()
P = json.loads(s[s.index("=") + 1:s.rindex(";")])
D = P["d"]; idx = {d: i for i, d in enumerate(D)}
SER = {"QQQ": (P["qo"], P["qc"]), "TQQQ": (P["to"], P["tc"])}
for k, v in P["inv"].items(): SER[k] = (v["o"], v["c"])
NEW = {t: fetch(t) for t in SER}
for t, (o, c) in SER.items():
    same = [d for d in NEW[t] if d in idx]
    if not same: sys.exit(f"{t}: 겹치는 날이 없어 중단")
    rat = [NEW[t][d][1] / c[idx[d]] for d in same]
    m = statistics.median(rat)
    if max(abs(x / m - 1) for x in rat) > 0.003: sys.exit(f"{t}: 겹치는 날 가격 비율이 제각각({min(rat):.4f}~{max(rat):.4f})이라 중단")
    if abs(m - 1) > 0.003:
        print(f"{t}: 야후 과거 가격이 {m:.4f}배로 바뀜(분할·병합) → 예전 가격 전체를 맞춤")
        for a in (o, c):
            for i in range(len(a)): a[i] = r7(a[i] * m)
add = sorted(set.intersection(*(set(NEW[t]) for t in SER)) - set(D))
add = [d for d in add if d > D[-1]]
if not add:
    print("새로 붙일 날 없음, 마지막", D[-1])
else:
    fx = fetch("KRW=X", skip_live=False)
    fxd = sorted(fx)
    for d in add:
        D.append(d)
        for t, (o, c) in SER.items(): o.append(r7(NEW[t][d][0])); c.append(r7(NEW[t][d][1]))
        prev = [x for x in fxd if x <= d]
        P["fx"].append(r7(fx[prev[-1]][1]) if prev else P["fx"][-1])
    print(f"{len(add)}일 추가: {add[0]} ~ {add[-1]}")
with open(PATH, "w", encoding="utf-8") as f:
    f.write("window.PX=" + json.dumps(P, separators=(",", ":")) + ";\n")
