"""Causal V7 3-Layer Dual-Side Engine: Bit-for-bit V4 Sell invariance + 3-Layer (Pool/Daily-K/DNA + Market Regime + Intraday Morphology) Buy."""
import json
import math
from pathlib import Path
from numba import njit
import numpy as np

from .common import (
    DEFAULT_ASSET_DIR,
    SignalEvent,
    causal_sigma_30m_series_dyn,
    check_ex_date_jump,
    is_star_symbol,
)
from .indicators_v4 import sigma_1m_prev_from_prev48
from .indicators_v7 import compute_v7_indicators_dict
from .features_v4_v6 import (
    LGB_ZERO_THRESHOLD,
    V6_BUY_FEATS,
    _MISSING_TYPE_TO_CODE,
    _eval_piecewise_clamped,
    check_confirmation,
    eval_gbdt_compact,
    eval_gbdt_compact_v6,
    extract_v4_slot_features,
    extract_v6_buy_slot_features,
)


@njit(cache=True)
def _eval_lgbm_flat_nb(
    roots: np.ndarray,
    f_idx: np.ndarray,
    thr: np.ndarray,
    lc: np.ndarray,
    rc: np.ndarray,
    dl: np.ndarray,
    lv: np.ndarray,
    mt: np.ndarray,
    base_score: float,
    is_sigmoid: bool,
    x_vec: np.ndarray,
) -> float:
    raw = base_score
    for t in range(len(roots)):
        node = roots[t]
        while True:
            f = f_idx[node]
            if f < 0:
                raw += lv[node]
                break
            v = x_vec[f]
            m = mt[node]
            if m == 0:
                if math.isnan(v) or abs(v) <= LGB_ZERO_THRESHOLD:
                    v = 0.0
                node = lc[node] if v <= thr[node] else rc[node]
            elif m == 1:
                if math.isnan(v) or abs(v) <= LGB_ZERO_THRESHOLD:
                    node = lc[node] if dl[node] else rc[node]
                else:
                    node = lc[node] if v <= thr[node] else rc[node]
            else:
                if math.isnan(v):
                    node = lc[node] if dl[node] else rc[node]
                else:
                    node = lc[node] if v <= thr[node] else rc[node]
    if is_sigmoid:
        if raw > 30.0:
            raw = 30.0
        elif raw < -30.0:
            raw = -30.0
        return 1.0 / (1.0 + math.exp(-raw))
    return raw


def _compile_lgbm_component(comp: dict) -> tuple | None:
    if comp.get("engine", "lgbm") != "lgbm":
        return None
    trees = comp["trees"]
    default_mt = _MISSING_TYPE_TO_CODE.get(str(comp.get("missingType", "None")), 0)
    roots = []
    f_list, thr_list, lc_list, rc_list, dl_list, lv_list, mt_list = [], [], [], [], [], [], []
    offset = 0
    for tr in trees:
        roots.append(offset)
        n_nodes = len(tr["featureIdx"])
        f_list.extend(tr["featureIdx"])
        thr_list.extend(tr["threshold"])
        lc_list.extend([x + offset if x >= 0 else -1 for x in tr["leftChild"]])
        rc_list.extend([x + offset if x >= 0 else -1 for x in tr["rightChild"]])
        dl_list.extend(tr["defaultLeft"])
        lv_list.extend(tr["leafValue"])
        if "missingType" in tr and tr["missingType"] is not None:
            mt_list.extend(tr["missingType"])
        else:
            mt_list.extend([default_mt] * n_nodes)
        offset += n_nodes
    return (
        np.array(roots, dtype=np.int32),
        np.array(f_list, dtype=np.int32),
        np.array(thr_list, dtype=np.float64),
        np.array(lc_list, dtype=np.int32),
        np.array(rc_list, dtype=np.int32),
        np.array(dl_list, dtype=np.int8),
        np.array(lv_list, dtype=np.float64),
        np.array(mt_list, dtype=np.int8),
        float(comp.get("baseScore", 0.0)),
        str(comp.get("outputMode", "sigmoid")) == "sigmoid",
        float(comp.get("weight", 1.0)),
    )


V7_FROZEN_DIR = DEFAULT_ASSET_DIR

V7_LAYER1_FEATS = [
    # Availability & pool flag (2)
    "l1_available",
    "in_layer1_pool",
    # Multi-day MA & trend position (6)
    "l1_dist_ma5",
    "l1_dist_ma10",
    "l1_dist_ma20",
    "l1_ma5_slope_3d",
    "l1_ma10_slope_5d",
    "l1_ma_align_score",
    # Pullback & S/R (9)
    "l1_pullback_days_from_hi5",
    "l1_pullback_days_from_hi20",
    "l1_dd_from_hi5",
    "l1_dd_from_hi20",
    "l1_pos_in_20d_range_c",
    "l1_dist_to_lo5",
    "l1_dist_to_hi5",
    "l1_dist_to_lo20",
    "l1_dist_to_hi20",
    # Multi-day return, vol & market-relative (12)
    "l1_ret_1d_t1",
    "l1_ret_3d",
    "l1_ret_5d",
    "l1_amp_4d_mean",
    "l1_amp_20d_mean",
    "l1_amp_ratio_4_20_c",
    "l1_vol_ratio_5_20_log",
    "l1_up_down_vol_ratio_10d",
    "l1_log_med_amt_20d_c",
    "l1_rel_amt_vs_mkt_log",
    "l1_rel_amp_vs_mkt_c",
    "l1_layer1_rel_score_c",
    # Prior 1-4d intraday DNA summary (10)
    "l1_dna_days_used",
    "l1_dna_swing_cnt_mean",
    "l1_dna_swing_cnt_min",
    "l1_dna_chop_ratio_mean",
    "l1_dna_vwap_cross_cnt_mean",
    "l1_dna_dd_recovery_cnt_mean",
    "l1_dna_vwap_osc_amp_mean",
    "l1_dna_vwap_osc_amp_min",
    "l1_dna_er_day_mean_c",
    "l1_dna_t1_swing_ratio_c",
]

V7_LAYER2_FEATS = [
    "l2_available",
    "l2_mkt_ret_eq",
    "l2_mkt_med_ret",
    "l2_mkt_up_ratio_c",
    "l2_mkt_lu_ld_ratio",
    "l2_mkt_slope_15m",
    "l2_mkt_slope_30m",
    "l2_board_ret",
    "l2_panic_dive_flag",
    "l2_mkt_regime_score",
    "l2_stock_alpha_vs_mkt",
    "l2_stock_alpha_vs_board",
    "l2_alpha_15m",
    "l2_alpha_30m",
    "l2_anti_drop_strength",
]

