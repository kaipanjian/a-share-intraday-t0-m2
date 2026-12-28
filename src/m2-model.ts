/** Frozen Intraday-T M2 model (`m2_dual_vwap_exhaustion_v7` / legacy `v5` & `v4`). Pure causal inference, no IO. */
import { AiTIndicatorError, type AiTIndicatorData, type AiTIndicatorInput, type AiTPoint } from './types.js';

export const AI_T_M2_REVISION = 'intraday_t_rebuild_A_v1' as const;
export const AI_T_M2_ALGORITHM_ID = 'm2_dual_vwap_exhaustion_v7' as const;
export const AI_T_M2_LEGACY_V5_ALGORITHM_ID = 'm2_dual_vwap_exhaustion_v5' as const;
export const AI_T_M2_LEGACY_V4_ALGORITHM_ID = 'm2_vwap_exhaustion_v4' as const;
export type AiTM2AlgorithmId =
  | typeof AI_T_M2_ALGORITHM_ID
  | typeof AI_T_M2_LEGACY_V5_ALGORITHM_ID
  | typeof AI_T_M2_LEGACY_V4_ALGORITHM_ID;
export const AI_T_M2_SUPPORTED_ALGORITHM_IDS: readonly AiTM2AlgorithmId[] = [
  AI_T_M2_ALGORITHM_ID,
  AI_T_M2_LEGACY_V5_ALGORITHM_ID,
  AI_T_M2_LEGACY_V4_ALGORITHM_ID,
];
export const FALLBACK_MKT_MED_AMT_20D = 80_000_000.0;
export const FALLBACK_MKT_MED_AMP_4D = 0.032;
export const AI_T_M2_PARAMS_SCHEMA = 'intraday_t.m2_rule.params.v1' as const;
export const AI_T_M2_CALIBRATION_SCHEMA = 'intraday_t.m2_rule.calibration.v1' as const;
export const AI_T_M2_MANIFEST_SCHEMA = 'intraday_t.m2_rule.manifest.v1' as const;
export const AI_T_M2_GOLDEN_SCHEMA = 'intraday_t.m2_rule.golden.v1' as const;

export const AI_T_M2_FEATURE_NAMES = [
  'ds_p_norm', 'dr30_p_norm', 'zs_p', 'zr30_p', 'v5_p', 'v10_p',
  'er25', 'pos_range', 'clv', 'bvwap_pos', 'vr_log', 'atr_rel',
  'ds_day_norm', 'zs_day', 'delta_ds_norm',
  'dif_norm', 'hist_norm', 'above_zero', 'hist_shrink_2', 'bear_div_ratio', 'bear_area_decay',
  'vol_ratio_5_20_log', 'vol_contract_flag', 'bias_shrink_compound', 'climax_stall_sell',
  'dist_to_hi_prior', 'just_broke_hi', 'dist_prev_hi', 'has_prev48', 'is_pm',
] as const;

export const AI_T_M2_V6_BUY_FEATURE_NAMES = [
  'ds_day_norm', 'ds_day_sig30', 'zs_day', 'delta_ds_norm', 'ds_sess_norm', 'zs_sess',
  'dr30_clean_norm', 'zr30_clean', 'ds_p_norm', 'dr30_p_norm', 'zs_p', 'zr30_p',
  'ds_sess_vs_day', 'vwap_r30_vs_day_sig30', 'vwap_reclaim_cross', 'vwap_slope_10',
  'c_above_vwap_frac_20', 'min_ds_15_norm', 'max_ds_15_norm', 'open_ret_norm',
  'intraday_dd_from_open_sig30', 'pos_range', 'pullback_from_hi_sig30', 'bounce_from_lo_sig30',
  'retrace_upswing', 'bars_since_hi_norm', 'bars_since_lo_norm', 'dist_to_lo_prior',
  'dist_to_hi_prior', 'higher_low_support', 'r1_sig', 'v5_i', 'v10_i', 'v20_i', 'v5_accel',
  'sig30_bps', 'atr_rel', 'sigma_ratio_day_prev', 'er25', 'vr_log', 'vr520_log',
  'vol_contract_flag', 'signed_vol_imb5', 'amihud_5m_rel', 'up_down_vol_ratio_10',
  'clv', 'bvwap_pos', 'lower_wick_ratio', 'body_ratio', 'climax_buy_absorb',
  'dif_norm', 'hist_norm', 'above_zero', 'green_shrink_2', 'hist_shrink_2',
  'bull_div_ratio', 'bull_area_decay', 'hist_turn_up', 'neg_wave_bars', 'pos_wave_bars',
  'min_hist_10', 'v4_sell_prior_flag', 'bars_since_v4_sell_norm', 'ret_since_v4_sell_sig30',
  'max_zs_day_prior', 'max_ds_day_prior_norm', 'min_ds_day_prior_norm',
  'has_prev48', 'day_ret_p48_norm', 'overnight_gap_sig30', 'prev_ret_1d_sig30',
  'prev_ret_last1h_sig30', 'prev_am_vs_pm_ret', 'prev_pos_in_range', 'prev_range_sig30',
  'dist_prev_hi', 'dist_prev_lo', 'board_lim_scale', 'is_pm', 'slot_norm', 'is_early_am',
  'log_cum_amt_per_slot', 'log_amt_roll20', 'amt_shock_log', 'amihud_1m_rel',
  'tick_bps', 'log_price', 'bar_range_bps', 'bar_range_sig1',
  'upper_wick_ratio', 'wick_asym', 'lower_wick_max3', 'chop_rng_ratio',
  'rv5_vs_sig30', 'bvwap_vs_close', 'clv_chg_1', 'vol_surge_1_prev',
  'vol_decel_after_flush', 'consec_down_prior', 'rebound_from_3bar_lo_sig1',
  'open_10m_ret_sig30', 'open_10m_range_sig30', 'reclaim_first_open',
  'vwap_day_slope_5', 'vwap_day_accel', 'vwap_sess_slope_5', 'vwap_sess_slope_10',
  'vwap_r30_slope_5', 'ds_day_slope_5', 'c_above_vwap_frac_10',
  'pos_in_roll30', 'pos_in_roll60', 'pullback_from_hi60_sig30', 'bounce_from_lo30_sig30',
  'dea_norm', 'dif_slope_3', 'hist_slope_2', 'macd_golden_cross', 'bull_div_turning',
  'prev_ret_first30m_sig30', 'prev_ret_last30m_sig30', 'prev_ret_am_sig30',
  'prev_er_48', 'prev_am_pm_vol_ratio', 'prev_close_vs_mean_sig30', 'gap_vs_prev_range',
  'is_star', 'is_chinext',
] as const;

export const AI_T_M2_V7_LAYER1_FEATURE_NAMES = [
  'l1_available', 'in_layer1_pool',
  'l1_dist_ma5', 'l1_dist_ma10', 'l1_dist_ma20', 'l1_ma5_slope_3d', 'l1_ma10_slope_5d', 'l1_ma_align_score',
  'l1_pullback_days_from_hi5', 'l1_pullback_days_from_hi20', 'l1_dd_from_hi5', 'l1_dd_from_hi20',
  'l1_pos_in_20d_range_c', 'l1_dist_to_lo5', 'l1_dist_to_hi5', 'l1_dist_to_lo20', 'l1_dist_to_hi20',
  'l1_ret_1d_t1', 'l1_ret_3d', 'l1_ret_5d', 'l1_amp_4d_mean', 'l1_amp_20d_mean', 'l1_amp_ratio_4_20_c',
  'l1_vol_ratio_5_20_log', 'l1_up_down_vol_ratio_10d', 'l1_log_med_amt_20d_c',
  'l1_rel_amt_vs_mkt_log', 'l1_rel_amp_vs_mkt_c', 'l1_layer1_rel_score_c',
  'l1_dna_days_used', 'l1_dna_swing_cnt_mean', 'l1_dna_swing_cnt_min', 'l1_dna_chop_ratio_mean',
  'l1_dna_vwap_cross_cnt_mean', 'l1_dna_dd_recovery_cnt_mean', 'l1_dna_vwap_osc_amp_mean',
  'l1_dna_vwap_osc_amp_min', 'l1_dna_er_day_mean_c', 'l1_dna_t1_swing_ratio_c',
] as const;

export const AI_T_M2_V7_LAYER2_FEATURE_NAMES = [
  'l2_available', 'l2_mkt_ret_eq', 'l2_mkt_med_ret', 'l2_mkt_up_ratio_c', 'l2_mkt_lu_ld_ratio',
  'l2_mkt_slope_15m', 'l2_mkt_slope_30m', 'l2_board_ret', 'l2_panic_dive_flag', 'l2_mkt_regime_score',
  'l2_stock_alpha_vs_mkt', 'l2_stock_alpha_vs_board', 'l2_alpha_15m', 'l2_alpha_30m', 'l2_anti_drop_strength',
] as const;

export const AI_T_M2_V7_LAYER3_FEATURE_NAMES = [
  'v7_wave_cnt_causal', 'v7_peak_cnt_causal', 'v7_trough_cnt_causal', 'v7_higher_low_seq_cnt',
  'v7_zig_dir_causal', 'v7_dist_last_trough_sig30', 'v7_bars_since_last_trough_norm',
  'v7_dist_last_peak_sig30', 'v7_double_bottom_trough_diff_sig30',
  'v7_range_converge_ratio', 'v7_range_converge_prev', 'v7_breakout_15_sig30',
  'v7_vwap_cross_cnt_today', 'v7_vwap_osc_rev_amp', 'v7_macd_green_shrink_streak',
  'v7_vwap_cross_vs_dna_ratio', 'v7_swing_vs_dna_ratio',
  'v7_pat_n_above_vwap', 'v7_n_pattern_score', 'v7_pat_w_bottom_macd', 'v7_w_bottom_score',
  'v7_pat_consol_breakout', 'v7_consol_breakout_score',
  'v7_pat_anti_drop_alpha', 'v7_pat_rev_t_after_sell', 'v7_rev_t_score',
] as const;

export const AI_T_M2_V7_BUY_FEATURE_NAMES = [
  ...AI_T_M2_V6_BUY_FEATURE_NAMES,
  ...AI_T_M2_V7_LAYER1_FEATURE_NAMES,
  ...AI_T_M2_V7_LAYER2_FEATURE_NAMES,
  ...AI_T_M2_V7_LAYER3_FEATURE_NAMES,
] as const;

const LGB_ZERO = Math.fround(1e-35);
const OFFSET_MS = 8 * 3_600_000;
const SLOT_TIME_STRS: readonly string[] = Array.from({ length: 240 }, (_, s) => {
  const m = s < 120 ? 571 + s : 781 + (s - 120);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});

export interface AiTM2CalibrationKnot {
  readonly q: number;
  readonly pDown: number;
  readonly pFlat: number;
  readonly pUp: number;
}

export type AiTM2Board = 'SH_MAIN' | 'SZ_MAIN' | 'CHINEXT' | 'STAR' | 'OTHER';

export interface AiTM2Layer2ResonanceConfig {
  readonly enabled: boolean;
  readonly panicVetoMode: 'alpha_override' | 'hard';
  readonly alphaOverride15mMin: number;
  readonly alphaOverrideVsMktMin: number;
  readonly panicThrBump: number;
  readonly weakRegimeScoreMax: number;
  readonly weakThrBump: number;
  readonly strongRegimeScoreMin: number;
  readonly strongThrRelax: number;
  readonly bounceSlope15mMin: number;
  readonly bounceThrRelax: number;
  readonly pmMinRegimeScore: number;
  readonly pmMinSlope15m: number;
  readonly pmUnavailableThrBump: number;
}

export interface AiTM2BuyPrefilterV6 {
  readonly enabled: boolean;
  readonly startSlot: number;
  readonly endSlot: number;
  readonly startSlotPm: number;
  readonly endSlotPm: number;
  readonly allowAm: boolean;
  readonly allowPm: boolean;
  readonly excludeStar: boolean;
  readonly sig30Floor: number;
  readonly sig30Cap: number;
  readonly tickBpsMax: number;
  readonly sigmaRatioMax: number;
  readonly overnightGapMin: number;
  readonly er25Max: number;
  readonly er25MaxAm: number;
  readonly er25MaxPm: number;
  readonly er25Min: number;
  readonly dsDayNormMin: number;
  readonly dsDayNormMax: number;
  readonly regime: string;
  readonly confirmMode: string;
  readonly cooldownMinutes: number;
  readonly maxPerSidePerStockDay: number;
}

export interface AiTM2BuyPrefilterV7 extends AiTM2BuyPrefilterV6 {
  readonly requireLayer1Pool: boolean;
  readonly confirmModeAm: string;
  readonly confirmModePm: string;
  readonly layer2Resonance?: AiTM2Layer2ResonanceConfig;
}

export interface AiTM2SingleDayDna {
  readonly date?: string;
  readonly tradeDate?: string;
  readonly dna_valid_bars: number;
  readonly dna_swing_cnt: number;
  readonly dna_chop_ratio: number;
  readonly dna_vwap_cross_cnt: number;
  readonly dna_dd_recovery_cnt: number;
  readonly dna_vwap_osc_amp: number;
  readonly dna_er_day: number;
}

export interface AiTM2DailyRowInput {
  readonly tradeDate?: string;
  readonly date?: string;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly preClose?: number | null;
  readonly pre_close?: number | null;
  readonly volumeShares?: number;
  readonly vol_lots?: number;
  readonly amountCny?: number | null;
  readonly amt_cny?: number | null;
  readonly ex_date_jump?: boolean;
  readonly is_st?: boolean;
  readonly amp_1d?: number | null;
  readonly is_one_tick?: boolean;
  readonly is_limit_down?: boolean;
}

export interface AiTM2Layer1Context {
  readonly in_layer1_pool: boolean;
  readonly is_st_prev?: boolean;
  readonly prior_active_20d: number;
  readonly prior_active_5d: number;
  readonly c_prev: number;
  readonly med_amt_20d: number;
  readonly one_tick_cnt_5d: number;
  readonly limit_down_cnt_5d: number;
  readonly has_ex_jump_20d: number;
  readonly dist_ma5: number;
  readonly dist_ma10: number;
  readonly dist_ma20: number;
  readonly ma5_slope_3d: number;
  readonly ma10_slope_5d: number;
  readonly ma_align_score: number;
  readonly pullback_days_from_hi5: number;
  readonly pullback_days_from_hi20: number;
  readonly dd_from_hi5: number;
  readonly dd_from_hi20: number;
  readonly pos_in_20d_range: number;
  readonly dist_to_lo5: number;
  readonly dist_to_hi5: number;
  readonly dist_to_lo20: number;
  readonly dist_to_hi20: number;
  readonly ret_1d_t1: number;
  readonly ret_3d: number;
  readonly ret_5d: number;
  readonly amp_4d_mean: number;
  readonly amp_20d_mean: number;
  readonly amp_ratio_4_20: number;
  readonly vol_ratio_5_20: number;
  readonly up_down_vol_ratio_10d: number;
  readonly log_med_amt_20d: number;
  readonly mkt_med_amt_20d: number;
  readonly mkt_med_amp_4d: number;
  readonly rel_amt_vs_mkt: number;
  readonly rel_amp_vs_mkt: number;
  readonly layer1_rel_score: number;
  readonly dna_days_used: number;
  readonly dna_swing_cnt_mean: number;
  readonly dna_swing_cnt_min: number;
  readonly dna_chop_ratio_mean: number;
  readonly dna_vwap_cross_cnt_mean: number;
  readonly dna_dd_recovery_cnt_mean: number;
  readonly dna_vwap_osc_amp_mean: number;
  readonly dna_vwap_osc_amp_min: number;
  readonly dna_er_day_mean: number;
  readonly dna_t1_swing_ratio: number;
}

export type AiTM2Layer1ContextInput = {
  readonly [K in keyof AiTM2Layer1Context]: K extends 'in_layer1_pool' | 'is_st_prev'
    ? AiTM2Layer1Context[K]
    : number | null | undefined;
};

export interface AiTM2Layer2BreadthSlot {
  readonly slot: number;
  readonly mkt_valid_cnt: number;
  readonly mkt_ret_eq: number | null;
  readonly mkt_med_ret: number | null;
  readonly mkt_up_ratio: number | null;
  readonly mkt_limit_up_cnt: number | null;
  readonly mkt_limit_down_cnt: number | null;
  readonly mkt_slope_15m: number | null;
  readonly mkt_slope_30m: number | null;
  readonly board_ret_sh?: number | null;
  readonly board_ret_sz?: number | null;
  readonly board_ret_cx?: number | null;
  readonly board_ret_star?: number | null;
  readonly board_ret?: number | null;
}

export interface AiTM2LgbmTree {
  readonly featureIdx: Int32Array;
  readonly threshold: Float64Array;
  readonly leftChild: Int32Array;
  readonly rightChild: Int32Array;
  readonly defaultLeft: Uint8Array;
  readonly leafValue: Float64Array;
}

export interface AiTM2GbdtComponent {
  readonly engine: 'lgbm';
  readonly outputMode: 'sigmoid' | 'linear';
  readonly missingTypeCode: 0 | 1 | 2;
  readonly baseScore: number;
  readonly weight: number;
  readonly trees: readonly AiTM2LgbmTree[];
}

export type AiTM2BuyGate =
  | {
    readonly modelFamily: 'disabled_honest_buy_gate_v4' | 'l2_logistic_v4';
    readonly enabled: boolean;
    readonly featureClip: number;
    readonly mean: readonly number[];
    readonly scale: readonly number[];
    readonly weightsBuy: readonly number[];
    readonly biasBuy: number;
    readonly thresholdBuy: number;
  }
  | {
    readonly modelFamily: 'gbdt_compact_v6';
    readonly enabled: true;
    readonly combineMode: 'prob_times_payoff';
    readonly payoffCap: number;
    readonly featureNames: readonly string[];
    readonly components: readonly AiTM2GbdtComponent[];
    readonly pmComponents?: readonly AiTM2GbdtComponent[];
    readonly thresholdBuy: number;
    readonly thresholdBuyAm: number;
    readonly thresholdBuyPm: number;
    readonly thresholdBuyStar: number;
    readonly thresholdBuyStarBump: number;
  };

export interface AiTM2Model {
  readonly schema: typeof AI_T_M2_PARAMS_SCHEMA;
  readonly revision: typeof AI_T_M2_REVISION;
  readonly algorithmId: AiTM2AlgorithmId;
  readonly bundleSha256: string;
  readonly paramsSha256: string;
  readonly calibrationSha256: string;
  readonly manifestSha256: string;
  readonly goldenParitySha256: string;
  readonly exDateJumpGuard: {
    readonly enabled: boolean;
    readonly excessOverBoardLimit: number;
    readonly starPrefix: readonly string[];
    readonly chinextPrefix: readonly string[];
    readonly chinext20PctStartDate: string;
  };
  readonly policy: {
    readonly startSlot: number;
    readonly endSlot: number;
    readonly lunchGuardSlots: ReadonlySet<number>;
    readonly cooldownMinutes: number;
    readonly maxPerSidePerStockDay: 1;
    readonly sideMode: 'both' | 'sell_only';
    readonly buyEnabled: boolean;
    readonly sellEnabled: boolean;
    readonly excludeStar: boolean;
    readonly boardScaledPrefilter: boolean;
  };
  readonly ruleParameters: {
    readonly minRunLen: number;
    readonly maxZeroVolRatio20: number;
    readonly sig30Floor: number;
    readonly limitMargin: number;
    readonly buyPrefilter: {
      readonly enabled: boolean;
      readonly boardScaled: boolean;
      readonly lagMode: 1;
      readonly dsPrevMin: number;
      readonly dr30PrevMin: number;
      readonly zsPrevMin: number;
      readonly zr30PrevMin: number;
      readonly er25Max: number;
      readonly confirmMode: string;
    };
    readonly buyPrefilterV6?: AiTM2BuyPrefilterV6;
    readonly buyPrefilterV7?: AiTM2BuyPrefilterV7;
    readonly sellPrefilter: {
      readonly enabled: true;
      readonly boardScaled: boolean;
      readonly lagMode: 1;
      readonly dsPrevMin: number;
      readonly dr30PrevMin: number;
      readonly zsPrevMin: number;
      readonly zr30PrevMin: number;
      readonly er25Max: number;
      readonly er25MaxAm: number;
      readonly er25MaxPm: number;
      readonly confirmMode: '1bar' | '2bar';
      readonly vetoJustBrokeHiNoDiv: boolean;
      readonly maxVolRatio520NoDiv: number;
    };
  };
  readonly gate: {
    readonly enabled: true;
    readonly featureClip: number;
    readonly mean: readonly number[];
    readonly scale: readonly number[];
    readonly weightsSell: readonly number[];
    readonly biasSell: number;
    readonly thresholdSell: number;
    readonly thresholdSellAm: number;
    readonly thresholdSellPm: number;
  };
  readonly buyGate: AiTM2BuyGate;
  readonly buyCalibrationKnots: readonly AiTM2CalibrationKnot[];
  readonly sellCalibrationKnots: readonly AiTM2CalibrationKnot[];
}

export interface AiTM2Point extends AiTPoint {
  readonly originSlot: number;
  readonly conviction: number;
  readonly probability: number;
  readonly probabilityDown: number;
  readonly probabilityFlat: number;
  readonly probabilityUp: number;
  readonly availableTimestamp: number;
  readonly horizonMinutes: 30;
  readonly horizonTradingMinutes: 30;
}

export type AiTM2Data = Omit<AiTIndicatorData, 'scoreKind' | 'points' | 'algorithmVersion'> & {
  readonly algorithmVersion: typeof AI_T_M2_REVISION;
  readonly algorithmRevision: typeof AI_T_M2_REVISION;
  readonly algorithmId: AiTM2AlgorithmId;
  readonly triggerIntervalMinutes: 1;
  readonly horizonTradingMinutes: 30;
  readonly scoreKind: 'model_probability';
  readonly points: readonly AiTM2Point[];
  readonly exDateJumpDetected: boolean;
  readonly warmupUsed: boolean;
};

export interface AiTM2ComputeOptions {
  readonly previousTradeDate?: string;
  readonly prevClose?: number;
  readonly layer1Context?: AiTM2Layer1ContextInput | null;
  readonly layer2BreadthSlots?: readonly (AiTM2Layer2BreadthSlot | null)[] | null;
}

const parsed = new WeakSet<object>();
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const record = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const hash = (x: unknown): x is string => typeof x === 'string' && /^[a-f0-9]{64}$/u.test(x);

function need(ok: unknown, code: string): asserts ok {
  if (!ok) throw new AiTIndicatorError(`M2_${code}`);
}

export function aiTM2CompletedEndMs(tradeDate: string, slot: number): number {
  const m = slot < 120 ? 571 + slot : 781 + (slot - 120);
  return Date.parse(`${tradeDate}T00:00:00+08:00`) + m * 60_000;
}

function ordinal(ts: number, date: string): number | null {
  if (!Number.isSafeInteger(ts) || ts % 60_000 !== 0) return null;
  const d = new Date(ts + OFFSET_MS);
  if (d.toISOString().slice(0, 10) !== date) return null;
  const m = d.getUTCHours() * 60 + d.getUTCMinutes();
  return m >= 571 && m <= 690 ? m - 571 : m >= 781 && m <= 900 ? m - 781 + 120 : null;
}

export function extractCode6(symbol: string): string {
  const s = String(symbol ?? '').trim().toLowerCase();
  if ((s.startsWith('sh') || s.startsWith('sz') || s.startsWith('bj')) && s.length >= 8 && /^\d{6}$/u.test(s.slice(2, 8))) {
    return s.slice(2, 8);
  }
  if (s.includes('.')) {
    const head = s.split('.', 1)[0]!;
    if (/^\d{6}$/u.test(head)) return head;
  }
  const digits = s.replace(/\D/gu, '');
  return digits.length >= 6 ? digits.slice(0, 6) : s;
}

function getBoardLimit(code6: string, tradeDate: string, guard: AiTM2Model['exDateJumpGuard']): number {
  if (guard.starPrefix.some(p => code6.startsWith(p))) return 0.20;
  const d = tradeDate.replace(/-/gu, '');
  const chinextStart = guard.chinext20PctStartDate.replace(/-/gu, '');
  if (guard.chinextPrefix.some(p => code6.startsWith(p)) && d >= chinextStart) return 0.20;
  return 0.10;
}

