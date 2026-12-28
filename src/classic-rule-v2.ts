/**
 * Pure-rule Multi-Archetype Intraday Reversion engine (`M3_buy75_vturn`, zero ML, strictly causal, no IO).
 * Combines 3 buy archetypes (below day VWAP dip, 30m rolling VWAP flush, 15m swing pullback bounce)
 * and 2 sell archetypes (day VWAP peak exhaustion, 30m rolling VWAP spike rejection) with board-scaled thresholds.
 */
import {
  AiTIndicatorError,
  type AiTIndicatorData,
  type AiTIndicatorInput,
  type AiTPoint,
  type TimesharePoint,
} from './types.js';

export const AI_T_MINUTE_REVISION = 'minute_turn_segment_reset_v1' as const;

export interface AiTMinuteTurnData extends AiTIndicatorData {
  readonly algorithmRevision: typeof AI_T_MINUTE_REVISION;
  readonly triggerIntervalMinutes: 1;
}

const MINUTE = 60_000;
const OFFSET_MS = 8 * 60 * MINUTE;
const SLOT_TIME_STRS: readonly string[] = Array.from({ length: 240 }, (_, s) => {
  const m = s < 120 ? 571 + s : 781 + (s - 120);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});

// High-coverage pure-rule parameters (`M3_buy75_vturn`, board-scaled):
// - Uses full-day cumulative VWAP + 30m rolling VWAP
// - Combines 3 buy archetypes: (A) below day VWAP dip, (B) 30m rolling VWAP flush (works above day VWAP),
//   and (C) 15m swing pullback bounce, plus hammer/lower-wick turn confirmation.
const CLASSIC_RULE_PARAMS = {
  hScale: 25.0,
  sbFloor: 0.0040,
  limitMargin: 0.006,
  startSlot: 4,
  endSlot: 225,
  buy: {
    zDay: 0.65,
    devDayBase: 0.0016,
    zRollForDay: 0.25,
    zRoll: 0.80,
    devRollBase: 0.0020,
    v5Max: -0.55,
    drop15Base: 0.0070,
    zRollForDrop15: 0.35,
    erMax: 0.92,
    rearmDayFrac: 0.35,
    rearmRollFrac: 0.25,
    cooldownMin: 12,
    maxPerSide: 3,
  },
  sell: {
    zDay: 1.15,
    devDayBase: 0.0035,
    zRoll: 0.70,
    devRollBase: 0.0016,
    v5Min: 0.65,
    zRollSolo: 1.30,
    v5SoloMin: 1.00,
    clvMax: 0.62,
    erMax: 0.88,
    rearmDayFrac: 0.35,
    rearmRollFrac: 0.25,
    cooldownMin: 18,
    maxPerSide: 3,
  },
} as const;

function need(ok: unknown, code: string): asserts ok {
  if (!ok) throw new AiTIndicatorError(code);
}

function numeric(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e18;
}

function shanghaiDate(ts: number): string {
  return new Date(ts + OFFSET_MS).toISOString().slice(0, 10);
}

function parseIsoWithZone(text: string): number {
  need(
    typeof text === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/u.test(text),
    'CLOCK_WITH_ZONE_REQUIRED',
  );
  const value = Date.parse(text);
  need(Number.isFinite(value), 'CLOCK_INVALID');
  return value;
}

function slotEndMs(tradeDate: string, slot: number): number {
  const midnight = Date.parse(`${tradeDate}T00:00:00+08:00`);
  const minute = slot < 120 ? 571 + slot : 781 + (slot - 120);
  return midnight + minute * MINUTE;
}

function slotFromTimestamp(ts: number): number {
  const d = new Date(ts + OFFSET_MS);
  const m = d.getUTCHours() * 60 + d.getUTCMinutes();
  if (m >= 571 && m <= 690) return m - 571;
  if (m >= 781 && m <= 900) return 120 + (m - 781);
  return -1;
}

function boardLimitFor(symbol: string, tradeDate: string): number {
  const code6 = symbol.replace(/\D/gu, '').slice(-6);
  if (code6.startsWith('688') || code6.startsWith('689')) return 0.20;
  if ((code6.startsWith('300') || code6.startsWith('301')) && tradeDate >= '2020-08-24') return 0.20;
  return 0.10;
}