V7_LAYER3_FEATS = [
    "v7_wave_cnt_causal",
    "v7_peak_cnt_causal",
    "v7_trough_cnt_causal",
    "v7_higher_low_seq_cnt",
    "v7_zig_dir_causal",
    "v7_dist_last_trough_sig30",
    "v7_bars_since_last_trough_norm",
    "v7_dist_last_peak_sig30",
    "v7_double_bottom_trough_diff_sig30",
    "v7_range_converge_ratio",
    "v7_range_converge_prev",
    "v7_breakout_15_sig30",
    "v7_vwap_cross_cnt_today",
    "v7_vwap_osc_rev_amp",
    "v7_macd_green_shrink_streak",
    "v7_vwap_cross_vs_dna_ratio",
    "v7_swing_vs_dna_ratio",
    "v7_pat_n_above_vwap",
    "v7_n_pattern_score",
    "v7_pat_w_bottom_macd",
    "v7_w_bottom_score",
    "v7_pat_consol_breakout",
    "v7_consol_breakout_score",
    "v7_pat_anti_drop_alpha",
    "v7_pat_rev_t_after_sell",
    "v7_rev_t_score",
]

V7_BUY_FEATS = list(V6_BUY_FEATS) + list(V7_LAYER1_FEATS) + list(V7_LAYER2_FEATS) + list(V7_LAYER3_FEATS)


def _fin_or(val, default: float = 0.0) -> float:
    if val is None:
        return default
    v = float(val)
    return v if math.isfinite(v) else default


def _fin_centered(val, center: float, default: float = 0.0) -> float:
    if val is None:
        return default
    v = float(val)
    return (v - center) if math.isfinite(v) else default


def _fin_log_pos(val, default: float = 0.0) -> float:
    if val is None:
        return default
    v = float(val)
    if (not math.isfinite(v)) or v <= 0.0:
        return default
    return math.log(max(v, 1e-4))


def encode_layer1_features(layer1_ctx: dict | None) -> dict[str, float]:
    """
    Zero-centered, NaN-safe Layer-1 feature encoding.
    When layer1_ctx is None or dna_days_used == 0 / non-finite, imputes neutral 0.0.
    """
    if layer1_ctx is None:
        return {fn: 0.0 for fn in V7_LAYER1_FEATS}

    dna_days = int(_fin_or(layer1_ctx.get("dna_days_used"), 0.0))
    has_dna = dna_days > 0

    out = {
        "l1_available": 1.0,
        "in_layer1_pool": 1.0 if bool(layer1_ctx.get("in_layer1_pool", False)) else 0.0,
        "l1_dist_ma5": _fin_or(layer1_ctx.get("dist_ma5"), 0.0),
        "l1_dist_ma10": _fin_or(layer1_ctx.get("dist_ma10"), 0.0),
        "l1_dist_ma20": _fin_or(layer1_ctx.get("dist_ma20"), 0.0),
        "l1_ma5_slope_3d": _fin_or(layer1_ctx.get("ma5_slope_3d"), 0.0),
        "l1_ma10_slope_5d": _fin_or(layer1_ctx.get("ma10_slope_5d"), 0.0),
        "l1_ma_align_score": _fin_or(layer1_ctx.get("ma_align_score"), 0.0),
        "l1_pullback_days_from_hi5": _fin_or(layer1_ctx.get("pullback_days_from_hi5"), 0.0),
        "l1_pullback_days_from_hi20": _fin_or(layer1_ctx.get("pullback_days_from_hi20"), 0.0),
        "l1_dd_from_hi5": _fin_or(layer1_ctx.get("dd_from_hi5"), 0.0),
        "l1_dd_from_hi20": _fin_or(layer1_ctx.get("dd_from_hi20"), 0.0),
        "l1_pos_in_20d_range_c": _fin_centered(layer1_ctx.get("pos_in_20d_range"), 0.5, 0.0),
        "l1_dist_to_lo5": _fin_or(layer1_ctx.get("dist_to_lo5"), 0.0),
        "l1_dist_to_hi5": _fin_or(layer1_ctx.get("dist_to_hi5"), 0.0),
        "l1_dist_to_lo20": _fin_or(layer1_ctx.get("dist_to_lo20"), 0.0),
        "l1_dist_to_hi20": _fin_or(layer1_ctx.get("dist_to_hi20"), 0.0),
        "l1_ret_1d_t1": _fin_or(layer1_ctx.get("ret_1d_t1"), 0.0),
        "l1_ret_3d": _fin_or(layer1_ctx.get("ret_3d"), 0.0),
        "l1_ret_5d": _fin_or(layer1_ctx.get("ret_5d"), 0.0),
        "l1_amp_4d_mean": _fin_or(layer1_ctx.get("amp_4d_mean"), 0.0),
        "l1_amp_20d_mean": _fin_or(layer1_ctx.get("amp_20d_mean"), 0.0),
        "l1_amp_ratio_4_20_c": _fin_centered(layer1_ctx.get("amp_ratio_4_20"), 1.0, 0.0),
        "l1_vol_ratio_5_20_log": _fin_log_pos(layer1_ctx.get("vol_ratio_5_20"), 0.0),
        "l1_up_down_vol_ratio_10d": _fin_or(layer1_ctx.get("up_down_vol_ratio_10d"), 0.0),
        "l1_log_med_amt_20d_c": _fin_centered(layer1_ctx.get("log_med_amt_20d"), 18.0, 0.0),
        "l1_rel_amt_vs_mkt_log": _fin_log_pos(layer1_ctx.get("rel_amt_vs_mkt"), 0.0),
        "l1_rel_amp_vs_mkt_c": _fin_centered(layer1_ctx.get("rel_amp_vs_mkt"), 1.0, 0.0),
        "l1_layer1_rel_score_c": _fin_centered(layer1_ctx.get("layer1_rel_score"), 1.0, 0.0),
        "l1_dna_days_used": float(dna_days),
        "l1_dna_swing_cnt_mean": _fin_or(layer1_ctx.get("dna_swing_cnt_mean"), 0.0) if has_dna else 0.0,
        "l1_dna_swing_cnt_min": _fin_or(layer1_ctx.get("dna_swing_cnt_min"), 0.0) if has_dna else 0.0,
        "l1_dna_chop_ratio_mean": _fin_or(layer1_ctx.get("dna_chop_ratio_mean"), 0.0) if has_dna else 0.0,
        "l1_dna_vwap_cross_cnt_mean": _fin_or(layer1_ctx.get("dna_vwap_cross_cnt_mean"), 0.0) if has_dna else 0.0,
        "l1_dna_dd_recovery_cnt_mean": _fin_or(layer1_ctx.get("dna_dd_recovery_cnt_mean"), 0.0) if has_dna else 0.0,
        "l1_dna_vwap_osc_amp_mean": _fin_or(layer1_ctx.get("dna_vwap_osc_amp_mean"), 0.0) if has_dna else 0.0,
        "l1_dna_vwap_osc_amp_min": _fin_or(layer1_ctx.get("dna_vwap_osc_amp_min"), 0.0) if has_dna else 0.0,
        "l1_dna_er_day_mean_c": _fin_centered(layer1_ctx.get("dna_er_day_mean"), 0.30, 0.0) if has_dna else 0.0,
        "l1_dna_t1_swing_ratio_c": _fin_centered(layer1_ctx.get("dna_t1_swing_ratio"), 1.0, 0.0) if has_dna else 0.0,
    }
    return out