export function parseAiTM2Model(
  paramsRaw: unknown,
  calibrationRaw: unknown,
  manifestRaw: unknown,
  hashes: {
    readonly paramsSha256: string;
    readonly calibrationSha256: string;
    readonly manifestSha256: string;
    readonly goldenParitySha256: string;
  },
): AiTM2Model {
  need(hash(hashes.paramsSha256) && hash(hashes.calibrationSha256)
    && hash(hashes.manifestSha256) && hash(hashes.goldenParitySha256), 'HASH');

  need(record(manifestRaw) && manifestRaw.schema === AI_T_M2_MANIFEST_SCHEMA
    && typeof manifestRaw.algorithmId === 'string'
    && (AI_T_M2_SUPPORTED_ALGORITHM_IDS as readonly string[]).includes(manifestRaw.algorithmId)
    && record(manifestRaw.files)
    && record(manifestRaw.files.params) && manifestRaw.files.params.sha256 === hashes.paramsSha256
    && record(manifestRaw.files.calibration) && manifestRaw.files.calibration.sha256 === hashes.calibrationSha256
    && record(manifestRaw.files.goldenParity) && manifestRaw.files.goldenParity.sha256 === hashes.goldenParitySha256,
    'MANIFEST_SCHEMA');

  const algorithmId = manifestRaw.algorithmId as AiTM2AlgorithmId;
  need(record(paramsRaw) && paramsRaw.schema === AI_T_M2_PARAMS_SCHEMA
    && paramsRaw.revision === AI_T_M2_REVISION && paramsRaw.algorithmId === algorithmId, 'PARAMS_SCHEMA');

  const wc = paramsRaw.wireContract;
  need(record(wc) && wc.algorithmVersion === AI_T_M2_REVISION && wc.algorithmRevision === AI_T_M2_REVISION
    && wc.scoreKind === 'model_probability' && wc.triggerIntervalMinutes === 1
    && wc.horizonTradingMinutes === 30 && wc.availabilitySeconds === 60
    && wc.reactionSeconds === 60 && wc.lastTerminalSlot === 236, 'WIRE_CONTRACT');

  const ic = paramsRaw.inputContract;
  need(record(ic) && ic.includesAuction === false && ic.canonicalSlots === 240
    && ic.volumeUnitProd === 'shares' && ic.amountUnit === 'CNY'
    && ic.warmPrev5mClosesCount === 48 && record(ic.exDateJumpGuard), 'INPUT_CONTRACT');

  const guard = ic.exDateJumpGuard;
  need(guard.enabled === true && finite(guard.excessOverBoardLimit) && guard.excessOverBoardLimit >= 0
    && Array.isArray(guard.starPrefix) && guard.starPrefix.every(x => typeof x === 'string' && x.length > 0)
    && Array.isArray(guard.chinextPrefix) && guard.chinextPrefix.every(x => typeof x === 'string' && x.length > 0)
    && typeof guard.chinext20PctStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(guard.chinext20PctStartDate),
    'EX_DATE_GUARD');

  const pol = paramsRaw.policy;
  need(record(pol) && Number.isInteger(pol.startSlot) && (pol.startSlot as number) >= 0 && (pol.startSlot as number) < 240
    && Number.isInteger(pol.endSlot) && (pol.endSlot as number) >= (pol.startSlot as number) && (pol.endSlot as number) < 240
    && Array.isArray(pol.lunchGuardSlots) && pol.lunchGuardSlots.every(x => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 240)
    && Number.isInteger(pol.cooldownMinutes) && (pol.cooldownMinutes as number) >= 0
    && pol.maxPerSidePerStockDay === 1 && (pol.sideMode === 'both' || pol.sideMode === 'sell_only')
    && typeof pol.buyEnabled === 'boolean' && pol.sellEnabled === true && typeof pol.excludeStar === 'boolean'
    && typeof pol.boardScaledPrefilter === 'boolean', 'POLICY');

  const rp = paramsRaw.ruleParameters;
  need(record(rp) && Number.isInteger(rp.minRunLen) && (rp.minRunLen as number) >= 1
    && finite(rp.maxZeroVolRatio20) && rp.maxZeroVolRatio20 >= 0 && rp.maxZeroVolRatio20 <= 1
    && finite(rp.sig30Floor) && rp.sig30Floor > 0
    && finite(rp.limitMargin) && rp.limitMargin >= 0
    && record(rp.buyPrefilter) && record(rp.sellPrefilter), 'RULE_PARAMS');

  const bp = rp.buyPrefilter;
  need(typeof bp.enabled === 'boolean' && typeof bp.boardScaled === 'boolean' && bp.lagMode === 1
    && finite(bp.dsPrevMin) && finite(bp.dr30PrevMin) && finite(bp.zsPrevMin)
    && finite(bp.zr30PrevMin) && finite(bp.er25Max)
    && (bp.confirmMode === undefined || typeof bp.confirmMode === 'string'), 'BUY_PREFILTER');

  const sp = rp.sellPrefilter;
  const spConfirmMode = sp.confirmMode ?? '1bar';
  const spVetoJustBrokeHi = sp.vetoJustBrokeHiNoDiv ?? false;
  const spEr25MaxAm = sp.er25MaxAm ?? sp.er25Max;
  const spEr25MaxPm = sp.er25MaxPm ?? sp.er25Max;
  const spMaxVr520 = sp.maxVolRatio520NoDiv ?? 999.0;
  need(sp.enabled === true && typeof sp.boardScaled === 'boolean' && sp.lagMode === 1
    && finite(sp.dsPrevMin) && finite(sp.dr30PrevMin) && finite(sp.zsPrevMin)
    && finite(sp.zr30PrevMin) && finite(sp.er25Max)
    && (spConfirmMode === '1bar' || spConfirmMode === '2bar')
    && typeof spVetoJustBrokeHi === 'boolean'
    && finite(spEr25MaxAm) && finite(spEr25MaxPm) && finite(spMaxVr520), 'SELL_PREFILTER');

  let parsedBuyPrefilterV6: AiTM2BuyPrefilterV6 | undefined;
  if (rp.buyPrefilterV6 !== undefined) {
    need(record(rp.buyPrefilterV6), 'BUY_PREFILTER_V6');
    const bp6 = rp.buyPrefilterV6;
    const bp6Enabled = bp6.enabled ?? true;
    const bp6StartSlot = bp6.startSlot ?? 10;
    const bp6EndSlot = bp6.endSlot ?? 113;
    const bp6StartSlotPm = bp6.startSlotPm ?? bp6.startSlot ?? 125;
    const bp6EndSlotPm = bp6.endSlotPm ?? bp6.endSlot ?? 203;
    const bp6AllowAm = bp6.allowAm ?? true;
    const bp6AllowPm = bp6.allowPm ?? true;
    const bp6ExcludeStar = bp6.excludeStar ?? false;
    const bp6Sig30Floor = bp6.sig30Floor ?? 0.0070;
    const bp6Sig30Cap = bp6.sig30Cap ?? 99.0;
    const bp6TickBpsMax = bp6.tickBpsMax ?? 999.0;
    const bp6SigmaRatioMax = bp6.sigmaRatioMax ?? 99.0;
    const bp6OvernightGapMin = bp6.overnightGapMin ?? -99.0;
    const bp6Er25Max = bp6.er25Max ?? 1.0;
    const bp6Er25MaxAm = bp6.er25MaxAm ?? bp6Er25Max;
    const bp6Er25MaxPm = bp6.er25MaxPm ?? bp6Er25Max;
    const bp6Er25Min = bp6.er25Min ?? 0.0;
    const bp6DsDayNormMin = bp6.dsDayNormMin ?? -99.0;
    const bp6DsDayNormMax = bp6.dsDayNormMax ?? 99.0;
    const bp6Regime = bp6.regime ?? 'broad';
    const bp6ConfirmMode = bp6.confirmMode ?? 'none';
    const bp6CooldownMinutes = bp6.cooldownMinutes ?? (pol.cooldownMinutes as number);
    const bp6MaxPerSide = bp6.maxPerSidePerStockDay ?? (pol.maxPerSidePerStockDay as number);
    need(
      typeof bp6Enabled === 'boolean'
      && Number.isInteger(bp6StartSlot) && (bp6StartSlot as number) >= 0 && (bp6StartSlot as number) < 240
      && Number.isInteger(bp6EndSlot) && (bp6EndSlot as number) >= (bp6StartSlot as number) && (bp6EndSlot as number) < 240
      && Number.isInteger(bp6StartSlotPm) && (bp6StartSlotPm as number) >= 0 && (bp6StartSlotPm as number) < 240
      && Number.isInteger(bp6EndSlotPm) && (bp6EndSlotPm as number) >= (bp6StartSlotPm as number) && (bp6EndSlotPm as number) < 240
      && typeof bp6AllowAm === 'boolean' && typeof bp6AllowPm === 'boolean' && typeof bp6ExcludeStar === 'boolean'
      && finite(bp6Sig30Floor) && bp6Sig30Floor >= 0
      && finite(bp6Sig30Cap) && bp6Sig30Cap >= bp6Sig30Floor
      && finite(bp6TickBpsMax) && bp6TickBpsMax > 0
      && finite(bp6SigmaRatioMax) && bp6SigmaRatioMax > 0
      && finite(bp6OvernightGapMin)
      && finite(bp6Er25Max) && finite(bp6Er25MaxAm) && finite(bp6Er25MaxPm) && finite(bp6Er25Min)
      && finite(bp6DsDayNormMin) && finite(bp6DsDayNormMax) && bp6DsDayNormMin <= bp6DsDayNormMax
      && (bp6Regime === 'broad' || bp6Regime === 'dip_turn' || bp6Regime === 'union_abc')
      && (bp6ConfirmMode === 'none' || bp6ConfirmMode === '1bar' || bp6ConfirmMode === '2bar'
        || bp6ConfirmMode === 'close_gt_open' || bp6ConfirmMode === '1bar_or_wick')
      && Number.isInteger(bp6CooldownMinutes) && (bp6CooldownMinutes as number) >= 0
      && Number.isInteger(bp6MaxPerSide) && (bp6MaxPerSide as number) >= 1,
      'BUY_PREFILTER_V6',
    );
    parsedBuyPrefilterV6 = Object.freeze({
      enabled: bp6Enabled,
      startSlot: bp6StartSlot as number,
      endSlot: bp6EndSlot as number,
      startSlotPm: bp6StartSlotPm as number,
      endSlotPm: bp6EndSlotPm as number,
      allowAm: bp6AllowAm,
      allowPm: bp6AllowPm,
      excludeStar: bp6ExcludeStar,
      sig30Floor: bp6Sig30Floor,
      sig30Cap: bp6Sig30Cap,
      tickBpsMax: bp6TickBpsMax,
      sigmaRatioMax: bp6SigmaRatioMax,
      overnightGapMin: bp6OvernightGapMin,
      er25Max: bp6Er25Max,
      er25MaxAm: bp6Er25MaxAm,
      er25MaxPm: bp6Er25MaxPm,
      er25Min: bp6Er25Min,
      dsDayNormMin: bp6DsDayNormMin,
      dsDayNormMax: bp6DsDayNormMax,
      regime: bp6Regime,
      confirmMode: bp6ConfirmMode,
      cooldownMinutes: bp6CooldownMinutes as number,
      maxPerSidePerStockDay: bp6MaxPerSide as number,
    });
  }

  let parsedBuyPrefilterV7: AiTM2BuyPrefilterV7 | undefined;
  if (rp.buyPrefilterV7 !== undefined) {
    need(record(rp.buyPrefilterV7), 'BUY_PREFILTER_V7');
    const bp7 = rp.buyPrefilterV7;
    const bp7Enabled = bp7.enabled ?? true;
    const bp7RequireLayer1Pool = bp7.requireLayer1Pool ?? true;
    const bp7StartSlot = bp7.startSlot ?? 10;
    const bp7EndSlot = bp7.endSlot ?? 113;
    const bp7StartSlotPm = bp7.startSlotPm ?? bp7.startSlot ?? 125;
    const bp7EndSlotPm = bp7.endSlotPm ?? bp7.endSlot ?? 203;
    const bp7AllowAm = bp7.allowAm ?? true;
    const bp7AllowPm = bp7.allowPm ?? true;
    const bp7ExcludeStar = bp7.excludeStar ?? false;
    const bp7Sig30Floor = bp7.sig30Floor ?? 0.0065;
    const bp7Sig30Cap = bp7.sig30Cap ?? 99.0;
    const bp7TickBpsMax = bp7.tickBpsMax ?? 999.0;
    const bp7SigmaRatioMax = bp7.sigmaRatioMax ?? 99.0;
    const bp7OvernightGapMin = bp7.overnightGapMin ?? -99.0;
    const bp7Er25Max = bp7.er25Max ?? 1.0;
    const bp7Er25MaxAm = bp7.er25MaxAm ?? bp7Er25Max;
    const bp7Er25MaxPm = bp7.er25MaxPm ?? bp7Er25Max;
    const bp7Er25Min = bp7.er25Min ?? 0.0;
    const bp7DsDayNormMin = bp7.dsDayNormMin ?? -99.0;
    const bp7DsDayNormMax = bp7.dsDayNormMax ?? 99.0;
    const bp7Regime = bp7.regime ?? 'union_v7';
    const bp7ConfirmMode = bp7.confirmMode ?? '1bar_or_wick';
    const bp7ConfirmModeAm = bp7.confirmModeAm ?? bp7ConfirmMode;
    const bp7ConfirmModePm = bp7.confirmModePm ?? bp7ConfirmMode;
    const bp7CooldownMinutes = bp7.cooldownMinutes ?? (pol.cooldownMinutes as number);
    const bp7MaxPerSide = bp7.maxPerSidePerStockDay ?? (pol.maxPerSidePerStockDay as number);
    let parsedL2Res: AiTM2Layer2ResonanceConfig | undefined;
    if (bp7.layer2Resonance !== undefined && bp7.layer2Resonance !== null) {
      need(record(bp7.layer2Resonance), 'BUY_PREFILTER_V7_L2');
      const r2 = bp7.layer2Resonance;
      const r2Enabled = r2.enabled ?? true;
      const r2Mode = r2.panicVetoMode ?? 'alpha_override';
      const r2A15 = r2.alphaOverride15mMin ?? 0.0060;
      const r2Amkt = r2.alphaOverrideVsMktMin ?? 0.0080;
      const r2PanicBump = r2.panicThrBump ?? 0.50;
      const r2WeakMax = r2.weakRegimeScoreMax ?? -1.0;
      const r2WeakBump = r2.weakThrBump ?? 0.25;
      const r2StrongMin = r2.strongRegimeScoreMin ?? 0.5;
      const r2StrongRelax = r2.strongThrRelax ?? 0.15;
      const r2BounceMin = r2.bounceSlope15mMin ?? 0.0015;
      const r2BounceRelax = r2.bounceThrRelax ?? 0.10;
      const r2PmRegMin = r2.pmMinRegimeScore ?? -99.0;
      const r2PmSlpMin = r2.pmMinSlope15m ?? -99.0;
      const r2PmUnavailBump = r2.pmUnavailableThrBump ?? 0.0;
      need(
        typeof r2Enabled === 'boolean'
        && (r2Mode === 'alpha_override' || r2Mode === 'hard')
        && finite(r2A15) && finite(r2Amkt) && finite(r2PanicBump)
        && finite(r2WeakMax) && finite(r2WeakBump)
        && finite(r2StrongMin) && finite(r2StrongRelax)
        && finite(r2BounceMin) && finite(r2BounceRelax)
        && finite(r2PmRegMin) && finite(r2PmSlpMin) && finite(r2PmUnavailBump),
        'BUY_PREFILTER_V7_L2',
      );
      parsedL2Res = Object.freeze({
        enabled: r2Enabled,
        panicVetoMode: r2Mode,
        alphaOverride15mMin: r2A15,
        alphaOverrideVsMktMin: r2Amkt,
        panicThrBump: r2PanicBump,
        weakRegimeScoreMax: r2WeakMax,
        weakThrBump: r2WeakBump,
        strongRegimeScoreMin: r2StrongMin,
        strongThrRelax: r2StrongRelax,
        bounceSlope15mMin: r2BounceMin,
        bounceThrRelax: r2BounceRelax,
        pmMinRegimeScore: r2PmRegMin,
        pmMinSlope15m: r2PmSlpMin,
        pmUnavailableThrBump: r2PmUnavailBump,
      });
    }
    const validConfirm = (m: unknown): m is string =>
      m === 'none' || m === '1bar' || m === '1bar_or_wick';
    need(
      typeof bp7Enabled === 'boolean'
      && typeof bp7RequireLayer1Pool === 'boolean'
      && Number.isInteger(bp7StartSlot) && (bp7StartSlot as number) >= 0 && (bp7StartSlot as number) < 240
      && Number.isInteger(bp7EndSlot) && (bp7EndSlot as number) >= (bp7StartSlot as number) && (bp7EndSlot as number) < 240
      && Number.isInteger(bp7StartSlotPm) && (bp7StartSlotPm as number) >= 0 && (bp7StartSlotPm as number) < 240
      && Number.isInteger(bp7EndSlotPm) && (bp7EndSlotPm as number) >= (bp7StartSlotPm as number) && (bp7EndSlotPm as number) < 240
      && typeof bp7AllowAm === 'boolean' && typeof bp7AllowPm === 'boolean' && typeof bp7ExcludeStar === 'boolean'
      && finite(bp7Sig30Floor) && bp7Sig30Floor >= 0
      && finite(bp7Sig30Cap) && bp7Sig30Cap >= bp7Sig30Floor
      && finite(bp7TickBpsMax) && bp7TickBpsMax > 0
      && finite(bp7SigmaRatioMax) && bp7SigmaRatioMax > 0
      && finite(bp7OvernightGapMin)
      && finite(bp7Er25Max) && finite(bp7Er25MaxAm) && finite(bp7Er25MaxPm) && finite(bp7Er25Min)
      && finite(bp7DsDayNormMin) && finite(bp7DsDayNormMax) && bp7DsDayNormMin <= bp7DsDayNormMax
      && (bp7Regime === 'broad' || bp7Regime === 'union_v7')
      && validConfirm(bp7ConfirmMode) && validConfirm(bp7ConfirmModeAm) && validConfirm(bp7ConfirmModePm)
      && Number.isInteger(bp7CooldownMinutes) && (bp7CooldownMinutes as number) >= 0
      && Number.isInteger(bp7MaxPerSide) && (bp7MaxPerSide as number) >= 1,
      'BUY_PREFILTER_V7',
    );
    parsedBuyPrefilterV7 = Object.freeze({
      enabled: bp7Enabled,
      requireLayer1Pool: bp7RequireLayer1Pool,
      startSlot: bp7StartSlot as number,
      endSlot: bp7EndSlot as number,
      startSlotPm: bp7StartSlotPm as number,
      endSlotPm: bp7EndSlotPm as number,
      allowAm: bp7AllowAm,
      allowPm: bp7AllowPm,
      excludeStar: bp7ExcludeStar,
      sig30Floor: bp7Sig30Floor,
      sig30Cap: bp7Sig30Cap,
      tickBpsMax: bp7TickBpsMax,
      sigmaRatioMax: bp7SigmaRatioMax,
      overnightGapMin: bp7OvernightGapMin,
      er25Max: bp7Er25Max,
      er25MaxAm: bp7Er25MaxAm,
      er25MaxPm: bp7Er25MaxPm,
      er25Min: bp7Er25Min,
      dsDayNormMin: bp7DsDayNormMin,
      dsDayNormMax: bp7DsDayNormMax,
      regime: bp7Regime,
      confirmMode: bp7ConfirmMode,
      confirmModeAm: bp7ConfirmModeAm,
      confirmModePm: bp7ConfirmModePm,
      cooldownMinutes: bp7CooldownMinutes as number,
      maxPerSidePerStockDay: bp7MaxPerSide as number,
      ...(parsedL2Res ? { layer2Resonance: parsedL2Res } : {}),
    });
  }

  const gate = paramsRaw.optionalHybridGate;
  const featLen = AI_T_M2_FEATURE_NAMES.length;
  const thrSellAm = record(gate) ? (gate.thresholdSellAm ?? gate.thresholdSell) : undefined;
  const thrSellPm = record(gate) ? (gate.thresholdSellPm ?? gate.thresholdSell) : undefined;
  need(record(gate) && gate.enabled === true && gate.modelFamily === 'l2_logistic_stationary_sell_v4'
    && finite(gate.featureClip) && gate.featureClip > 0
    && Array.isArray(gate.featureNames) && gate.featureNames.length === featLen
    && gate.featureNames.every((x, i) => x === AI_T_M2_FEATURE_NAMES[i])
    && Array.isArray(gate.mean) && gate.mean.length === featLen && gate.mean.every(finite)
    && Array.isArray(gate.scale) && gate.scale.length === featLen && gate.scale.every(x => finite(x) && x > 0)
    && Array.isArray(gate.weightsSell) && gate.weightsSell.length === featLen && gate.weightsSell.every(finite)
    && finite(gate.biasSell) && finite(gate.thresholdSell) && gate.thresholdSell > 0 && gate.thresholdSell < 1
    && finite(thrSellAm) && thrSellAm > 0 && thrSellAm < 1
    && finite(thrSellPm) && thrSellPm > 0 && thrSellPm < 1,
    'HYBRID_GATE');

  const bgate = paramsRaw.optionalBuyGate;
  need(record(bgate) && typeof bgate.enabled === 'boolean', 'BUY_GATE');
  let parsedBuyGate: AiTM2BuyGate;
  if (bgate.enabled === true && bgate.modelFamily === 'gbdt_compact_v6') {
    const isV7 = algorithmId === AI_T_M2_ALGORITHM_ID;
    const expectedFeatNames = isV7 ? AI_T_M2_V7_BUY_FEATURE_NAMES : AI_T_M2_V6_BUY_FEATURE_NAMES;
    const buyFeatLen = expectedFeatNames.length;
    const payoffCap = bgate.payoffCap ?? 1e9;
    const thrBuyAm = bgate.thresholdBuyAm ?? bgate.thresholdBuy;
    const thrBuyPm = bgate.thresholdBuyPm ?? bgate.thresholdBuy;
    const thrBuyStar = bgate.thresholdBuyStar ?? -1e18;
    const thrBuyStarBump = bgate.thresholdBuyStarBump ?? 0.0;
    need(
      pol.buyEnabled === true && pol.sideMode !== 'sell_only'
      && (isV7 ? parsedBuyPrefilterV7 !== undefined : parsedBuyPrefilterV6 !== undefined)
      && bgate.combineMode === 'prob_times_payoff'
      && finite(payoffCap) && payoffCap > 0
      && Array.isArray(bgate.featureNames) && bgate.featureNames.length === buyFeatLen
      && bgate.featureNames.every((x, i) => x === expectedFeatNames[i])
      && finite(bgate.thresholdBuy) && bgate.thresholdBuy > 0
      && finite(thrBuyAm) && thrBuyAm > 0
      && finite(thrBuyPm) && thrBuyPm > 0
      && finite(thrBuyStar)
      && finite(thrBuyStarBump)
      && Array.isArray(bgate.components) && bgate.components.length >= 2
      && (bgate.pmComponents === undefined || (Array.isArray(bgate.pmComponents) && bgate.pmComponents.length >= 2)),
      'BUY_GATE',
    );
    const parseGbdtComponents = (rawList: readonly unknown[]): readonly AiTM2GbdtComponent[] => {
      const outComps: AiTM2GbdtComponent[] = [];
      for (const rawComp of rawList) {
        need(record(rawComp) && rawComp.engine === 'lgbm'
          && (rawComp.outputMode === 'sigmoid' || rawComp.outputMode === 'linear')
          && finite(rawComp.baseScore) && finite(rawComp.weight)
          && Number.isInteger(rawComp.nTrees) && (rawComp.nTrees as number) >= 1
          && Array.isArray(rawComp.trees) && rawComp.trees.length === rawComp.nTrees, 'BUY_GATE');
        const mtStr = rawComp.missingType ?? 'None';
        need(mtStr === 'None' || mtStr === 'Zero' || mtStr === 'NaN', 'BUY_GATE');
        const missingTypeCode: 0 | 1 | 2 = mtStr === 'Zero' ? 1 : mtStr === 'NaN' ? 2 : 0;
        const parsedTrees: AiTM2LgbmTree[] = [];
        for (const rawTree of rawComp.trees) {
          need(record(rawTree)
            && Array.isArray(rawTree.featureIdx) && rawTree.featureIdx.length > 0
            && Array.isArray(rawTree.threshold) && rawTree.threshold.length === rawTree.featureIdx.length
            && Array.isArray(rawTree.leftChild) && rawTree.leftChild.length === rawTree.featureIdx.length
            && Array.isArray(rawTree.rightChild) && rawTree.rightChild.length === rawTree.featureIdx.length
            && Array.isArray(rawTree.defaultLeft) && rawTree.defaultLeft.length === rawTree.featureIdx.length
            && Array.isArray(rawTree.leafValue) && rawTree.leafValue.length === rawTree.featureIdx.length,
            'BUY_GATE');
          const treeLen = rawTree.featureIdx.length;
          const fArr = new Int32Array(treeLen);
          const thrArr = new Float64Array(treeLen);
          const lcArr = new Int32Array(treeLen);
          const rcArr = new Int32Array(treeLen);
          const dlArr = new Uint8Array(treeLen);
          const lvArr = new Float64Array(treeLen);
          for (let u = 0; u < treeLen; u++) {
            const f = rawTree.featureIdx[u];
            const thr = rawTree.threshold[u];
            const lc = rawTree.leftChild[u];
            const rc = rawTree.rightChild[u];
            const dl = rawTree.defaultLeft[u];
            const lv = rawTree.leafValue[u];
            need(Number.isInteger(f) && (f as number) >= -1 && (f as number) < buyFeatLen
              && finite(thr) && finite(lv)
              && Number.isInteger(lc) && Number.isInteger(rc)
              && (dl === 0 || dl === 1 || typeof dl === 'boolean'), 'BUY_GATE');
            if ((f as number) >= 0) {
              need((lc as number) >= 0 && (lc as number) < treeLen && (rc as number) >= 0 && (rc as number) < treeLen, 'BUY_GATE');
            }
            fArr[u] = f as number;
            thrArr[u] = thr as number;
            lcArr[u] = lc as number;
            rcArr[u] = rc as number;
            dlArr[u] = dl === true || dl === 1 ? 1 : 0;
            lvArr[u] = lv as number;
          }
          parsedTrees.push(Object.freeze({
            featureIdx: fArr,
            threshold: thrArr,
            leftChild: lcArr,
            rightChild: rcArr,
            defaultLeft: dlArr,
            leafValue: lvArr,
          }));
        }
        outComps.push(Object.freeze({
          engine: 'lgbm',
          outputMode: rawComp.outputMode,
          missingTypeCode,
          baseScore: rawComp.baseScore,
          weight: rawComp.weight,
          trees: Object.freeze(parsedTrees),
        }));
      }
      return Object.freeze(outComps);
    };
    const parsedComps = parseGbdtComponents(bgate.components);
    const parsedPmComps = Array.isArray(bgate.pmComponents) ? parseGbdtComponents(bgate.pmComponents) : undefined;
    parsedBuyGate = Object.freeze({
      modelFamily: 'gbdt_compact_v6',
      enabled: true,
      combineMode: 'prob_times_payoff',
      payoffCap,
      featureNames: Object.freeze([...(bgate.featureNames as string[])]),
      components: parsedComps,
      ...(parsedPmComps ? { pmComponents: parsedPmComps } : {}),
      thresholdBuy: bgate.thresholdBuy,
      thresholdBuyAm: thrBuyAm,
      thresholdBuyPm: thrBuyPm,
      thresholdBuyStar: thrBuyStar,
      thresholdBuyStarBump: thrBuyStarBump,
    });
  } else {
    need(finite(bgate.featureClip) && bgate.featureClip > 0
      && Array.isArray(bgate.featureNames) && Array.isArray(bgate.mean)
      && Array.isArray(bgate.scale) && Array.isArray(bgate.weightsBuy)
      && (bgate.enabled === false
        ? bgate.modelFamily === 'disabled_honest_buy_gate_v4'
          && bgate.featureNames.length === 0 && bgate.mean.length === 0
          && bgate.scale.length === 0 && bgate.weightsBuy.length === 0
        : pol.buyEnabled === true && pol.sideMode !== 'sell_only'
          && bgate.modelFamily === 'l2_logistic_v4'
          && bgate.featureNames.length > 0 && bgate.mean.length === bgate.featureNames.length
          && bgate.scale.length === bgate.featureNames.length && bgate.weightsBuy.length === bgate.featureNames.length
          && bgate.mean.every(finite) && bgate.scale.every(x => finite(x) && x > 0)
          && bgate.weightsBuy.every(finite))
      && finite(bgate.biasBuy) && finite(bgate.thresholdBuy) && bgate.thresholdBuy > 0 && bgate.thresholdBuy < 1,
      'BUY_GATE');
    parsedBuyGate = Object.freeze({
      modelFamily: bgate.modelFamily as 'disabled_honest_buy_gate_v4' | 'l2_logistic_v4',
      enabled: bgate.enabled,
      featureClip: bgate.featureClip,
      mean: Object.freeze([...(bgate.mean as number[])]),
      scale: Object.freeze([...(bgate.scale as number[])]),
      weightsBuy: Object.freeze([...(bgate.weightsBuy as number[])]),
      biasBuy: bgate.biasBuy,
      thresholdBuy: bgate.thresholdBuy,
    });
  }

  need(record(calibrationRaw) && calibrationRaw.schema === AI_T_M2_CALIBRATION_SCHEMA
    && (calibrationRaw.algorithmId === undefined || calibrationRaw.algorithmId === algorithmId)
    && calibrationRaw.paramsSha256 === hashes.paramsSha256
    && record(calibrationRaw.targetDefinition) && calibrationRaw.targetDefinition.horizonTradingMinutes === 30
    && Array.isArray(calibrationRaw.targetDefinition.classOrder)
    && calibrationRaw.targetDefinition.classOrder.join('|') === 'DOWN|FLAT|UP'
    && record(calibrationRaw.buy) && typeof calibrationRaw.buy.enabled === 'boolean'
    && calibrationRaw.buy.interpolation === 'piecewise_linear_clamped'
    && Array.isArray(calibrationRaw.buy.knots) && calibrationRaw.buy.knots.length >= 1
    && record(calibrationRaw.sell) && calibrationRaw.sell.enabled === true
    && calibrationRaw.sell.interpolation === 'piecewise_linear_clamped'
    && Array.isArray(calibrationRaw.sell.knots) && calibrationRaw.sell.knots.length >= 1,
    'CALIBRATION_SCHEMA');

  const parseKnots = (rawList: readonly unknown[]): readonly AiTM2CalibrationKnot[] => {
    const out: AiTM2CalibrationKnot[] = [];
    let prevQ = -Infinity;
    for (const rawKnot of rawList) {
      need(record(rawKnot) && finite(rawKnot.q) && rawKnot.q > prevQ
        && finite(rawKnot.pDown) && rawKnot.pDown >= 0 && rawKnot.pDown <= 1
        && finite(rawKnot.pFlat) && rawKnot.pFlat >= 0 && rawKnot.pFlat <= 1
        && finite(rawKnot.pUp) && rawKnot.pUp >= 0 && rawKnot.pUp <= 1
        && Math.abs(rawKnot.pDown + rawKnot.pFlat + rawKnot.pUp - 1.0) <= 1e-6, 'CALIBRATION_KNOT');
      prevQ = rawKnot.q;
      out.push(Object.freeze({
        q: rawKnot.q,
        pDown: rawKnot.pDown,
        pFlat: rawKnot.pFlat,
        pUp: rawKnot.pUp,
      }));
    }
    return Object.freeze(out);
  };
  const buyKnots = parseKnots(calibrationRaw.buy.knots);
  const sellKnots = parseKnots(calibrationRaw.sell.knots);

  const model: AiTM2Model = Object.freeze({
    schema: AI_T_M2_PARAMS_SCHEMA,
    revision: AI_T_M2_REVISION,
    algorithmId,
    bundleSha256: hashes.manifestSha256,
    paramsSha256: hashes.paramsSha256,
    calibrationSha256: hashes.calibrationSha256,
    manifestSha256: hashes.manifestSha256,
    goldenParitySha256: hashes.goldenParitySha256,
    exDateJumpGuard: Object.freeze({
      enabled: true,
      excessOverBoardLimit: guard.excessOverBoardLimit,
      starPrefix: Object.freeze([...(guard.starPrefix as string[])]),
      chinextPrefix: Object.freeze([...(guard.chinextPrefix as string[])]),
      chinext20PctStartDate: guard.chinext20PctStartDate,
    }),
    policy: Object.freeze({
      startSlot: pol.startSlot as number,
      endSlot: pol.endSlot as number,
      lunchGuardSlots: new Set(pol.lunchGuardSlots as number[]),
      cooldownMinutes: pol.cooldownMinutes as number,
      maxPerSidePerStockDay: 1 as const,
      sideMode: pol.sideMode as 'both' | 'sell_only',
      buyEnabled: pol.buyEnabled as boolean,
      sellEnabled: true as const,
      excludeStar: pol.excludeStar as boolean,
      boardScaledPrefilter: pol.boardScaledPrefilter as boolean,
    }),
    ruleParameters: Object.freeze({
      minRunLen: rp.minRunLen as number,
      maxZeroVolRatio20: rp.maxZeroVolRatio20 as number,
      sig30Floor: rp.sig30Floor as number,
      limitMargin: rp.limitMargin as number,
      buyPrefilter: Object.freeze({
        enabled: bp.enabled as boolean,
        boardScaled: bp.boardScaled as boolean,
        lagMode: 1 as const,
        dsPrevMin: bp.dsPrevMin as number,
        dr30PrevMin: bp.dr30PrevMin as number,
        zsPrevMin: bp.zsPrevMin as number,
        zr30PrevMin: bp.zr30PrevMin as number,
        er25Max: bp.er25Max as number,
        confirmMode: (bp.confirmMode as string | undefined) ?? '1bar',
      }),
      ...(parsedBuyPrefilterV6 ? { buyPrefilterV6: parsedBuyPrefilterV6 } : {}),
      ...(parsedBuyPrefilterV7 ? { buyPrefilterV7: parsedBuyPrefilterV7 } : {}),
      sellPrefilter: Object.freeze({
        enabled: true as const,
        boardScaled: sp.boardScaled as boolean,
        lagMode: 1 as const,
        dsPrevMin: sp.dsPrevMin as number,
        dr30PrevMin: sp.dr30PrevMin as number,
        zsPrevMin: sp.zsPrevMin as number,
        zr30PrevMin: sp.zr30PrevMin as number,
        er25Max: sp.er25Max as number,
        er25MaxAm: spEr25MaxAm,
        er25MaxPm: spEr25MaxPm,
        confirmMode: spConfirmMode,
        vetoJustBrokeHiNoDiv: spVetoJustBrokeHi,
        maxVolRatio520NoDiv: spMaxVr520,
      }),
    }),
    gate: Object.freeze({
      enabled: true as const,
      featureClip: gate.featureClip as number,
      mean: Object.freeze([...(gate.mean as number[])]),
      scale: Object.freeze([...(gate.scale as number[])]),
      weightsSell: Object.freeze([...(gate.weightsSell as number[])]),
      biasSell: gate.biasSell as number,
      thresholdSell: gate.thresholdSell as number,
      thresholdSellAm: thrSellAm,
      thresholdSellPm: thrSellPm,
    }),
    buyGate: parsedBuyGate,
    buyCalibrationKnots: buyKnots,
    sellCalibrationKnots: sellKnots,
  });
  parsed.add(model);
  return model;
}

