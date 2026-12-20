# TQQQ 최종 전략 시뮬레이터

휴대폰·PC 브라우저에서 여는 시뮬레이터 페이지예요(GitHub Pages).
- `index.html`, `sim.js`: 페이지와 계산 엔진
- `data.js`: QQQ·TQQQ·PSQ·QID·SQQQ 일봉과 원/달러 환율(2000년 전후 일부는 추정 가격)
- `update.py`: 야후에서 최근 일봉을 받아 `data.js`에 이어 붙임
- `.github/workflows/update.yml`: 한국 시간 화~토 아침에 `update.py`를 돌려 자동 갱신

바로 갱신: Actions 탭 → `update data` → `Run workflow`.

## 업비트 BTC 시뮬레이터 (`upbit/`)
https://kdh8475.github.io/tqqq-sim/upbit/ — 업비트 원화 BTC 가격으로 105일선(또는 110일선) · RSI 14 또는 18 전략을 돌려 봐요.
- `upbit/data.js`: 업비트 KRW-BTC·KRW-USDT 일봉(2024-06-07 전 USDT는 추정)
- `upbit/update.py` + `.github/workflows/upbit.yml`: GitHub 자체 예약으로 매일 한국 09:40쯤 실행(몇 시간 늦을 수 있음). 더 정확한 시각이 필요하면 cron-job.org로 `upbit.yml`을 호출
- 바로 갱신: Actions 탭 → `update upbit data` → `Run workflow`.

과거 주가로 한 시험이에요. 실제 주문은 하지 않았고, 미래 수익을 뜻하지 않아요.