def encode_layer2_slot_features(
    i: int,
    layer2_series: dict[str, np.ndarray] | None,
    ex_jump: bool,
) -> dict[str, float]:
    """
    Zero-centered, NaN-safe Layer-2 encoding at slot i.
    When layer2_available == 0, outputs 0.0 for all 15 features (neutral, never crash).
    When ex_jump == True, masks stock-vs-market alphas to 0.0 while keeping market breadth intact.
    """
    if layer2_series is None or i < 0 or i >= len(layer2_series.get("layer2_available", ())):
        return {fn: 0.0 for fn in V7_LAYER2_FEATS}

    avail = int(layer2_series["layer2_available"][i])
    if avail <= 0:
        return {fn: 0.0 for fn in V7_LAYER2_FEATS}

    lu = _fin_or(layer2_series["mkt_limit_up_cnt"][i], 0.0)
    ld = _fin_or(layer2_series["mkt_limit_down_cnt"][i], 0.0)
    lu_ld_ratio = (lu - ld) / max(lu + ld + 20.0, 20.0)

    mkt_slope_15m = _fin_or(layer2_series["mkt_slope_15m"][i], 0.0)
    if ex_jump:
        s_alpha_mkt = 0.0
        s_alpha_brd = 0.0
        a15 = 0.0
        a30 = 0.0
        anti_drop = 0.0
    else:
        s_alpha_mkt = _fin_or(layer2_series["stock_alpha_vs_mkt"][i], 0.0)
        s_alpha_brd = _fin_or(layer2_series["stock_alpha_vs_board"][i], 0.0)
        a15 = _fin_or(layer2_series["alpha_15m"][i], 0.0)
        a30 = _fin_or(layer2_series["alpha_30m"][i], 0.0)
        anti_drop = max(-mkt_slope_15m, 0.0) * max(a15, 0.0) * 1e4

    return {
        "l2_available": 1.0,
        "l2_mkt_ret_eq": _fin_or(layer2_series["mkt_ret_eq"][i], 0.0),
        "l2_mkt_med_ret": _fin_or(layer2_series["mkt_med_ret"][i], 0.0),
        "l2_mkt_up_ratio_c": _fin_centered(layer2_series["mkt_up_ratio"][i], 0.5, 0.0),
        "l2_mkt_lu_ld_ratio": lu_ld_ratio,
        "l2_mkt_slope_15m": mkt_slope_15m,
        "l2_mkt_slope_30m": _fin_or(layer2_series["mkt_slope_30m"][i], 0.0),
        "l2_board_ret": _fin_or(layer2_series["board_ret"][i], 0.0),
        "l2_panic_dive_flag": float(int(layer2_series["panic_dive_flag"][i])),
        "l2_mkt_regime_score": _fin_or(layer2_series["mkt_regime_score"][i], 0.0),
        "l2_stock_alpha_vs_mkt": s_alpha_mkt,
        "l2_stock_alpha_vs_board": s_alpha_brd,
        "l2_alpha_15m": a15,
        "l2_alpha_30m": a30,
        "l2_anti_drop_strength": anti_drop,
    }


def extract_v7_buy_slot_features(
    i: int,
    ind: dict[str, np.ndarray],
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
    v_shares: np.ndarray,
    sig30: np.ndarray,
    first_open: float,
    lim_scale: float,
    use_prev_prior: bool,
    ex_jump: bool,
    prev48: np.ndarray | None,
    s1_prev: float,
    prior_sell_i: int,
    prior_sell_px: float,
    symbol: str = "",
    layer1_ctx: dict | None = None,
    layer2_series: dict[str, np.ndarray] | None = None,
    precomputed_l1_map: dict[str, float] | None = None,
) -> dict[str, float]:
    """
    Strictly causal V7 3-Layer Buy feature extractor at slot i.
    Guarantees zero NaN/Inf across all 208 features, even when prev48, layer1_ctx, or layer2_series is missing.
    """
    fmap = extract_v6_buy_slot_features(
        i, ind, o, h, l, c, v_shares, sig30, first_open, lim_scale,
        use_prev_prior, ex_jump, prev48, s1_prev, prior_sell_i, prior_sell_px,
        symbol=symbol,
    )

    l1_map = precomputed_l1_map if precomputed_l1_map is not None else encode_layer1_features(layer1_ctx)
    l2_map = encode_layer2_slot_features(i, layer2_series, ex_jump)
    fmap.update(l1_map)
    fmap.update(l2_map)

    ci = float(c[i])
    c_prev = float(c[i - 1]) if i >= 1 and np.isfinite(c[i - 1]) else ci
    c_up = (i >= 1) and bool(ind["valid_bar"][i - 1]) and (ci > c_prev)

    vw_cross = float(ind["vwap_cross_cnt_today"][i])
    wave_cnt = float(ind["wave_cnt_causal"][i])
    dna_days = l1_map["l1_dna_days_used"]
    if l1_map["l1_available"] > 0.5 and dna_days > 0.5:
        vw_cross_dna = _fin_or(layer1_ctx.get("dna_vwap_cross_cnt_mean") if layer1_ctx else 0.0, 0.0)
        sw_dna = _fin_or(layer1_ctx.get("dna_swing_cnt_mean") if layer1_ctx else 0.0, 0.0)
        vwap_cross_vs_dna_ratio = vw_cross / max(vw_cross_dna, 1.0)
        swing_vs_dna_ratio = (wave_cnt * 0.5) / max(sw_dna, 1.0)
    else:
        vwap_cross_vs_dna_ratio = 0.0
        swing_vs_dna_ratio = 0.0

    # Market-dip anti-drop reversal pattern
    pat_anti_drop = 0.0
    if (
        l2_map["l2_available"] > 0.5
        and (not ex_jump)
        and l2_map["l2_panic_dive_flag"] < 0.5
        and (l2_map["l2_mkt_slope_15m"] <= -0.0020 or l2_map["l2_mkt_ret_eq"] <= -0.0030)
        and l2_map["l2_alpha_15m"] >= 0.0030
        and l2_map["l2_stock_alpha_vs_mkt"] >= 0.0040
        and c_up
    ):
        pat_anti_drop = 1.0

    # Post-V4-sell reverse-T re-buy pattern (strictly prior_sell_i < i)
    has_sell_prior = (prior_sell_i >= 0) and (prior_sell_i < i) and (prior_sell_px > 0.0)
    ret_sell = fmap["ret_since_v4_sell_sig30"]
    lwr_i = float(ind["lower_wick_ratio"][i])
    gs2_i = int(ind["green_shrink_2"][i])
    pat_rev_t = 0.0
    rev_t_score = 0.0
    if has_sell_prior and (i - prior_sell_i >= 5):
        turn_ok = c_up or (lwr_i >= 0.35) or (gs2_i == 1)
        if ret_sell >= 0.85 and turn_ok:
            pat_rev_t = 1.0
        if ret_sell > 0.0:
            rev_t_score = ret_sell * (1.0 if turn_ok else 0.3)

    fmap.update({
        "v7_wave_cnt_causal": wave_cnt,
        "v7_peak_cnt_causal": float(ind["peak_cnt_causal"][i]),
        "v7_trough_cnt_causal": float(ind["trough_cnt_causal"][i]),
        "v7_higher_low_seq_cnt": float(ind["higher_low_seq_cnt"][i]),
        "v7_zig_dir_causal": float(ind["zig_dir_causal"][i]),
        "v7_dist_last_trough_sig30": float(ind["dist_last_trough_sig30"][i]),
        "v7_bars_since_last_trough_norm": float(ind["bars_since_last_trough"][i]) / 240.0,
        "v7_dist_last_peak_sig30": float(ind["dist_last_peak_sig30"][i]),
        "v7_double_bottom_trough_diff_sig30": float(ind["double_bottom_trough_diff_sig30"][i]),
        "v7_range_converge_ratio": float(ind["range_converge_ratio"][i]),
        "v7_range_converge_prev": float(ind["range_converge_prev"][i]),
        "v7_breakout_15_sig30": float(ind["breakout_15_sig30"][i]),
        "v7_vwap_cross_cnt_today": vw_cross,
        "v7_vwap_osc_rev_amp": float(ind["vwap_osc_rev_amp"][i]),
        "v7_macd_green_shrink_streak": float(ind["macd_green_shrink_streak"][i]),
        "v7_vwap_cross_vs_dna_ratio": vwap_cross_vs_dna_ratio,
        "v7_swing_vs_dna_ratio": swing_vs_dna_ratio,
        "v7_pat_n_above_vwap": float(ind["pat_n_above_vwap"][i]),
        "v7_n_pattern_score": float(ind["n_pattern_score"][i]),
        "v7_pat_w_bottom_macd": float(ind["pat_w_bottom_macd"][i]),
        "v7_w_bottom_score": float(ind["w_bottom_score"][i]),
        "v7_pat_consol_breakout": float(ind["pat_consol_breakout"][i]),
        "v7_consol_breakout_score": float(ind["consol_breakout_score"][i]),
        "v7_pat_anti_drop_alpha": pat_anti_drop,
        "v7_pat_rev_t_after_sell": pat_rev_t,
        "v7_rev_t_score": rev_t_score,
    })
    return fmap