function sigma1mPrevFromPrev48(prev48: readonly number[] | null): { s1Prev: number; usePrevPrior: boolean } {
  if (prev48 === null || prev48.length !== 48) return { s1Prev: 0.0015, usePrevPrior: false };
  for (let k = 0; k < 48; k++) {
    const v = prev48[k]!;
    if (!Number.isFinite(v) || v <= 0.0) return { s1Prev: 0.0015, usePrevPrior: false };
  }
  const lp = new Float64Array(48);
  for (let k = 0; k < 48; k++) lp[k] = Math.log(prev48[k]!);
  let sq = 0.0;
  let cnt = 0;
  for (let k = 1; k < 48; k++) {
    if (k === 24) continue;
    const d = lp[k]! - lp[k - 1]!;
    sq += d * d;
    cnt += 1;
  }
  const s1 = Math.sqrt(sq / Math.max(cnt, 1) / 5.0);
  return { s1Prev: Math.min(Math.max(s1, 0.0003), 0.015), usePrevPrior: true };
}

function checkExDateJump(
  firstOpen: number,
  prev48: readonly number[] | null,
  boardLim: number,
  excessOverBoardLimit: number,
  prevClose: number,
): boolean {
  if (!(Number.isFinite(firstOpen) && firstOpen > 0.0)) return false;
  let refP = NaN;
  if (prev48 !== null && prev48.length === 48) {
    const p47 = prev48[47]!;
    if (Number.isFinite(p47) && p47 > 0.0) refP = p47;
  }
  if (!(Number.isFinite(refP) && refP > 0.0)) {
    if (Number.isFinite(prevClose) && prevClose > 0.0) refP = prevClose;
    else return false;
  }
  return Math.abs(firstOpen / refP - 1.0) > boardLim + excessOverBoardLimit;
}

function causalSigma30mSeriesDyn(
  o: Float64Array,
  c: Float64Array,
  prev48: readonly number[] | null,
  exDateJump: boolean,
): Float64Array {
  const n = o.length;
  const m = Math.min(n, 237);
  const out = new Float64Array(n);
  out.fill(0.0080);
  if (n === 0) return out;

  const o0 = Number.isFinite(o[0]!) && o[0]! > 0.0 ? o[0]! : NaN;
  const usePrev = prev48 !== null && prev48.length === 48 && !exDateJump
    && prev48.every(v => Number.isFinite(v) && v > 0.0);

  if (usePrev && Number.isFinite(o0)) {
    const lp = new Float64Array(48);
    for (let k = 0; k < 48; k++) lp[k] = Math.log(prev48[k]!);
    let diffSqSum = 0.0;
    for (let k = 0; k < 47; k++) {
      const d = lp[k + 1]! - lp[k]!;
      diffSqSum += d * d;
    }
    const s5 = Math.max(Math.sqrt(diffSqSum / 47.0), 1e-4);
    const sprev = s5 * Math.sqrt(12.0);
    const prior = 4.0 * sprev * sprev;
    let sq = 0.0;
    let k = 0;
    let prevLc = Math.log(o0);
    for (let t = 0; t < m; t++) {
      const ct = c[t]!;
      if (Number.isFinite(ct) && ct > 0.0) {
        if (t % 5 === 4) {
          const lc = Math.log(ct);
          const r = lc - prevLc;
          prevLc = lc;
          sq += r * r;
          k += 1;
        }
        const tv = Math.sqrt((prior + 12.0 * sq) / (4.0 + k));
        out[t] = Math.min(Math.max(tv / Math.sqrt(2.0), 0.0040), 0.0200);
      } else if (t > 0) {
        out[t] = out[t - 1]!;
      }
    }
    for (let t = m; t < n; t++) out[t] = out[t - 1]!;
    return out;
  }

  let sq = 0.0;
  let cnt = 0;
  const priorVar1m = (0.0015 ** 2) * 15.0;
  for (let t = 0; t < m; t++) {
    const ct = c[t]!;
    if (t > 0 && t !== 120 && Number.isFinite(ct) && ct > 0.0 && Number.isFinite(c[t - 1]!) && c[t - 1]! > 0.0) {
      const r = Math.log(ct / c[t - 1]!);
      sq += r * r;
      cnt += 1;
    }
    const s1 = Math.sqrt((priorVar1m + sq) / (15.0 + cnt));
    out[t] = Math.min(Math.max(s1 * Math.sqrt(30.0), 0.0040), 0.0200);
  }
  for (let t = m; t < n; t++) out[t] = out[t - 1]!;
  return out;
}

function evalPiecewiseClamped(q: number, knots: readonly AiTM2CalibrationKnot[]): readonly [number, number, number] {
  if (knots.length === 1 || q <= knots[0]!.q) {
    const k0 = knots[0]!;
    return [k0.pDown, k0.pFlat, k0.pUp];
  }
  const kl = knots[knots.length - 1]!;
  if (q >= kl.q) return [kl.pDown, kl.pFlat, kl.pUp];

  let lo = 0;
  let hi = knots.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (knots[mid]!.q <= q) lo = mid;
    else hi = mid;
  }
  const ka = knots[lo]!;
  const kb = knots[hi]!;
  const dq = kb.q - ka.q;
  const t = dq <= 0.0 ? 0.0 : (q - ka.q) / dq;
  let pd = ka.pDown + t * (kb.pDown - ka.pDown);
  let pf = ka.pFlat + t * (kb.pFlat - ka.pFlat);
  let pu = ka.pUp + t * (kb.pUp - ka.pUp);
  const s = pd + pf + pu;
  if (s > 0.0) {
    pd /= s;
    pf /= s;
    pu /= s;
  }
  return [pd, pf, pu];
}

interface Prev48Summary {
  readonly p0: number;
  readonly p5: number;
  readonly p23: number;
  readonly p35: number;
  readonly p41: number;
  readonly p47: number;
  readonly pHi: number;
  readonly pLo: number;
  readonly pMean: number;
  readonly pathSum48: number;
  readonly amPmVolRatio: number;
}

interface V6IndicatorArrays {
  readonly vwapDay: Float64Array;
  readonly vwapSess: Float64Array;
  readonly vwapRoll30Clean: Float64Array;
  readonly sigma1m: Float64Array;
  readonly atr14: Float64Array;
  readonly meanV20: Float64Array;
  readonly validBar: Uint8Array;
  readonly runLen: Int32Array;
  readonly posRange: Float64Array;
  readonly er25: Float64Array;
  readonly clv: Float64Array;
  readonly barVwapPos: Float64Array;
  readonly dsDay: Float64Array;
  readonly zsDay: Float64Array;
  readonly deltaDs: Float64Array;
  readonly difNorm: Float64Array;
  readonly deaArr: Float64Array;
  readonly histNorm: Float64Array;
  readonly aboveZero: Uint8Array;
  readonly histShrink2: Uint8Array;
  readonly volRatio5_20: Float64Array;
  readonly volContractFlag: Uint8Array;
  readonly distToHiPrior: Float64Array;
  readonly hiDay: Float64Array;
  readonly loDay: Float64Array;
  readonly loPrior: Float64Array;
  readonly hiRoll60Prior: Float64Array;
  readonly loRoll60Prior: Float64Array;
  readonly greenShrink2: Uint8Array;
  readonly bullDivRatio: Float64Array;
  readonly bullAreaDecay: Float64Array;
  readonly higherLowSupport: Uint8Array;
  readonly signedVolImb5: Float64Array;
  readonly amihud5mRel: Float64Array;
  readonly upDownVolRatio10: Float64Array;
  readonly maxZsDayPrior: Float64Array;
  readonly maxDsDayPrior: Float64Array;
  readonly minDsDayPrior: Float64Array;
  readonly barsSinceHi: Int32Array;
  readonly barsSinceLo: Int32Array;
  readonly loBeforeHi: Float64Array;
  readonly negWaveBars: Int32Array;
  readonly posWaveBars: Int32Array;
  readonly minDs15: Float64Array;
  readonly maxDs15: Float64Array;
  readonly minHist10: Float64Array;
  readonly lowerWickRatio: Float64Array;
  readonly bodyRatio: Float64Array;
  readonly vwapReclaimCross: Uint8Array;
  readonly histTurnUp: Uint8Array;
  readonly vwapSlope10: Float64Array;
  readonly cAboveVwapFrac20: Float64Array;
  readonly climaxBuyAbsorb: Float64Array;
  readonly logCumAmtPerSlot: Float64Array;
  readonly logAmtRoll20: Float64Array;
  readonly amtShockLog: Float64Array;
  readonly amihud1mRel: Float64Array;
  readonly upperWickRatio: Float64Array;
  readonly wickAsym: Float64Array;
  readonly lowerWickMax3: Float64Array;
  readonly chopRngRatio: Float64Array;
  readonly rv5VsSig30: Float64Array;
  readonly bvwapVsClose: Float64Array;
  readonly clvChg1: Float64Array;
  readonly volSurge1Prev: Float64Array;
  readonly volDecelAfterFlush: Float64Array;
  readonly consecDownPrior: Int32Array;
  readonly reboundFrom3BarLoSig1: Float64Array;
  readonly open10mRetSig30: Float64Array;
  readonly open10mRangeSig30: Float64Array;
  readonly reclaimFirstOpen: Uint8Array;
  readonly vwapDaySlope5: Float64Array;
  readonly vwapDayAccel: Float64Array;
  readonly vwapSessSlope5: Float64Array;
  readonly vwapSessSlope10: Float64Array;
  readonly vwapR30Slope5: Float64Array;
  readonly dsDaySlope5: Float64Array;
  readonly cAboveVwapFrac10: Float64Array;
  readonly hiRoll30Prior: Float64Array;
  readonly loRoll30Prior: Float64Array;
  readonly difSlope3: Float64Array;
  readonly histSlope2: Float64Array;
  readonly macdGoldenCross: Uint8Array;
}

function summarizePrev48(prev48: readonly number[]): Prev48Summary {
  let pHi = -Infinity;
  let pLo = Infinity;
  let pSum = 0.0;
  let pathSum48 = 0.0;
  const lp = new Float64Array(48);
  for (let k = 0; k < 48; k++) {
    const v = prev48[k]!;
    if (v > pHi) pHi = v;
    if (v < pLo) pLo = v;
    pSum += v;
    lp[k] = Math.log(v);
    if (k > 0) pathSum48 += Math.abs(v - prev48[k - 1]!);
  }
  let sqAm = 0.0;
  for (let k = 0; k < 23; k++) {
    const d = lp[k + 1]! - lp[k]!;
    sqAm += d * d;
  }
  let sqPm = 0.0;
  for (let k = 24; k < 47; k++) {
    const d = lp[k + 1]! - lp[k]!;
    sqPm += d * d;
  }
  const rmsAm = Math.sqrt(sqAm / 23.0);
  const rmsPm = Math.sqrt(sqPm / 23.0);
  return {
    p0: prev48[0]!,
    p5: prev48[5]!,
    p23: prev48[23]!,
    p35: prev48[35]!,
    p41: prev48[41]!,
    p47: prev48[47]!,
    pHi,
    pLo,
    pMean: pSum / 48.0,
    pathSum48,
    amPmVolRatio: Math.log((rmsAm + 1e-5) / (rmsPm + 1e-5)),
  };
}

function checkBuyPrefilterV6(
  bp: AiTM2BuyPrefilterV6,
  i: number,
  ind: V6IndicatorArrays,
  o: Float64Array,
  l: Float64Array,
  c: Float64Array,
  sig30: Float64Array,
  firstOpen: number,
  limScale: number,
  s1Prev: number,
  p48: Prev48Summary | null,
  isStarSym: boolean,
  priorSellI: number,
  priorSellPx: number,
): boolean {
  if (!bp.enabled) return false;
  if (bp.excludeStar && isStarSym) return false;

  const isPm = i >= 120;
  if ((isPm && !bp.allowPm) || (!isPm && !bp.allowAm)) return false;

  const bStart = isPm ? bp.startSlotPm : bp.startSlot;
  const bEnd = isPm ? bp.endSlotPm : bp.endSlot;
  if (i < bStart || i > bEnd) return false;

  const s30I = sig30[i]!;
  if (s30I < bp.sig30Floor || s30I > bp.sig30Cap) return false;

  const ci = c[i]!;
  if (bp.tickBpsMax < 500.0 && (ci <= 0.0 || (100.0 / ci) > bp.tickBpsMax)) return false;

  if (bp.sigmaRatioMax < 50.0 && p48 !== null) {
    if ((ind.sigma1m[i]! / Math.max(s1Prev, 1e-4)) > bp.sigmaRatioMax) return false;
  }

  if (bp.overnightGapMin > -50.0 && p48 !== null) {
    if (p48.p47 > 0.0 && Number.isFinite(firstOpen)) {
      if (((firstOpen / p48.p47 - 1.0) / Math.max(s30I, 1e-4)) < bp.overnightGapMin) return false;
    }
  }

  const erV = Number.isFinite(ind.er25[i]!) ? ind.er25[i]! : 0.5;
  const erMax = isPm ? bp.er25MaxPm : bp.er25MaxAm;
  if (erV > erMax || erV < bp.er25Min) return false;

  const dsDayI = Number.isFinite(ind.dsDay[i]!) ? ind.dsDay[i]! : 0.0;
  const dsNorm = dsDayI * 100.0 / limScale;
  if (dsNorm < bp.dsDayNormMin || dsNorm > bp.dsDayNormMax) return false;

  const cPrev = c[i - 1]!;
  switch (bp.confirmMode) {
    case '1bar':
      if (!(ci > cPrev)) return false;
      break;
    case '2bar':
      if (!(ci > cPrev && Boolean(ind.validBar[i - 1]) && l[i]! >= l[i - 1]! && ci > o[i]!)) return false;
      break;
    case 'close_gt_open':
      if (!(ci > o[i]!)) return false;
      break;
    case '1bar_or_wick':
      if (!(ci > cPrev || ind.lowerWickRatio[i]! >= 0.35)) return false;
      break;
    case 'none':
      break;
    default:
      return false;
  }

  if (bp.regime === 'broad') return true;

  const s1I = ind.sigma1m[i]!;
  const s30Safe = Math.max(s30I, 1e-4);
  const hiD = Number.isFinite(ind.hiDay[i]!) ? ind.hiDay[i]! : ci;
  const pbS30 = (hiD - ci) / (ci * s30Safe);
  const hasSell = priorSellI >= 0 && priorSellI < i && priorSellPx > 0.0;
  const retSell = hasSell ? ((priorSellPx - ci) / (ci * s30Safe)) : 0.0;
  const turn = (ci > cPrev) || (ind.lowerWickRatio[i]! >= 0.30) || (ind.histTurnUp[i] === 1);

  if (bp.regime === 'dip_turn') {
    return ((dsNorm <= -0.40) || (pbS30 >= 0.65) || hasSell) && turn;
  }

  if (bp.regime === 'union_abc') {
    if (hasSell && (retSell > 0.0) && turn) return true;
    if ((ind.maxZsDayPrior[i]! >= 1.2) && (ind.barsSinceHi[i]! >= 4) && (pbS30 >= 0.80) && turn) return true;
    const vwRec = ind.vwapReclaimCross[i] === 1;
    const minDs15Norm = ind.minDs15[i]! * 100.0 / limScale;
    if (vwRec || ((minDs15Norm < 0.0) && (dsNorm >= 0.0) && (ci > cPrev))) return true;
    if ((dsNorm >= -0.2) && (pbS30 >= 0.60) && ((ind.histTurnUp[i] === 1) || (ind.greenShrink2[i] === 1)) && (ci > cPrev)) {
      return true;
    }
    const sbS = Math.max(s1I * 5.0, 0.0040);
    const vwSp = ind.vwapSess[i - 1]!;
    const zsP = (Number.isFinite(vwSp) && vwSp > 0.0) ? ((cPrev / vwSp - 1.0) / sbS) : 0.0;
    if ((dsNorm <= -0.50) && (ci > cPrev) && (
      (ind.higherLowSupport[i] === 1)
      || (ind.bullDivRatio[i]! > 0.0)
      || (ind.greenShrink2[i] === 1)
      || (ind.lowerWickRatio[i]! >= 0.35)
      || (zsP <= -1.20)
    )) {
      return true;
    }
    if ((i < 30) && ((dsNorm <= -0.80) || vwRec || ((pbS30 >= 0.80) && (ci > cPrev)))) return true;
    const v5I = (ind.runLen[i]! >= 6 && c[i - 5]! > 0.0)
      ? (Math.log(ci / c[i - 5]!) / Math.max(s1I * Math.sqrt(5.0), 1e-4))
      : 0.0;
    return (dsNorm <= -1.0) || (ind.zsDay[i]! <= -1.50) || (v5I <= -1.60);
  }

  return false;
}

function extractV6BuySlotFeatures(
  out: Float64Array,
  i: number,
  ind: V6IndicatorArrays,
  h: Float64Array,
  l: Float64Array,
  c: Float64Array,
  vShares: Float64Array,
  sig30: Float64Array,
  firstOpen: number,
  limScale: number,
  s1Prev: number,
  p48: Prev48Summary | null,
  priorSellI: number,
  priorSellPx: number,
  isStarSym: boolean,
  isChinextSym: boolean,
): void {
  const ci = c[i]!;
  const hi = h[i]!;
  const li = l[i]!;
  const cPrev = c[i - 1]!;
  const s1I = ind.sigma1m[i]!;
  const s1Safe = Math.max(s1I, 1e-4);
  const s1P = ind.sigma1m[i - 1]!;
  const s30I = (i < sig30.length && Number.isFinite(sig30[i]!)) ? sig30[i]! : 0.0080;
  const s30Safe = Math.max(s30I, 1e-4);
  const mv20 = ind.meanV20[i]!;
  const sbS = Math.max(s1I * 5.0, 0.0040);
  const sbR30 = Math.max(s1I * Math.sqrt(15.0), 0.0040);

  const vwDayI = ind.vwapDay[i]!;
  const vwSessI = ind.vwapSess[i]!;
  const vwR30I = ind.vwapRoll30Clean[i]!;
  const vwSessP = ind.vwapSess[i - 1]!;
  const vwR30P = ind.vwapRoll30Clean[i - 1]!;

  const dsDayI = Number.isFinite(ind.dsDay[i]!) ? ind.dsDay[i]! : 0.0;
  const dsSessI = (Number.isFinite(vwSessI) && vwSessI > 0.0) ? (ci / vwSessI - 1.0) : 0.0;
  const dr30I = (Number.isFinite(vwR30I) && vwR30I > 0.0) ? (ci / vwR30I - 1.0) : 0.0;
  const dsP = (Number.isFinite(vwSessP) && vwSessP > 0.0) ? (cPrev / vwSessP - 1.0) : 0.0;
  const dr30P = (Number.isFinite(vwR30P) && vwR30P > 0.0) ? (cPrev / vwR30P - 1.0) : 0.0;

  const openRet = (Number.isFinite(firstOpen) && firstOpen > 0.0) ? (ci / firstOpen - 1.0) : 0.0;
  const hiD = Number.isFinite(ind.hiDay[i]!) ? ind.hiDay[i]! : ci;
  const loD = Number.isFinite(ind.loDay[i]!) ? ind.loDay[i]! : ci;
  const loBh = Number.isFinite(ind.loBeforeHi[i]!) ? ind.loBeforeHi[i]! : loD;
  const loPr = Number.isFinite(ind.loPrior[i]!) ? ind.loPrior[i]! : loD;
  const posRng = Number.isFinite(ind.posRange[i]!) ? ind.posRange[i]! : 0.5;
  const pullbackHi = (hiD - ci) / (ci * s30Safe);
  const bounceLo = (ci - loD) / (ci * s30Safe);

  const rl = ind.runLen[i]!;
  const r1Sig = (rl >= 2 && cPrev > 0.0 && i !== 120) ? Math.log(ci / cPrev) / s1Safe : 0.0;
  const v5I = (rl >= 6 && c[i - 5]! > 0.0) ? Math.log(ci / c[i - 5]!) / Math.max(s1I * Math.sqrt(5.0), 1e-4) : r1Sig;
  const v10I = (rl >= 11 && c[i - 10]! > 0.0) ? Math.log(ci / c[i - 10]!) / Math.max(s1I * Math.sqrt(10.0), 1e-4) : v5I;
  const v20I = (rl >= 21 && c[i - 20]! > 0.0) ? Math.log(ci / c[i - 20]!) / Math.max(s1I * Math.sqrt(20.0), 1e-4) : v10I;
  const v5Accel = (rl >= 11 && c[i - 5]! > 0.0 && c[i - 10]! > 0.0 && s1P > 0.0)
    ? (v5I - Math.log(c[i - 5]! / c[i - 10]!) / Math.max(ind.sigma1m[i - 5]! * Math.sqrt(5.0), 1e-4))
    : 0.0;

  const hasSellPrior = priorSellI >= 0 && priorSellI < i && priorSellPx > 0.0;

  out[0] = dsDayI * 100.0 / limScale;
  out[1] = dsDayI / s30Safe;
  out[2] = ind.zsDay[i]!;
  out[3] = ind.deltaDs[i]! * 100.0 / limScale;
  out[4] = dsSessI * 100.0 / limScale;
  out[5] = dsSessI / sbS;
  out[6] = dr30I * 100.0 / limScale;
  out[7] = dr30I / sbR30;
  out[8] = dsP * 100.0 / limScale;
  out[9] = dr30P * 100.0 / limScale;
  out[10] = dsP / sbS;
  out[11] = dr30P / sbR30;
  out[12] = (Number.isFinite(vwSessI) && Number.isFinite(vwDayI) && vwDayI > 0.0)
    ? ((vwSessI / vwDayI - 1.0) * 100.0 / limScale) : 0.0;
  out[13] = (Number.isFinite(vwR30I) && Number.isFinite(vwDayI) && vwDayI > 0.0)
    ? ((vwR30I / vwDayI - 1.0) / s30Safe) : 0.0;
  out[14] = ind.vwapReclaimCross[i]!;
  out[15] = ind.vwapSlope10[i]!;
  out[16] = ind.cAboveVwapFrac20[i]!;
  out[17] = ind.minDs15[i]! * 100.0 / limScale;
  out[18] = ind.maxDs15[i]! * 100.0 / limScale;
  out[19] = openRet * 100.0 / limScale;
  out[20] = openRet / s30Safe;
  out[21] = posRng;
  out[22] = pullbackHi;
  out[23] = bounceLo;
  out[24] = hiD > loBh + 1e-9 ? (hiD - ci) / Math.max(hiD - loBh, 1e-6) : 0.0;
  out[25] = ind.barsSinceHi[i]! / 240.0;
  out[26] = ind.barsSinceLo[i]! / 240.0;
  out[27] = (ci - loPr) / (ci * s30Safe);
  out[28] = ind.distToHiPrior[i]!;
  out[29] = ind.higherLowSupport[i]!;
  out[30] = r1Sig;
  out[31] = v5I;
  out[32] = v10I;
  out[33] = v20I;
  out[34] = v5Accel;
  out[35] = s30I * 1e4;
  out[36] = Number.isFinite(ind.atr14[i]!) ? (ind.atr14[i]! / ci) / s1Safe : 1.0;
  out[37] = p48 !== null ? (s1I / Math.max(s1Prev, 1e-4)) : 1.0;
  out[38] = Number.isFinite(ind.er25[i]!) ? ind.er25[i]! : 0.5;
  out[39] = Math.log((vShares[i]! + 1.0) / (mv20 + 1.0));
  out[40] = Math.log(Math.max(ind.volRatio5_20[i]!, 1e-4));
  out[41] = ind.volContractFlag[i]!;
  out[42] = ind.signedVolImb5[i]!;
  out[43] = ind.amihud5mRel[i]!;
  out[44] = ind.upDownVolRatio10[i]!;
  out[45] = Number.isFinite(ind.clv[i]!) ? ind.clv[i]! : 0.5;
  out[46] = Number.isFinite(ind.barVwapPos[i]!) ? ind.barVwapPos[i]! : 0.5;
  out[47] = ind.lowerWickRatio[i]!;
  out[48] = ind.bodyRatio[i]!;
  out[49] = ind.climaxBuyAbsorb[i]!;
  out[50] = ind.difNorm[i]!;
  out[51] = ind.histNorm[i]!;
  out[52] = ind.aboveZero[i]!;
  out[53] = ind.greenShrink2[i]!;
  out[54] = ind.histShrink2[i]!;
  out[55] = ind.bullDivRatio[i]!;
  out[56] = ind.bullAreaDecay[i]!;
  out[57] = ind.histTurnUp[i]!;
  out[58] = ind.negWaveBars[i]!;
  out[59] = ind.posWaveBars[i]!;
  out[60] = ind.minHist10[i]!;
  out[61] = hasSellPrior ? 1.0 : 0.0;
  out[62] = hasSellPrior ? (i - priorSellI) / 240.0 : 0.0;
  out[63] = hasSellPrior ? ((priorSellPx - ci) / (ci * s30Safe)) : 0.0;
  out[64] = ind.maxZsDayPrior[i]!;
  out[65] = ind.maxDsDayPrior[i]! * 100.0 / limScale;
  out[66] = ind.minDsDayPrior[i]! * 100.0 / limScale;

  if (p48 !== null) {
    out[67] = 1.0;
    out[68] = (ci / p48.p47 - 1.0) * 100.0 / limScale;
    out[69] = (firstOpen / p48.p47 - 1.0) / s30Safe;
    out[70] = (p48.p47 / p48.p0 - 1.0) / s30Safe;
    out[71] = (p48.p47 / p48.p35 - 1.0) / s30Safe;
    out[72] = (p48.p47 / p48.p23 - 1.0) / s30Safe;
    out[73] = p48.pHi > p48.pLo + 1e-9 ? (p48.p47 - p48.pLo) / Math.max(p48.pHi - p48.pLo, 1e-6) : 0.5;
    out[74] = p48.p47 > 0.0 ? (p48.pHi - p48.pLo) / (p48.p47 * s30Safe) : 0.0;
    out[75] = (ci - p48.pHi) / (ci * s30Safe);
    out[76] = (ci - p48.pLo) / (ci * s30Safe);
  } else {
    out[67] = 0.0;
    out[68] = openRet * 100.0 / limScale;
    out[69] = 0.0;
    out[70] = 0.0;
    out[71] = 0.0;
    out[72] = 0.0;
    out[73] = 0.5;
    out[74] = 0.0;
    out[75] = 0.0;
    out[76] = 0.0;
  }

  out[77] = limScale;
  out[78] = i >= 120 ? 1.0 : 0.0;
  out[79] = i / 240.0;
  out[80] = i < 30 ? 1.0 : 0.0;

  const rngFrac = ci > 0.0 ? (hi - li) / ci : 0.0;
  out[81] = ind.logCumAmtPerSlot[i]!;
  out[82] = ind.logAmtRoll20[i]!;
  out[83] = ind.amtShockLog[i]!;
  out[84] = ind.amihud1mRel[i]!;
  out[85] = ci > 0.0 ? 100.0 / ci : 0.0;
  out[86] = Math.log(Math.max(ci, 0.01));
  out[87] = rngFrac * 1e4;
  out[88] = rngFrac / s1Safe;
  out[89] = ind.upperWickRatio[i]!;
  out[90] = ind.wickAsym[i]!;
  out[91] = ind.lowerWickMax3[i]!;
  out[92] = ind.chopRngRatio[i]!;
  out[93] = ind.rv5VsSig30[i]!;
  out[94] = ind.bvwapVsClose[i]!;
  out[95] = ind.clvChg1[i]!;
  out[96] = ind.volSurge1Prev[i]!;
  out[97] = ind.volDecelAfterFlush[i]!;
  out[98] = ind.consecDownPrior[i]!;
  out[99] = ind.reboundFrom3BarLoSig1[i]!;
  out[100] = ind.open10mRetSig30[i]!;
  out[101] = ind.open10mRangeSig30[i]!;
  out[102] = ind.reclaimFirstOpen[i]!;
  out[103] = ind.vwapDaySlope5[i]!;
  out[104] = ind.vwapDayAccel[i]!;
  out[105] = ind.vwapSessSlope5[i]!;
  out[106] = ind.vwapSessSlope10[i]!;
  out[107] = ind.vwapR30Slope5[i]!;
  out[108] = ind.dsDaySlope5[i]!;
  out[109] = ind.cAboveVwapFrac10[i]!;

  const hi30P = ind.hiRoll30Prior[i]!;
  const lo30P = ind.loRoll30Prior[i]!;
  if (Number.isFinite(hi30P) && Number.isFinite(lo30P)) {
    const hi30E = Math.max(hi30P, hi);
    const lo30E = Math.min(lo30P, li);
    out[110] = hi30E > lo30E + 1e-9 ? (ci - lo30E) / (hi30E - lo30E) : 0.5;
    out[113] = (ci - lo30P) / (ci * s30Safe);
  } else {
    out[110] = posRng;
    out[113] = bounceLo;
  }

  const hi60P = ind.hiRoll60Prior[i]!;
  const lo60P = ind.loRoll60Prior[i]!;
  if (Number.isFinite(hi60P) && Number.isFinite(lo60P)) {
    const hi60E = Math.max(hi60P, hi);
    const lo60E = Math.min(lo60P, li);
    out[111] = hi60E > lo60E + 1e-9 ? (ci - lo60E) / (hi60E - lo60E) : 0.5;
    out[112] = (hi60P - ci) / (ci * s30Safe);
  } else {
    out[111] = posRng;
    out[112] = pullbackHi;
  }

  out[114] = ci > 0.0 ? ind.deaArr[i]! / (ci * s1Safe) : 0.0;
  out[115] = ind.difSlope3[i]!;
  out[116] = ind.histSlope2[i]!;
  out[117] = ind.macdGoldenCross[i]!;
  out[118] = ind.bullDivRatio[i]! * (ind.histTurnUp[i] === 1 ? 1.0 : 0.0);

  if (p48 !== null) {
    out[119] = p48.p0 > 0.0 ? ((p48.p5 / p48.p0 - 1.0) / s30Safe) : 0.0;
    out[120] = p48.p41 > 0.0 ? ((p48.p47 / p48.p41 - 1.0) / s30Safe) : 0.0;
    out[121] = p48.p0 > 0.0 ? ((p48.p23 / p48.p0 - 1.0) / s30Safe) : 0.0;
    out[122] = Math.abs(p48.p47 - p48.p0) / Math.max(p48.pathSum48, 1e-9);
    out[123] = p48.amPmVolRatio;
    out[124] = p48.pMean > 0.0 ? ((p48.p47 / p48.pMean - 1.0) / s30Safe) : 0.0;
    out[125] = (Number.isFinite(firstOpen) && p48.p47 > 0.0)
      ? ((firstOpen - p48.p47) / Math.max(p48.pHi - p48.pLo, p48.p47 * 0.005)) : 0.0;
  } else {
    out[119] = 0.0;
    out[120] = 0.0;
    out[121] = 0.0;
    out[122] = 0.0;
    out[123] = 0.0;
    out[124] = 0.0;
    out[125] = 0.0;
  }

  out[126] = isStarSym ? 1.0 : 0.0;
  out[127] = isChinextSym ? 1.0 : 0.0;
}