function sigma1mPrevFromPrev48(prev48: readonly number[] | null): readonly [number, boolean] {
  if (!prev48 || prev48.length !== 48) return [0.0015, false];
  for (let k = 0; k < 48; k++) {
    if (!Number.isFinite(prev48[k]) || prev48[k]! <= 0) return [0.0015, false];
  }
  let sq = 0.0;
  let cnt = 0;
  for (let k = 1; k < 48; k++) {
    if (k === 24) continue;
    const d = Math.log(prev48[k]!) - Math.log(prev48[k - 1]!);
    sq += d * d;
    cnt += 1;
  }
  const s1 = Math.sqrt(sq / Math.max(cnt, 1) / 5.0);
  return [Math.min(Math.max(s1, 0.0003), 0.015), true];
}

function validateMinuteSeries(
  rows: readonly TimesharePoint[],
  symbol: string,
  day: string,
  cutoff: number,
): { lastTs: number | null; count: number; positiveVolCount: number } {
  need(Array.isArray(rows) && rows.length <= 241, 'DAY_BAR_CAP_EXCEEDED');
  let last = -Infinity;
  let lastTs: number | null = null;
  let count = 0;
  let positiveVolCount = 0;
  for (const row of rows) {
    need(row !== null && typeof row === 'object' && row.symbol === symbol && row.tradeDate === day, 'BAR_IDENTITY_MISMATCH');
    const ts = parseIsoWithZone(row.tradeTime);
    need(ts % MINUTE === 0 && ts > last && shanghaiDate(ts) === day, 'BAR_CLOCK_ORDER_INVALID');
    last = ts;
    const slot = slotFromTimestamp(ts);
    if (slot < 0 || ts > cutoff) continue;
    const { open: o, high: h, low: l, close: c, volumeShares: v } = row;
    need(
      [o, h, l, c, v].every(numeric) && Math.min(o, h, l, c) > 0 && v >= 0
      && l <= Math.min(o, c) && h >= Math.max(o, c),
      'BAR_OHLCV_INVALID',
    );
    lastTs = ts;
    count += 1;
    if (v > 0) positiveVolCount += 1;
  }
  return { lastTs, count, positiveVolCount };
}