def evaluate_layer2_resonance_switch(
    bp: dict,
    l2_map: dict[str, float],
    ex_jump: bool,
    is_pm: bool = False,
) -> tuple[bool, float]:
    """
    Strictly causal Layer-2 Market Resonance Switch inside Buy branch ONLY.
    Returns (allowed: bool, threshold_delta: float).
    When layer2_available == 0, deterministically degrades to (True, 0.0) in AM
    and (True, pmUnavailableThrBump) in PM.
    """
    res_cfg = bp.get("layer2Resonance") or {}
    if not bool(res_cfg.get("enabled", True)):
        return True, 0.0
    if l2_map["l2_available"] < 0.5:
        if is_pm:
            return True, float(res_cfg.get("pmUnavailableThrBump", 0.0))
        return True, 0.0

    delta = 0.0
    panic = l2_map["l2_panic_dive_flag"] >= 0.5
    if panic:
        mode = str(res_cfg.get("panicVetoMode", "alpha_override"))
        if mode == "hard":
            return False, 0.0
        a15_min = float(res_cfg.get("alphaOverride15mMin", 0.0060))
        amkt_min = float(res_cfg.get("alphaOverrideVsMktMin", 0.0080))
        if (not ex_jump) and (l2_map["l2_alpha_15m"] >= a15_min) and (l2_map["l2_stock_alpha_vs_mkt"] >= amkt_min):
            delta += float(res_cfg.get("panicThrBump", 0.50))
        else:
            return False, 0.0

    reg_sc = l2_map["l2_mkt_regime_score"]
    if is_pm:
        pm_reg_min = float(res_cfg.get("pmMinRegimeScore", -99.0))
        pm_slp_min = float(res_cfg.get("pmMinSlope15m", -99.0))
        if reg_sc < pm_reg_min or l2_map["l2_mkt_slope_15m"] < pm_slp_min:
            return False, 0.0
        return True, delta

    weak_max = float(res_cfg.get("weakRegimeScoreMax", -1.0))
    strong_min = float(res_cfg.get("strongRegimeScoreMin", 0.5))
    if reg_sc <= weak_max:
        delta += float(res_cfg.get("weakThrBump", 0.25))
    elif reg_sc >= strong_min:
        delta -= float(res_cfg.get("strongThrRelax", 0.15))
    elif (l2_map["l2_mkt_slope_15m"] >= float(res_cfg.get("bounceSlope15mMin", 0.0015))) and (l2_map["l2_mkt_ret_eq"] < 0.0):
        delta -= float(res_cfg.get("bounceThrRelax", 0.10))

    return True, delta