const DNA_MIN_VALID_BARS = 120;
const DNA_MIN_VWAP_BARS = 60;
const DNA_SWING_DELTA = 0.006;
const DNA_DD_DELTA = 0.006;
const DNA_VWAP_HYST_EPS = 0.0015;

const POOL_MIN_PRIOR_ACTIVE_20D = 15;
const POOL_MIN_PRIOR_ACTIVE_5D = 4;
const POOL_MIN_C_PREV = 5.0;
const POOL_MIN_MED_AMT_20D = 50_000_000.0;
const POOL_MAX_ONE_TICK_5D = 1;
const POOL_MAX_LIMIT_DOWN_5D = 1;
const POOL_MIN_RET_5D = -0.20;
const POOL_MIN_DNA_DAYS = 2;
const POOL_MIN_SWING_MEAN = 3.5;
const POOL_MIN_VWAP_CROSS_MEAN = 2.0;
const POOL_MIN_DD_REC_MEAN = 1.5;
const POOL_MIN_VWAP_OSC_AMP_MEAN = 0.0040;
const POOL_MIN_CHOP_MEAN = 5.0;
const POOL_MIN_REL_AMT_MULT = 0.90;
const POOL_MIN_REL_AMP_MULT = 0.90;
const POOL_MIN_REL_SCORE = 1.15;

const V7_ZIG_DELTA = 0.005;
const V7_VWAP_HYST_EPS = 0.0015;

export function getBoardFromSymbol(symbol: string): AiTM2Board {
  const s = String(symbol ?? '').trim().toLowerCase();
  const code6 = s.length === 8 ? s.slice(2) : extractCode6(s);
  if (s.startsWith('sh688') || code6.startsWith('688') || code6.startsWith('689')) return 'STAR';
  if (s.startsWith('sz30') || code6.startsWith('300') || code6.startsWith('301') || code6.startsWith('302')) return 'CHINEXT';
  if (s.startsWith('sh6')) return 'SH_MAIN';
  if (s.startsWith('sz0')) return 'SZ_MAIN';
  return 'OTHER';
}

function boardToId(board: AiTM2Board): number {
  if (board === 'SH_MAIN') return 0;
  if (board === 'SZ_MAIN') return 1;
  if (board === 'CHINEXT') return 2;
  if (board === 'STAR') return 3;
  return -1;
}

function getBoardLimitSimple(boardId: number, dateStr = ''): number {
  if (boardId === 3) return 0.20;
  if (boardId === 2) {
    if (!dateStr || dateStr.replace(/-/gu, '') >= '20200824') return 0.20;
    return 0.10;
  }
  return 0.10;
}

function nanMedian(arr: Float64Array, len: number): number {
  const vals: number[] = [];
  for (let i = 0; i < len; i++) {
    const v = arr[i]!;
    if (Number.isFinite(v)) vals.push(v);
  }
  if (vals.length === 0) return NaN;
  vals.sort((a, b) => a - b);
  const mid = vals.length >> 1;
  return (vals.length & 1) === 1 ? vals[mid]! : (vals[mid - 1]! + vals[mid]!) * 0.5;
}

export function computeSingleDayDna(
  close1m: ArrayLike<number>,
  vwapDay1m: ArrayLike<number>,
  vol1m: ArrayLike<number>,
  preClose: number,
): AiTM2SingleDayDna {
  void preClose;
  const n = close1m.length;
  if (vwapDay1m.length !== n || vol1m.length !== n) {
    throw new Error('close1m, vwapDay1m, vol1m must have identical length');
  }
  const vb = new Uint8Array(n);
  let nValid = 0;
  for (let k = 0; k < n; k++) {
    const c = close1m[k]!;
    const v = vol1m[k]!;
    if (Number.isFinite(c) && c > 0.0 && Number.isFinite(v) && v > 0.0) {
      vb[k] = 1;
      nValid += 1;
    }
  }
  if (nValid < DNA_MIN_VALID_BARS) {
    return {
      dna_valid_bars: nValid,
      dna_swing_cnt: NaN,
      dna_chop_ratio: NaN,
      dna_vwap_cross_cnt: NaN,
      dna_dd_recovery_cnt: NaN,
      dna_vwap_osc_amp: NaN,
      dna_er_day: NaN,
    };
  }
  const cSeq = new Float64Array(nValid);
  let idx = 0;
  for (let k = 0; k < n; k++) {
    if (vb[k] === 1) {
      cSeq[idx] = close1m[k]!;
      idx += 1;
    }
  }

  let direction = 0;
  let ext = cSeq[0]!;
  let swingCnt = 0;
  let runHi = cSeq[0]!;
  let inDd = false;
  let trough = runHi;
  let ddRecCnt = 0;
  let path = 0.0;
  let cMin = cSeq[0]!;
  let cMax = cSeq[0]!;
  let prevP = cSeq[0]!;

  const upMult = 1.0 + DNA_SWING_DELTA;
  const dnMult = 1.0 - DNA_SWING_DELTA;
  const ddMult = 1.0 - DNA_DD_DELTA;

  for (let i = 1; i < nValid; i++) {
    const p = cSeq[i]!;
    path += Math.abs(p - prevP);
    prevP = p;
    if (p < cMin) cMin = p;
    if (p > cMax) cMax = p;

    if (direction === 0) {
      if (p >= ext * upMult) {
        direction = 1;
        ext = p;
      } else if (p <= ext * dnMult) {
        direction = -1;
        ext = p;
      }
    } else if (direction === 1) {
      if (p > ext) ext = p;
      else if (p <= ext * dnMult) {
        swingCnt += 1;
        direction = -1;
        ext = p;
      }
    } else {
      if (p < ext) ext = p;
      else if (p >= ext * upMult) {
        swingCnt += 1;
        direction = 1;
        ext = p;
      }
    }

    if (!inDd) {
      if (p > runHi) runHi = p;
      else if (p <= runHi * ddMult) {
        inDd = true;
        trough = p;
      }
    } else {
      if (p < trough) trough = p;
      if (p >= trough + 0.5 * (runHi - trough) || p > runHi) {
        ddRecCnt += 1;
        inDd = false;
        runHi = p;
      }
    }
  }

  const rng = cMax - cMin;
  const minRng = Math.max(cSeq[0]! * 0.001, 1e-6);
  const denomRng = rng > minRng ? rng : minRng;
  const chopRatio = path / denomRng;
  const denomPath = path > 1e-6 ? path : 1e-6;
  const erDay = Math.abs(cSeq[nValid - 1]! - cSeq[0]!) / denomPath;

  let nVw = 0;
  let side = 0;
  let crossCnt = 0;
  let absRatioSum = 0.0;
  for (let k = 0; k < n; k++) {
    if (vb[k] === 1) {
      const vw = vwapDay1m[k]!;
      if (Number.isFinite(vw) && vw > 0.0) {
        nVw += 1;
        const ratio = close1m[k]! / vw - 1.0;
        absRatioSum += Math.abs(ratio);
        if (ratio > DNA_VWAP_HYST_EPS) {
          if (side === -1) crossCnt += 1;
          side = 1;
        } else if (ratio < -DNA_VWAP_HYST_EPS) {
          if (side === 1) crossCnt += 1;
          side = -1;
        }
      }
    }
  }

  return {
    dna_valid_bars: nValid,
    dna_swing_cnt: swingCnt,
    dna_chop_ratio: chopRatio,
    dna_vwap_cross_cnt: nVw < DNA_MIN_VWAP_BARS ? NaN : crossCnt,
    dna_dd_recovery_cnt: ddRecCnt,
    dna_vwap_osc_amp: nVw < DNA_MIN_VWAP_BARS ? NaN : absRatioSum / nVw,
    dna_er_day: erDay,
  };
}

function emptyLayer1Context(mktAmtRef: number, mktAmpRef: number, isStPrev: boolean): AiTM2Layer1Context {
  return {
    in_layer1_pool: false,
    is_st_prev: isStPrev,
    prior_active_20d: 0,
    prior_active_5d: 0,
    c_prev: NaN,
    med_amt_20d: NaN,
    one_tick_cnt_5d: 0,
    limit_down_cnt_5d: 0,
    has_ex_jump_20d: 0,
    dist_ma5: NaN,
    dist_ma10: NaN,
    dist_ma20: NaN,
    ma5_slope_3d: NaN,
    ma10_slope_5d: NaN,
    ma_align_score: NaN,
    pullback_days_from_hi5: NaN,
    pullback_days_from_hi20: NaN,
    dd_from_hi5: NaN,
    dd_from_hi20: NaN,
    pos_in_20d_range: NaN,
    dist_to_lo5: NaN,
    dist_to_hi5: NaN,
    dist_to_lo20: NaN,
    dist_to_hi20: NaN,
    ret_1d_t1: NaN,
    ret_3d: NaN,
    ret_5d: NaN,
    amp_4d_mean: NaN,
    amp_20d_mean: NaN,
    amp_ratio_4_20: NaN,
    vol_ratio_5_20: NaN,
    up_down_vol_ratio_10d: NaN,
    log_med_amt_20d: NaN,
    mkt_med_amt_20d: mktAmtRef,
    mkt_med_amp_4d: mktAmpRef,
    rel_amt_vs_mkt: NaN,
    rel_amp_vs_mkt: NaN,
    layer1_rel_score: NaN,
    dna_days_used: 0,
    dna_swing_cnt_mean: NaN,
    dna_swing_cnt_min: NaN,
    dna_chop_ratio_mean: NaN,
    dna_vwap_cross_cnt_mean: NaN,
    dna_dd_recovery_cnt_mean: NaN,
    dna_vwap_osc_amp_mean: NaN,
    dna_vwap_osc_amp_min: NaN,
    dna_er_day_mean: NaN,
    dna_t1_swing_ratio: NaN,
  };
}

export function extractLayer1StockFeatures(
  dailyRowsT20ToT1: readonly AiTM2DailyRowInput[],
  dnaRowsT4ToT1: readonly AiTM2SingleDayDna[],
  board: AiTM2Board,
  isStPrev: boolean,
  mktMedAmt20d?: number | null,
  mktMedAmp4d?: number | null,
): AiTM2Layer1Context {
  const mktAmtRef = (mktMedAmt20d !== null && mktMedAmt20d !== undefined && Number.isFinite(mktMedAmt20d) && mktMedAmt20d > 0.0)
    ? mktMedAmt20d
    : FALLBACK_MKT_MED_AMT_20D;
  const mktAmpRef = (mktMedAmp4d !== null && mktMedAmp4d !== undefined && Number.isFinite(mktMedAmp4d) && mktMedAmp4d > 0.0)
    ? mktMedAmp4d
    : FALLBACK_MKT_MED_AMP_4D;

  const rows = dailyRowsT20ToT1.slice(-20);
  const m = rows.length;
  if (m === 0) return emptyLayer1Context(mktAmtRef, mktAmpRef, isStPrev);

  const oW = new Float64Array(m);
  const hW = new Float64Array(m);
  const lW = new Float64Array(m);
  const cW = new Float64Array(m);
  const volW = new Float64Array(m);
  const amtW = new Float64Array(m);
  const ampW = new Float64Array(m);
  const exW = new Uint8Array(m);
  const oneTickW = new Uint8Array(m);
  const limDnW = new Uint8Array(m);

  const bId = boardToId(board);

  for (let j = 0; j < m; j++) {
    const r = rows[j]!;
    const oV = Number(r.open);
    const hV = Number(r.high);
    const lV = Number(r.low);
    const cV = Number(r.close);
    const vV = r.vol_lots !== undefined ? Number(r.vol_lots) : (r.volumeShares !== undefined ? Number(r.volumeShares) / 100.0 : 0.0);
    const aRaw = r.amt_cny !== undefined ? r.amt_cny : r.amountCny;
    const aV = aRaw !== null && aRaw !== undefined ? Number(aRaw) : 0.0;
    const exV = Boolean(r.ex_date_jump);

    const pcRaw = r.pre_close !== undefined ? r.pre_close : r.preClose;
    const pcV = pcRaw !== null && pcRaw !== undefined ? Number(pcRaw) : NaN;

    let ampV = NaN;
    if (r.amp_1d !== undefined && r.amp_1d !== null) {
      ampV = Number(r.amp_1d);
    } else if (Number.isFinite(pcV) && pcV > 0.0 && !exV) {
      ampV = (hV - lV) / pcV;
    } else if (Number.isFinite(oV) && oV > 0.0) {
      ampV = (hV - lV) / oV;
    }

    const otV = r.is_one_tick !== undefined
      ? Boolean(r.is_one_tick)
      : ((vV > 0.0) && Number.isFinite(hV) && Number.isFinite(lV) && ((hV - lV) <= 1e-5));

    let ldV: boolean;
    if (r.is_limit_down !== undefined) {
      ldV = Boolean(r.is_limit_down);
    } else {
      const dStr = String(r.date ?? r.tradeDate ?? '');
      const rowIsSt = r.is_st !== undefined ? Boolean(r.is_st) : isStPrev;
      const limRow = (rowIsSt && (bId === 0 || bId === 1 || (bId === 2 && dStr.replace(/-/gu, '') < '20200824')))
        ? 0.05
        : getBoardLimitSimple(bId, dStr);
      const pcRounded = Math.round(pcV * 100.0) / 100.0;
      const ldThresh = Math.round((pcRounded * (1.0 - limRow) + 1e-8) * 100.0) / 100.0 + 1e-4;
      ldV = (vV > 0.0) && Number.isFinite(pcV) && (pcV > 0.0) && (!exV) && Number.isFinite(cV) && (cV <= ldThresh);
    }

    oW[j] = oV;
    hW[j] = hV;
    lW[j] = lV;
    cW[j] = cV;
    volW[j] = vV;
    amtW[j] = aV;
    ampW[j] = ampV;
    exW[j] = exV ? 1 : 0;
    oneTickW[j] = otV ? 1 : 0;
    limDnW[j] = ldV ? 1 : 0;
  }

  // Backward-adjust OHLC inside [T-20..T-1] on ex_date_jump
  const adjO = new Float64Array(m);
  const adjH = new Float64Array(m);
  const adjL = new Float64Array(m);
  const adjC = new Float64Array(m);
  let cumFactor = 1.0;
  let hasExJump = 0;
  for (let j = m - 1; j >= 0; j--) {
    adjO[j] = oW[j]! * cumFactor;
    adjH[j] = hW[j]! * cumFactor;
    adjL[j] = lW[j]! * cumFactor;
    adjC[j] = cW[j]! * cumFactor;
    if (exW[j] !== 0) {
      hasExJump = 1;
      if (j > 0 && cW[j - 1]! > 0.0 && Number.isFinite(cW[j - 1]!) && oW[j]! > 0.0 && Number.isFinite(oW[j]!)) {
        cumFactor *= oW[j]! / cW[j - 1]!;
      }
    }
  }

  const cPrev = adjC[m - 1]!;
  let priorActive20d = 0;
  let priorActive5d = 0;
  let oneTickCnt5d = 0;
  let limitDownCnt5d = 0;
  const amtsActive = new Float64Array(m);
  let amp20Sum = 0.0;
  let amp20Cnt = 0;
  let amp4Sum = 0.0;
  let amp4Cnt = 0;

  const start5 = m > 5 ? m - 5 : 0;
  const start4 = m > 4 ? m - 4 : 0;
  for (let j = 0; j < m; j++) {
    const v = volW[j]!;
    const cj = adjC[j]!;
    const isAct = Number.isFinite(v) && v > 0.0 && Number.isFinite(cj) && cj > 0.0;
    if (isAct) {
      amtsActive[priorActive20d] = amtW[j]!;
      priorActive20d += 1;
      if (Number.isFinite(ampW[j]!)) {
        amp20Sum += ampW[j]!;
        amp20Cnt += 1;
      }
      if (j >= start4 && Number.isFinite(ampW[j]!)) {
        amp4Sum += ampW[j]!;
        amp4Cnt += 1;
      }
    }
    if (j >= start5) {
      if (isAct) priorActive5d += 1;
      if (oneTickW[j] !== 0) oneTickCnt5d += 1;
      if (limDnW[j] !== 0) limitDownCnt5d += 1;
    }
  }

  const medAmt20d = priorActive20d > 0 ? nanMedian(amtsActive, priorActive20d) : NaN;
  const amp20dMean = amp20Cnt > 0 ? amp20Sum / amp20Cnt : NaN;
  const amp4dMean = amp4Cnt > 0 ? amp4Sum / amp4Cnt : NaN;
  const ampRatio420 = (Number.isFinite(amp4dMean) && Number.isFinite(amp20dMean))
    ? amp4dMean / (amp20dMean > 1e-6 ? amp20dMean : 1e-6)
    : NaN;

  let ma5 = NaN;
  if (m >= 5) {
    let s5 = 0.0;
    for (let j = m - 5; j < m; j++) s5 += adjC[j]!;
    ma5 = s5 / 5.0;
  }
  let ma10 = NaN;
  if (m >= 10) {
    let s10 = 0.0;
    for (let j = m - 10; j < m; j++) s10 += adjC[j]!;
    ma10 = s10 / 10.0;
  }
  let ma20 = NaN;
  if (m >= 15) {
    let s20 = 0.0;
    for (let j = 0; j < m; j++) s20 += adjC[j]!;
    ma20 = s20 / m;
  }

  const distMa5 = Number.isFinite(cPrev) && Number.isFinite(ma5) && ma5 > 0.0 ? cPrev / ma5 - 1.0 : NaN;
  const distMa10 = Number.isFinite(cPrev) && Number.isFinite(ma10) && ma10 > 0.0 ? cPrev / ma10 - 1.0 : NaN;
  const distMa20 = Number.isFinite(cPrev) && Number.isFinite(ma20) && ma20 > 0.0 ? cPrev / ma20 - 1.0 : NaN;

  let ma5Slope3d = NaN;
  if (m >= 8 && Number.isFinite(ma5)) {
    let s5Prev = 0.0;
    for (let j = m - 8; j < m - 3; j++) s5Prev += adjC[j]!;
    const ma5Prev = s5Prev / 5.0;
    if (ma5Prev > 0.0 && Number.isFinite(ma5Prev)) ma5Slope3d = ma5 / ma5Prev - 1.0;
  }
  let ma10Slope5d = NaN;
  if (m >= 15 && Number.isFinite(ma10)) {
    let s10Prev = 0.0;
    for (let j = m - 15; j < m - 5; j++) s10Prev += adjC[j]!;
    const ma10Prev = s10Prev / 10.0;
    if (ma10Prev > 0.0 && Number.isFinite(ma10Prev)) ma10Slope5d = ma10 / ma10Prev - 1.0;
  }
  let maAlignScore = NaN;
  if (Number.isFinite(ma5) && Number.isFinite(ma10) && Number.isFinite(ma20)) {
    maAlignScore = (ma5 > ma10 ? 1 : 0) + (ma10 > ma20 ? 1 : 0);
  }

  let pbHi5 = NaN, ddHi5 = NaN, distLo5 = NaN, distHi5 = NaN;
  if (m >= 5) {
    let hi5 = adjH[m - 5]!;
    let lo5 = adjL[m - 5]!;
    let hi5Idx = m - 5;
    for (let j = m - 4; j < m; j++) {
      if (adjH[j]! >= hi5) { hi5 = adjH[j]!; hi5Idx = j; }
      if (adjL[j]! < lo5) lo5 = adjL[j]!;
    }
    pbHi5 = (m - 1) - hi5Idx;
    if (Number.isFinite(cPrev)) {
      if (hi5 > 0.0) { ddHi5 = cPrev / hi5 - 1.0; distHi5 = ddHi5; }
      if (lo5 > 0.0) distLo5 = cPrev / lo5 - 1.0;
    }
  }

  let pbHi20 = NaN, ddHi20 = NaN, pos20d = NaN, distLo20 = NaN, distHi20 = NaN;
  if (m >= 15) {
    let hi20 = adjH[0]!;
    let lo20 = adjL[0]!;
    let hi20Idx = 0;
    for (let j = 1; j < m; j++) {
      if (adjH[j]! >= hi20) { hi20 = adjH[j]!; hi20Idx = j; }
      if (adjL[j]! < lo20) lo20 = adjL[j]!;
    }
    pbHi20 = (m - 1) - hi20Idx;
    if (Number.isFinite(cPrev)) {
      if (hi20 > 0.0) { ddHi20 = cPrev / hi20 - 1.0; distHi20 = ddHi20; }
      if (lo20 > 0.0) distLo20 = cPrev / lo20 - 1.0;
      const rng20 = Math.max(hi20 - lo20, 1e-6);
      pos20d = (cPrev - lo20) / rng20;
    }
  }

  let ret1dT1 = NaN;
  if (Number.isFinite(cPrev) && cPrev > 0.0) {
    if (exW[m - 1] !== 0) {
      if (adjO[m - 1]! > 0.0 && Number.isFinite(adjO[m - 1]!)) ret1dT1 = cPrev / adjO[m - 1]! - 1.0;
    } else if (m >= 2 && adjC[m - 2]! > 0.0 && Number.isFinite(adjC[m - 2]!)) {
      ret1dT1 = cPrev / adjC[m - 2]! - 1.0;
    }
  }
  const ret3d = (m >= 4 && adjC[m - 4]! > 0.0) ? (cPrev / adjC[m - 4]! - 1.0) : NaN;
  const ret5d = (m >= 6 && adjC[m - 6]! > 0.0)
    ? (cPrev / adjC[m - 6]! - 1.0)
    : ((m === 5 && adjO[0]! > 0.0) ? (cPrev / adjO[0]! - 1.0) : NaN);

  let volRatio520 = NaN;
  if (m >= 5) {
    let v5 = 0.0;
    for (let j = m - 5; j < m; j++) v5 += volW[j]!;
    v5 /= 5.0;
    let v20 = 0.0;
    for (let j = 0; j < m; j++) v20 += volW[j]!;
    v20 /= m;
    volRatio520 = v5 / (v20 > 1e-6 ? v20 : 1e-6);
  }

  let upDnVol10d = NaN;
  if (m >= 2) {
    const s10Start = m > 10 ? m - 10 : 0;
    let upV = 0.0;
    let dnV = 0.0;
    for (let j = s10Start; j < m; j++) {
      let rj = NaN;
      if (exW[j] !== 0) {
        if (adjO[j]! > 0.0) rj = adjC[j]! / adjO[j]! - 1.0;
      } else if (j > 0 && adjC[j - 1]! > 0.0) {
        rj = adjC[j]! / adjC[j - 1]! - 1.0;
      }
      if (Number.isFinite(rj)) {
        if (rj > 0.0) upV += volW[j]!;
        else if (rj < 0.0) dnV += volW[j]!;
      }
    }
    if (upV + dnV > 0.0) {
      let ratioUd = upV / (dnV > 1e-6 ? dnV : 1e-6);
      if (ratioUd > 10.0) ratioUd = 10.0;
      upDnVol10d = ratioUd;
    } else {
      upDnVol10d = 1.0;
    }
  }

  const logMedAmt20d = Number.isFinite(medAmt20d) ? Math.log(medAmt20d > 1.0 ? medAmt20d : 1.0) : NaN;
  const relAmtVsMkt = Number.isFinite(medAmt20d) && mktAmtRef > 0.0 ? medAmt20d / mktAmtRef : NaN;
  const relAmpVsMkt = Number.isFinite(amp4dMean) && mktAmpRef > 0.0 ? amp4dMean / mktAmpRef : NaN;
  const layer1RelScore = (Number.isFinite(relAmtVsMkt) && Number.isFinite(relAmpVsMkt))
    ? Math.log(relAmtVsMkt > 1e-9 ? relAmtVsMkt : 1e-9) + 1.5 * Math.log(relAmpVsMkt > 1e-9 ? relAmpVsMkt : 1e-9)
    : NaN;

  const dnaList = dnaRowsT4ToT1.slice(-4);
  const nd = dnaList.length;
  const t1Date = String(rows[m - 1]!.date ?? rows[m - 1]!.tradeDate ?? '');
  let dnaT1Idx = nd > 0 ? nd - 1 : -1;
  let dnaDaysUsed = 0;
  let swSum = 0.0, swMin = Infinity, chSum = 0.0, vcSum = 0.0, ddSum = 0.0, oaSum = 0.0, oaMin = Infinity, erSum = 0.0;
  let t1Sw = NaN;

  for (let k = 0; k < nd; k++) {
    const dr = dnaList[k]!;
    if (t1Date && (dr.date !== undefined || dr.tradeDate !== undefined)) {
      const drDate = String(dr.date ?? dr.tradeDate ?? '');
      if (drDate === t1Date) dnaT1Idx = k;
      else if (k === nd - 1 && drDate !== t1Date) dnaT1Idx = -1;
    }
    const vbVal = Number.isFinite(dr.dna_valid_bars) ? Math.trunc(dr.dna_valid_bars) : 0;
    if (
      vbVal >= DNA_MIN_VALID_BARS
      && Number.isFinite(dr.dna_swing_cnt)
      && Number.isFinite(dr.dna_chop_ratio)
      && Number.isFinite(dr.dna_vwap_cross_cnt)
      && Number.isFinite(dr.dna_dd_recovery_cnt)
      && Number.isFinite(dr.dna_vwap_osc_amp)
      && Number.isFinite(dr.dna_er_day)
    ) {
      dnaDaysUsed += 1;
      const swV = dr.dna_swing_cnt;
      const oaV = dr.dna_vwap_osc_amp;
      swSum += swV;
      if (swV < swMin) swMin = swV;
      chSum += dr.dna_chop_ratio;
      vcSum += dr.dna_vwap_cross_cnt;
      ddSum += dr.dna_dd_recovery_cnt;
      oaSum += oaV;
      if (oaV < oaMin) oaMin = oaV;
      erSum += dr.dna_er_day;
      if (k === dnaT1Idx) t1Sw = swV;
    }
  }

  let swMean = NaN, chMean = NaN, vcMean = NaN, ddMean = NaN, oaMean = NaN, erMean = NaN, t1SwRatio = NaN;
  if (dnaDaysUsed > 0) {
    const dCnt = dnaDaysUsed;
    swMean = swSum / dCnt;
    chMean = chSum / dCnt;
    vcMean = vcSum / dCnt;
    ddMean = ddSum / dCnt;
    oaMean = oaSum / dCnt;
    erMean = erSum / dCnt;
    t1SwRatio = Number.isFinite(t1Sw) ? t1Sw / (swMean > 1.0 ? swMean : 1.0) : NaN;
  } else {
    swMin = NaN;
    oaMin = NaN;
  }

  const boardLimT1 = getBoardLimitSimple(bId, t1Date);
  const hygOk = (!isStPrev)
    && (bId >= 0 && bId <= 3)
    && (priorActive20d >= POOL_MIN_PRIOR_ACTIVE_20D)
    && (priorActive5d >= POOL_MIN_PRIOR_ACTIVE_5D)
    && Number.isFinite(cPrev) && (cPrev >= POOL_MIN_C_PREV)
    && Number.isFinite(medAmt20d) && (medAmt20d >= POOL_MIN_MED_AMT_20D)
    && (oneTickW[m - 1] === 0)
    && (oneTickCnt5d <= POOL_MAX_ONE_TICK_5D)
    && (limDnW[m - 1] === 0)
    && Number.isFinite(ret1dT1) && (ret1dT1 > -(boardLimT1 - 0.008))
    && (limitDownCnt5d <= POOL_MAX_LIMIT_DOWN_5D)
    && Number.isFinite(ret5d) && (ret5d > POOL_MIN_RET_5D);

  const dnaOk = (dnaDaysUsed >= POOL_MIN_DNA_DAYS)
    && Number.isFinite(swMean) && (swMean >= POOL_MIN_SWING_MEAN)
    && Number.isFinite(vcMean) && (vcMean >= POOL_MIN_VWAP_CROSS_MEAN)
    && Number.isFinite(ddMean) && (ddMean >= POOL_MIN_DD_REC_MEAN)
    && Number.isFinite(oaMean) && (oaMean >= POOL_MIN_VWAP_OSC_AMP_MEAN)
    && Number.isFinite(chMean) && (chMean >= POOL_MIN_CHOP_MEAN);

  const mktOk = Number.isFinite(medAmt20d)
    && (medAmt20d >= POOL_MIN_REL_AMT_MULT * mktAmtRef)
    && Number.isFinite(amp4dMean)
    && (amp4dMean >= POOL_MIN_REL_AMP_MULT * mktAmpRef)
    && Number.isFinite(layer1RelScore)
    && (layer1RelScore >= POOL_MIN_REL_SCORE);

  return {
    in_layer1_pool: hygOk && dnaOk && mktOk,
    is_st_prev: isStPrev,
    prior_active_20d: priorActive20d,
    prior_active_5d: priorActive5d,
    c_prev: cPrev,
    med_amt_20d: medAmt20d,
    one_tick_cnt_5d: oneTickCnt5d,
    limit_down_cnt_5d: limitDownCnt5d,
    has_ex_jump_20d: hasExJump,
    dist_ma5: distMa5,
    dist_ma10: distMa10,
    dist_ma20: distMa20,
    ma5_slope_3d: ma5Slope3d,
    ma10_slope_5d: ma10Slope5d,
    ma_align_score: maAlignScore,
    pullback_days_from_hi5: pbHi5,
    pullback_days_from_hi20: pbHi20,
    dd_from_hi5: ddHi5,
    dd_from_hi20: ddHi20,
    pos_in_20d_range: pos20d,
    dist_to_lo5: distLo5,
    dist_to_hi5: distHi5,
    dist_to_lo20: distLo20,
    dist_to_hi20: distHi20,
    ret_1d_t1: ret1dT1,
    ret_3d: ret3d,
    ret_5d: ret5d,
    amp_4d_mean: amp4dMean,
    amp_20d_mean: amp20dMean,
    amp_ratio_4_20: ampRatio420,
    vol_ratio_5_20: volRatio520,
    up_down_vol_ratio_10d: upDnVol10d,
    log_med_amt_20d: logMedAmt20d,
    mkt_med_amt_20d: mktAmtRef,
    mkt_med_amp_4d: mktAmpRef,
    rel_amt_vs_mkt: relAmtVsMkt,
    rel_amp_vs_mkt: relAmpVsMkt,
    layer1_rel_score: layer1RelScore,
    dna_days_used: dnaDaysUsed,
    dna_swing_cnt_mean: swMean,
    dna_swing_cnt_min: swMin,
    dna_chop_ratio_mean: chMean,
    dna_vwap_cross_cnt_mean: vcMean,
    dna_dd_recovery_cnt_mean: ddMean,
    dna_vwap_osc_amp_mean: oaMean,
    dna_vwap_osc_amp_min: oaMin,
    dna_er_day_mean: erMean,
    dna_t1_swing_ratio: t1SwRatio,
  };
}