export function computeAiTClassicRuleV2(input: AiTIndicatorInput): AiTMinuteTurnData {
  need(/^(?:sh|sz|bj)\d{6}$/u.test(input.symbol) && /^\d{4}-\d{2}-\d{2}$/u.test(input.tradeDate), 'REQUEST_IDENTITY_INVALID');
  need(Number.isSafeInteger(input.nowMs) && Number.isFinite(new Date(input.nowMs).getTime()), 'NOW_INVALID');
  need(input.today.length + (input.previous?.length ?? 0) <= 512, 'TOTAL_BAR_CAP_EXCEEDED');

  const observed = parseIsoWithZone(input.observedAt);
  const asof = Math.min(input.nowMs, observed);
  // Enforce strict 1-minute close frontier in both live and historical replay modes.
  const cutoff = Math.floor((asof - MINUTE) / MINUTE) * MINUTE;

  const validatedToday = validateMinuteSeries(input.today, input.symbol, input.tradeDate, cutoff);
  const prevUsed = Boolean(input.warmClosed5mCloses?.length === 48 || (input.previous?.length ?? 0) > 0);
  const today5mBars = Math.floor(validatedToday.count / 5);
  const prior5mBars = input.warmClosed5mCloses?.length === 48 ? 48 : Math.floor((input.previous?.length ?? 0) / 5);

  const common: AiTMinuteTurnData = {
    algorithmVersion: AI_T_MINUTE_REVISION,
    algorithmRevision: AI_T_MINUTE_REVISION,
    triggerIntervalMinutes: 1,
    tradeDate: input.tradeDate,
    status: 'WAIT',
    points: [],
    reasonCodes: [],
    scoreKind: 'combination_not_probability',
    actionable: false,
    qualification: { financialVerified: false, productionReady: false },
    sourceClockVerified: false,
    arrivalTimeVerified: false,
    vwapMethod: 'typical_price_volume_proxy',
    dataBarTimestamp: validatedToday.lastTs,
    completedFrontierTimestamp: validatedToday.lastTs,
    warmup: {
      required5mBars: 35,
      squeezePriorWidths: 20,
      effectiveMinSegmentBars: 40,
      total5mBars: prior5mBars + today5mBars,
      today5mBars,
      previousDayUsed: prevUsed,
      sourceKind: input.warmClosed5mCloses?.length === 48
        ? 'previous_price_only'
        : (input.previous?.length ? 'previous_ohlcv' : 'today_only'),
    },
    bookContext: {
      status: input.historical ? 'HISTORICAL_NOT_RECORDED' : 'UNAVAILABLE',
      reasonCodes: [input.historical ? 'BOOK_HISTORICAL_NOT_RECORDED' : 'BOOK_SNAPSHOT_MISSING'],
      sourceId: null,
      sourceObservedAt: null,
      receivedAt: null,
      snapshotId: null,
      decisionAt: new Date(asof).toISOString(),
      imbalance5: null,
      imbalance1: null,
      spreadBps: null,
      forSignalId: null,
      confirmation: null,
    },
  };

  const last = validatedToday.lastTs;
  if (last === null) {
    return { ...common, status: 'WAIT', reasonCodes: ['NO_COMPLETED_MINUTE_BAR'], completedFrontierTimestamp: null };
  }
  if (!input.historical && (
    input.nowMs - observed < -5_000
    || input.nowMs - observed > 120_000
    || input.nowMs - last < 0
    || input.nowMs - last > 120_000
  )) {
    return { ...common, status: 'WAIT', reasonCodes: ['STALE_OR_UNAVAILABLE_MINUTE_DATA'] };
  }
  if (validatedToday.positiveVolCount === 0) {
    return { ...common, status: 'WAIT', reasonCodes: ['VWAP_VOLUME_UNAVAILABLE'] };
  }

  const frontier = last;
  const rawO = new Float64Array(240).fill(NaN);
  const rawH = new Float64Array(240).fill(NaN);
  const rawL = new Float64Array(240).fill(NaN);
  const rawC = new Float64Array(240).fill(NaN);
  const rawV = new Float64Array(240).fill(0.0);
  const rawA = new Float64Array(240).fill(NaN);
  let maxSlot = -1;

  for (const row of input.today) {
    const ts = Date.parse(row.tradeTime);
    if (!Number.isFinite(ts) || ts > frontier) continue;
    const slot = slotFromTimestamp(ts);
    if (slot < 0 || slot >= 240) continue;
    rawO[slot] = row.open;
    rawH[slot] = row.high;
    rawL[slot] = row.low;
    rawC[slot] = row.close;
    rawV[slot] = row.volumeShares;
    rawA[slot] = typeof row.turnoverCny === 'number' && Number.isFinite(row.turnoverCny) && row.turnoverCny > 0
      ? row.turnoverCny : NaN;
    if (slot > maxSlot) maxSlot = slot;
  }

  const n = maxSlot + 1;
  if (n <= 0) {
    return { ...common, status: 'WAIT', points: [] };
  }
  const o = rawO.subarray(0, n);
  const h = rawH.subarray(0, n);
  const l = rawL.subarray(0, n);
  const c = rawC.subarray(0, n);
  const vShares = rawV.subarray(0, n);
  const aCny = rawA.subarray(0, n);

  const o0 = o[0]!;
  if (!Number.isFinite(o0) || o0 <= 0) {
    return { ...common, status: 'REFERENCE', reasonCodes: [], points: [] };
  }

  const prev48 = input.warmClosed5mCloses?.length === 48
    ? input.warmClosed5mCloses.map(row => row.close)
    : null;
  const boardLim = boardLimitFor(input.symbol, input.tradeDate);
  const limScale = boardLim / 0.10;
  const prevClose = prev48 && Number.isFinite(prev48[47]) && prev48[47]! > 0 ? prev48[47]! : NaN;
  const exJump = Number.isFinite(prevClose) && prevClose > 0
    ? Math.abs(o0 / prevClose - 1.0) > boardLim + 0.015
    : false;
  const effectivePrev48 = exJump ? null : prev48;
  const [sigma1mPrev, usePrevPrior] = sigma1mPrevFromPrev48(effectivePrev48);
  const refPx = (!exJump && Number.isFinite(prevClose) && prevClose > 0) ? prevClose : o0;

  const vwapCum = new Float64Array(n).fill(NaN);
  const vwapRoll30 = new Float64Array(n).fill(NaN);
  const sigma1m = new Float64Array(n).fill(sigma1mPrev);
  const validBar = new Uint8Array(n);
  const er25 = new Float64Array(n).fill(NaN);
  const clv = new Float64Array(n).fill(NaN);
  const prefPv = new Float64Array(n + 1);
  const prefV = new Float64Array(n + 1);

  let cumPv = 0.0;
  let cumV = 0.0;
  let sqR1 = 0.0;
  let nR1 = 0;
  const nPrior = usePrevPrior ? 30.0 : 15.0;
  let streak = 0;

  for (let i = 0; i < n; i++) {
    if (i === 120) streak = 0;
    const oi = o[i]!, hi = h[i]!, li = l[i]!, ci = c[i]!, vi = vShares[i]!, ai = aCny[i]!;
    const ok = Number.isFinite(oi) && Number.isFinite(hi) && Number.isFinite(li) && Number.isFinite(ci)
      && oi > 0 && hi > 0 && li > 0 && ci > 0
      && hi >= Math.max(oi, ci) && li <= Math.min(oi, ci)
      && Number.isFinite(vi) && vi > 0;
    validBar[i] = ok ? 1 : 0;

    if (!ok) {
      streak = 0;
      prefPv[i + 1] = prefPv[i]!;
      prefV[i + 1] = prefV[i]!;
      if (i > 0) {
        vwapCum[i] = vwapCum[i - 1]!;
        vwapRoll30[i] = vwapRoll30[i - 1]!;
        sigma1m[i] = sigma1m[i - 1]!;
      }
      continue;
    }

    streak += 1;
    const rngI = hi - li;
    clv[i] = rngI > 1e-9 ? (ci - li) / rngI : 0.5;

    const pvI = Number.isFinite(ai) && ai > 0 ? ai : ((hi + li + ci) / 3.0) * vi;
    cumPv += pvI;
    cumV += vi;
    vwapCum[i] = cumPv / cumV;

    prefPv[i + 1] = prefPv[i]! + pvI;
    prefV[i + 1] = prefV[i]! + vi;
    const lo30 = Math.max(0, i - 29);
    const dv30 = prefV[i + 1]! - prefV[lo30]!;
    if (dv30 > 0) vwapRoll30[i] = (prefPv[i + 1]! - prefPv[lo30]!) / dv30;

    if (streak >= 2 && i !== 120) {
      const r = Math.log(ci / c[i - 1]!);
      sqR1 += r * r;
      nR1 += 1;
    }
    sigma1m[i] = Math.sqrt((nPrior * sigma1mPrev * sigma1mPrev + sqR1) / (nPrior + nR1));

    if (streak >= 26) {
      let pathSum = 0.0;
      for (let k = i - 24; k <= i; k++) pathSum += Math.abs(c[k]! - c[k - 1]!);
      er25[i] = Math.abs(ci - c[i - 25]!) / Math.max(pathSum, 1e-9);
    }
  }

  const sqH = Math.sqrt(CLASSIC_RULE_PARAMS.hScale);
  const sqR = Math.sqrt(15.0);
  const sbFloor = CLASSIC_RULE_PARAMS.sbFloor;
  const sbR30Floor = sbFloor * 0.75;

  const devMain = new Float64Array(n).fill(NaN);
  const zMain = new Float64Array(n).fill(NaN);
  const devR30 = new Float64Array(n).fill(NaN);
  const zR30 = new Float64Array(n).fill(NaN);

  for (let i = 0; i < n; i++) {
    if (!validBar[i]) continue;
    const vw = vwapCum[i]!;
    if (Number.isFinite(vw) && vw > 0) {
      const d = c[i]! / vw - 1.0;
      devMain[i] = d;
      zMain[i] = d / Math.max(sigma1m[i]! * sqH, sbFloor);
    }
    const vr = vwapRoll30[i]!;
    if (Number.isFinite(vr) && vr > 0) {
      const dr = c[i]! / vr - 1.0;
      devR30[i] = dr;
      zR30[i] = dr / Math.max(sigma1m[i]! * sqR, sbR30Floor);
    }
  }

  const buyCfg = CLASSIC_RULE_PARAMS.buy;
  const sellCfg = CLASSIC_RULE_PARAMS.sell;
  const buyDevDay = buyCfg.devDayBase * limScale;
  const buyDevRoll = buyCfg.devRollBase * limScale;
  const buyDrop15 = buyCfg.drop15Base * limScale;
  const sellDevDay = sellCfg.devDayBase * limScale;
  const sellDevRoll = sellCfg.devRollBase * limScale;

  let lastBuyI = -999;
  let lastSellI = -999;
  let buyCnt = 0;
  let sellCnt = 0;
  let buyArmed = true;
  let sellArmed = true;

  const points: AiTPoint[] = [];
  const startI = Math.max(3, CLASSIC_RULE_PARAMS.startSlot);
  const endI = Math.min(CLASSIC_RULE_PARAMS.endSlot, n - 1);

  for (let i = startI; i <= endI; i++) {
    const zmI = zMain[i]!;
    const zrI = zR30[i]!;
    if (!buyArmed && (
      (Number.isFinite(zmI) && zmI >= -buyCfg.rearmDayFrac * buyCfg.zDay)
      || (Number.isFinite(zrI) && zrI >= -buyCfg.rearmRollFrac * buyCfg.zRoll)
    )) {
      buyArmed = true;
    }
    if (!sellArmed && (
      (Number.isFinite(zmI) && zmI <= sellCfg.rearmDayFrac * sellCfg.zDay)
      || (Number.isFinite(zrI) && zrI <= sellCfg.rearmRollFrac * sellCfg.zRoll)
    )) {
      sellArmed = true;
    }

    // Skip only the 4 lunch-boundary slots (11:29..13:02), keeping early AM & PM windows live.
    if (i >= 118 && i <= 121) continue;
    if (!validBar[i] || !validBar[i - 1]) continue;

    const ci = c[i]!;
    const dayRet = ci / refPx - 1.0;
    if (Math.abs(dayRet) >= boardLim - CLASSIC_RULE_PARAMS.limitMargin) continue;

    const erV = Number.isFinite(er25[i]) ? er25[i]! : 0.5;
    const k5 = Math.max(0, i - 6);
    const v5Prev = validBar[k5] && c[k5]! > 0
      ? Math.log(c[i - 1]! / c[k5]!) / Math.max(sigma1m[i - 1]! * Math.sqrt(Math.max(1, i - 1 - k5)), 1e-4)
      : 0.0;

    // BUY branch: 3 complementary archetypes + bounce or hammer turn.
    if (
      buyCnt < buyCfg.maxPerSide && buyArmed
      && (i - lastBuyI) >= buyCfg.cooldownMin
      && erV <= buyCfg.erMax
      && Number.isFinite(zMain[i - 1]) && Number.isFinite(zR30[i - 1])
    ) {
      const higherLow = validBar[i - 2] ? l[i]! >= Math.min(l[i - 1]!, l[i - 2]!) - 1e-9 : true;
      const strongBounce = ci > c[i - 1]! && ci >= o[i]! && higherLow;
      const wickBounce = h[i]! > l[i]! && clv[i]! >= 0.65 && ci > o[i]! && ci >= c[i - 1]! * 0.999;

      if (strongBounce || wickBounce) {
        const minZ = Number.isFinite(zMain[i - 2]) ? Math.min(zMain[i - 1]!, zMain[i - 2]!) : zMain[i - 1]!;
        const minD = Number.isFinite(devMain[i - 2]) ? Math.min(devMain[i - 1]!, devMain[i - 2]!) : devMain[i - 1]!;
        const minZR = Number.isFinite(zR30[i - 2]) ? Math.min(zR30[i - 1]!, zR30[i - 2]!) : zR30[i - 1]!;
        const minDR = Number.isFinite(devR30[i - 2]) ? Math.min(devR30[i - 1]!, devR30[i - 2]!) : devR30[i - 1]!;

        const condDayDip = minZ <= -buyCfg.zDay && minD <= -buyDevDay && minZR <= -buyCfg.zRollForDay;
        const condRollFlush = minZR <= -buyCfg.zRoll && minDR <= -buyDevRoll && v5Prev <= buyCfg.v5Max;
        let condSwingPullback = false;
        let drop15 = 0.0;
        if (i >= 10 && ci > o[i]! && ci > c[i - 1]!) {
          let hi15 = -Infinity;
          for (let k = Math.max(0, i - 15); k < i; k++) {
            if (validBar[k] && h[k]! > hi15) hi15 = h[k]!;
          }
          if (hi15 > 0) {
            drop15 = Math.min(l[i - 1]!, l[i]!) / hi15 - 1.0;
            condSwingPullback = drop15 <= -buyDrop15 && minZR <= -buyCfg.zRollForDrop15;
          }
        }

        if (condDayDip || condRollFlush || condSwingPullback) {
          const strength = Math.max(
            condDayDip ? Math.abs(minZ) - buyCfg.zDay : 0.0,
            condRollFlush ? Math.abs(minZR) - buyCfg.zRoll : 0.0,
            condSwingPullback ? Math.max(0.0, (-drop15 - buyDrop15) / buyDrop15) : 0.0,
          );
          const score = Math.round(Math.min(90, Math.max(45, 58 + 14 * strength)));
          const timestamp = slotEndMs(input.tradeDate, i);
          const time = SLOT_TIME_STRS[i]!;
          const reasons = condDayDip
            ? ['VWAP_BELOW', 'MINUTE20_LOWER_DEVIATION', 'MINUTE_LOCAL_LOW_RECOVERY']
            : condRollFlush
              ? ['MINUTE20_LOWER_DEVIATION', 'MINUTE_LOCAL_LOW_RECOVERY']
              : ['MINUTE_LOCAL_LOW_RECOVERY'];
          points.push({
            id: `${input.symbol}:${input.tradeDate}:classic_dual_vwap_v2:${time}:buy`,
            side: 'buy',
            time,
            timestamp,
            price: ci,
            score,
            reasons,
          });
          lastBuyI = i;
          buyCnt += 1;
          buyArmed = false;
        }
      }
    }

    // SELL branch: above day VWAP or sharp spike above 30m rolling VWAP + rejection.
    if (
      sellCnt < sellCfg.maxPerSide && sellArmed
      && (i - lastSellI) >= sellCfg.cooldownMin
      && erV <= sellCfg.erMax
      && ci < c[i - 1]! && clv[i]! <= sellCfg.clvMax
      && Number.isFinite(zMain[i - 1]) && Number.isFinite(devMain[i - 1])
      && Number.isFinite(zR30[i - 1]) && Number.isFinite(devR30[i - 1])
    ) {
      const zmP = zMain[i - 1]!;
      const dmP = devMain[i - 1]!;
      const zrP = zR30[i - 1]!;
      const drP = devR30[i - 1]!;
      const condDayPeak = zmP >= sellCfg.zDay && dmP >= sellDevDay
        && zrP >= sellCfg.zRoll && drP >= sellDevRoll && v5Prev >= sellCfg.v5Min;
      const condRollSpike = zrP >= sellCfg.zRollSolo && drP >= sellDevDay && v5Prev >= sellCfg.v5SoloMin;

      if (condDayPeak || condRollSpike) {
        const strength = Math.max(
          condDayPeak ? (zmP - sellCfg.zDay) + 0.25 * Math.max(v5Prev - sellCfg.v5Min, 0.0) : 0.0,
          condRollSpike ? (zrP - sellCfg.zRollSolo) + 0.25 * Math.max(v5Prev - sellCfg.v5SoloMin, 0.0) : 0.0,
        );
        const score = Math.round(Math.min(90, Math.max(45, 58 + 14 * strength)));
        const timestamp = slotEndMs(input.tradeDate, i);
        const time = SLOT_TIME_STRS[i]!;
        points.push({
          id: `${input.symbol}:${input.tradeDate}:classic_dual_vwap_v2:${time}:sell`,
          side: 'sell',
          time,
          timestamp,
          price: ci,
          score,
          reasons: ['VWAP_ABOVE', 'MINUTE20_UPPER_DEVIATION', 'MINUTE_LOCAL_HIGH_REJECTION'],
        });
        lastSellI = i;
        sellCnt += 1;
        sellArmed = false;
      }
    }
  }

  return {
    ...common,
    status: 'REFERENCE',
    reasonCodes: [],
    points,
  };
}
