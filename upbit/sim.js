// 업비트 BTC 전략 계산 엔진. 파이썬 engine.run(이격도 매도 끔 · 대피 없음 · 예비 = 원화 현금 또는 USDT)과 같은 순서로 판단한다.
// 전날(오전 9시) 종가로 판단 → 그날 오전 9시 시가에 매매.
(function () {
  const P = window.UPX, N = P.d.length, D = P.d;
  const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
  function rsi(c, n) { // 와일더 RSI
    const o = new Array(c.length).fill(null); let g = 0, l = 0;
    for (let j = 1; j < c.length; j++) {
      const ch = c[j] - c[j - 1], up = Math.max(ch, 0), dn = Math.max(-ch, 0);
      if (j <= n) { g += up; l += dn; if (j === n) { g /= n; l /= n; o[j] = l ? 100 - 100 / (1 + g / l) : 100; } }
      else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o[j] = l ? 100 - 100 / (1 + g / l) : 100; }
    }
    return o;
  }
  const O = P.o, C = P.c, ONE = O.map(() => 1);
  const cacheMA = {}, cacheR = {};
  const MA = (n) => cacheMA[n] || (cacheMA[n] = sma(C, n));
  const RS = (n) => cacheR[n] || (cacheR[n] = rsi(C, n));

  // o: { ml 이평선 일수, band ±%, md 이평선 아래 과매도 매수 -%, rn RSI 기간, rn2 두 번째 RSI 기간(0 = 안 씀, 있으면 둘 중 하나라도 과매도면 신호), os 과매도 기준, stop 손절 %, res "KRW"|"USDT", fee BTC 수수료, ufee USDT 수수료 }
  function strategy(i0, i1, cap, o) {
    const M = MA(o.ml), R = RS(o.rn), R2 = o.rn2 ? RS(o.rn2) : null, band = o.band, fee = o.fee, qf = o.res === "USDT" ? o.ufee : 0;
    const QO = o.res === "USDT" ? P.uo : ONE, QC = o.res === "USDT" ? P.uc : ONE, rname = o.res === "USDT" ? "USDT" : "현금";
    let cash = cap, t = 0, q = 0, tcost = 0, above = null, blocked = false, cnt = 0, trades = 0;
    const vals = [], log = [], hold = [];
    for (let i = i0; i < i1; i++) {
      const to = O[i], qo = QO[i], pc = C[i - 1], pm = M[i - 1];
      const cx = (A) => A[i - 2] != null && A[i - 2] >= o.os && o.os > A[i - 1];
      const c1 = cx(R), c2 = R2 ? cx(R2) : false, osg = c1 || c2;
      const sellT = () => { if (t) { cash += t * to * (1 - fee); t = 0; tcost = 0; trades++; } };
      const sellQ = () => { if (q) { cash += q * qo * (1 - qf); q = 0; trades++; } };
      const buyT = () => { if (cash > 0) { const n = cash * (1 - fee) / to; t += n; tcost += n * to; cash = 0; trades++; } };
      const toQ = (why) => { if (cash > 0) { q += cash * (1 - qf) / qo; cash = 0; trades++; } return why + ` → ${o.res === "USDT" ? "전부 USDT" : "현금"}`; };
      let what = null, k = null;
      if (above === null) {
        above = pc > pm;
        if (!above) what = toQ(`시작: ${o.ml}일선 아래`); else what = `시작: ${o.ml}일선 위 → 현금으로 RSI 과매도 신호 대기`;
      } else if (above && pc < pm * (1 - band / 100)) {
        above = false; sellT(); cnt = 0; what = toQ(`${o.ml}일선 -${band}% 아래`); k = "sell";
      } else if (!above && pc > pm * (1 + band / 100)) {
        const had = t > 0 && cash <= 0 && !q; // 이미 BTC를 들고 있으면 매매 없음(화살표·매매 횟수에서 뺌)
        above = true; blocked = false; sellQ(); buyT(); cnt = 2;
        if (had) what = `${o.ml}일선 +${band}% 위로 올라섬 → BTC 계속 보유`; else { what = `${o.ml}일선 +${band}% 위 → 전부 BTC`; k = "buy"; }
      } else if (!above && t && pc <= tcost / t * (1 - o.stop / 100)) {
        sellT(); cnt = 0; blocked = true; what = toQ(`손절: BTC 평단 -${o.stop}%`) + ` (${o.ml}일선 위로 갈 때까지 과매도 매수 멈춤)`; k = "stop";
      } else if (osg && cnt < 2 && !blocked && (above || pc <= pm * (1 - o.md / 100))) {
        sellQ(); buyT(); cnt = 2; what = `RSI(${c1 && c2 ? o.rn + "·" + o.rn2 : c1 ? o.rn : o.rn2}) ${o.os} 아래로 과매도 → 전부 BTC` + (above ? "" : ` (${o.ml}일선보다 ${Math.round((1 - pc / pm) * 100)}% 낮음)`); k = "buy";
      }
      const v = cash + t * C[i] + q * QC[i];
      vals.push(v); hold.push(t ? "B" : q && o.res === "USDT" ? "U" : "K");
      if (what) log.push({ i, what, v, k });
    }
    return { vals, log, trades, hold };
  }

  function holdBTC(i0, i1, cap, fee) { const n = cap * (1 - fee) / O[i0], vals = []; for (let i = i0; i < i1; i++) vals.push(n * C[i]); return { vals }; }

  window.SIM = { P, N, D, strategy, holdBTC, MA };
})();