function finOr(val: number | null | undefined, def = 0.0): number {
  if (val === null || val === undefined) return def;
  return Number.isFinite(val) ? val : def;
}

function finCentered(val: number | null | undefined, center: number, def = 0.0): number {
  if (val === null || val === undefined) return def;
  return Number.isFinite(val) ? (val - center) : def;
}

function finLogPos(val: number | null | undefined, def = 0.0): number {
  if (val === null || val === undefined || !Number.isFinite(val) || val <= 0.0) return def;
  return Math.log(Math.max(val, 1e-4));
}

function encodeLayer1Features(ctx: AiTM2Layer1ContextInput | null | undefined): Float64Array {
  const out = new Float64Array(AI_T_M2_V7_LAYER1_FEATURE_NAMES.length);
  if (!ctx) return out;
  const dnaDays = Math.trunc(finOr(ctx.dna_days_used, 0.0));
  const hasDna = dnaDays > 0;
  out[0] = 1.0;
  out[1] = ctx.in_layer1_pool ? 1.0 : 0.0;
  out[2] = finOr(ctx.dist_ma5, 0.0);
  out[3] = finOr(ctx.dist_ma10, 0.0);
  out[4] = finOr(ctx.dist_ma20, 0.0);
  out[5] = finOr(ctx.ma5_slope_3d, 0.0);
  out[6] = finOr(ctx.ma10_slope_5d, 0.0);
  out[7] = finOr(ctx.ma_align_score, 0.0);
  out[8] = finOr(ctx.pullback_days_from_hi5, 0.0);
  out[9] = finOr(ctx.pullback_days_from_hi20, 0.0);
  out[10] = finOr(ctx.dd_from_hi5, 0.0);
  out[11] = finOr(ctx.dd_from_hi20, 0.0);
  out[12] = finCentered(ctx.pos_in_20d_range, 0.5, 0.0);
  out[13] = finOr(ctx.dist_to_lo5, 0.0);
  out[14] = finOr(ctx.dist_to_hi5, 0.0);
  out[15] = finOr(ctx.dist_to_lo20, 0.0);
  out[16] = finOr(ctx.dist_to_hi20, 0.0);
  out[17] = finOr(ctx.ret_1d_t1, 0.0);
  out[18] = finOr(ctx.ret_3d, 0.0);
  out[19] = finOr(ctx.ret_5d, 0.0);
  out[20] = finOr(ctx.amp_4d_mean, 0.0);
  out[21] = finOr(ctx.amp_20d_mean, 0.0);
  out[22] = finCentered(ctx.amp_ratio_4_20, 1.0, 0.0);
  out[23] = finLogPos(ctx.vol_ratio_5_20, 0.0);
  out[24] = finOr(ctx.up_down_vol_ratio_10d, 0.0);
  out[25] = finCentered(ctx.log_med_amt_20d, 18.0, 0.0);
  out[26] = finLogPos(ctx.rel_amt_vs_mkt, 0.0);
  out[27] = finCentered(ctx.rel_amp_vs_mkt, 1.0, 0.0);
  out[28] = finCentered(ctx.layer1_rel_score, 1.0, 0.0);
  out[29] = dnaDays;
  out[30] = hasDna ? finOr(ctx.dna_swing_cnt_mean, 0.0) : 0.0;
  out[31] = hasDna ? finOr(ctx.dna_swing_cnt_min, 0.0) : 0.0;
  out[32] = hasDna ? finOr(ctx.dna_chop_ratio_mean, 0.0) : 0.0;
  out[33] = hasDna ? finOr(ctx.dna_vwap_cross_cnt_mean, 0.0) : 0.0;
  out[34] = hasDna ? finOr(ctx.dna_dd_recovery_cnt_mean, 0.0) : 0.0;
  out[35] = hasDna ? finOr(ctx.dna_vwap_osc_amp_mean, 0.0) : 0.0;
  out[36] = hasDna ? finOr(ctx.dna_vwap_osc_amp_min, 0.0) : 0.0;
  out[37] = hasDna ? finCentered(ctx.dna_er_day_mean, 0.30, 0.0) : 0.0;
  out[38] = hasDna ? finCentered(ctx.dna_t1_swing_ratio, 1.0, 0.0) : 0.0;
  return out;
}

interface Layer2StockSeries {
  readonly layer2Available: Uint8Array;
  readonly mktRetEq: Float64Array;
  readonly mktMedRet: Float64Array;
  readonly mktUpRatio: Float64Array;
  readonly mktLimitUpCnt: Float64Array;
  readonly mktLimitDownCnt: Float64Array;
  readonly mktSlope15m: Float64Array;
  readonly mktSlope30m: Float64Array;
  readonly boardRet: Float64Array;
  readonly stockAlphaVsMkt: Float64Array;
  readonly stockAlphaVsBoard: Float64Array;
  readonly alpha15m: Float64Array;
  readonly alpha30m: Float64Array;
  readonly panicDiveFlag: Uint8Array;
  readonly mktRegimeScore: Float64Array;
}

function computeLayer2StockSeries(
  n: number,
  c: Float64Array,
  vShares: Float64Array,
  prevClose: number,
  board: AiTM2Board,
  breadthSlots: readonly (AiTM2Layer2BreadthSlot | null)[] | null | undefined,
  exDateJump: boolean,
): Layer2StockSeries {
  const layer2Available = new Uint8Array(n);
  const mktRetEq = new Float64Array(n).fill(NaN);
  const mktMedRet = new Float64Array(n).fill(NaN);
  const mktUpRatio = new Float64Array(n).fill(NaN);
  const mktLimitUpCnt = new Float64Array(n).fill(NaN);
  const mktLimitDownCnt = new Float64Array(n).fill(NaN);
  const mktSlope15m = new Float64Array(n).fill(NaN);
  const mktSlope30m = new Float64Array(n).fill(NaN);
  const boardRet = new Float64Array(n).fill(NaN);
  const stockAlphaVsMkt = new Float64Array(n).fill(NaN);
  const stockAlphaVsBoard = new Float64Array(n).fill(NaN);
  const alpha15m = new Float64Array(n).fill(NaN);
  const alpha30m = new Float64Array(n).fill(NaN);
  const panicDiveFlag = new Uint8Array(n);
  const mktRegimeScore = new Float64Array(n).fill(NaN);

  if (!breadthSlots || breadthSlots.length === 0) {
    return {
      layer2Available, mktRetEq, mktMedRet, mktUpRatio, mktLimitUpCnt, mktLimitDownCnt,
      mktSlope15m, mktSlope30m, boardRet, stockAlphaVsMkt, stockAlphaVsBoard,
      alpha15m, alpha30m, panicDiveFlag, mktRegimeScore,
    };
  }

  const bySlot = new Array<AiTM2Layer2BreadthSlot | null>(n).fill(null);
  for (const row of breadthSlots) {
    if (row && Number.isInteger(row.slot) && row.slot >= 0 && row.slot < n) {
      bySlot[row.slot] = row;
    }
  }

  const cFf = new Float64Array(n).fill(NaN);
  if (!exDateJump && Number.isFinite(prevClose) && prevClose > 0.0) {
    let lastC = NaN;
    for (let i = 0; i < n; i++) {
      const ci = c[i]!;
      const vi = vShares[i]!;
      if (Number.isFinite(ci) && ci > 0.0 && Number.isFinite(vi) && vi > 0.0) {
        lastC = ci;
      }
      cFf[i] = lastC;
    }
  }

  for (let i = 0; i < n; i++) {
    const row = bySlot[i];
    if (!row) continue;
    const vc = Number.isFinite(row.mkt_valid_cnt) ? Math.trunc(row.mkt_valid_cnt) : 0;
    const mr = row.mkt_ret_eq === null || row.mkt_ret_eq === undefined ? NaN : Number(row.mkt_ret_eq);
    if (vc <= 0 || !Number.isFinite(mr)) continue;

    const mm = finOr(row.mkt_med_ret, NaN);
    const mu = finOr(row.mkt_up_ratio, NaN);
    const mlu = finOr(row.mkt_limit_up_cnt, NaN);
    const mld = finOr(row.mkt_limit_down_cnt, NaN);
    const s15 = finOr(row.mkt_slope_15m, NaN);
    const s30 = finOr(row.mkt_slope_30m, NaN);
    const bVal = board === 'SH_MAIN' ? row.board_ret_sh
      : board === 'SZ_MAIN' ? row.board_ret_sz
      : board === 'CHINEXT' ? row.board_ret_cx
      : board === 'STAR' ? row.board_ret_star
      : row.board_ret;
    const br = finOr(bVal !== undefined ? bVal : row.board_ret, NaN);

    layer2Available[i] = 1;
    mktRetEq[i] = mr;
    mktMedRet[i] = mm;
    mktUpRatio[i] = mu;
    mktLimitUpCnt[i] = mlu;
    mktLimitDownCnt[i] = mld;
    mktSlope15m[i] = s15;
    mktSlope30m[i] = s30;
    boardRet[i] = br;

    if (
      Number.isFinite(mu) && mu <= 0.25 && mr <= -0.0080
      && ((Number.isFinite(s15) && s15 <= -0.0040) || (Number.isFinite(s30) && s30 <= -0.0060))
    ) {
      panicDiveFlag[i] = 1;
    }

    if (Number.isFinite(mu) && Number.isFinite(s15)) {
      const rawSc = 0.5 * (mu - 0.5) * 4.0 + 0.3 * (s15 / 0.004) + 0.2 * (mr / 0.015);
      mktRegimeScore[i] = Math.min(Math.max(rawSc, -3.0), 3.0);
    }

    const ci = cFf[i]!;
    if (Number.isFinite(ci) && ci > 0.0) {
      const sr = ci / prevClose - 1.0;
      stockAlphaVsMkt[i] = sr - mr;
      if (Number.isFinite(br)) stockAlphaVsBoard[i] = sr - br;
      if (i >= 15) {
        const c15 = cFf[i - 15]!;
        if (Number.isFinite(c15) && c15 > 0.0 && Number.isFinite(s15)) {
          alpha15m[i] = (sr - (c15 / prevClose - 1.0)) - s15;
        }
      } else {
        alpha15m[i] = sr - mr;
      }
      if (i >= 30) {
        const c30 = cFf[i - 30]!;
        if (Number.isFinite(c30) && c30 > 0.0 && Number.isFinite(s30)) {
          alpha30m[i] = (sr - (c30 / prevClose - 1.0)) - s30;
        }
      } else {
        alpha30m[i] = sr - mr;
      }
    }
  }

  return {
    layer2Available, mktRetEq, mktMedRet, mktUpRatio, mktLimitUpCnt, mktLimitDownCnt,
    mktSlope15m, mktSlope30m, boardRet, stockAlphaVsMkt, stockAlphaVsBoard,
    alpha15m, alpha30m, panicDiveFlag, mktRegimeScore,
  };
}

function encodeLayer2SlotFeatures(
  i: number,
  l2: Layer2StockSeries,
  exJump: boolean,
): Float64Array {
  const out = new Float64Array(AI_T_M2_V7_LAYER2_FEATURE_NAMES.length);
  if (i < 0 || i >= l2.layer2Available.length || l2.layer2Available[i] === 0) return out;

  const lu = finOr(l2.mktLimitUpCnt[i], 0.0);
  const ld = finOr(l2.mktLimitDownCnt[i], 0.0);
  const luLdRatio = (lu - ld) / Math.max(lu + ld + 20.0, 20.0);
  const slope15m = finOr(l2.mktSlope15m[i], 0.0);

  let sAlphaMkt = 0.0, sAlphaBrd = 0.0, a15 = 0.0, a30 = 0.0, antiDrop = 0.0;
  if (!exJump) {
    sAlphaMkt = finOr(l2.stockAlphaVsMkt[i], 0.0);
    sAlphaBrd = finOr(l2.stockAlphaVsBoard[i], 0.0);
    a15 = finOr(l2.alpha15m[i], 0.0);
    a30 = finOr(l2.alpha30m[i], 0.0);
    antiDrop = Math.max(-slope15m, 0.0) * Math.max(a15, 0.0) * 1e4;
  }

  out[0] = 1.0;
  out[1] = finOr(l2.mktRetEq[i], 0.0);
  out[2] = finOr(l2.mktMedRet[i], 0.0);
  out[3] = finCentered(l2.mktUpRatio[i], 0.5, 0.0);
  out[4] = luLdRatio;
  out[5] = slope15m;
  out[6] = finOr(l2.mktSlope30m[i], 0.0);
  out[7] = finOr(l2.boardRet[i], 0.0);
  out[8] = l2.panicDiveFlag[i]!;
  out[9] = finOr(l2.mktRegimeScore[i], 0.0);
  out[10] = sAlphaMkt;
  out[11] = sAlphaBrd;
  out[12] = a15;
  out[13] = a30;
  out[14] = antiDrop;
  return out;
}

function evaluateLayer2ResonanceSwitch(
  bp: AiTM2BuyPrefilterV7,
  l2Vec: Float64Array,
  exJump: boolean,
  isPm: boolean,
): readonly [boolean, number] {
  const resCfg = bp.layer2Resonance;
  if (!resCfg || !resCfg.enabled) return [true, 0.0];
  if (l2Vec[0]! < 0.5) {
    return isPm ? [true, resCfg.pmUnavailableThrBump] : [true, 0.0];
  }

  let delta = 0.0;
  if (l2Vec[8]! >= 0.5) {
    if (resCfg.panicVetoMode === 'hard') return [false, 0.0];
    if (!exJump && l2Vec[12]! >= resCfg.alphaOverride15mMin && l2Vec[10]! >= resCfg.alphaOverrideVsMktMin) {
      delta += resCfg.panicThrBump;
    } else {
      return [false, 0.0];
    }
  }

  const regSc = l2Vec[9]!;
  if (isPm) {
    if (regSc < resCfg.pmMinRegimeScore || l2Vec[5]! < resCfg.pmMinSlope15m) {
      return [false, 0.0];
    }
    return [true, delta];
  }

  if (regSc <= resCfg.weakRegimeScoreMax) {
    delta += resCfg.weakThrBump;
  } else if (regSc >= resCfg.strongRegimeScoreMin) {
    delta -= resCfg.strongThrRelax;
  } else if (l2Vec[5]! >= resCfg.bounceSlope15mMin && l2Vec[1]! < 0.0) {
    delta -= resCfg.bounceThrRelax;
  }
  return [true, delta];
}

interface V7Layer3IndicatorArrays {
  readonly waveCntCausal: Int32Array;
  readonly peakCntCausal: Int32Array;
  readonly troughCntCausal: Int32Array;
  readonly higherLowSeqCnt: Int32Array;
  readonly zigDirCausal: Int32Array;
  readonly distLastTroughSig30: Float64Array;
  readonly barsSinceLastTrough: Int32Array;
  readonly distLastPeakSig30: Float64Array;
  readonly doubleBottomTroughDiffSig30: Float64Array;
  readonly rangeConvergeRatio: Float64Array;
  readonly rangeConvergePrev: Float64Array;
  readonly breakout15Sig30: Float64Array;
  readonly vwapCrossCntToday: Int32Array;
  readonly vwapOscRevAmp: Float64Array;
  readonly macdGreenShrinkStreak: Int32Array;
  readonly patNAboveVwap: Uint8Array;
  readonly nPatternScore: Float64Array;
  readonly patWBottomMacd: Uint8Array;
  readonly wBottomScore: Float64Array;
  readonly patConsolBreakout: Uint8Array;
  readonly consolBreakoutScore: Float64Array;
}

function computeV7BuyIndicators(
  n: number,
  h: Float64Array,
  l: Float64Array,
  c: Float64Array,
  vShares: Float64Array,
  sig30: Float64Array,
  histArr: Float64Array,
  ind: V6IndicatorArrays,
): V7Layer3IndicatorArrays {
  const waveCntCausal = new Int32Array(n);
  const peakCntCausal = new Int32Array(n);
  const troughCntCausal = new Int32Array(n);
  const higherLowSeqCnt = new Int32Array(n);
  const zigDirCausal = new Int32Array(n);

  const distLastTroughSig30 = new Float64Array(n);
  const barsSinceLastTrough = new Int32Array(n);
  const distLastPeakSig30 = new Float64Array(n);
  const doubleBottomTroughDiffSig30 = new Float64Array(n);

  const rangeConvergeRatio = new Float64Array(n).fill(1.0);
  const rangeConvergePrev = new Float64Array(n).fill(1.0);
  const hi15Prior = new Float64Array(n).fill(NaN);
  const lo15Prior = new Float64Array(n).fill(NaN);
  const breakout15Sig30 = new Float64Array(n);

  const vwapCrossCntToday = new Int32Array(n);
  const vwapOscRevAmp = new Float64Array(n);
  const macdGreenShrinkStreak = new Int32Array(n);

  const patNAboveVwap = new Uint8Array(n);
  const nPatternScore = new Float64Array(n);
  const patWBottomMacd = new Uint8Array(n);
  const wBottomScore = new Float64Array(n);
  const patConsolBreakout = new Uint8Array(n);
  const consolBreakoutScore = new Float64Array(n);

  const upMult = 1.0 + V7_ZIG_DELTA;
  const dnMult = 1.0 - V7_ZIG_DELTA;

  let hasZigInit = false;
  let pmZigResetDone = false;
  let zigDir = 0;
  let zigExt = 0.0;
  let zigExtSlot = 0;

  let waveCnt = 0;
  let peakCnt = 0;
  let troughCnt = 0;
  let hlSeq = 0;
  let hasPeak = false;
  let lastPeakPx = 0.0;
  let hasTrough = false;
  let lastTroughPx = 0.0;
  let prevTroughPx = 0.0;
  let lastTroughSlot = -1;

  let vwNValid = 0;
  let vwSide = 0;
  let vwCrossCnt = 0;
  let vwAbsRatioSum = 0.0;

  let hasPrevValidHist = false;
  let prevValidHist = 0.0;
  let gStreak = 0;

  for (let i = 0; i < n; i++) {
    const sessStart = i < 120 ? 0 : 120;

    if (i - sessStart >= 8) {
      let hi15 = -1e18;
      let lo15 = 1e18;
      let cnt15 = 0;
      const loW15 = Math.max(sessStart, i - 15);
      for (let k = loW15; k < i; k++) {
        if (ind.validBar[k]) {
          if (h[k]! > hi15) hi15 = h[k]!;
          if (l[k]! < lo15) lo15 = l[k]!;
          cnt15 += 1;
        }
      }
      if (cnt15 >= 8) {
        hi15Prior[i] = hi15;
        lo15Prior[i] = lo15;
      }
    }

    if (i >= 1) {
      rangeConvergePrev[i] = rangeConvergeRatio[i - 1]!;
    }

    if (!ind.validBar[i]) {
      waveCntCausal[i] = waveCnt;
      peakCntCausal[i] = peakCnt;
      troughCntCausal[i] = troughCnt;
      higherLowSeqCnt[i] = hlSeq;
      zigDirCausal[i] = zigDir;
      vwapCrossCntToday[i] = vwCrossCnt;
      vwapOscRevAmp[i] = vwNValid > 0 ? vwAbsRatioSum / vwNValid : 0.0;
      macdGreenShrinkStreak[i] = gStreak;
      if (i > 0 && i !== 120) {
        rangeConvergeRatio[i] = rangeConvergeRatio[i - 1]!;
      }
      if (hasTrough) {
        barsSinceLastTrough[i] = i - lastTroughSlot;
      }
      continue;
    }

    const ci = c[i]!;
    const s30I = i < sig30.length && Number.isFinite(sig30[i]!) ? sig30[i]! : 0.0080;
    const s30Safe = Math.max(s30I, 1e-4);

    if (!hasZigInit) {
      hasZigInit = true;
      zigDir = 0;
      zigExt = ci;
      zigExtSlot = i;
      if (i >= 120) pmZigResetDone = true;
    } else if (i >= 120 && !pmZigResetDone) {
      pmZigResetDone = true;
      zigDir = 0;
      zigExt = ci;
      zigExtSlot = i;
    } else if (zigDir === 0) {
      if (ci >= zigExt * upMult) {
        zigDir = 1;
        zigExt = ci;
        zigExtSlot = i;
      } else if (ci <= zigExt * dnMult) {
        zigDir = -1;
        zigExt = ci;
        zigExtSlot = i;
      }
    } else if (zigDir === 1) {
      if (ci > zigExt) {
        zigExt = ci;
        zigExtSlot = i;
      } else if (ci <= zigExt * dnMult) {
        peakCnt += 1;
        waveCnt += 1;
        lastPeakPx = zigExt;
        hasPeak = true;
        zigDir = -1;
        zigExt = ci;
        zigExtSlot = i;
      }
    } else {
      if (ci < zigExt) {
        zigExt = ci;
        zigExtSlot = i;
      } else if (ci >= zigExt * upMult) {
        const newTr = zigExt;
        troughCnt += 1;
        waveCnt += 1;
        if (hasTrough && newTr > lastTroughPx) hlSeq += 1;
        else hlSeq = 0;
        prevTroughPx = lastTroughPx;
        lastTroughPx = newTr;
        lastTroughSlot = zigExtSlot;
        hasTrough = true;
        zigDir = 1;
        zigExt = ci;
        zigExtSlot = i;
      }
    }

    waveCntCausal[i] = waveCnt;
    peakCntCausal[i] = peakCnt;
    troughCntCausal[i] = troughCnt;
    higherLowSeqCnt[i] = hlSeq;
    zigDirCausal[i] = zigDir;

    if (hasTrough && ci > 0.0) {
      distLastTroughSig30[i] = (ci - lastTroughPx) / (ci * s30Safe);
      barsSinceLastTrough[i] = i - lastTroughSlot;
    }
    if (hasPeak && ci > 0.0) {
      distLastPeakSig30[i] = (lastPeakPx - ci) / (ci * s30Safe);
    }
    if (troughCnt >= 2 && ci > 0.0) {
      doubleBottomTroughDiffSig30[i] = (lastTroughPx - prevTroughPx) / (ci * s30Safe);
    }

    let hiRec = -1e18;
    let loRec = 1e18;
    let cntRec = 0;
    for (let k = Math.max(sessStart, i - 14); k <= i; k++) {
      if (ind.validBar[k]) {
        if (h[k]! > hiRec) hiRec = h[k]!;
        if (l[k]! < loRec) loRec = l[k]!;
        cntRec += 1;
      }
    }
    if (cntRec >= 5 && ci > 0.0) {
      let hiBase = -1e18;
      let loBase = 1e18;
      let cntBase = 0;
      for (let k = Math.max(0, i - 44); k <= i; k++) {
        if (ind.validBar[k]) {
          if (h[k]! > hiBase) hiBase = h[k]!;
          if (l[k]! < loBase) loBase = l[k]!;
          cntBase += 1;
        }
      }
      if (cntBase >= 5) {
        const denomB = Math.max(hiBase - loBase, ci * 0.002);
        let rc = (hiRec - loRec) / denomB;
        if (rc > 1.0) rc = 1.0;
        else if (rc < 0.0) rc = 0.0;
        rangeConvergeRatio[i] = rc;
      }
    }

    const vwI = ind.vwapDay[i]!;
    if (Number.isFinite(vwI) && vwI > 0.0 && ci > 0.0) {
      vwNValid += 1;
      const ratioVw = ci / vwI - 1.0;
      vwAbsRatioSum += Math.abs(ratioVw);
      if (ratioVw > V7_VWAP_HYST_EPS) {
        if (vwSide === -1) vwCrossCnt += 1;
        vwSide = 1;
      } else if (ratioVw < -V7_VWAP_HYST_EPS) {
        if (vwSide === 1) vwCrossCnt += 1;
        vwSide = -1;
      }
    }
    vwapCrossCntToday[i] = vwCrossCnt;
    vwapOscRevAmp[i] = vwNValid > 0 ? vwAbsRatioSum / vwNValid : 0.0;

    const hv = histArr[i]!;
    if (hasPrevValidHist && hv < 0.0 && hv > prevValidHist) gStreak += 1;
    else gStreak = 0;
    hasPrevValidHist = true;
    prevValidHist = hv;
    macdGreenShrinkStreak[i] = gStreak;

    const cUp = i >= 1 && Boolean(ind.validBar[i - 1]) && ci > c[i - 1]!;
    const dsI = Number.isFinite(ind.dsDay[i]!) ? ind.dsDay[i]! : 0.0;
    const dsSig30 = dsI / s30Safe;
    const hiD = Number.isFinite(ind.hiDay[i]!) ? ind.hiDay[i]! : ci;
    const loBh = Number.isFinite(ind.loBeforeHi[i]!) ? ind.loBeforeHi[i]! : ci;
    const pbSig30 = ci > 0.0 ? (hiD - ci) / (ci * s30Safe) : 0.0;
    const retraceUp = hiD > loBh + 1e-9 ? (hiD - ci) / Math.max(hiD - loBh, 1e-6) : 0.0;
    const vr520I = Number.isFinite(ind.volRatio5_20[i]!) ? ind.volRatio5_20[i]! : 1.0;
    const cabv20I = Number.isFinite(ind.cAboveVwapFrac20[i]!) ? ind.cAboveVwapFrac20[i]! : 0.5;

    if (
      dsSig30 >= -0.30
      && cabv20I >= 0.60
      && pbSig30 >= 0.45 && pbSig30 <= 2.50
      && retraceUp >= 0.20 && retraceUp <= 0.70
      && vr520I < 1.0
      && cUp
    ) {
      patNAboveVwap[i] = 1;
    }
    if (cabv20I >= 0.50 && dsSig30 >= -0.40 && hiD > loBh + 1e-9) {
      const retSweet = Math.max(0.0, 1.0 - Math.abs(retraceUp - 0.45) / 0.35);
      const vwBonus = Math.max(0.0, (cabv20I - 0.50) * 2.0);
      const volDry = Math.max(0.0, Math.min(1.5 - vr520I, 1.0));
      nPatternScore[i] = retSweet * (0.5 + vwBonus) * volDry * (cUp ? 1.2 : 0.6);
    }

    const hasDblTr = hasTrough
      && troughCnt >= 2
      && (i - lastTroughSlot) <= 25
      && lastTroughPx >= prevTroughPx * (1.0 - 0.5 * s30Safe);
    const hasHlStruct = ind.higherLowSupport[i] === 1
      || hasDblTr
      || (hlSeq >= 1 && hasTrough && (i - lastTroughSlot) <= 25);
    const hasMacdShrink = ind.greenShrink2[i] === 1
      || ind.bullDivRatio[i]! > 0.0
      || (ind.histNorm[i]! < 0.0 && ind.histTurnUp[i] === 1)
      || gStreak >= 2;
    const lwrI = Number.isFinite(ind.lowerWickRatio[i]!) ? ind.lowerWickRatio[i]! : 0.0;
    const turnOk = cUp || lwrI >= 0.30;
    if (hasHlStruct && hasMacdShrink && turnOk) patWBottomMacd[i] = 1;
    if (hasHlStruct) {
      let wSc = 0.5 + (hasDblTr ? 0.5 : 0.0) + Math.min(gStreak, 4.0) * 0.25 + Math.min(Math.max(ind.bullDivRatio[i]!, 0.0), 1.5) * 0.5;
      if (!turnOk) wSc *= 0.4;
      wBottomScore[i] = wSc;
    }

    const hi15P = hi15Prior[i]!;
    const rcPrev = rangeConvergePrev[i]!;
    const clvI = Number.isFinite(ind.clv[i]!) ? ind.clv[i]! : 0.5;
    const mv20I = ind.meanV20[i]!;
    const vrLogI = (Number.isFinite(mv20I) && mv20I > 0.0) ? Math.log((vShares[i]! + 1.0) / (mv20I + 1.0)) : 0.0;
    if (Number.isFinite(hi15P) && ci > 0.0) {
      const brkSig = (ci - hi15P) / (ci * s30Safe);
      breakout15Sig30[i] = brkSig;
      if (rcPrev <= 0.55 && ci > hi15P && clvI >= 0.60 && vrLogI >= 0.15) {
        patConsolBreakout[i] = 1;
      }
      if (brkSig > 0.0 && rcPrev < 0.85) {
        consolBreakoutScore[i] = (1.0 - rcPrev) * Math.min(brkSig, 2.5) * Math.max(clvI, 0.0) * Math.max(1.0 + vrLogI, 0.2);
      }
    }
  }

  return {
    waveCntCausal, peakCntCausal, troughCntCausal, higherLowSeqCnt, zigDirCausal,
    distLastTroughSig30, barsSinceLastTrough, distLastPeakSig30, doubleBottomTroughDiffSig30,
    rangeConvergeRatio, rangeConvergePrev, breakout15Sig30,
    vwapCrossCntToday, vwapOscRevAmp, macdGreenShrinkStreak,
    patNAboveVwap, nPatternScore, patWBottomMacd, wBottomScore, patConsolBreakout, consolBreakoutScore,
  };
}

