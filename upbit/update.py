# -*- coding: utf-8 -*-
"""upbit/data.js에 업비트 최근 일봉을 이어 붙임 (GitHub Actions가 매일 오전 9시 넘어 실행).
- KRW-BTC 일봉(한국 시간 오전 9시 시작). 오늘(아직 진행 중인 일봉)은 뺌.
- KRW-USDT 일봉이 있으면 그 값, 없는 날은 바로 전 값.
- 겹치는 날의 종가가 이미 있는 값과 다르면 이상한 자료로 보고 중단."""
import datetime, json, os, sys, time, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, "data.js")


def candles(market, count=200):
    url = f"https://api.upbit.com/v1/candles/days?market={market}&count={count}"
    for k in range(3):
        try:
            rows = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"}), timeout=20).read())
            return {r["candle_date_time_kst"][:10]: (r["opening_price"], r["trade_price"]) for r in rows}
        except Exception:
            if k == 2: raise
            time.sleep(5)


s = open(PATH, encoding="utf-8").read()
P = json.loads(s[s.index("=") + 1:s.rindex(";")])
D = P["d"]; idx = {d: i for i, d in enumerate(D)}
today = (datetime.datetime.utcnow() + datetime.timedelta(hours=9)).strftime("%Y-%m-%d")
B, U = candles("KRW-BTC"), candles("KRW-USDT")
B.pop(today, None); U.pop(today, None)
bad = [d for d in B if d in idx and abs(B[d][1] / P["c"][idx[d]] - 1) > 1e-6]
if bad: sys.exit(f"겹치는 날 BTC 종가가 달라 중단: {bad[:5]}")
add = sorted(d for d in B if d > D[-1])
for d in add:
    D.append(d); P["o"].append(float(B[d][0])); P["c"].append(float(B[d][1]))
    uo, uc = U.get(d, (P["uo"][-1], P["uc"][-1])); P["uo"].append(float(uo)); P["uc"].append(float(uc))
if add:
    P["made"] = (datetime.datetime.utcnow() + datetime.timedelta(hours=9)).strftime("%Y-%m-%d %H:%M")
    with open(PATH, "w", encoding="utf-8") as f:
        f.write("window.UPX=" + json.dumps(P, separators=(",", ":")) + ";\n")
    print(f"{len(add)}일 추가: {add[0]} ~ {add[-1]}")
else:
    print("새로 붙일 날 없음, 마지막", D[-1])
