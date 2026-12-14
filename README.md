# TQQQ 최종 전략 시뮬레이터

휴대폰·PC 브라우저에서 여는 시뮬레이터 페이지예요(GitHub Pages).
- `index.html`, `sim.js`: 페이지와 계산 엔진
- `data.js`: QQQ·TQQQ·PSQ·QID·SQQQ 일봉과 원/달러 환율(2000년 전후 일부는 추정 가격)
- `update.py`: 야후에서 최근 일봉을 받아 `data.js`에 이어 붙임
- `.github/workflows/update.yml`: 한국 시간 화~토 아침에 `update.py`를 돌려 자동 갱신

바로 갱신: Actions 탭 → `update data` → `Run workflow`.

과거 주가로 한 시험이에요. 실제 주문은 하지 않았고, 미래 수익을 뜻하지 않아요.