def check_buy_prefilter_v7(
    bp: dict,
    i: int,
    ind: dict[str, np.ndarray],
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
    v_shares: np.ndarray,
    sig30: np.ndarray,
    first_open: float,
    lim_scale: float,
    s1_prev: float,
    use_prev_prior: bool,
    ex_jump: bool,
    prev48: np.ndarray | None,
    symbol: str = "",
    prior_sell_i: int = -999,
    prior_sell_px: float = 0.0,
    layer1_ctx: dict | None = None,
    l2_map: dict[str, float] | None = None,
) -> tuple[bool, float]:
    """
    Strictly causal V7 Buy prefilter (Layer 1 pool gate + AM/PM slots + Layer 2 resonance + Layer 3 morphology).
    Returns (passes: bool, l2_threshold_delta: float).
    """
    if not bool(bp.get("enabled", True)):
        return False, 0.0

    if bool(bp.get("requireLayer1Pool", True)):
        if layer1_ctx is None or (not bool(layer1_ctx.get("in_layer1_pool", False))):
            return False, 0.0

    if bool(bp.get("excludeStar", False)) and symbol and is_star_symbol(symbol):
        return False, 0.0

    is_pm = i >= 120
    if is_pm and not bool(bp.get("allowPm", True)):
        return False, 0.0
    if (not is_pm) and not bool(bp.get("allowAm", True)):
        return False, 0.0

    if is_pm:
        b_start = int(bp.get("startSlotPm", 125))
        b_end = int(bp.get("endSlotPm", 203))
    else:
        b_start = int(bp.get("startSlot", 10))
        b_end = int(bp.get("endSlot", 113))
    if i < b_start or i > b_end:
        return False, 0.0

    s30_i = float(sig30[i])
    if s30_i < float(bp.get("sig30Floor", 0.0065)):
        return False, 0.0
    if s30_i > float(bp.get("sig30Cap", 99.0)):
        return False, 0.0

    tick_max = float(bp.get("tickBpsMax", 999.0))
    if tick_max < 500.0:
        ci_chk = float(c[i])
        if ci_chk <= 0.0 or (100.0 / ci_chk) > tick_max:
            return False, 0.0

    has_p48 = use_prev_prior and (not ex_jump) and (prev48 is not None) and (len(prev48) == 48)
    sr_max = float(bp.get("sigmaRatioMax", 99.0))
    if sr_max < 50.0 and has_p48:
        sr = float(ind["sigma_1m"][i]) / max(s1_prev, 1e-4)
        if sr > sr_max:
            return False, 0.0

    er_v = float(ind["er25"][i]) if np.isfinite(ind["er25"][i]) else 0.5
    er_max = float(bp.get("er25MaxPm", bp.get("er25Max", 1.0))) if is_pm else float(bp.get("er25MaxAm", bp.get("er25Max", 1.0)))
    if er_v > er_max or er_v < float(bp.get("er25Min", 0.0)):
        return False, 0.0

    ds_day_i = float(ind["ds_day"][i]) if np.isfinite(ind["ds_day"][i]) else 0.0
    ds_norm = ds_day_i * 100.0 / lim_scale
    if ds_norm < float(bp.get("dsDayNormMin", -99.0)) or ds_norm > float(bp.get("dsDayNormMax", 99.0)):
        return False, 0.0

    confirm_mode = (
        str(bp.get("confirmModePm", bp.get("confirmMode", "1bar_or_wick")))
        if is_pm
        else str(bp.get("confirmModeAm", bp.get("confirmMode", "1bar_or_wick")))
    )
    if confirm_mode == "1bar":
        if not (float(c[i]) > float(c[i - 1])):
            return False, 0.0
    elif confirm_mode == "1bar_or_wick":
        if not (float(c[i]) > float(c[i - 1]) or float(ind["lower_wick_ratio"][i]) >= 0.35):
            return False, 0.0
    elif confirm_mode != "none":
        raise ValueError(f"Unknown V7 buy confirmMode: {confirm_mode}")

    # Layer-2 market resonance switch
    l2_eff = l2_map if l2_map is not None else {fn: 0.0 for fn in V7_LAYER2_FEATS}
    l2_ok, l2_delta = evaluate_layer2_resonance_switch(bp, l2_eff, ex_jump, is_pm=is_pm)
    if not l2_ok:
        return False, 0.0

    regime = str(bp.get("regime", "union_v7"))
    if regime == "broad":
        return True, l2_delta

    ci = float(c[i])
    c_prev = float(c[i - 1])
    s30_safe = max(s30_i, 1e-4)
    hi_d = float(ind["hi_day"][i]) if np.isfinite(ind["hi_day"][i]) else ci
    pb_s30 = (hi_d - ci) / (ci * s30_safe)
    has_sell = (prior_sell_i >= 0) and (prior_sell_i < i) and (prior_sell_px > 0.0)
    ret_sell = ((prior_sell_px - ci) / (ci * s30_safe)) if has_sell else 0.0
    turn = (ci > c_prev) or (float(ind["lower_wick_ratio"][i]) >= 0.30) or (int(ind["hist_turn_up"][i]) == 1)

    if regime == "union_v7":
        if (
            int(ind["pat_n_above_vwap"][i]) == 1
            or int(ind["pat_w_bottom_macd"][i]) == 1
            or int(ind["pat_consol_breakout"][i]) == 1
        ):
            return True, l2_delta
        # Anti-drop alpha reversal
        if (
            l2_eff["l2_available"] > 0.5
            and (not ex_jump)
            and l2_eff["l2_panic_dive_flag"] < 0.5
            and (l2_eff["l2_mkt_slope_15m"] <= -0.0020 or l2_eff["l2_mkt_ret_eq"] <= -0.0030)
            and l2_eff["l2_alpha_15m"] >= 0.0030
            and l2_eff["l2_stock_alpha_vs_mkt"] >= 0.0040
            and (ci > c_prev)
        ):
            return True, l2_delta
        # Reverse-T re-buy after V4 sell
        if has_sell and (i - prior_sell_i >= 5) and (ret_sell >= 0.85) and turn:
            return True, l2_delta
        # Core structural VWAP reclaim & exhausted dip turn
        if int(ind["vwap_reclaim_cross"][i]) == 1:
            return True, l2_delta
        min_ds15_norm = float(ind["min_ds_15"][i]) * 100.0 / lim_scale
        if (min_ds15_norm < 0.0) and (ds_norm >= 0.0) and (ci > c_prev):
            return True, l2_delta
        if (ds_norm <= -0.45) and turn:
            return True, l2_delta
        if (pb_s30 >= 0.70) and (ds_norm >= -0.20) and turn:
            return True, l2_delta
        return False, 0.0

    raise ValueError(f"Unknown V7 buy regime: {regime}")


