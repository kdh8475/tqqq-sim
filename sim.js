// 최종 전략 계산 엔진. 파이썬 v2rsi.run_rsi(최종 설정)와 같은 순서로 판단한다.
// 모두 전날 종가로 판단하고 그날 시가에 매매, 수수료 0.1%.
(function () {
  const P = window.PX, N = P.d.length, FEE = 0.001;
  const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
  function rsi(c, n) { // 와일더 RSI(14)
    const o = new Array(c.length).fill(null); let g = 0, l = 0;
    for (let j = 1; j < c.length; j++) {
      const ch = c[j] - c[j - 1], up = Math.max(ch, 0), dn = Math.max(-ch, 0);
      if (j <= n) { g += up; l += dn; if (j === n) { g /= n; l /= n; o[j] = l ? 100 - 100 / (1 + g / l) : 100; } }
      else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o[j] = l ? 100 - 100 / (1 + g / l) : 100; }
    }
    return o;
  }
  const TO = P.to, TC = P.tc, QO = P.qo, QC = P.qc, FX = P.fx, ONE = P.fx.map(() => 1);
  const M200 = sma(TC, 200), M9 = sma(TC, 9), RSI = rsi(TC, 14);
  const XS = TC.map((c, i) => M9[i] != null && M200[i] != null && c / M9[i] * 100 >= 108 && c / M200[i] * 100 >= 130);
  const XB = TC.map((c, i) => M9[i] != null && c <= M9[i]);
  const R = { stop: 40, minDisc: 25, dLv: 146, dBack: 110, band: 1 };
  // 현금 대피 규칙: 200일선 아래 예비 자리에서 QQQ 종가가 50일 평균 아래면 QQQ 대신 현금, 위로 오면 다시 QQQ
  const QM50 = sma(QC, 50), QS = QC.map((c, i) => QM50[i] != null && c < QM50[i]), QB = QC.map((c, i) => QM50[i] != null && c > QM50[i]);

  // useFx=true면 원/달러 환율(그날 값)로 원화 매매·평가. 손절 평단은 달러 기준(파이썬과 같음).
  // inv={sym:"PSQ"|"QID"|"SQQQ", frac:1|0.5}면 대피 때 현금 중 frac만큼 인버스 ETF를 삼(나머지는 현금)
  // osq=n(>0)이면 인버스 대피 중 TQQQ RSI가 30 아래로 꺾일 때 인버스를 팔고 전부 QQQ, n일 동안은 다시 대피하지 않음
  // nsh=값이면 TQQQ RSI(전날)가 그 값 아래일 때는 인버스로 대피하지 않고 QQQ를 들고 있음
  // xc=값이면 200일선 아래에서 QQQ가 50일선 아래인데 대피가 막혀 QQQ를 들고 있을 때, TQQQ 9일 이격도가 그 값 이상이면 QQQ 팔고 현금
  // cs: 200일선 위 현금 구간(이격도 146·단기 과열 매도 뒤)에 들 것. "C" 현금, "PSQ"/"SQQQ" 전부, "M20" QQQ 20일선 위면 SQQQ·아래면 PSQ(매일 갈아탐)
  const QM20 = sma(QC, 20);
  // db: 이격도 146 매도 뒤 다시 사는 조건 {lv: 이격도 이하, rsi: RSI가 이 값 아래로 내려가면, days: 이 거래일이 지나면} (v6 = {lv:110})
  function strategy(i0, i1, cap, useFx, qc50, inv, osq, nsh, xc, cs, db) {
    db = db || { lv: R.dBack };
    const F = useFx ? FX : ONE, IV = inv ? P.inv[inv.sym] : null, PO = IV ? IV.o : ONE, PC = IV ? IV.c : ONE;
    const shName = !IV ? "현금" : inv.frac >= 1 ? `전부 ${inv.sym}` : `${inv.sym} ${Math.round(inv.frac * 100)}% + 현금 ${Math.round(100 - inv.frac * 100)}%`;
    let cash = cap, t = 0, q = 0, cnt = 0, above = null, tcost = 0, blocked = false, dsold = false, xsold = false, trades = 0, qc = false, p = 0, oshold = 0, c2 = 0, c2s = null, dsi = 0;
    const vals = [], log = [], hold = [];
    for (let i = i0; i < i1; i++) {
      const to = TO[i] * F[i], qo = QO[i] * F[i], po = PO[i] * F[i], pc = TC[i - 1], pm = M200[i - 1], disp = pc / pm * 100;
      const os = RSI[i - 2] != null && RSI[i - 2] >= 30 && 30 > RSI[i - 1];
      const sellT = () => { if (t) { cash += t * to * (1 - FEE); t = 0; tcost = 0; trades++; } };
      const sellQ = (amt) => { if (q) { const n = amt == null ? q : Math.min(q, amt / qo); cash += n * qo * (1 - FEE); q -= n; if (q * qo < cash * 1e-9) q = 0; trades++; } }; // 계산 오차로 남는 아주 작은 QQQ는 0으로
      const csSym = () => cs === "M20" ? (QC[i - 1] < QM20[i - 1] ? "PSQ" : "SQQQ") : cs;
      const sellC = () => { if (c2) { cash += c2 * P.inv[c2s].o[i] * F[i] * (1 - FEE); c2 = 0; c2s = null; trades++; } };
      const buyC = () => { if (cs && cs !== "C" && cash > 0) { c2s = csSym(); c2 += cash * (1 - FEE) / (P.inv[c2s].o[i] * F[i]); cash = 0; trades++; } };
      const sellP = () => { if (p) { cash += p * po * (1 - FEE); p = 0; trades++; } };
      const buy = (k, amt) => { amt = Math.min(amt, cash); if (amt > 0) { const n = amt * (1 - FEE) / (k === "T" ? to : k === "P" ? po : qo); if (k === "T") { t += n; tcost += n * TO[i]; } else if (k === "P") p += n; else q += n; cash -= amt; trades++; } };
      const shelter = () => { qc = true; if (IV) buy("P", cash * inv.frac); return shName; };
      const sig = qc50 && QS[i - 1] && !(nsh && RSI[i - 1] != null && RSI[i - 1] < nsh);
      const toQ = (why) => { if (sig) { return why + " → " + shelter() + " (QQQ가 50일선 아래)"; } buy("Q", cash); qc = false; return why + " → 전부 QQQ" + (qc50 && QS[i - 1] && IV ? ` (RSI ${nsh} 아래라 대피 안 함)` : ""); };
      let what = null;
      if (oshold > 0) oshold--;
      dsi++;
      if (c2 && cs === "M20" && csSym() !== c2s) { const from = c2s; sellC(); buyC(); log.push({ i, what: `현금 구간: QQQ 20일선 ${c2s === "SQQQ" ? "위" : "아래"} → ${from} 팔고 전부 ${c2s}`, v: null }); }
      if (above === null) {
        above = pc > pm;
        if (!above) what = toQ("시작: 200일선 아래"); else what = "시작: 200일선 위 → 현금으로 RSI 과매도 신호 대기";
      } else if (above && pc < pm * (1 - R.band / 100)) {
        sellC(); above = false; dsold = false; xsold = false; sellT(); cnt = 0; what = toQ("200일선 -1% 아래");
      } else if (!above && pc > pm * (1 + R.band / 100)) {
        above = true; blocked = false; dsold = false; xsold = false; qc = false; sellQ(); sellP(); buy("T", cash); cnt = 2; what = "200일선 +1% 위 → 전부 TQQQ";
      } else if (!above && t && pc <= tcost / t * (1 - R.stop / 100)) {
        sellT(); cnt = 0; blocked = true; what = toQ("손절: TQQQ 평단 -40%") + " (200일선 위로 갈 때까지 과매도 매수 멈춤)";
      } else if (disp >= R.dLv && t) {
        sellT(); cnt = 0; dsold = true; dsi = 0; buyC(); what = `200일 이격도 ${Math.round(disp)} → TQQQ 전량 매도, ` + (c2 ? `전부 ${c2s}` : "현금");
      } else if (dsold && above && (disp <= db.lv || (db.rsi && RSI[i - 2] != null && RSI[i - 2] >= db.rsi && db.rsi > RSI[i - 1]) || (db.days && dsi >= db.days) || (db.lv2 && dsi >= db.d2 && disp <= db.lv2))) {
        sellC(); sellQ(); buy("T", cash); cnt = 2; dsold = false; what = disp <= db.lv ? `200일 이격도 ${Math.round(disp)}로 식음 → 전부 TQQQ` : db.lv2 && dsi >= db.d2 && disp <= db.lv2 ? `이격도 매도 뒤 ${db.d2}거래일 지나 기준 ${db.lv2}로 완화, 200일 이격도 ${Math.round(disp)} → 전부 TQQQ` : db.days && dsi >= db.days ? `이격도 매도 뒤 ${db.days}거래일 → 전부 TQQQ` : `이격도 매도 뒤 RSI ${db.rsi} 아래로 → 전부 TQQQ`;
      } else if (above && t && XS[i - 1]) {
        sellT(); cnt = 0; xsold = true; buyC(); what = "단기 과열(9일 이격도 108 & 200일 이격도 130) → TQQQ 전량 매도, " + (c2 ? `전부 ${c2s}` : "현금");
      } else if (xsold && above && !dsold && XB[i - 1]) {
        sellC(); sellQ(); buy("T", cash); cnt = 2; xsold = false; what = "단기 과열 식음(종가 ≤ 9일 평균) → 전부 TQQQ";
      } else if (os && cnt < 2 && !blocked && !(disp >= R.dLv) && (above || pc <= pm * (1 - R.minDisc / 100))) {
        sellC(); sellP(); const amt = cash + q * qo; if (amt > cash) sellQ(amt - cash);
        dsold = false; xsold = false; qc = false; buy("T", Math.min(amt, cash)); cnt = 2; what = "RSI 과매도 → 가진 것 전부 TQQQ";
      } else if (osq && os && !above && p) {
        sellP(); buy("Q", cash); qc = false; oshold = osq; what = `대피 중 RSI 과매도 → ${inv.sym} 팔고 전부 QQQ (${osq}거래일 유지)`;
      } else if (qc50 && !above && q && sig && oshold === 0) {
        sellQ(); what = IV ? `QQQ 50일선 아래 → QQQ 팔고 ${shelter()}` : (shelter(), "QQQ 50일선 아래 → QQQ 전량 매도, 현금");
      } else if (xc && qc50 && !above && q && QS[i - 1] && M9[i - 1] != null && TC[i - 1] / M9[i - 1] * 100 >= xc) {
        sellQ(); qc = true; oshold = 0; what = `대피 중 반등 과열(9일 이격도 ${Math.round(TC[i - 1] / M9[i - 1] * 100)}) → QQQ 전량 매도, 현금`;
      } else if (qc50 && qc && !above && !t && QB[i - 1]) {
        const hadP = p > 0; sellP(); buy("Q", cash); qc = false; what = hadP ? `QQQ 50일선 위 → ${inv.sym} 팔고 전부 QQQ` : "QQQ 50일선 위 → 현금으로 전부 QQQ";
      }
      const v = cash + (t * TC[i] + q * QC[i] + p * PC[i] + (c2 ? c2 * P.inv[c2s].c[i] : 0)) * F[i];
      vals.push(v); hold.push(t ? "T" : q ? "Q" : p || c2 ? "P" : "C");
      if (what) log.push({ i, what, v });
    }
    return { vals, log, trades, hold };
  }

  function holdAll(i0, i1, cap, sym, useFx) {
    const F = useFx ? FX : ONE, O = sym === "TQQQ" ? TO : QO, C = sym === "TQQQ" ? TC : QC, n = cap * (1 - FEE) / (O[i0] * F[i0]), vals = [];
    for (let i = i0; i < i1; i++) vals.push(n * C[i] * F[i]);
    return { vals, trades: 1 };
  }

  function monthly(i0, i1, amt, sym, useFx) { // 매달 첫 거래일 시가에 amt씩 새 돈으로 매수
    const F = useFx ? FX : ONE, O = sym === "TQQQ" ? TO : QO, C = sym === "TQQQ" ? TC : QC;
    // twr: 넣은 돈의 영향을 뺀 '1원당 가치'(낙폭 계산용)
    let n = 0, inv = 0, unit = 1, prevV = 0; const vals = [], invs = [], twr = [], flows = [];
    for (let i = i0; i < i1; i++) {
      if (i === i0 || P.d[i].slice(0, 7) !== P.d[i - 1].slice(0, 7)) {
        const o = O[i] * F[i], vo = n * o;                       // 돈 넣기 직전(시가) 가치
        if (n) unit *= vo / prevV;                  // 전날 종가 → 오늘 시가
        unit *= (vo + amt * (1 - FEE)) / (vo + amt); // 수수료만큼 깎임
        n += amt * (1 - FEE) / o; inv += amt; flows.push([i, amt]);
        prevV = n * o;
      }
      const v = n * C[i] * F[i]; unit *= v / prevV; prevV = v;
      vals.push(v); invs.push(inv); twr.push(unit);
    }
    return { vals, invs, twr, flows, trades: flows.length };
  }

  function irr(flows, endI, endV) { // 연 수익률(돈 넣은 날짜 반영)
    const yr = (i) => (Date.parse(P.d[endI]) - Date.parse(P.d[i])) / 864e5 / 365.25;
    const f = (r) => flows.reduce((s, [i, a]) => s - a * Math.pow(1 + r, yr(i)), endV);
    let lo = -0.99, hi = 10; if (f(lo) * f(hi) > 0) return null;
    for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; (f(m) > 0) === (f(lo) > 0) ? lo = m : hi = m; }
    return (lo + hi) / 2;
  }

  window.SIM = { P, N, strategy, holdAll, monthly, irr, M200, M9, RSI };
})();
