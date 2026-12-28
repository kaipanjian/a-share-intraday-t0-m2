import {
  computeAiTClassicRuleV2,
  computeAiTM2Points,
  loadAiTM2Model,
  type AiTM2Layer1Context,
  type AiTM2Layer2BreadthSlot,
  type CanonicalDate,
  type TimesharePoint,
} from '../src/index.js';

function slotToIso(tradeDate: CanonicalDate, slot: number): string {
  const minute = slot < 120 ? 571 + slot : 781 + (slot - 120);
  const hh = String(Math.floor(minute / 60)).padStart(2, '0');
  const mm = String(minute % 60).padStart(2, '0');
  return `${tradeDate}T${hh}:${mm}:00+08:00`;
}

/** Generate a synthetic 1-minute oscillating intraday tape for API demonstration only. */
function buildDemoBars(symbol: string, tradeDate: CanonicalDate, preClose: number): TimesharePoint[] {
  const bars: TimesharePoint[] = [];
  let prev = preClose;
  for (let slot = 0; slot < 240; slot++) {
    // Oscillating wave: morning rally -> mid-morning flush -> afternoon recovery -> late fade
    const wave = Math.sin(slot / 22) * 0.018 + Math.sin(slot / 7) * 0.004;
    const targetClose = Number((preClose * (1 + wave)).toFixed(2));
    const open = prev;
    const close = Math.max(0.01, targetClose);
    const spread = Math.max(0.02, preClose * 0.0025);
    const high = Number((Math.max(open, close) + spread * 0.6).toFixed(2));
    const low = Number(Math.max(0.01, Math.min(open, close) - spread * 0.6).toFixed(2));
    const volumeShares = Math.round(18_000 + (Math.abs(close - open) / preClose) * 900_000);
    const turnoverCny = Number((((high + low + close) / 3) * volumeShares).toFixed(2));
    bars.push({
      symbol,
      sourceSymbol: symbol,
      tradeDate,
      tradeTime: slotToIso(tradeDate, slot),
      open,
      high,
      low,
      close,
      volumeShares,
      turnoverCny,
    });
    prev = close;
  }
  return bars;
}

async function main(): Promise<void> {
  const assetUrl = new URL('../../assets/m2_v7/', import.meta.url);
  const state = await loadAiTM2Model(assetUrl);
  if (!state.ok) {
    throw new Error(`Failed to load M2 v7 model: ${state.code}`);
  }

  const symbol = 'sz000001';
  const tradeDate: CanonicalDate = '2026-01-15';
  const previousTradeDate: CanonicalDate = '2026-01-14';
  const preClose = 12.50;
  const today = buildDemoBars(symbol, tradeDate, preClose);
  const nowMs = Date.parse(`${tradeDate}T15:05:00+08:00`);
  const observedAt = `${tradeDate}T15:05:00+08:00`;

  // Optional Layer-1 context (active elastic stock DNA from T-20..T-1)
  const layer1Context: AiTM2Layer1Context = {
    in_layer1_pool: true,
    is_st_prev: false,
    prior_active_20d: 20,
    prior_active_5d: 5,
    c_prev: preClose,
    med_amt_20d: 320_000_000,
    one_tick_cnt_5d: 0,
    limit_down_cnt_5d: 0,
    has_ex_jump_20d: 0,
    dist_ma5: -0.008,
    dist_ma10: 0.005,
    dist_ma20: 0.015,
    ma5_slope_3d: 0.003,
    ma10_slope_5d: 0.004,
    ma_align_score: 0.65,
    pullback_days_from_hi5: 2,
    pullback_days_from_hi20: 4,
    dd_from_hi5: -0.025,
    dd_from_hi20: -0.04,
    pos_in_20d_range: 0.58,
    dist_to_lo5: 0.018,
    dist_to_hi5: 0.026,
    dist_to_lo20: 0.06,
    dist_to_hi20: 0.042,
    ret_1d_t1: -0.012,
    ret_3d: 0.008,
    ret_5d: 0.022,
    amp_4d_mean: 0.042,
    amp_20d_mean: 0.038,
    amp_ratio_4_20: 1.11,
    vol_ratio_5_20: 1.18,
    up_down_vol_ratio_10d: 1.15,
    log_med_amt_20d: Math.log(320_000_000),
    mkt_med_amt_20d: 80_000_000,
    mkt_med_amp_4d: 0.032,
    rel_amt_vs_mkt: 4.0,
    rel_amp_vs_mkt: 1.31,
    layer1_rel_score: 1.45,
    dna_days_used: 4,
    dna_swing_cnt_mean: 5.5,
    dna_swing_cnt_min: 4.0,
    dna_chop_ratio_mean: 7.2,
    dna_vwap_cross_cnt_mean: 4.0,
    dna_dd_recovery_cnt_mean: 2.5,
    dna_vwap_osc_amp_mean: 0.0085,
    dna_vwap_osc_amp_min: 0.006,
    dna_er_day_mean: 0.25,
    dna_t1_swing_ratio: 1.05,
  };

  // Optional Layer-2 intraday market breadth series (neutral-to-healthy breadth)
  const layer2BreadthSlots: AiTM2Layer2BreadthSlot[] = Array.from({ length: 240 }, (_, slot) => ({
    slot,
    mkt_valid_cnt: 5000,
    mkt_ret_eq: 0.002 + Math.sin(slot / 50) * 0.002,
    mkt_med_ret: 0.0015,
    mkt_up_ratio: 0.56,
    mkt_limit_up_cnt: 42,
    mkt_limit_down_cnt: 4,
    mkt_slope_15m: 0.0005,
    mkt_slope_30m: 0.001,
    board_ret_sh: 0.002,
    board_ret_sz: 0.0025,
    board_ret_cx: 0.003,
    board_ret_star: 0.001,
  }));

  // 1) M2 v7 with full Layer-1 + Layer-2 context
  const fullOut = computeAiTM2Points(
    { symbol, tradeDate, today, nowMs, observedAt, historical: true },
    state.model,
    { previousTradeDate, prevClose: preClose, layer1Context, layer2BreadthSlots },
  );
  console.log(`[M2 v7 Full 3-Layer] status=${fullOut.status}, signals=${fullOut.points.length}`);
  for (const pt of fullOut.points) {
    console.log(`  ${pt.side.toUpperCase()} @ ${pt.time} px=${pt.price.toFixed(2)} prob=${pt.probability.toFixed(4)} score=${pt.score.toFixed(1)}`);
  }

  // 2) M2 v7 degraded mode (1m bars only, no Layer-1 / Layer-2 — sell head still operates cleanly)
  const degradedOut = computeAiTM2Points(
    { symbol, tradeDate, today, nowMs, observedAt, historical: true },
    state.model,
    { previousTradeDate, prevClose: preClose },
  );
  console.log(`[M2 v7 Degraded 1m-Only] status=${degradedOut.status}, signals=${degradedOut.points.length}`);

  // 3) Classic Rule V2 (pure rule-based, zero ML)
  const ruleOut = computeAiTClassicRuleV2({
    symbol,
    tradeDate,
    today,
    nowMs,
    observedAt,
    historical: true,
  });
  console.log(`[Classic Rule V2] status=${ruleOut.status}, signals=${ruleOut.points.length}`);
  for (const pt of ruleOut.points) {
    console.log(`  ${pt.side.toUpperCase()} @ ${pt.time} px=${pt.price.toFixed(2)} score=${pt.score} reasons=[${pt.reasons.join(', ')}]`);
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