class M2V7Engine:
    """
    Asymmetric V7 3-Layer Dual-Side Engine:
      - Sell side: EXACT bit-for-bit M2V4Engine V4 Sell path (100% invariant, never gated by Layer 1/2).
      - Buy side: Layer-1 active-elastic pool + Layer-2 market resonance switch + Layer-3 wave/morphology + gbdt_compact_v6.
      - Strict same-bar independence: Buy reads prior V4 Sell state strictly from j < i.
    """

    def __init__(self, params: dict, calibration: dict | None = None) -> None:
        self.params = params
        self.calibration = calibration

        pol = params["policy"]
        self.start_slot = int(pol["startSlot"])
        self.end_slot = int(pol["endSlot"])
        self.lunch_guard = set(int(x) for x in pol["lunchGuardSlots"])
        self.cooldown_min = int(pol["cooldownMinutes"])
        self.max_per_side = int(pol["maxPerSidePerStockDay"])
        self.exclude_star = bool(pol.get("excludeStar", False))
        self.side_mode = str(pol.get("sideMode", "both"))
        self.buy_enabled = bool(pol.get("buyEnabled", True)) and (self.side_mode != "sell_only")
        self.sell_enabled = bool(pol.get("sellEnabled", True)) and (self.side_mode != "buy_only")
        self.board_scaled_prefilter = bool(pol.get("boardScaledPrefilter", True))

        rp = params["ruleParameters"]
        self.min_run_len = int(rp["minRunLen"])
        self.max_zv_ratio20 = float(rp["maxZeroVolRatio20"])
        self.sig30_floor = float(rp["sig30Floor"])
        self.lim_margin = float(rp["limitMargin"])

        # V4 Sell parameters (UNTOUCHED)
        sp = rp.get("sellPrefilter") or {}
        self.s_ds_p_min = float(sp.get("dsPrevMin", 0.0050))
        self.s_dr30_p_min = float(sp.get("dr30PrevMin", 0.0035))
        self.s_zs_p_min = float(sp.get("zsPrevMin", 1.40))
        self.s_zr30_p_min = float(sp.get("zr30PrevMin", 1.20))
        self.s_er25_max = float(sp.get("er25Max", 0.70))
        self.s_er25_max_am = float(sp.get("er25MaxAm", self.s_er25_max))
        self.s_er25_max_pm = float(sp.get("er25MaxPm", self.s_er25_max))
        self.s_confirm_mode = str(sp.get("confirmMode", "1bar"))
        self.s_veto_just_broke_hi_no_div = bool(sp.get("vetoJustBrokeHiNoDiv", False))
        self.s_max_vr520_no_div = float(sp.get("maxVolRatio520NoDiv", 999.0))

        gate = params.get("optionalHybridGate")
        self.gate_enabled = bool(gate is not None and gate.get("enabled", False))
        if self.gate_enabled:
            self.s_feat_names = list(gate["featureNames"])
            self.s_mean = np.array(gate["mean"], dtype=np.float64)
            self.s_scale = np.array(gate["scale"], dtype=np.float64)
            self.s_weights = np.array(gate["weightsSell"], dtype=np.float64)
            self.s_bias = float(gate["biasSell"])
            self.s_thr = float(gate["thresholdSell"])
            self.s_thr_am = float(gate.get("thresholdSellAm", self.s_thr))
            self.s_thr_pm = float(gate.get("thresholdSellPm", self.s_thr))
            self.s_clip = float(gate.get("featureClip", 20.0))

        # V7 Buy parameters
        self.bp_v7 = dict(rp.get("buyPrefilterV7") or rp.get("buyPrefilterV6") or {"enabled": False})
        self.b_cooldown_min = int(self.bp_v7.get("cooldownMinutes", self.cooldown_min))
        self.b_max_per_side = int(self.bp_v7.get("maxPerSidePerStockDay", self.max_per_side))
        self.b_start_slot = int(self.bp_v7.get("startSlot", self.start_slot))
        self.b_end_slot = int(self.bp_v7.get("endSlotPm", self.bp_v7.get("endSlot", self.end_slot)))

        bgate = params.get("optionalBuyGate") or {}
        self.buy_gate_enabled = bool(bgate.get("enabled", False))
        self.b_model_family = str(bgate.get("modelFamily", "disabled"))
        self.bgate = bgate
        if self.buy_gate_enabled:
            self.b_feat_names = list(bgate["featureNames"])
            self.b_thr = float(bgate["thresholdBuy"])
            self.b_thr_am = float(bgate.get("thresholdBuyAm", self.b_thr))
            self.b_thr_pm = float(bgate.get("thresholdBuyPm", self.b_thr))
            self.b_thr_star = float(bgate.get("thresholdBuyStar", -1e18))
            self.b_thr_star_bump = float(bgate.get("thresholdBuyStarBump", 0.0))
            if self.b_model_family not in ("gbdt_compact_v6", "gbdt_compact_v5"):
                raise ValueError(f"Unsupported V7 buy modelFamily: {self.b_model_family}")
            self._x_buf = np.empty(len(self.b_feat_names), dtype=np.float64)
            self._compiled_comps = None
            self._compiled_pm_comps = None
            if self.b_model_family == "gbdt_compact_v6":
                cc = [_compile_lgbm_component(c) for c in bgate["components"]]
                if all(x is not None for x in cc):
                    self._compiled_comps = cc
                    self._combine_mode = str(bgate.get("combineMode", "weighted_sum"))
                    self._payoff_cap = float(bgate.get("payoffCap", 1e9))
                pm_raw = bgate.get("pmComponents")
                if pm_raw:
                    pcc = [_compile_lgbm_component(c) for c in pm_raw]
                    if all(x is not None for x in pcc):
                        self._compiled_pm_comps = pcc

    @classmethod
    def from_frozen_dir(cls, frozen_dir: Path = V7_FROZEN_DIR) -> "M2V7Engine":
        params = json.loads((frozen_dir / "m2_frozen_params.json").read_text(encoding="utf-8"))
        cal_path = frozen_dir / "m2_calibration.json"
        calibration = json.loads(cal_path.read_text(encoding="utf-8")) if cal_path.exists() else None
        return cls(params, calibration)

    def _score_buy(self, fmap_b: dict[str, float], sig30_bps: float, is_pm: bool = False) -> float:
        comps = (
            self._compiled_pm_comps
            if (is_pm and self._compiled_pm_comps is not None)
            else self._compiled_comps
        )
        if comps is not None and self._combine_mode == "prob_times_payoff":
            x_arr = self._x_buf
            for idx, fn in enumerate(self.b_feat_names):
                x_arr[idx] = float(fmap_b[fn])
            outs = [
                _eval_lgbm_flat_nb(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[9], x_arr)
                for c in comps
            ]
            if len(outs) >= 3:
                p_val = sum(c[10] * out for c, out in zip(comps[:-1], outs[:-1]))
                r_val = max(outs[-1], 0.0)
            else:
                p_val = outs[0]
                r_val = max(outs[1], 0.0)
            return float(p_val * min(r_val, self._payoff_cap))
        x_vec = [float(fmap_b[fn]) for fn in self.b_feat_names]
        if self.b_model_family == "gbdt_compact_v6":
            if is_pm and self.bgate.get("pmComponents"):
                pm_bgate = dict(self.bgate)
                pm_bgate["components"] = self.bgate["pmComponents"]
                return eval_gbdt_compact_v6(pm_bgate, x_vec, sig30_bps=sig30_bps)
            return eval_gbdt_compact_v6(self.bgate, x_vec, sig30_bps=sig30_bps)
        return eval_gbdt_compact(
            self.bgate["trees"],
            float(self.bgate.get("baseScore", 0.0)),
            str(self.bgate.get("outputMode", "sigmoid")),
            x_vec,
            str(self.bgate.get("missingType", "None")),
        )

    def infer_stock_day(
        self,
        cont_ohlc: np.ndarray,
        cont_vol_lots: np.ndarray,
        cont_amt_cny: np.ndarray,
        prev48: np.ndarray | None,
        board_lim: float,
        prev_close: float = float("nan"),
        volume_unit_mult: float = 100.0,
        symbol: str = "",
        layer1_ctx: dict | None = None,
        layer2_series: dict[str, np.ndarray] | None = None,
    ) -> dict:
        if self.exclude_star and symbol and is_star_symbol(symbol):
            return {"exDateJumpDetected": False, "warmupUsed": False, "points": [], "signals": []}

        n = len(cont_ohlc)
        if n == 0:
            return {"exDateJumpDetected": False, "warmupUsed": False, "points": [], "signals": []}

        o = cont_ohlc[:, 0].astype(np.float64)
        h = cont_ohlc[:, 1].astype(np.float64)
        l = cont_ohlc[:, 2].astype(np.float64)
        c = cont_ohlc[:, 3].astype(np.float64)
        v_shares = cont_vol_lots.astype(np.float64) * volume_unit_mult
        a_cny = cont_amt_cny.astype(np.float64)

        s1_prev, use_prev_prior = sigma_1m_prev_from_prev48(prev48)
        o0 = float(o[0]) if np.isfinite(o[0]) and o[0] > 0.0 else float("nan")
        first_open = o0
        if not np.isfinite(first_open):
            for k in range(n):
                ok_k = (
                    np.isfinite(o[k]) and np.isfinite(h[k]) and np.isfinite(l[k]) and np.isfinite(c[k])
                    and o[k] > 0.0 and h[k] > 0.0 and l[k] > 0.0 and c[k] > 0.0
                    and h[k] >= max(o[k], c[k]) and l[k] <= min(o[k], c[k])
                    and np.isfinite(v_shares[k]) and v_shares[k] > 0.0
                )
                if ok_k:
                    first_open = float(o[k])
                    break

        ex_jump = check_ex_date_jump(first_open, prev48, board_lim, prev_close)
        if not np.isfinite(first_open):
            return {"exDateJumpDetected": ex_jump, "warmupUsed": use_prev_prior, "points": [], "signals": []}

        sig30 = causal_sigma_30m_series_dyn(cont_ohlc, prev48, ex_jump)
        ind = compute_v7_indicators_dict(o, h, l, c, v_shares, a_cny, s1_prev, use_prev_prior, sig30)

        valid_bar = ind["valid_bar"]
        run_len = ind["run_len"]
        zero_vol_rat20 = ind["zero_vol_rat20"]
        mean_v20 = ind["mean_v20"]
        er25 = ind["er25"]
        sigma_1m = ind["sigma_1m"]
        vwap_sess = ind["vwap_sess"]
        vwap_roll30_clean = ind["vwap_roll30_clean"]

        use_pc = (not ex_jump) and np.isfinite(prev_close) and prev_close > 0.0
        ref_px = float(prev_close) if use_pc else first_open
        prev_hi_val = float(np.max(prev48)) if (use_prev_prior and (not ex_jump) and prev48 is not None) else 0.0

        s_start_i = max(self.start_slot, 10)
        s_end_i = min(self.end_slot, n - 1)
        b_start_i = max(self.b_start_slot, 10)
        b_end_i = min(self.b_end_slot, n - 1)
        loop_start = min(s_start_i, b_start_i)
        loop_end = max(s_end_i, b_end_i)
        lim_scale = (board_lim / 0.10) if self.board_scaled_prefilter else 1.0
        is_star_sym = bool(symbol and is_star_symbol(symbol))

        # Check Layer-1 pool gate once for early buy-branch bypass (NEVER affects Sell!)
        buy_pool_ok = True
        if bool(self.bp_v7.get("requireLayer1Pool", True)):
            buy_pool_ok = (layer1_ctx is not None) and bool(layer1_ctx.get("in_layer1_pool", False))
        pre_l1_map = encode_layer1_features(layer1_ctx) if (self.buy_enabled and self.buy_gate_enabled and buy_pool_ok) else None

        points = []
        signals = []
        buy_cnt = 0
        sell_cnt = 0
        last_buy_i = -999
        last_sell_i = -999
        last_sell_px = 0.0

        for i in range(loop_start, loop_end + 1):
            if i in self.lunch_guard:
                continue
            if not valid_bar[i] or run_len[i] < self.min_run_len or zero_vol_rat20[i] > self.max_zv_ratio20:
                continue
            mv20 = float(mean_v20[i])
            if not (np.isfinite(mv20) and mv20 > 0.0):
                continue
            ci = float(c[i])
            day_ret = ci / ref_px - 1.0
            if abs(day_ret) >= (board_lim - self.lim_margin):
                continue

            is_pm = i >= 120
            prior_sell_i = last_sell_i
            prior_sell_px = last_sell_px

            # 1. SELL branch (EXACT bit-for-bit V4 Sell invariant)
            if (
                self.sell_enabled
                and s_start_i <= i <= s_end_i
                and sig30[i] >= self.sig30_floor
                and sell_cnt < self.max_per_side
                and (i - last_sell_i >= self.cooldown_min)
                and check_confirmation("sell", self.s_confirm_mode, i, ind, o, h, l, c)
            ):
                er_v = float(er25[i]) if np.isfinite(er25[i]) else 0.5
                s1_i = float(sigma_1m[i])
                sb_s = max(s1_i * 5.0, 0.0040)
                sb_r30 = max(s1_i * math.sqrt(15.0), 0.0040)
                c_prev = float(c[i - 1])
                ds_p = (c_prev / float(vwap_sess[i - 1]) - 1.0) if np.isfinite(vwap_sess[i - 1]) else 0.0
                dr30_p = (c_prev / float(vwap_roll30_clean[i - 1]) - 1.0) if np.isfinite(vwap_roll30_clean[i - 1]) else 0.0
                zs_p = ds_p / sb_s
                zr30_p = dr30_p / sb_r30

                s_er_cap = self.s_er25_max_pm if is_pm else self.s_er25_max_am
                if (
                    (ds_p / lim_scale) >= self.s_ds_p_min
                    and (dr30_p / lim_scale) >= self.s_dr30_p_min
                    and zs_p >= self.s_zs_p_min
                    and zr30_p >= self.s_zr30_p_min
                    and er_v <= s_er_cap
                ):
                    pass_sell_guard = True
                    if self.s_veto_just_broke_hi_no_div:
                        if (
                            int(ind["just_broke_hi"][i]) == 1
                            and float(ind["bear_div_ratio"][i]) <= 0.0
                            and float(ind["climax_stall_sell"][i]) <= 0.5
                        ):
                            pass_sell_guard = False
                    if pass_sell_guard and self.s_max_vr520_no_div < 900.0:
                        if (
                            float(ind["vol_ratio_5_20"][i]) > self.s_max_vr520_no_div
                            and float(ind["bear_div_ratio"][i]) <= 0.0
                            and float(ind["climax_stall_sell"][i]) <= 0.5
                        ):
                            pass_sell_guard = False

                    if pass_sell_guard:
                        fmap_s = extract_v4_slot_features(
                            i, "sell", ind, o, h, l, c, v_shares, sig30, lim_scale,
                            use_prev_prior, ex_jump, prev_hi_val,
                        )
                        if self.gate_enabled:
                            xs = np.array([fmap_s[fn] for fn in self.s_feat_names], dtype=np.float64)
                            xs = np.clip(np.nan_to_num(xs, nan=0.0), -self.s_clip, self.s_clip)
                            zs = (xs - self.s_mean) / self.s_scale
                            logit_s = float(np.dot(self.s_weights, zs) + self.s_bias)
                            p_win_s = 1.0 / (1.0 + math.exp(-max(min(logit_s, 30.0), -30.0)))
                            thr_s = self.s_thr_pm if is_pm else self.s_thr_am
                            emit_s = p_win_s >= thr_s
                            q_sell = p_win_s - thr_s
                        else:
                            emit_s = True
                            q_sell = zs_p - self.s_zs_p_min

                        if emit_s:
                            reasons_s = ["VWAP_EXHAUSTION_SPIKE"]
                            if float(ind["bear_div_ratio"][i]) > 0.0 or int(ind["hist_shrink_2"][i]) == 1:
                                reasons_s.append("MACDFS_TOP_DIVERGENCE")
                            if int(ind["vol_contract_flag"][i]) == 1:
                                reasons_s.append("VWAP_DEVIATION_VOL_SHRINK")
                            if abs(float(ind["dist_to_hi_prior"][i])) <= 0.6 and np.isfinite(ind["hi_prior"][i]):
                                reasons_s.append("PRIOR_HIGH_REJECTION")
                            if self.s_confirm_mode == "2bar":
                                reasons_s.append("TWO_BAR_REJECTION")
                            else:
                                reasons_s.append("ONE_BAR_REJECTION")
                            pt = self._build_point(i, "sell", ci, q_sell, reasons=reasons_s)
                            points.append(pt)
                            signals.append(SignalEvent(origin=i, side="sell", score=pt["score"]))
                            sell_cnt += 1
                            last_sell_i = i
                            last_sell_px = ci

            # 2. BUY branch (strictly same-bar independent: reads ONLY prior_sell_i < i)
            if (
                self.buy_enabled
                and self.buy_gate_enabled
                and buy_pool_ok
                and b_start_i <= i <= b_end_i
                and buy_cnt < self.b_max_per_side
                and (i - last_buy_i >= self.b_cooldown_min)
            ):
                l2_map = encode_layer2_slot_features(i, layer2_series, ex_jump)
                bp_ok, l2_delta = check_buy_prefilter_v7(
                    self.bp_v7, i, ind, o, h, l, c, v_shares, sig30, first_open,
                    lim_scale, s1_prev, use_prev_prior, ex_jump, prev48,
                    symbol=symbol, prior_sell_i=prior_sell_i, prior_sell_px=prior_sell_px,
                    layer1_ctx=layer1_ctx, l2_map=l2_map,
                )
                if bp_ok:
                    fmap_b = extract_v7_buy_slot_features(
                        i, ind, o, h, l, c, v_shares, sig30, first_open, lim_scale,
                        use_prev_prior, ex_jump, prev48, s1_prev, prior_sell_i, prior_sell_px,
                        symbol=symbol, layer1_ctx=layer1_ctx, layer2_series=layer2_series,
                        precomputed_l1_map=pre_l1_map,
                    )
                    p_buy = self._score_buy(fmap_b, sig30_bps=float(sig30[i]) * 1e4, is_pm=is_pm)
                    thr_b = (self.b_thr_pm if is_pm else self.b_thr_am) + l2_delta + (self.b_thr_star_bump if is_star_sym else 0.0)
                    if is_star_sym and self.b_thr_star > -1e17:
                        thr_b = max(thr_b, self.b_thr_star + l2_delta)
                    if p_buy >= thr_b:
                        q_buy = p_buy - thr_b
                        reasons_b = []
                        if fmap_b["v7_pat_rev_t_after_sell"] > 0.5 or fmap_b["v4_sell_prior_flag"] > 0.5:
                            reasons_b.append("REVERSE_T_BUYBACK")
                        if fmap_b["v7_pat_n_above_vwap"] > 0.5:
                            reasons_b.append("N_PATTERN_ABOVE_VWAP")
                        if fmap_b["v7_pat_w_bottom_macd"] > 0.5:
                            reasons_b.append("W_BOTTOM_MACD_CONTRACTION")
                        if fmap_b["v7_pat_consol_breakout"] > 0.5:
                            reasons_b.append("CONSOLIDATION_BREAKOUT")
                        if fmap_b["v7_pat_anti_drop_alpha"] > 0.5:
                            reasons_b.append("ANTI_DROP_ALPHA_REVERSAL")
                        if not reasons_b:
                            if fmap_b["vwap_reclaim_cross"] > 0.5 or (fmap_b["ds_day_norm"] >= 0.0 and fmap_b["min_ds_15_norm"] < 0.0):
                                reasons_b.append("VWAP_RECLAIM_PULLBACK")
                            elif fmap_b["ds_day_norm"] >= 0.0:
                                reasons_b.append("INTRADAY_TREND_PULLBACK")
                            else:
                                reasons_b.append("VWAP_EXHAUSTION_DIP")
                        if float(ind["bull_div_ratio"][i]) > 0.0 or int(ind["green_shrink_2"][i]) == 1:
                            reasons_b.append("MACDFS_BULL_DIVERGENCE")
                        if int(ind["higher_low_support"][i]) == 1 or fmap_b["v7_higher_low_seq_cnt"] >= 1.0:
                            reasons_b.append("HIGHER_LOW_STABILIZATION")
                        if fmap_b["climax_buy_absorb"] > 0.3 or fmap_b["signed_vol_imb5"] > 0.2:
                            reasons_b.append("VOLUME_ABSORPTION")
                        pt = self._build_point(i, "buy", ci, q_buy, reasons=reasons_b)
                        points.append(pt)
                        signals.append(SignalEvent(origin=i, side="buy", score=pt["score"]))
                        buy_cnt += 1
                        last_buy_i = i

        return {
            "exDateJumpDetected": ex_jump,
            "warmupUsed": use_prev_prior,
            "points": points,
            "signals": signals,
        }

    def _build_point(self, slot: int, side: str, price: float, q: float, reasons: list[str]) -> dict:
        if self.calibration is not None and side in self.calibration and self.calibration[side].get("enabled", False):
            pd, pf, pu = _eval_piecewise_clamped(q, self.calibration[side]["knots"])
        else:
            if side == "buy":
                pu = min(max(0.54 + 0.5 * q, 0.50), 0.85)
                pf = 0.02
                pd = 1.0 - pu - pf
            else:
                pd = min(max(0.56 + 0.5 * q, 0.50), 0.85)
                pf = 0.02
                pu = 1.0 - pd - pf
        prob = pu if side == "buy" else pd
        return {
            "originSlot": int(slot),
            "side": side,
            "price": float(price),
            "conviction": float(q),
            "probability": float(prob),
            "probabilityUp": float(pu),
            "probabilityDown": float(pd),
            "probabilityFlat": float(pf),
            "score": float(prob * 100.0),
            "horizonTradingMinutes": 30,
            "reasons": reasons,
        }


def load_v7_engine(asset_dir: str | Path | None = None) -> "M2V7Engine":
    """Load the frozen M2 v7 model bundle from `assets/m2_v7/` (or a custom directory)."""
    base = Path(asset_dir) if asset_dir is not None else DEFAULT_ASSET_DIR
    params = json.loads((base / "m2_frozen_params.json").read_text(encoding="utf-8"))
    calibration = json.loads((base / "m2_calibration.json").read_text(encoding="utf-8"))
    return M2V7Engine(params, calibration)