function checkBuyPrefilterV7(
  bp: AiTM2BuyPrefilterV7,
  i: number,
  ind: V6IndicatorArrays,
  v7Ind: V7Layer3IndicatorArrays,
  c: Float64Array,
  sig30: Float64Array,
  limScale: number,
  s1Prev: number,
  p48: Prev48Summary | null,
  isStarSym: boolean,
  priorSellI: number,
  priorSellPx: number,
  exJump: boolean,
  buyPoolOk: boolean,
  l2Vec: Float64Array,
): readonly [boolean, number] {
  if (!bp.enabled) return [false, 0.0];
  if (!buyPoolOk) return [false, 0.0];
  if (bp.excludeStar && isStarSym) return [false, 0.0];

  const isPm = i >= 120;
  if ((isPm && !bp.allowPm) || (!isPm && !bp.allowAm)) return [false, 0.0];

  const bStart = isPm ? bp.startSlotPm : bp.startSlot;
  const bEnd = isPm ? bp.endSlotPm : bp.endSlot;
  if (i < bStart || i > bEnd) return [false, 0.0];

  const s30I = sig30[i]!;
  if (s30I < bp.sig30Floor || s30I > bp.sig30Cap) return [false, 0.0];

  const ci = c[i]!;
  if (bp.tickBpsMax < 500.0 && (ci <= 0.0 || (100.0 / ci) > bp.tickBpsMax)) return [false, 0.0];

  if (bp.sigmaRatioMax < 50.0 && p48 !== null) {
    if ((ind.sigma1m[i]! / Math.max(s1Prev, 1e-4)) > bp.sigmaRatioMax) return [false, 0.0];
  }

  const erV = Number.isFinite(ind.er25[i]!) ? ind.er25[i]! : 0.5;
  const erMax = isPm ? bp.er25MaxPm : bp.er25MaxAm;
  if (erV > erMax || erV < bp.er25Min) return [false, 0.0];

  const dsDayI = Number.isFinite(ind.dsDay[i]!) ? ind.dsDay[i]! : 0.0;
  const dsNorm = dsDayI * 100.0 / limScale;
  if (dsNorm < bp.dsDayNormMin || dsNorm > bp.dsDayNormMax) return [false, 0.0];

  const cPrev = c[i - 1]!;
  const confirmMode = isPm ? bp.confirmModePm : bp.confirmModeAm;
  if (confirmMode === '1bar') {
    if (!(ci > cPrev)) return [false, 0.0];
  } else if (confirmMode === '1bar_or_wick') {
    if (!(ci > cPrev || ind.lowerWickRatio[i]! >= 0.35)) return [false, 0.0];
  } else if (confirmMode !== 'none') {
    return [false, 0.0];
  }

  const [l2Ok, l2Delta] = evaluateLayer2ResonanceSwitch(bp, l2Vec, exJump, isPm);
  if (!l2Ok) return [false, 0.0];

  if (bp.regime === 'broad') return [true, l2Delta];

  const s30Safe = Math.max(s30I, 1e-4);
  const hiD = Number.isFinite(ind.hiDay[i]!) ? ind.hiDay[i]! : ci;
  const pbS30 = (hiD - ci) / (ci * s30Safe);
  const hasSell = priorSellI >= 0 && priorSellI < i && priorSellPx > 0.0;
  const retSell = hasSell ? ((priorSellPx - ci) / (ci * s30Safe)) : 0.0;
  const turn = (ci > cPrev) || (ind.lowerWickRatio[i]! >= 0.30) || (ind.histTurnUp[i] === 1);

  if (bp.regime === 'union_v7') {
    if (
      v7Ind.patNAboveVwap[i] === 1
      || v7Ind.patWBottomMacd[i] === 1
      || v7Ind.patConsolBreakout[i] === 1
    ) {
      return [true, l2Delta];
    }
    if (
      l2Vec[0]! > 0.5
      && !exJump
      && l2Vec[8]! < 0.5
      && (l2Vec[5]! <= -0.0020 || l2Vec[1]! <= -0.0030)
      && l2Vec[12]! >= 0.0030
      && l2Vec[10]! >= 0.0040
      && ci > cPrev
    ) {
      return [true, l2Delta];
    }
    if (hasSell && (i - priorSellI >= 5) && (retSell >= 0.85) && turn) {
      return [true, l2Delta];
    }
    if (ind.vwapReclaimCross[i] === 1) {
      return [true, l2Delta];
    }
    const minDs15Norm = ind.minDs15[i]! * 100.0 / limScale;
    if ((minDs15Norm < 0.0) && (dsNorm >= 0.0) && (ci > cPrev)) {
      return [true, l2Delta];
    }
    if ((dsNorm <= -0.45) && turn) {
      return [true, l2Delta];
    }
    if ((pbS30 >= 0.70) && (dsNorm >= -0.20) && turn) {
      return [true, l2Delta];
    }
    return [false, 0.0];
  }

  return [false, 0.0];
}

function extractV7BuySlotFeatures(
  out: Float64Array,
  i: number,
  ind: V6IndicatorArrays,
  v7Ind: V7Layer3IndicatorArrays,
  h: Float64Array,
  l: Float64Array,
  c: Float64Array,
  vShares: Float64Array,
  sig30: Float64Array,
  firstOpen: number,
  limScale: number,
  s1Prev: number,
  p48: Prev48Summary | null,
  priorSellI: number,
  priorSellPx: number,
  isStarSym: boolean,
  isChinextSym: boolean,
  exJump: boolean,
  l1Vec: Float64Array,
  l2Vec: Float64Array,
  layer1Ctx: AiTM2Layer1ContextInput | null | undefined,
): void {
  extractV6BuySlotFeatures(
    out, i, ind, h, l, c, vShares, sig30, firstOpen, limScale, s1Prev, p48,
    priorSellI, priorSellPx, isStarSym, isChinextSym,
  );
  for (let k = 0; k < l1Vec.length; k++) out[128 + k] = l1Vec[k]!;
  for (let k = 0; k < l2Vec.length; k++) out[167 + k] = l2Vec[k]!;

  const ci = c[i]!;
  const cPrev = (i >= 1 && Number.isFinite(c[i - 1]!)) ? c[i - 1]! : ci;
  const cUp = i >= 1 && Boolean(ind.validBar[i - 1]) && ci > cPrev;

  const vwCross = v7Ind.vwapCrossCntToday[i]!;
  const waveCnt = v7Ind.waveCntCausal[i]!;
  const dnaDays = l1Vec[29]!;
  let vwapCrossVsDnaRatio = 0.0;
  let swingVsDnaRatio = 0.0;
  if (l1Vec[0]! > 0.5 && dnaDays > 0.5) {
    const vwCrossDna = finOr(layer1Ctx?.dna_vwap_cross_cnt_mean, 0.0);
    const swDna = finOr(layer1Ctx?.dna_swing_cnt_mean, 0.0);
    vwapCrossVsDnaRatio = vwCross / Math.max(vwCrossDna, 1.0);
    swingVsDnaRatio = (waveCnt * 0.5) / Math.max(swDna, 1.0);
  }

  let patAntiDrop = 0.0;
  if (
    l2Vec[0]! > 0.5
    && !exJump
    && l2Vec[8]! < 0.5
    && (l2Vec[5]! <= -0.0020 || l2Vec[1]! <= -0.0030)
    && l2Vec[12]! >= 0.0030
    && l2Vec[10]! >= 0.0040
    && cUp
  ) {
    patAntiDrop = 1.0;
  }

  const hasSellPrior = priorSellI >= 0 && priorSellI < i && priorSellPx > 0.0;
  const retSell = out[63]!;
  const lwrI = ind.lowerWickRatio[i]!;
  const gs2I = ind.greenShrink2[i]!;
  let patRevT = 0.0;
  let revTScore = 0.0;
  if (hasSellPrior && (i - priorSellI >= 5)) {
    const turnOk = cUp || (lwrI >= 0.35) || (gs2I === 1);
    if (retSell >= 0.85 && turnOk) patRevT = 1.0;
    if (retSell > 0.0) revTScore = retSell * (turnOk ? 1.0 : 0.3);
  }

  out[182] = waveCnt;
  out[183] = v7Ind.peakCntCausal[i]!;
  out[184] = v7Ind.troughCntCausal[i]!;
  out[185] = v7Ind.higherLowSeqCnt[i]!;
  out[186] = v7Ind.zigDirCausal[i]!;
  out[187] = v7Ind.distLastTroughSig30[i]!;
  out[188] = v7Ind.barsSinceLastTrough[i]! / 240.0;
  out[189] = v7Ind.distLastPeakSig30[i]!;
  out[190] = v7Ind.doubleBottomTroughDiffSig30[i]!;
  out[191] = v7Ind.rangeConvergeRatio[i]!;
  out[192] = v7Ind.rangeConvergePrev[i]!;
  out[193] = v7Ind.breakout15Sig30[i]!;
  out[194] = vwCross;
  out[195] = v7Ind.vwapOscRevAmp[i]!;
  out[196] = v7Ind.macdGreenShrinkStreak[i]!;
  out[197] = vwapCrossVsDnaRatio;
  out[198] = swingVsDnaRatio;
  out[199] = v7Ind.patNAboveVwap[i]!;
  out[200] = v7Ind.nPatternScore[i]!;
  out[201] = v7Ind.patWBottomMacd[i]!;
  out[202] = v7Ind.wBottomScore[i]!;
  out[203] = v7Ind.patConsolBreakout[i]!;
  out[204] = v7Ind.consolBreakoutScore[i]!;
  out[205] = patAntiDrop;
  out[206] = patRevT;
  out[207] = revTScore;
}

function evalGbdtCompactV6(
  bgate: Extract<AiTM2BuyGate, { modelFamily: 'gbdt_compact_v6' }>,
  xVec: Float64Array,
  isPm = false,
): number {
  const comps = (isPm && bgate.pmComponents) ? bgate.pmComponents : bgate.components;
  const outs = new Float64Array(comps.length);
  for (let cIdx = 0; cIdx < comps.length; cIdx++) {
    const comp = comps[cIdx]!;
    const mt = comp.missingTypeCode;
    let raw = comp.baseScore;
    const trees = comp.trees;
    for (let tIdx = 0; tIdx < trees.length; tIdx++) {
      const tree = trees[tIdx]!;
      const fArr = tree.featureIdx;
      const thrArr = tree.threshold;
      const lcArr = tree.leftChild;
      const rcArr = tree.rightChild;
      const dlArr = tree.defaultLeft;
      const lvArr = tree.leafValue;
      let node = 0;
      while (true) {
        const f = fArr[node]!;
        if (f < 0) {
          raw += lvArr[node]!;
          break;
        }
        let v = xVec[f]!;
        if (mt === 0) {
          if (Number.isNaN(v) || Math.abs(v) <= LGB_ZERO) v = 0.0;
          node = v <= thrArr[node]! ? lcArr[node]! : rcArr[node]!;
        } else if (mt === 1) {
          if (Number.isNaN(v) || Math.abs(v) <= LGB_ZERO) {
            node = dlArr[node] === 1 ? lcArr[node]! : rcArr[node]!;
          } else {
            node = v <= thrArr[node]! ? lcArr[node]! : rcArr[node]!;
          }
        } else {
          if (Number.isNaN(v)) {
            node = dlArr[node] === 1 ? lcArr[node]! : rcArr[node]!;
          } else {
            node = v <= thrArr[node]! ? lcArr[node]! : rcArr[node]!;
          }
        }
      }
    }
    outs[cIdx] = comp.outputMode === 'sigmoid'
      ? 1.0 / (1.0 + Math.exp(-Math.max(Math.min(raw, 30.0), -30.0)))
      : raw;
  }
  let pVal = 0.0;
  if (comps.length >= 3) {
    for (let k = 0; k < comps.length - 1; k++) {
      pVal += comps[k]!.weight * outs[k]!;
    }
  } else {
    pVal = outs[0]!;
  }
  const rVal = Math.max(outs[comps.length - 1]!, 0.0);
  return pVal * Math.min(rVal, bgate.payoffCap);
}

export function computeAiTM2Points(
  input: AiTIndicatorInput,
  model: AiTM2Model,
  options: AiTM2ComputeOptions = {},
): AiTM2Data {
  need(parsed.has(model), 'PARSED_MODEL_REQUIRED');
  need(/^\d{4}-\d{2}-\d{2}$/u.test(input.tradeDate) && /^(sh|sz|bj)\d{6}$/u.test(input.symbol)
    && Array.isArray(input.today) && input.today.length <= 241, 'INPUT_IDENTITY');

  const observed = Date.parse(input.observedAt);
  const asof = Math.min(input.nowMs, observed);
  need(finite(asof), 'CLOCK');
  const cutoff = asof - 60_000;

  let maxVis = -1;
  for (let s = 0; s < 240; s++) {
    if (aiTM2CompletedEndMs(input.tradeDate, s) <= cutoff) maxVis = s;
  }

  const slotRows = new Map<number, { o: number; h: number; l: number; c: number; v: number; a: number }>();
  let lastTs = -Infinity;
  let maxBarSlot = -1;
  for (const row of input.today) {
    const ts = Date.parse(row.tradeTime);
    need(row.symbol === input.symbol && row.tradeDate === input.tradeDate && finite(ts), 'BAR_IDENTITY');
    if (ts > cutoff) continue;
    need(ts > lastTs, 'BAR_CLOCK_ORDER');
    lastTs = ts;
    const slot = ordinal(ts, input.tradeDate);
    if (slot === null) continue;
    need(!slotRows.has(slot), 'DUPLICATE_MINUTE');
    slotRows.set(slot, {
      o: row.open,
      h: row.high,
      l: row.low,
      c: row.close,
      v: row.volumeShares,
      a: row.turnoverCny,
    });
    if (slot > maxBarSlot) maxBarSlot = slot;
  }

  const warm = input.warmClosed5mCloses;
  const warmPrevDate = options.previousTradeDate !== undefined
    ? options.previousTradeDate
    : (warm?.[0]?.tradeDate ?? '');
  const warmValid = Boolean(
    warm && warm.length === 48 && /^\d{4}-\d{2}-\d{2}$/u.test(warmPrevDate)
    && warmPrevDate < input.tradeDate
    && warm.every((row, i) =>
      row.tradeDate === warmPrevDate
      && finite(row.close) && row.close > 0.0
      && Date.parse(row.tradeTime) === aiTM2CompletedEndMs(warmPrevDate, i * 5 + 4)),
  );
  const prev48 = warmValid ? warm!.map(row => row.close) : null;

  const algoReasonCode = model.algorithmId === AI_T_M2_ALGORITHM_ID
    ? 'M2_DUAL_VWAP_EXHAUSTION_V7'
    : model.algorithmId === AI_T_M2_LEGACY_V5_ALGORITHM_ID
      ? 'M2_DUAL_VWAP_EXHAUSTION_V5'
      : 'M2_VWAP_EXHAUSTION_V4';
  const commonHeader = {
    algorithmVersion: AI_T_M2_REVISION,
    algorithmRevision: AI_T_M2_REVISION,
    algorithmId: model.algorithmId,
    triggerIntervalMinutes: 1 as const,
    horizonTradingMinutes: 30 as const,
    tradeDate: input.tradeDate,
    scoreKind: 'model_probability' as const,
    actionable: false as const,
    qualification: { financialVerified: false as const, productionReady: false as const },
    sourceClockVerified: false as const,
    arrivalTimeVerified: false as const,
    vwapMethod: 'typical_price_volume_proxy' as const,
    bookContext: {
      status: input.historical ? 'HISTORICAL_NOT_RECORDED' as const : 'UNAVAILABLE' as const,
      reasonCodes: [algoReasonCode],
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

  if (maxVis < 0 || slotRows.size === 0) {
    const { usePrevPrior } = sigma1mPrevFromPrev48(prev48);
    return {
      ...commonHeader,
      status: 'WAIT',
      points: [],
      reasonCodes: ['NO_COMPLETED_MINUTE_BAR'],
      dataBarTimestamp: null,
      completedFrontierTimestamp: null,
      exDateJumpDetected: false,
      warmupUsed: false,
      warmup: {
        required5mBars: 35 as const,
        squeezePriorWidths: 20 as const,
        effectiveMinSegmentBars: 40 as const,
        total5mBars: usePrevPrior ? 48 : 0,
        today5mBars: 0,
        previousDayUsed: usePrevPrior,
        sourceKind: usePrevPrior ? 'previous_price_only' as const : 'today_only' as const,
      },
    };
  }

  const n = Math.max(maxVis, maxBarSlot) + 1;
  const frontier = aiTM2CompletedEndMs(input.tradeDate, maxVis);
  const today5mBars = Math.floor(n / 5);
  const code6 = extractCode6(input.symbol);

  if (model.policy.excludeStar && model.exDateJumpGuard.starPrefix.some(p => code6.startsWith(p))) {
    return {
      ...commonHeader,
      status: 'REFERENCE',
      points: [],
      reasonCodes: ['STAR_BOARD_EXCLUDED'],
      dataBarTimestamp: frontier,
      completedFrontierTimestamp: frontier,
      exDateJumpDetected: false,
      warmupUsed: false,
      warmup: {
        required5mBars: 35 as const,
        squeezePriorWidths: 20 as const,
        effectiveMinSegmentBars: 40 as const,
        total5mBars: today5mBars,
        today5mBars,
        previousDayUsed: false,
        sourceKind: 'today_only' as const,
      },
    };
  }

  const o = new Float64Array(n).fill(NaN);
  const h = new Float64Array(n).fill(NaN);
  const l = new Float64Array(n).fill(NaN);
  const c = new Float64Array(n).fill(NaN);
  const vShares = new Float64Array(n);
  const aCny = new Float64Array(n);
  for (const [slot, row] of slotRows) {
    o[slot] = row.o;
    h[slot] = row.h;
    l[slot] = row.l;
    c[slot] = row.c;
    vShares[slot] = row.v;
    aCny[slot] = row.a;
  }

  const { s1Prev, usePrevPrior } = sigma1mPrevFromPrev48(prev48);
  const nPrior = usePrevPrior ? 30.0 : 15.0;

  let firstOpen = Number.isFinite(o[0]!) && o[0]! > 0.0 ? o[0]! : NaN;
  if (!Number.isFinite(firstOpen)) {
    for (let k = 0; k < n; k++) {
      const ok = o[k]!, hk = h[k]!, lk = l[k]!, ck = c[k]!, vk = vShares[k]!;
      if (
        Number.isFinite(ok) && Number.isFinite(hk) && Number.isFinite(lk) && Number.isFinite(ck)
        && ok > 0.0 && hk > 0.0 && lk > 0.0 && ck > 0.0
        && hk >= Math.max(ok, ck) && lk <= Math.min(ok, ck)
        && Number.isFinite(vk) && vk > 0.0
      ) {
        firstOpen = ok;
        break;
      }
    }
  }

  const boardLim = getBoardLimit(code6, input.tradeDate, model.exDateJumpGuard);
  const prevClose = options.prevClose !== undefined && Number.isFinite(options.prevClose) && options.prevClose > 0.0
    ? options.prevClose : NaN;
  const exDateJumpDetected = checkExDateJump(
    firstOpen,
    prev48,
    boardLim,
    model.exDateJumpGuard.excessOverBoardLimit,
    prevClose,
  );

  const warmupBlock = {
    required5mBars: 35 as const,
    squeezePriorWidths: 20 as const,
    effectiveMinSegmentBars: 40 as const,
    total5mBars: (usePrevPrior ? 48 : 0) + today5mBars,
    today5mBars,
    previousDayUsed: usePrevPrior,
    sourceKind: usePrevPrior ? 'previous_price_only' as const : 'today_only' as const,
  };

  if (!Number.isFinite(firstOpen)) {
    return {
      ...commonHeader,
      status: 'REFERENCE',
      points: [],
      reasonCodes: [...(usePrevPrior ? [] : ['PREVIOUS_PRICE_SOURCE_UNAVAILABLE']), 'NO_M2_POINT'],
      dataBarTimestamp: frontier,
      completedFrontierTimestamp: frontier,
      exDateJumpDetected,
      warmupUsed: usePrevPrior,
      warmup: warmupBlock,
    };
  }

  const sig30 = causalSigma30mSeriesDyn(o, c, prev48, exDateJumpDetected);
  const bpV7 = model.ruleParameters.buyPrefilterV7;
  const bpV6 = model.ruleParameters.buyPrefilterV6;
  const buyV7Active = model.algorithmId === AI_T_M2_ALGORITHM_ID
    && model.policy.buyEnabled
    && model.policy.sideMode !== 'sell_only'
    && model.buyGate.enabled
    && model.buyGate.modelFamily === 'gbdt_compact_v6'
    && Boolean(bpV7?.enabled);
  const buyV6Active = !buyV7Active
    && model.policy.buyEnabled
    && model.policy.sideMode !== 'sell_only'
    && model.buyGate.enabled
    && model.buyGate.modelFamily === 'gbdt_compact_v6'
    && Boolean(bpV6?.enabled);
  const buyActive = buyV7Active || buyV6Active;

  // Core + Module (A)-(D) v4 causal indicator engine
  const vwapDay = new Float64Array(n).fill(NaN);
  const vwapSess = new Float64Array(n).fill(NaN);
  const vwapRoll30Clean = new Float64Array(n).fill(NaN);
  const sigma1m = new Float64Array(n).fill(s1Prev);
  const atr14 = new Float64Array(n).fill(NaN);
  const meanV20 = new Float64Array(n).fill(NaN);
  const validBar = new Uint8Array(n);
  const runLen = new Int32Array(n);
  const posRange = new Float64Array(n).fill(NaN);
  const er25 = new Float64Array(n).fill(NaN);
  const clv = new Float64Array(n).fill(NaN);
  const barVwapPos = new Float64Array(n).fill(NaN);
  const zeroVolRat20 = new Float64Array(n);

  const dsDay = new Float64Array(n).fill(NaN);
  const zsDay = new Float64Array(n);
  const deltaDs = new Float64Array(n);

  const difArr = new Float64Array(n);
  const deaArr = new Float64Array(n);
  const histArr = new Float64Array(n);
  const difNorm = new Float64Array(n);
  const histNorm = new Float64Array(n);
  const aboveZero = new Uint8Array(n);
  const histShrink2 = new Uint8Array(n);
  const bearDivRatio = new Float64Array(n);
  const bearAreaDecay = new Float64Array(n);

  const volRatio5_20 = new Float64Array(n).fill(1.0);
  const volContractFlag = new Uint8Array(n);
  const climaxStallSell = new Float64Array(n);

  const hiPrior = new Float64Array(n).fill(NaN);
  const hiPriorPrev = new Float64Array(n).fill(NaN);
  const distToHiPrior = new Float64Array(n);
  const justBrokeHi = new Uint8Array(n);

  // Additional V4 arrays used only by V5/V6 Buy
  const hiDay = buyActive ? new Float64Array(n).fill(NaN) : new Float64Array(0);
  const loDay = buyActive ? new Float64Array(n).fill(NaN) : new Float64Array(0);
  const loPrior = buyActive ? new Float64Array(n).fill(NaN) : new Float64Array(0);
  const loPriorPrev = buyActive ? new Float64Array(n).fill(NaN) : new Float64Array(0);
  const hiRoll60Prior = buyActive ? new Float64Array(n).fill(NaN) : new Float64Array(0);
  const loRoll60Prior = buyActive ? new Float64Array(n).fill(NaN) : new Float64Array(0);
  const greenShrink2 = buyActive ? new Uint8Array(n) : new Uint8Array(0);
  const bullDivRatio = buyActive ? new Float64Array(n) : new Float64Array(0);
  const bullAreaDecay = buyActive ? new Float64Array(n) : new Float64Array(0);
  const higherLowSupport = buyActive ? new Uint8Array(n) : new Uint8Array(0);

  let cumPv = 0.0;
  let cumV = 0.0;
  let sessPv = 0.0;
  let sessV = 0.0;
  let sqR1 = 0.0;
  let nR1 = 0;
  let streak = 0;
  let validTotal = 0;
  const trBuf = new Float64Array(14);
  let trCnt = 0;
  let curHi = -1e18;
  let curLo = 1e18;
  let hasPriorBar = false;
  const prefPv = new Float64Array(n + 1);
  const prefV = new Float64Array(n + 1);

  const a12 = 2.0 / 13.0;
  const a26 = 2.0 / 27.0;
  const a9 = 2.0 / 10.0;
  let macdInit = false;
  let ema12 = 0.0;
  let ema26 = 0.0;
  let difV = 0.0;
  let deaV = 0.0;
  let histV = 0.0;

  const epsAmp = 0.05;
  let hasPrevPos = false;
  let prevPosMaxHist = 0.0;
  let prevPosAreaHist = 0.0;
  let prevPosMaxPx = -1e18;
  let curPosMaxHist = 0.0;
  let curPosAreaHist = 0.0;
  let curPosMaxPx = -1e18;
  let curPosLen = 0;

  let hasPrevNeg = false;
  let prevNegMinHist = 0.0;
  let prevNegAreaHist = 0.0;
  let prevNegMinPx = 1e18;
  let curNegMinHist = 0.0;
  let curNegAreaHist = 0.0;
  let curNegMinPx = 1e18;
  let curNegLen = 0;

  for (let i = 0; i < n; i++) {
    if (i === 120) {
      streak = 0;
      sessPv = 0.0;
      sessV = 0.0;
    }
    const sessStart = i < 120 ? 0 : 120;

    if (hasPriorBar) {
      hiPriorPrev[i] = curHi;
      if (buyActive) loPriorPrev[i] = curLo;
    }
    if (i >= 2) {
      hiPrior[i] = hiPriorPrev[i - 1]!;
      if (buyActive) {
        loPrior[i] = loPriorPrev[i - 1]!;
        let h60 = -1e18;
        let l60 = 1e18;
        let has60 = false;
        const loW60 = Math.max(0, i - 60);
        for (let k = loW60; k < i - 1; k++) {
          if (validBar[k]) {
            if (h[k]! > h60) h60 = h[k]!;
            if (l[k]! < l60) l60 = l[k]!;
            has60 = true;
          }
        }
        if (has60) {
          hiRoll60Prior[i] = h60;
          loRoll60Prior[i] = l60;
        }
      }
    }

    const oi = o[i]!;
    const hi = h[i]!;
    const li = l[i]!;
    const ci = c[i]!;
    const vi = vShares[i]!;
    const ai = aCny[i]!;

    const ok = Number.isFinite(oi) && Number.isFinite(hi) && Number.isFinite(li) && Number.isFinite(ci)
      && oi > 0.0 && hi > 0.0 && li > 0.0 && ci > 0.0
      && hi >= Math.max(oi, ci) && li <= Math.min(oi, ci)
      && Number.isFinite(vi) && vi > 0.0;
    validBar[i] = ok ? 1 : 0;

    const loZv = Math.max(0, i - 19);
    let zvCnt = 0;
    for (let k = loZv; k <= i; k++) {
      if (!validBar[k]) zvCnt += 1;
    }
    zeroVolRat20[i] = zvCnt / (i - loZv + 1);

    if (!ok) {
      streak = 0;
      prefPv[i + 1] = prefPv[i]!;
      prefV[i + 1] = prefV[i]!;
      if (i > 0) {
        vwapDay[i] = vwapDay[i - 1]!;
        vwapSess[i] = i !== 120 ? vwapSess[i - 1]! : NaN;
        vwapRoll30Clean[i] = i > sessStart ? vwapRoll30Clean[i - 1]! : NaN;
        sigma1m[i] = sigma1m[i - 1]!;
        atr14[i] = atr14[i - 1]!;
        posRange[i] = posRange[i - 1]!;
        dsDay[i] = dsDay[i - 1]!;
        difArr[i] = difArr[i - 1]!;
        deaArr[i] = deaArr[i - 1]!;
        histArr[i] = histArr[i - 1]!;
        difNorm[i] = difNorm[i - 1]!;
        histNorm[i] = histNorm[i - 1]!;
        aboveZero[i] = aboveZero[i - 1]!;
        if (buyActive) {
          hiDay[i] = hiDay[i - 1]!;
          loDay[i] = loDay[i - 1]!;
        }
      }
      if (validTotal >= 1 && Number.isFinite(dsDay[i]!)) {
        const denomZ = Math.max(sigma1m[i]! * Math.sqrt(validTotal), 0.0040);
        zsDay[i] = dsDay[i]! / denomZ;
      }
      continue;
    }

    streak += 1;
    validTotal += 1;
    runLen[i] = streak;
    hasPriorBar = true;

    if (hi > curHi) curHi = hi;
    if (li < curLo) curLo = li;
    if (buyActive) {
      hiDay[i] = curHi;
      loDay[i] = curLo;
    }
    posRange[i] = curHi > curLo ? (ci - curLo) / (curHi - curLo) : 0.5;

    const rngI = hi - li;
    if (rngI > 1e-9) {
      clv[i] = (ci - li) / rngI;
      if (Number.isFinite(ai) && ai > 0.0) {
        let bvwap = ai / vi;
        if (bvwap < li) bvwap = li;
        else if (bvwap > hi) bvwap = hi;
        barVwapPos[i] = (bvwap - li) / rngI;
      } else {
        barVwapPos[i] = ((hi + li + ci) / 3.0 - li) / rngI;
      }
    } else {
      clv[i] = 0.5;
      barVwapPos[i] = 0.5;
    }

    const pvI = Number.isFinite(ai) && ai > 0.0 ? ai : ((hi + li + ci) / 3.0) * vi;
    cumPv += pvI;
    cumV += vi;
    vwapDay[i] = cumPv / cumV;

    sessPv += pvI;
    sessV += vi;
    vwapSess[i] = sessPv / sessV;

    prefPv[i + 1] = prefPv[i]! + pvI;
    prefV[i + 1] = prefV[i]! + vi;

    const lo30 = Math.max(sessStart, i - 29);
    const dv30 = prefV[i + 1]! - prefV[lo30]!;
    if (dv30 > 0.0) vwapRoll30Clean[i] = (prefPv[i + 1]! - prefPv[lo30]!) / dv30;
    else if (i > sessStart) vwapRoll30Clean[i] = vwapRoll30Clean[i - 1]!;

    if (streak >= 2 && i !== 120) {
      const r = Math.log(ci / c[i - 1]!);
      sqR1 += r * r;
      nR1 += 1;
    }
    sigma1m[i] = Math.sqrt((nPrior * s1Prev * s1Prev + sqR1) / (nPrior + nR1));

    // Module (A)
    if (Number.isFinite(vwapDay[i]!) && vwapDay[i]! > 0.0) dsDay[i] = ci / vwapDay[i]! - 1.0;
    else if (i > 0) dsDay[i] = dsDay[i - 1]!;
    if (validTotal >= 1 && Number.isFinite(dsDay[i]!)) {
      const denomZ = Math.max(sigma1m[i]! * Math.sqrt(validTotal), 0.0040);
      zsDay[i] = dsDay[i]! / denomZ;
    }
    if (i >= 1 && Number.isFinite(dsDay[i]!) && Number.isFinite(dsDay[i - 1]!)) {
      deltaDs[i] = dsDay[i]! - dsDay[i - 1]!;
    }

    const tr = (streak >= 2 && i !== 120)
      ? Math.max(hi - li, Math.max(Math.abs(hi - c[i - 1]!), Math.abs(li - c[i - 1]!)))
      : (hi - li);
    trBuf[trCnt % 14] = tr;
    trCnt += 1;
    const cntTr = Math.min(trCnt, 14);
    let sTr = 0.0;
    for (let k = 0; k < cntTr; k++) sTr += trBuf[k]!;
    atr14[i] = sTr / cntTr;

    if (i >= 1) {
      let sv = 0.0;
      let cv = 0;
      const loW = Math.max(0, i - 20);
      for (let k = loW; k < i; k++) {
        if (validBar[k]) {
          sv += vShares[k]!;
          cv += 1;
        }
      }
      if (cv >= 5) meanV20[i] = sv / cv;
    }

    if (streak >= 26) {
      let pathSum = 0.0;
      for (let k = i - 24; k <= i; k++) pathSum += Math.abs(c[k]! - c[k - 1]!);
      er25[i] = Math.abs(c[i]! - c[i - 25]!) / Math.max(pathSum, 1e-9);
    }

    // Module (B) MACDfs(12,26,9) + Gated Positive/Negative Wave State Machines
    if (!macdInit) {
      macdInit = true;
      ema12 = ci;
      ema26 = ci;
      difV = 0.0;
      deaV = 0.0;
      histV = 0.0;
    } else {
      ema12 = a12 * ci + (1.0 - a12) * ema12;
      ema26 = a26 * ci + (1.0 - a26) * ema26;
      difV = ema12 - ema26;
      deaV = a9 * difV + (1.0 - a9) * deaV;
      histV = 2.0 * (difV - deaV);
    }
    difArr[i] = difV;
    deaArr[i] = deaV;
    histArr[i] = histV;
    const scaleI = ci * Math.max(sigma1m[i]!, 1e-4);
    difNorm[i] = difV / scaleI;
    histNorm[i] = histV / scaleI;
    aboveZero[i] = difV > 0.0 && deaV > 0.0 ? 1 : 0;

    if (i >= 2 && validBar[i] && validBar[i - 1] && validBar[i - 2]) {
      if (histArr[i]! > 0.0 && histArr[i]! < histArr[i - 1]! && histArr[i - 1]! < histArr[i - 2]!) {
        histShrink2[i] = 1;
      }
      if (buyActive && histArr[i]! < 0.0 && histArr[i]! > histArr[i - 1]! && histArr[i - 1]! > histArr[i - 2]!) {
        greenShrink2[i] = 1;
      }
    }

    if (curPosLen > 0 && histV <= 0.0) {
      if (curPosLen >= 3 && (curPosMaxHist / scaleI) >= epsAmp) {
        hasPrevPos = true;
        prevPosMaxHist = curPosMaxHist;
        prevPosAreaHist = curPosAreaHist;
        prevPosMaxPx = curPosMaxPx;
      }
      curPosLen = 0;
      curPosMaxHist = 0.0;
      curPosAreaHist = 0.0;
      curPosMaxPx = -1e18;
    }

    if (histV > 0.0) {
      if (curPosLen === 0) {
        curPosLen = 1;
        curPosMaxHist = histV;
        curPosAreaHist = histV;
        curPosMaxPx = hi;
      } else {
        curPosLen += 1;
        if (histV > curPosMaxHist) curPosMaxHist = histV;
        curPosAreaHist += histV;
        if (hi > curPosMaxPx) curPosMaxPx = hi;
      }
      if (hasPrevPos && curPosMaxPx > prevPosMaxPx && prevPosMaxHist > 0.0) {
        const rb = 1.0 - (curPosMaxHist / prevPosMaxHist);
        bearDivRatio[i] = Math.min(Math.max(rb, -1.0), 1.0);
        if (prevPosAreaHist > 0.0) {
          const arb = 1.0 - (curPosAreaHist / prevPosAreaHist);
          bearAreaDecay[i] = Math.min(Math.max(arb, -1.0), 1.0);
        }
      }
    }

    if (buyActive) {
      if (curNegLen > 0 && histV >= 0.0) {
        if (curNegLen >= 3 && (Math.abs(curNegMinHist) / scaleI) >= epsAmp) {
          hasPrevNeg = true;
          prevNegMinHist = curNegMinHist;
          prevNegAreaHist = curNegAreaHist;
          prevNegMinPx = curNegMinPx;
        }
        curNegLen = 0;
        curNegMinHist = 0.0;
        curNegAreaHist = 0.0;
        curNegMinPx = 1e18;
      }
      if (histV < 0.0) {
        if (curNegLen === 0) {
          curNegLen = 1;
          curNegMinHist = histV;
          curNegAreaHist = Math.abs(histV);
          curNegMinPx = li;
        } else {
          curNegLen += 1;
          if (histV < curNegMinHist) curNegMinHist = histV;
          curNegAreaHist += Math.abs(histV);
          if (li < curNegMinPx) curNegMinPx = li;
        }
        if (hasPrevNeg && curNegMinPx < prevNegMinPx && prevNegMinHist < 0.0) {
          const rb = 1.0 - (Math.abs(curNegMinHist) / Math.abs(prevNegMinHist));
          bullDivRatio[i] = Math.min(Math.max(rb, -1.0), 1.0);
          if (prevNegAreaHist > 0.0) {
            const arb = 1.0 - (curNegAreaHist / prevNegAreaHist);
            bullAreaDecay[i] = Math.min(Math.max(arb, -1.0), 1.0);
          }
        }
      }
    }

    // Module (C)
    const mv20I = meanV20[i]!;
    if (Number.isFinite(mv20I) && mv20I > 0.0) {
      let sv5 = 0.0;
      let cnt5 = 0;
      const lo5 = Math.max(0, i - 4);
      for (let k = lo5; k <= i; k++) {
        if (validBar[k]) {
          sv5 += vShares[k]!;
          cnt5 += 1;
        }
      }
      if (cnt5 >= 1) {
        const vr520 = (sv5 / cnt5) / mv20I;
        volRatio5_20[i] = vr520;
        if (vr520 < 1.0) volContractFlag[i] = 1;
      }
      if (Number.isFinite(clv[i]!)) {
        const vrLogI = Math.log((vi + 1.0) / (mv20I + 1.0));
        climaxStallSell[i] = vrLogI * (1.0 - clv[i]!);
      }
    }

    // Module (D)
    const s30I = i < sig30.length ? sig30[i]! : NaN;
    if (Number.isFinite(hiPrior[i]!) && Number.isFinite(s30I) && s30I > 0.0) {
      distToHiPrior[i] = (hiPrior[i]! - ci) / (ci * s30I);
    }

    if (streak >= 26 && Number.isFinite(er25[i]!) && er25[i]! > 0.45) {
      const loJb = Math.max(1, i - 3);
      for (let k = loJb; k <= i; k++) {
        if (
          validBar[k]
          && Number.isFinite(hiPriorPrev[k]!)
          && h[k]! > hiPriorPrev[k]!
          && Number.isFinite(meanV20[k]!)
          && meanV20[k]! > 0.0
        ) {
          const vrLogK = Math.log((vShares[k]! + 1.0) / (meanV20[k]! + 1.0));
          if (vrLogK > 0.3) {
            justBrokeHi[i] = 1;
            break;
          }
        }
      }
    }

    if (buyActive && i >= 25 && Number.isFinite(s30I) && s30I > 0.0 && validBar[i - 1] && ci > c[i - 1]!) {
      let cntEarly = 0;
      let loEarly = 1e18;
      let argEarly = -1;
      for (let k = 0; k < i - 15; k++) {
        if (validBar[k]) {
          cntEarly += 1;
          if (l[k]! < loEarly) {
            loEarly = l[k]!;
            argEarly = k;
          }
        }
      }
      let cntRec = 0;
      let loRec = 1e18;
      let argRec = -1;
      for (let k = i - 15; k <= i; k++) {
        if (validBar[k]) {
          cntRec += 1;
          if (l[k]! <= loRec) {
            loRec = l[k]!;
            argRec = k;
          }
        }
      }
      if (cntEarly >= 10 && cntRec >= 3 && argEarly >= 0 && argRec >= 0 && (argRec - argEarly) >= 2 && (i - argRec) <= 10) {
        let hasBetween = false;
        let hiBetween = -1e18;
        for (let k = argEarly + 1; k < argRec; k++) {
          if (validBar[k]) {
            if (h[k]! > hiBetween) hiBetween = h[k]!;
            hasBetween = true;
          }
        }
        if (
          hasBetween
          && hiBetween > loEarly * (1.0 + s30I)
          && loEarly * (1.0 - 0.15 * s30I) <= loRec
          && loRec <= loEarly * (1.0 + 0.40 * s30I)
          && ci > loRec
        ) {
          higherLowSupport[i] = 1;
        }
      }
    }
  }

  let v6Ind: V6IndicatorArrays | null = null;
  if (buyActive) {
    // 21 V5 Buy indicators
    const signedVolImb5 = new Float64Array(n);
    const amihud5mRel = new Float64Array(n).fill(1.0);
    const upDownVolRatio10 = new Float64Array(n);
    const maxZsDayPrior = new Float64Array(n);
    const maxDsDayPrior = new Float64Array(n);
    const minDsDayPrior = new Float64Array(n);
    const barsSinceHi = new Int32Array(n);
    const barsSinceLo = new Int32Array(n);
    const loBeforeHi = new Float64Array(n).fill(NaN);
    const negWaveBars = new Int32Array(n);
    const posWaveBars = new Int32Array(n);
    const minDs15 = new Float64Array(n);
    const maxDs15 = new Float64Array(n);
    const minHist10 = new Float64Array(n);
    const lowerWickRatio = new Float64Array(n);
    const bodyRatio = new Float64Array(n);
    const vwapReclaimCross = new Uint8Array(n);
    const histTurnUp = new Uint8Array(n);
    const vwapSlope10 = new Float64Array(n);
    const cAboveVwapFrac20 = new Float64Array(n).fill(0.5);
    const climaxBuyAbsorb = new Float64Array(n);

    let amihudHistSum = 0.0;
    let amihudHistCnt = 0;
    let curMaxZs = -1e18;
    let curMaxDs = -1e18;
    let curMinDs = 1e18;
    let hasDsPrior = false;
    let curHi5 = -1e18;
    let curLo5 = 1e18;
    let argHi = 0;
    let argLo = 0;
    let curLoBeforeHi = NaN;
    let hasHl = false;
    let curNegBars = 0;
    let curPosBars = 0;

    for (let i = 0; i < n; i++) {
      if (hasDsPrior) {
        maxZsDayPrior[i] = curMaxZs;
        maxDsDayPrior[i] = curMaxDs;
        minDsDayPrior[i] = curMinDs;
      }
      if (i >= 1) {
        let mn15 = 1e18;
        let mx15 = -1e18;
        let hasW15 = false;
        const loW15 = Math.max(0, i - 15);
        for (let k = loW15; k < i; k++) {
          if (validBar[k] && Number.isFinite(dsDay[k]!)) {
            if (dsDay[k]! < mn15) mn15 = dsDay[k]!;
            if (dsDay[k]! > mx15) mx15 = dsDay[k]!;
            hasW15 = true;
          }
        }
        if (hasW15) {
          minDs15[i] = mn15;
          maxDs15[i] = mx15;
        }
        let mh10 = 1e18;
        let hasH10 = false;
        const loH10 = Math.max(0, i - 10);
        for (let k = loH10; k < i; k++) {
          if (validBar[k] && Number.isFinite(histNorm[k]!)) {
            if (histNorm[k]! < mh10) mh10 = histNorm[k]!;
            hasH10 = true;
          }
        }
        if (hasH10) minHist10[i] = mh10;
      }

      if (!validBar[i]) {
        if (hasHl) {
          barsSinceHi[i] = i - argHi;
          barsSinceLo[i] = i - argLo;
          loBeforeHi[i] = curLoBeforeHi;
        }
        negWaveBars[i] = curNegBars;
        posWaveBars[i] = curPosBars;
        if (i > 0) cAboveVwapFrac20[i] = cAboveVwapFrac20[i - 1]!;
        continue;
      }

      const oi = o[i]!;
      const hi = h[i]!;
      const li = l[i]!;
      const ci = c[i]!;
      const vi = vShares[i]!;

      if (!hasHl) {
        hasHl = true;
        curLo5 = li;
        argLo = i;
        curHi5 = hi;
        argHi = i;
        curLoBeforeHi = li;
      } else {
        if (li < curLo5) {
          curLo5 = li;
          argLo = i;
        }
        if (hi > curHi5) {
          curHi5 = hi;
          argHi = i;
          curLoBeforeHi = curLo5;
        }
      }
      barsSinceHi[i] = i - argHi;
      barsSinceLo[i] = i - argLo;
      loBeforeHi[i] = curLoBeforeHi;

      if (Number.isFinite(dsDay[i]!)) {
        if (!hasDsPrior) {
          hasDsPrior = true;
          curMaxZs = zsDay[i]!;
          curMaxDs = dsDay[i]!;
          curMinDs = dsDay[i]!;
        } else {
          if (zsDay[i]! > curMaxZs) curMaxZs = zsDay[i]!;
          if (dsDay[i]! > curMaxDs) curMaxDs = dsDay[i]!;
          if (dsDay[i]! < curMinDs) curMinDs = dsDay[i]!;
        }
      }

      const rng = hi - li;
      if (rng > 1e-9) {
        lowerWickRatio[i] = (Math.min(oi, ci) - li) / rng;
        bodyRatio[i] = (ci - oi) / rng;
      }

      const hv = histArr[i]!;
      if (hv < 0.0) {
        curNegBars += 1;
        curPosBars = 0;
      } else if (hv > 0.0) {
        curPosBars += 1;
        curNegBars = 0;
      } else {
        curNegBars = 0;
        curPosBars = 0;
      }
      negWaveBars[i] = curNegBars;
      posWaveBars[i] = curPosBars;

      if (i >= 1 && validBar[i - 1] && hv > histArr[i - 1]!) {
        histTurnUp[i] = 1;
      }
      if (i >= 1 && Number.isFinite(dsDay[i]!) && Number.isFinite(dsDay[i - 1]!) && dsDay[i]! >= 0.0 && dsDay[i - 1]! < 0.0) {
        vwapReclaimCross[i] = 1;
      }

      if (runLen[i]! >= 6) {
        let svNet = 0.0;
        let svTot = 0.0;
        let amt5 = 0.0;
        for (let k = i - 4; k <= i; k++) {
          const sgn = c[k]! > c[k - 1]! ? 1.0 : (c[k]! < c[k - 1]! ? -1.0 : 0.0);
          svNet += sgn * vShares[k]!;
          svTot += vShares[k]!;
          amt5 += (Number.isFinite(aCny[k]!) && aCny[k]! > 0.0) ? aCny[k]! : (c[k]! * vShares[k]!);
        }
        if (svTot > 0.0) signedVolImb5[i] = svNet / svTot;
        if (amt5 > 0.0 && c[i - 5]! > 0.0) {
          const am5 = Math.abs(Math.log(ci / c[i - 5]!)) / (amt5 * 1e-6 + 1e-6);
          amihudHistSum += am5;
          amihudHistCnt += 1;
          const amMean = amihudHistSum / amihudHistCnt;
          if (amMean > 0.0) amihud5mRel[i] = am5 / amMean;
        }
      }

      const mv20I = meanV20[i]!;
      if (runLen[i]! >= 11 && Number.isFinite(mv20I) && mv20I > 0.0) {
        let upV = 0.0;
        let dnV = 0.0;
        for (let k = i - 9; k <= i; k++) {
          if (c[k]! > c[k - 1]!) upV += vShares[k]!;
          else if (c[k]! < c[k - 1]!) dnV += vShares[k]!;
        }
        upDownVolRatio10[i] = Math.log((upV + mv20I) / (dnV + mv20I));
      }
      if (Number.isFinite(mv20I) && mv20I > 0.0 && Number.isFinite(clv[i]!)) {
        climaxBuyAbsorb[i] = Math.log((vi + 1.0) / (mv20I + 1.0)) * clv[i]!;
      }

      const s30I = i < sig30.length ? sig30[i]! : NaN;
      if (
        i >= 10
        && Number.isFinite(vwapDay[i]!)
        && Number.isFinite(vwapDay[i - 10]!)
        && vwapDay[i - 10]! > 0.0
        && Number.isFinite(s30I)
        && s30I > 0.0
      ) {
        vwapSlope10[i] = (vwapDay[i]! / vwapDay[i - 10]! - 1.0) / s30I;
      }

      let cntV20 = 0;
      let cntAbv = 0;
      const loF20 = Math.max(0, i - 19);
      for (let k = loF20; k <= i; k++) {
        if (validBar[k] && Number.isFinite(dsDay[k]!)) {
          cntV20 += 1;
          if (dsDay[k]! >= 0.0) cntAbv += 1;
        }
      }
      if (cntV20 >= 5) cAboveVwapFrac20[i] = cntAbv / cntV20;
    }

    // 30 V6 Buy indicators
    const logCumAmtPerSlot = new Float64Array(n);
    const logAmtRoll20 = new Float64Array(n);
    const amtShockLog = new Float64Array(n);
    const amihud1mRel = new Float64Array(n).fill(1.0);
    const upperWickRatio = new Float64Array(n);
    const wickAsym = new Float64Array(n);
    const lowerWickMax3 = new Float64Array(n);
    const chopRngRatio = new Float64Array(n).fill(1.0);
    const rv5VsSig30 = new Float64Array(n).fill(1.0);
    const bvwapVsClose = new Float64Array(n);
    const clvChg1 = new Float64Array(n);
    const volSurge1Prev = new Float64Array(n);
    const volDecelAfterFlush = new Float64Array(n);
    const consecDownPrior = new Int32Array(n);
    const reboundFrom3BarLoSig1 = new Float64Array(n);
    const open10mRetSig30 = new Float64Array(n);
    const open10mRangeSig30 = new Float64Array(n);
    const reclaimFirstOpen = new Uint8Array(n);
    const vwapDaySlope5 = new Float64Array(n);
    const vwapDayAccel = new Float64Array(n);
    const vwapSessSlope5 = new Float64Array(n);
    const vwapSessSlope10 = new Float64Array(n);
    const vwapR30Slope5 = new Float64Array(n);
    const dsDaySlope5 = new Float64Array(n);
    const cAboveVwapFrac10 = new Float64Array(n).fill(0.5);
    const hiRoll30Prior = new Float64Array(n).fill(NaN);
    const loRoll30Prior = new Float64Array(n).fill(NaN);
    const difSlope3 = new Float64Array(n);
    const histSlope2 = new Float64Array(n);
    const macdGoldenCross = new Uint8Array(n);

    const pvArr = new Float64Array(n);
    let cumAmt = 0.0;
    let validCnt = 0;
    let amihud1Sum = 0.0;
    let amihud1Cnt = 0;
    let consecDn = 0;
    let hasFirstOpen = false;
    let firstOpenPx = NaN;
    let open10Hi = -1e18;
    let open10Lo = 1e18;
    let open10LastC = NaN;
    let hasOpen10 = false;
    let dayDippedBelowOpen = false;

    for (let i = 0; i < n; i++) {
      if (i === 120) consecDn = 0;
      const sessStart = i < 120 ? 0 : 120;

      if (i >= 1) {
        let h30 = -1e18;
        let l30 = 1e18;
        let has30 = false;
        const loR30 = Math.max(0, i - 30);
        for (let k = loR30; k < i; k++) {
          if (validBar[k]) {
            if (h[k]! > h30) h30 = h[k]!;
            if (l[k]! < l30) l30 = l[k]!;
            has30 = true;
          }
        }
        if (has30) {
          hiRoll30Prior[i] = h30;
          loRoll30Prior[i] = l30;
        }
      }
      consecDownPrior[i] = consecDn;

      if (!validBar[i]) {
        consecDn = 0;
        if (i > 0) {
          logCumAmtPerSlot[i] = logCumAmtPerSlot[i - 1]!;
          logAmtRoll20[i] = logAmtRoll20[i - 1]!;
          open10mRetSig30[i] = open10mRetSig30[i - 1]!;
          open10mRangeSig30[i] = open10mRangeSig30[i - 1]!;
          cAboveVwapFrac10[i] = cAboveVwapFrac10[i - 1]!;
        }
        continue;
      }

      const oi = o[i]!;
      const hi = h[i]!;
      const li = l[i]!;
      const ci = c[i]!;
      const vi = vShares[i]!;
      const ai = aCny[i]!;
      const pvI = (Number.isFinite(ai) && ai > 0.0) ? ai : (((hi + li + ci) / 3.0) * vi);
      pvArr[i] = pvI;
      cumAmt += pvI;
      validCnt += 1;

      if (!hasFirstOpen) {
        hasFirstOpen = true;
        firstOpenPx = oi;
      }
      if (ci < firstOpenPx) dayDippedBelowOpen = true;

      if (i <= 9) {
        if (hi > open10Hi) open10Hi = hi;
        if (li < open10Lo) open10Lo = li;
        open10LastC = ci;
        hasOpen10 = true;
      }

      const s1Safe = Math.max(sigma1m[i]!, 1e-4);
      const s30I = (i < sig30.length && Number.isFinite(sig30[i]!)) ? sig30[i]! : 0.0080;
      const s30Safe = Math.max(s30I, 1e-4);

      if (hasOpen10 && hasFirstOpen && firstOpenPx > 0.0) {
        open10mRetSig30[i] = (open10LastC / firstOpenPx - 1.0) / s30Safe;
        open10mRangeSig30[i] = (open10Hi - open10Lo) / (firstOpenPx * s30Safe);
      }
      if (hasFirstOpen && ci >= firstOpenPx && dayDippedBelowOpen) {
        reclaimFirstOpen[i] = 1;
      }

      logCumAmtPerSlot[i] = Math.log(Math.max(cumAmt / (i + 1), 1.0));

      let sa = 0.0;
      let ca = 0;
      const loA20 = Math.max(0, i - 20);
      for (let k = loA20; k < i; k++) {
        if (validBar[k]) {
          sa += pvArr[k]!;
          ca += 1;
        }
      }
      const meanAmt20 = ca >= 5 ? (sa / ca) : (cumAmt / validCnt);
      logAmtRoll20[i] = Math.log(Math.max(meanAmt20, 1.0));
      amtShockLog[i] = Math.log((pvI + 1.0) / (meanAmt20 + 1.0));

      if (runLen[i]! >= 2 && i !== 120 && c[i - 1]! > 0.0 && pvI > 0.0) {
        const am1 = Math.abs(Math.log(ci / c[i - 1]!)) / (pvI * 1e-6 + 1e-6);
        amihud1Sum += am1;
        amihud1Cnt += 1;
        const am1Mean = amihud1Sum / amihud1Cnt;
        if (am1Mean > 0.0) amihud1mRel[i] = am1 / am1Mean;
      }

      const rng = hi - li;
      if (rng > 1e-9) {
        upperWickRatio[i] = (hi - Math.max(oi, ci)) / rng;
        wickAsym[i] = lowerWickRatio[i]! - upperWickRatio[i]!;
      }
      if (Number.isFinite(barVwapPos[i]!) && Number.isFinite(clv[i]!)) {
        bvwapVsClose[i] = barVwapPos[i]! - clv[i]!;
      }
      let lwMax = 0.0;
      const loLw3 = Math.max(sessStart, i - 2);
      for (let k = loLw3; k <= i; k++) {
        if (validBar[k] && lowerWickRatio[k]! > lwMax) lwMax = lowerWickRatio[k]!;
      }
      lowerWickMax3[i] = lwMax;

      let rSum = 0.0;
      let rCnt = 0;
      const loChop = Math.max(0, i - 9);
      for (let k = loChop; k <= i; k++) {
        if (validBar[k]) {
          rSum += h[k]! - l[k]!;
          rCnt += 1;
        }
      }
      if (rCnt >= 3 && ci > 0.0) {
        chopRngRatio[i] = (rSum / rCnt) / (ci * s1Safe);
      }

      if (runLen[i]! >= 6) {
        let sq5 = 0.0;
        for (let k = i - 4; k <= i; k++) {
          if (c[k - 1]! > 0.0) {
            const lr = Math.log(c[k]! / c[k - 1]!);
            sq5 += lr * lr;
          }
        }
        rv5VsSig30[i] = Math.sqrt((sq5 / 5.0) * 30.0) / s30Safe;
      }

      if (runLen[i]! >= 2 && i !== 120) {
        if (Number.isFinite(clv[i]!) && Number.isFinite(clv[i - 1]!)) {
          clvChg1[i] = clv[i]! - clv[i - 1]!;
        }
        volSurge1Prev[i] = Math.log((vi + 1.0) / (vShares[i - 1]! + 1.0));
        if (runLen[i]! >= 3 && c[i - 2]! > 0.0) {
          const prevDropSig1 = Math.max(-Math.log(c[i - 1]! / c[i - 2]!) / s1Safe, 0.0);
          if (prevDropSig1 > 0.0) {
            volDecelAfterFlush[i] = Math.log((vShares[i - 1]! + 1.0) / (vi + 1.0)) * prevDropSig1;
          }
        }
      }

      let lo3 = 1e18;
      let has3 = false;
      const loRb3 = Math.max(sessStart, i - 2);
      for (let k = loRb3; k <= i; k++) {
        if (validBar[k]) {
          if (l[k]! < lo3) lo3 = l[k]!;
          has3 = true;
        }
      }
      if (has3 && ci > 0.0) {
        reboundFrom3BarLoSig1[i] = (ci - lo3) / (ci * s1Safe);
      }

      if (runLen[i]! >= 2 && i !== 120) {
        consecDn = ci < c[i - 1]! ? consecDn + 1 : 0;
      } else {
        consecDn = 0;
      }

      if (i >= 5 && Number.isFinite(vwapDay[i]!) && Number.isFinite(vwapDay[i - 5]!) && vwapDay[i - 5]! > 0.0) {
        vwapDaySlope5[i] = (vwapDay[i]! / vwapDay[i - 5]! - 1.0) / s30Safe;
      }
      if (i >= 10 && Number.isFinite(vwapDay[i - 5]!) && Number.isFinite(vwapDay[i - 10]!) && vwapDay[i - 10]! > 0.0) {
        vwapDayAccel[i] = vwapDaySlope5[i]! - vwapDaySlope5[i - 5]!;
      }
      if (i - sessStart >= 5 && Number.isFinite(vwapSess[i]!) && Number.isFinite(vwapSess[i - 5]!) && vwapSess[i - 5]! > 0.0) {
        vwapSessSlope5[i] = (vwapSess[i]! / vwapSess[i - 5]! - 1.0) / s30Safe;
      }
      if (i - sessStart >= 5 && Number.isFinite(vwapRoll30Clean[i]!) && Number.isFinite(vwapRoll30Clean[i - 5]!) && vwapRoll30Clean[i - 5]! > 0.0) {
        vwapR30Slope5[i] = (vwapRoll30Clean[i]! / vwapRoll30Clean[i - 5]! - 1.0) / s30Safe;
      }
      if (i - sessStart >= 10 && Number.isFinite(vwapSess[i]!) && Number.isFinite(vwapSess[i - 10]!) && vwapSess[i - 10]! > 0.0) {
        vwapSessSlope10[i] = (vwapSess[i]! / vwapSess[i - 10]! - 1.0) / s30Safe;
      }
      if (i >= 5 && Number.isFinite(dsDay[i]!) && Number.isFinite(dsDay[i - 5]!)) {
        dsDaySlope5[i] = (dsDay[i]! - dsDay[i - 5]!) / s30Safe;
      }

      let cntV10 = 0;
      let cntAbv10 = 0;
      const loF10 = Math.max(0, i - 9);
      for (let k = loF10; k <= i; k++) {
        if (validBar[k] && Number.isFinite(dsDay[k]!)) {
          cntV10 += 1;
          if (dsDay[k]! >= 0.0) cntAbv10 += 1;
        }
      }
      if (cntV10 >= 3) cAboveVwapFrac10[i] = cntAbv10 / cntV10;

      if (i >= 3 && validBar[i - 3]) difSlope3[i] = difNorm[i]! - difNorm[i - 3]!;
      if (i >= 2 && validBar[i - 2]) histSlope2[i] = histNorm[i]! - histNorm[i - 2]!;
      if (i >= 1 && validBar[i - 1] && histNorm[i]! > 0.0 && histNorm[i - 1]! <= 0.0) {
        macdGoldenCross[i] = 1;
      }
    }

    v6Ind = {
      vwapDay,
      vwapSess,
      vwapRoll30Clean,
      sigma1m,
      atr14,
      meanV20,
      validBar,
      runLen,
      posRange,
      er25,
      clv,
      barVwapPos,
      dsDay,
      zsDay,
      deltaDs,
      difNorm,
      deaArr,
      histNorm,
      aboveZero,
      histShrink2,
      volRatio5_20,
      volContractFlag,
      distToHiPrior,
      hiDay,
      loDay,
      loPrior,
      hiRoll60Prior,
      loRoll60Prior,
      greenShrink2,
      bullDivRatio,
      bullAreaDecay,
      higherLowSupport,
      signedVolImb5,
      amihud5mRel,
      upDownVolRatio10,
      maxZsDayPrior,
      maxDsDayPrior,
      minDsDayPrior,
      barsSinceHi,
      barsSinceLo,
      loBeforeHi,
      negWaveBars,
      posWaveBars,
      minDs15,
      maxDs15,
      minHist10,
      lowerWickRatio,
      bodyRatio,
      vwapReclaimCross,
      histTurnUp,
      vwapSlope10,
      cAboveVwapFrac20,
      climaxBuyAbsorb,
      logCumAmtPerSlot,
      logAmtRoll20,
      amtShockLog,
      amihud1mRel,
      upperWickRatio,
      wickAsym,
      lowerWickMax3,
      chopRngRatio,
      rv5VsSig30,
      bvwapVsClose,
      clvChg1,
      volSurge1Prev,
      volDecelAfterFlush,
      consecDownPrior,
      reboundFrom3BarLoSig1,
      open10mRetSig30,
      open10mRangeSig30,
      reclaimFirstOpen,
      vwapDaySlope5,
      vwapDayAccel,
      vwapSessSlope5,
      vwapSessSlope10,
      vwapR30Slope5,
      dsDaySlope5,
      cAboveVwapFrac10,
      hiRoll30Prior,
      loRoll30Prior,
      difSlope3,
      histSlope2,
      macdGoldenCross,
    };
  }

  const usePc = !exDateJumpDetected && Number.isFinite(prevClose) && prevClose > 0.0;
  const refPx = usePc ? prevClose : firstOpen;
  let prevHiVal = 0.0;
  let prev48Summary: Prev48Summary | null = null;
  if (usePrevPrior && !exDateJumpDetected && prev48 !== null) {
    prevHiVal = -Infinity;
    for (let k = 0; k < prev48.length; k++) {
      if (prev48[k]! > prevHiVal) prevHiVal = prev48[k]!;
    }
    if (buyActive && prev48.length === 48) {
      prev48Summary = summarizePrev48(prev48);
    }
  }

  const buyPoolOk = !buyV7Active
    || !(bpV7?.requireLayer1Pool ?? true)
    || Boolean(options.layer1Context?.in_layer1_pool);
  const v7Ind = (buyV7Active && v6Ind && buyPoolOk)
    ? computeV7BuyIndicators(n, h, l, c, vShares, sig30, histArr, v6Ind)
    : null;
  const preL1Vec = (buyV7Active && buyPoolOk) ? encodeLayer1Features(options.layer1Context) : null;
  const l2Series = (buyV7Active && buyPoolOk)
    ? computeLayer2StockSeries(
      n,
      c,
      vShares,
      prevClose,
      getBoardFromSymbol(input.symbol),
      options.layer2BreadthSlots,
      exDateJumpDetected,
    )
    : null;

  const bpBuy = buyV7Active ? bpV7 : bpV6;
  const sStartI = Math.max(model.policy.startSlot, 10);
  const sEndI = Math.min(model.policy.endSlot, n - 1);
  const bStartI = buyActive && bpBuy ? Math.max(bpBuy.startSlot, 10) : sStartI;
  const bEndI = buyActive && bpBuy ? Math.min(Math.max(bpBuy.endSlot, bpBuy.endSlotPm), n - 1) : sEndI;
  const loopStart = buyActive ? Math.min(sStartI, bStartI) : sStartI;
  const loopEnd = buyActive ? Math.max(sEndI, bEndI) : sEndI;
  const limScale = model.policy.boardScaledPrefilter ? (boardLim / 0.10) : 1.0;
  const isStarSym = model.exDateJumpGuard.starPrefix.some(p => code6.startsWith(p));
  const isChinextSym = model.exDateJumpGuard.chinextPrefix.some(p => code6.startsWith(p));
  const buyFeatVec = buyV7Active
    ? new Float64Array(AI_T_M2_V7_BUY_FEATURE_NAMES.length)
    : buyV6Active
      ? new Float64Array(AI_T_M2_V6_BUY_FEATURE_NAMES.length)
      : new Float64Array(0);

  const points: AiTM2Point[] = [];
  let sellCnt = 0;
  let buyCnt = 0;
  let lastSellI = -999;
  let lastSellPx = 0.0;
  let lastBuyI = -999;

  for (let i = loopStart; i <= loopEnd; i++) {
    if (model.policy.lunchGuardSlots.has(i)) continue;
    if (!validBar[i] || runLen[i]! < model.ruleParameters.minRunLen || zeroVolRat20[i]! > model.ruleParameters.maxZeroVolRatio20) continue;
    const mv20 = meanV20[i]!;
    if (!(Number.isFinite(mv20) && mv20 > 0.0)) continue;
    const ci = c[i]!;
    const dayRet = ci / refPx - 1.0;
    if (Math.abs(dayRet) >= (boardLim - model.ruleParameters.limitMargin)) continue;

    const isPm = i >= 120;
    const priorSellI = lastSellI;
    const priorSellPx = lastSellPx;

    // 1. SELL branch (bit-for-bit V4 Sell invariant)
    const sp = model.ruleParameters.sellPrefilter;
    const cPrev = c[i - 1]!;
    const confirmSellOk = ci < cPrev && (
      sp.confirmMode === '1bar'
      || (Boolean(validBar[i - 1]) && h[i]! <= h[i - 1]! && ci < o[i]!)
    );
    if (
      model.policy.sellEnabled
      && i >= sStartI && i <= sEndI
      && sig30[i]! >= model.ruleParameters.sig30Floor
      && sellCnt < model.policy.maxPerSidePerStockDay
      && (i - lastSellI) >= model.policy.cooldownMinutes
      && confirmSellOk
    ) {
      const erV = Number.isFinite(er25[i]!) ? er25[i]! : 0.5;
      const s1I = sigma1m[i]!;
      const sbS = Math.max(s1I * 5.0, 0.0040);
      const sbR30 = Math.max(s1I * Math.sqrt(15.0), 0.0040);
      const dsP = Number.isFinite(vwapSess[i - 1]!) ? (cPrev / vwapSess[i - 1]! - 1.0) : 0.0;
      const dr30P = Number.isFinite(vwapRoll30Clean[i - 1]!) ? (cPrev / vwapRoll30Clean[i - 1]! - 1.0) : 0.0;
      const zsP = dsP / sbS;
      const zr30P = dr30P / sbR30;
      const sErCap = isPm ? sp.er25MaxPm : sp.er25MaxAm;

      if (
        (dsP / limScale) >= sp.dsPrevMin
        && (dr30P / limScale) >= sp.dr30PrevMin
        && zsP >= sp.zsPrevMin
        && zr30P >= sp.zr30PrevMin
        && erV <= sErCap
      ) {
        const vetoJustBroke = sp.vetoJustBrokeHiNoDiv && justBrokeHi[i] === 1 && bearDivRatio[i]! <= 0.0 && climaxStallSell[i]! <= 0.5;
        const vetoVolRatio = sp.maxVolRatio520NoDiv < 900.0 && volRatio5_20[i]! > sp.maxVolRatio520NoDiv && bearDivRatio[i]! <= 0.0 && climaxStallSell[i]! <= 0.5;
        if (!vetoJustBroke && !vetoVolRatio) {
          const s1P = sigma1m[i - 1]!;
          const v5P = Math.log(cPrev / c[i - 6]!) / Math.max(s1P * Math.sqrt(5.0), 1e-4);
          const v10P = runLen[i]! >= 12
            ? Math.log(cPrev / c[i - 11]!) / Math.max(s1P * Math.sqrt(10.0), 1e-4)
            : v5P;
          const vrLog = Math.log((vShares[i]! + 1.0) / (mv20 + 1.0));
          const atrRel = Number.isFinite(atr14[i]!) ? (atr14[i]! / ci) / Math.max(s1I, 1e-4) : 1.0;

          const dsDayI = Number.isFinite(dsDay[i]!) ? dsDay[i]! : 0.0;
          const vr520I = volRatio5_20[i]!;
          const vr520Log = Math.log(Math.max(vr520I, 1e-4));
          const hasPrev48 = (usePrevPrior && !exDateJumpDetected && prevHiVal > 0.0) ? 1.0 : 0.0;
          const s30I = i < sig30.length && Number.isFinite(sig30[i]!) ? sig30[i]! : 0.0;
          const distPrevHi = (hasPrev48 > 0.5 && s30I > 0.0) ? ((ci - prevHiVal) / (ci * s30I)) : 0.0;
          const biasShrink = (Math.max(dsDayI / limScale, 0.0) * 100.0) * Math.max(1.0 - vr520I, 0.0);

          const rawFeatures = [
            dsP * 100.0 / limScale,
            dr30P * 100.0 / limScale,
            zsP,
            zr30P,
            v5P,
            v10P,
            erV,
            posRange[i]!,
            clv[i]!,
            barVwapPos[i]!,
            vrLog,
            atrRel,
            dsDayI * 100.0 / limScale,
            zsDay[i]!,
            deltaDs[i]! * 100.0 / limScale,
            difNorm[i]!,
            histNorm[i]!,
            aboveZero[i]!,
            histShrink2[i]!,
            bearDivRatio[i]!,
            bearAreaDecay[i]!,
            vr520Log,
            volContractFlag[i]!,
            biasShrink,
            climaxStallSell[i]!,
            distToHiPrior[i]!,
            justBrokeHi[i]!,
            distPrevHi,
            hasPrev48,
            isPm ? 1.0 : 0.0,
          ];

          const clip = model.gate.featureClip;
          let dot = 0.0;
          for (let j = 0; j < rawFeatures.length; j++) {
            let x = rawFeatures[j]!;
            if (Number.isNaN(x)) x = 0.0;
            else if (x > clip) x = clip;
            else if (x < -clip) x = -clip;
            dot += model.gate.weightsSell[j]! * ((x - model.gate.mean[j]!) / model.gate.scale[j]!);
          }
          const logit = dot + model.gate.biasSell;
          const pWin = 1.0 / (1.0 + Math.exp(-Math.max(Math.min(logit, 30.0), -30.0)));
          const thrS = isPm ? model.gate.thresholdSellPm : model.gate.thresholdSellAm;
          if (pWin >= thrS) {
            const qSell = pWin - thrS;
            const [pd, pf, pu] = evalPiecewiseClamped(qSell, model.sellCalibrationKnots);
            const timestamp = aiTM2CompletedEndMs(input.tradeDate, i);
            const reasons: string[] = ['VWAP_EXHAUSTION_SPIKE'];
            if (bearDivRatio[i]! > 0.0 || histShrink2[i] === 1) reasons.push('MACDFS_TOP_DIVERGENCE');
            if (volContractFlag[i] === 1) reasons.push('VWAP_DEVIATION_VOL_SHRINK');
            if (Math.abs(distToHiPrior[i]!) <= 0.6 && Number.isFinite(hiPrior[i]!)) reasons.push('PRIOR_HIGH_REJECTION');
            reasons.push(sp.confirmMode === '2bar' ? 'TWO_BAR_REJECTION' : 'ONE_BAR_REJECTION');

            points.push({
              id: `${AI_T_M2_REVISION}:${model.bundleSha256.slice(0, 16)}:${input.symbol}:${input.tradeDate}:${timestamp}:sell`,
              side: 'sell',
              originSlot: i,
              timestamp,
              availableTimestamp: timestamp + 60_000,
              time: SLOT_TIME_STRS[i]!,
              price: ci,
              conviction: qSell,
              probability: pd,
              probabilityUp: pu,
              probabilityDown: pd,
              probabilityFlat: pf,
              score: pd * 100.0,
              horizonMinutes: 30,
              horizonTradingMinutes: 30,
              reasons,
            });
            sellCnt += 1;
            lastSellI = i;
            lastSellPx = ci;
          }
        }
      }
    }

    // 2. BUY branch (strictly same-bar independent: reads ONLY priorSellI < i)
    if (
      buyV7Active && bpV7 && v6Ind && v7Ind && l2Series && preL1Vec && buyPoolOk
      && model.buyGate.modelFamily === 'gbdt_compact_v6'
      && i >= bStartI && i <= bEndI
      && buyCnt < bpV7.maxPerSidePerStockDay
      && (i - lastBuyI) >= bpV7.cooldownMinutes
    ) {
      const l2Vec = encodeLayer2SlotFeatures(i, l2Series, exDateJumpDetected);
      const [bpOk, l2Delta] = checkBuyPrefilterV7(
        bpV7,
        i,
        v6Ind,
        v7Ind,
        c,
        sig30,
        limScale,
        s1Prev,
        prev48Summary,
        isStarSym,
        priorSellI,
        priorSellPx,
        exDateJumpDetected,
        buyPoolOk,
        l2Vec,
      );
      if (bpOk) {
        extractV7BuySlotFeatures(
          buyFeatVec,
          i,
          v6Ind,
          v7Ind,
          h,
          l,
          c,
          vShares,
          sig30,
          firstOpen,
          limScale,
          s1Prev,
          prev48Summary,
          priorSellI,
          priorSellPx,
          isStarSym,
          isChinextSym,
          exDateJumpDetected,
          preL1Vec,
          l2Vec,
          options.layer1Context,
        );
        const pBuy = evalGbdtCompactV6(model.buyGate, buyFeatVec, isPm);
        let thrB = (isPm ? model.buyGate.thresholdBuyPm : model.buyGate.thresholdBuyAm)
          + l2Delta
          + (isStarSym ? model.buyGate.thresholdBuyStarBump : 0.0);
        if (isStarSym && model.buyGate.thresholdBuyStar > -1e17) {
          thrB = Math.max(thrB, model.buyGate.thresholdBuyStar + l2Delta);
        }
        if (pBuy >= thrB) {
          const qBuy = pBuy - thrB;
          const [pd, pf, pu] = evalPiecewiseClamped(qBuy, model.buyCalibrationKnots);
          const timestamp = aiTM2CompletedEndMs(input.tradeDate, i);
          const reasons: string[] = [];
          if (buyFeatVec[206]! > 0.5 || buyFeatVec[61]! > 0.5) reasons.push('REVERSE_T_BUYBACK');
          if (buyFeatVec[199]! > 0.5) reasons.push('N_PATTERN_ABOVE_VWAP');
          if (buyFeatVec[201]! > 0.5) reasons.push('W_BOTTOM_MACD_CONTRACTION');
          if (buyFeatVec[203]! > 0.5) reasons.push('CONSOLIDATION_BREAKOUT');
          if (buyFeatVec[205]! > 0.5) reasons.push('ANTI_DROP_ALPHA_REVERSAL');
          if (reasons.length === 0) {
            if (buyFeatVec[14]! > 0.5 || (buyFeatVec[0]! >= 0.0 && buyFeatVec[17]! < 0.0)) {
              reasons.push('VWAP_RECLAIM_PULLBACK');
            } else if (buyFeatVec[0]! >= 0.0) {
              reasons.push('INTRADAY_TREND_PULLBACK');
            } else {
              reasons.push('VWAP_EXHAUSTION_DIP');
            }
          }
          if (bullDivRatio[i]! > 0.0 || greenShrink2[i] === 1) reasons.push('MACDFS_BULL_DIVERGENCE');
          if (higherLowSupport[i] === 1 || buyFeatVec[185]! >= 1.0) reasons.push('HIGHER_LOW_STABILIZATION');
          if (buyFeatVec[49]! > 0.3 || buyFeatVec[42]! > 0.2) reasons.push('VOLUME_ABSORPTION');

          points.push({
            id: `${AI_T_M2_REVISION}:${model.bundleSha256.slice(0, 16)}:${input.symbol}:${input.tradeDate}:${timestamp}:buy`,
            side: 'buy',
            originSlot: i,
            timestamp,
            availableTimestamp: timestamp + 60_000,
            time: SLOT_TIME_STRS[i]!,
            price: ci,
            conviction: qBuy,
            probability: pu,
            probabilityUp: pu,
            probabilityDown: pd,
            probabilityFlat: pf,
            score: pu * 100.0,
            horizonMinutes: 30,
            horizonTradingMinutes: 30,
            reasons,
          });
          buyCnt += 1;
          lastBuyI = i;
        }
      }
    } else if (
      buyV6Active && bpV6 && v6Ind && model.buyGate.modelFamily === 'gbdt_compact_v6'
      && i >= bStartI && i <= bEndI
      && buyCnt < bpV6.maxPerSidePerStockDay
      && (i - lastBuyI) >= bpV6.cooldownMinutes
      && checkBuyPrefilterV6(
        bpV6,
        i,
        v6Ind,
        o,
        l,
        c,
        sig30,
        firstOpen,
        limScale,
        s1Prev,
        prev48Summary,
        isStarSym,
        priorSellI,
        priorSellPx,
      )
    ) {
      extractV6BuySlotFeatures(
        buyFeatVec,
        i,
        v6Ind,
        h,
        l,
        c,
        vShares,
        sig30,
        firstOpen,
        limScale,
        s1Prev,
        prev48Summary,
        priorSellI,
        priorSellPx,
        isStarSym,
        isChinextSym,
      );
      const pBuy = evalGbdtCompactV6(model.buyGate, buyFeatVec);
      let thrB = isPm ? model.buyGate.thresholdBuyPm : model.buyGate.thresholdBuyAm;
      if (isStarSym && model.buyGate.thresholdBuyStar > -1e17) {
        thrB = Math.max(thrB, model.buyGate.thresholdBuyStar);
      }
      if (pBuy >= thrB) {
        const qBuy = pBuy - thrB;
        const [pd, pf, pu] = evalPiecewiseClamped(qBuy, model.buyCalibrationKnots);
        const timestamp = aiTM2CompletedEndMs(input.tradeDate, i);
        const reasons: string[] = [];
        if (buyFeatVec[61]! > 0.5) reasons.push('REVERSE_T_BUYBACK');
        if (buyFeatVec[14]! > 0.5 || (buyFeatVec[0]! >= 0.0 && buyFeatVec[17]! < 0.0)) {
          reasons.push('VWAP_RECLAIM_PULLBACK');
        } else if (buyFeatVec[0]! >= 0.0) {
          reasons.push('INTRADAY_TREND_PULLBACK');
        } else {
          reasons.push('VWAP_EXHAUSTION_DIP');
        }
        if (bullDivRatio[i]! > 0.0 || greenShrink2[i] === 1) reasons.push('MACDFS_BULL_DIVERGENCE');
        if (higherLowSupport[i] === 1) reasons.push('HIGHER_LOW_STABILIZATION');
        if (buyFeatVec[49]! > 0.3 || buyFeatVec[42]! > 0.2) reasons.push('VOLUME_ABSORPTION');

        points.push({
          id: `${AI_T_M2_REVISION}:${model.bundleSha256.slice(0, 16)}:${input.symbol}:${input.tradeDate}:${timestamp}:buy`,
          side: 'buy',
          originSlot: i,
          timestamp,
          availableTimestamp: timestamp + 60_000,
          time: SLOT_TIME_STRS[i]!,
          price: ci,
          conviction: qBuy,
          probability: pu,
          probabilityUp: pu,
          probabilityDown: pd,
          probabilityFlat: pf,
          score: pu * 100.0,
          horizonMinutes: 30,
          horizonTradingMinutes: 30,
          reasons,
        });
        buyCnt += 1;
        lastBuyI = i;
      }
    }
  }

  return {
    ...commonHeader,
    status: 'REFERENCE',
    points,
    reasonCodes: [
      ...(usePrevPrior ? [] : ['PREVIOUS_PRICE_SOURCE_UNAVAILABLE']),
      ...(exDateJumpDetected ? ['EX_DATE_JUMP_DETECTED'] : []),
      ...(points.length ? [algoReasonCode] : ['NO_M2_POINT']),
    ],
    dataBarTimestamp: frontier,
    completedFrontierTimestamp: frontier,
    exDateJumpDetected,
    warmupUsed: usePrevPrior,
    warmup: warmupBlock,
  };
}
