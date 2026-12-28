"""Pure causal feature extractors (V4/V5/V6), calibration interpolation, and compact GBDT evaluator."""
from __future__ import annotations

import math
import numpy as np

from .common import extract_code6, is_star_symbol

def _eval_piecewise_clamped(q: float, knots: list[dict]) -> tuple[float, float, float]:
    """
    Deterministic piecewise-linear clamped interpolation on strictly increasing q knots.
    Returns (pDown, pFlat, pUp) summing exactly to 1.0.
    """
    if len(knots) == 1:
        k0 = knots[0]
        return float(k0["pDown"]), float(k0["pFlat"]), float(k0["pUp"])
    if q <= knots[0]["q"]:
        k0 = knots[0]
        return float(k0["pDown"]), float(k0["pFlat"]), float(k0["pUp"])
    if q >= knots[-1]["q"]:
        kl = knots[-1]
        return float(kl["pDown"]), float(kl["pFlat"]), float(kl["pUp"])

    lo, hi = 0, len(knots) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if knots[mid]["q"] <= q:
            lo = mid
        else:
            hi = mid
    k_a, k_b = knots[lo], knots[hi]
    dq = k_b["q"] - k_a["q"]
    t = 0.0 if dq <= 0.0 else (q - k_a["q"]) / dq
    pd = k_a["pDown"] + t * (k_b["pDown"] - k_a["pDown"])
    pf = k_a["pFlat"] + t * (k_b["pFlat"] - k_a["pFlat"])
    pu = k_a["pUp"] + t * (k_b["pUp"] - k_a["pUp"])
    s = pd + pf + pu
    if s > 0.0:
        pd, pf, pu = pd / s, pf / s, pu / s
    return float(pd), float(pf), float(pu)


def extract_v4_slot_features(
    i: int,
    side: str,
    ind: dict[str, np.ndarray],
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
    v_shares: np.ndarray,
    sig30: np.ndarray,
    lim_scale: float,
    use_prev_prior: bool,
    ex_jump: bool,
    prev_hi_val: float,
    use_clean_vwap: bool = True,
) -> dict[str, float]:
    """
    Compute deterministic, strictly causal feature dictionary at slot i for `side` ('sell' or 'buy').
    Every feature uses only [0..i] + optional prev48 (strictly masked to 0 when unavailable or ex_jump).
    """
    ci = float(c[i])
    c_prev = float(c[i - 1])
    s1_i = float(ind["sigma_1m"][i])
    s1_p = float(ind["sigma_1m"][i - 1])
    mv20 = float(ind["mean_v20"][i])
    sb_s = max(s1_i * 5.0, 0.0040)
    sb_r30 = max(s1_i * math.sqrt(15.0), 0.0040)

    vw_sess_p = float(ind["vwap_sess"][i - 1])
    vw_r30_arr = ind["vwap_roll30_clean"]
    vw_r30_p = float(vw_r30_arr[i - 1])
    ds_p = (c_prev / vw_sess_p - 1.0) if (np.isfinite(vw_sess_p) and vw_sess_p > 0.0) else 0.0
    dr30_p = (c_prev / vw_r30_p - 1.0) if (np.isfinite(vw_r30_p) and vw_r30_p > 0.0) else 0.0
    zs_p = ds_p / sb_s
    zr30_p = dr30_p / sb_r30

    rl = int(ind["run_len"][i])
    v5_p = math.log(c_prev / float(c[i - 6])) / max(s1_p * math.sqrt(5.0), 1e-4)
    v10_p = (
        math.log(c_prev / float(c[i - 11])) / max(s1_p * math.sqrt(10.0), 1e-4)
        if rl >= 12
        else v5_p
    )
    er_v = float(ind["er25"][i]) if np.isfinite(ind["er25"][i]) else 0.5
    vr_log = math.log((float(v_shares[i]) + 1.0) / (mv20 + 1.0))
    atr_rel = (float(ind["atr14"][i]) / ci) / max(s1_i, 1e-4) if np.isfinite(ind["atr14"][i]) else 1.0

    ds_day_i = float(ind["ds_day"][i]) if np.isfinite(ind["ds_day"][i]) else 0.0
    zs_day_i = float(ind["zs_day"][i])
    delta_ds_i = float(ind["delta_ds"][i])

    vr520_i = float(ind["vol_ratio_5_20"][i])
    vr520_log = math.log(max(vr520_i, 1e-4))
    vol_contract_flag = float(ind["vol_contract_flag"][i])

    has_prev48 = 1.0 if (use_prev_prior and (not ex_jump) and prev_hi_val > 0.0) else 0.0
    s30_i = float(sig30[i]) if i < len(sig30) and np.isfinite(sig30[i]) else 0.0
    dist_prev_hi = ((ci - prev_hi_val) / (ci * s30_i)) if (has_prev48 > 0.5 and s30_i > 0.0) else 0.0

    is_pm = 1.0 if i >= 120 else 0.0
    slot_norm = float(i) / 240.0

    if side == "sell":
        ds_day_pos = max(ds_day_i / lim_scale, 0.0) * 100.0
        bias_shrink = ds_day_pos * max(1.0 - vr520_i, 0.0)
        return {
            "ds_p_norm": ds_p * 100.0 / lim_scale,
            "dr30_p_norm": dr30_p * 100.0 / lim_scale,
            "zs_p": zs_p,
            "zr30_p": zr30_p,
            "v5_p": v5_p,
            "v10_p": v10_p,
            "er25": er_v,
            "pos_range": float(ind["pos_range"][i]),
            "clv": float(ind["clv"][i]),
            "bvwap_pos": float(ind["bar_vwap_pos"][i]),
            "vr_log": vr_log,
            "atr_rel": atr_rel,
            # Module A
            "ds_day_norm": ds_day_i * 100.0 / lim_scale,
            "zs_day": zs_day_i,
            "delta_ds_norm": delta_ds_i * 100.0 / lim_scale,
            # Module B
            "dif_norm": float(ind["dif_norm"][i]),
            "hist_norm": float(ind["hist_norm"][i]),
            "above_zero": float(ind["above_zero"][i]),
            "hist_shrink_2": float(ind["hist_shrink_2"][i]),
            "bear_div_ratio": float(ind["bear_div_ratio"][i]),
            "bear_area_decay": float(ind["bear_area_decay"][i]),
            # Module C
            "vol_ratio_5_20_log": vr520_log,
            "vol_contract_flag": vol_contract_flag,
            "bias_shrink_compound": bias_shrink,
            "climax_stall_sell": float(ind["climax_stall_sell"][i]),
            # Module D
            "dist_to_hi_prior": float(ind["dist_to_hi_prior"][i]),
            "just_broke_hi": float(ind["just_broke_hi"][i]),
            "dist_prev_hi": dist_prev_hi,
            "has_prev48": has_prev48,
            "is_pm": is_pm,
            "slot_norm": slot_norm,
        }

    # Buy side features (oriented so larger structural exhaustion/support aligns cleanly)
    ds_day_neg = max(-ds_day_i / lim_scale, 0.0) * 100.0
    bias_shrink_b = ds_day_neg * max(1.0 - vr520_i, 0.0)
    return {
        "ds_p_norm": -ds_p * 100.0 / lim_scale,
        "dr30_p_norm": -dr30_p * 100.0 / lim_scale,
        "zs_p": -zs_p,
        "zr30_p": -zr30_p,
        "v5_p": -v5_p,
        "v10_p": -v10_p,
        "er25": er_v,
        "pos_range_inv": 1.0 - float(ind["pos_range"][i]),
        "clv": float(ind["clv"][i]),
        "bvwap_pos": float(ind["bar_vwap_pos"][i]),
        "vr_log": vr_log,
        "atr_rel": atr_rel,
        # Module A
        "ds_day_norm": -ds_day_i * 100.0 / lim_scale,
        "zs_day": -zs_day_i,
        "delta_ds_norm": -delta_ds_i * 100.0 / lim_scale,
        # Module B
        "dif_norm": -float(ind["dif_norm"][i]),
        "hist_norm": -float(ind["hist_norm"][i]),
        "above_zero": float(ind["above_zero"][i]),
        "green_shrink_2": float(ind["green_shrink_2"][i]),
        "bull_div_ratio": float(ind["bull_div_ratio"][i]),
        "bull_area_decay": float(ind["bull_area_decay"][i]),
        # Module C
        "vol_ratio_5_20_log": vr520_log,
        "vol_contract_flag": vol_contract_flag,
        "bias_shrink_compound": bias_shrink_b,
        # Module D
        "higher_low_support": float(ind["higher_low_support"][i]),
        "dist_to_hi_prior": float(ind["dist_to_hi_prior"][i]),
        "dist_prev_hi": dist_prev_hi,
        "has_prev48": has_prev48,
        "is_pm": is_pm,
        "slot_norm": slot_norm,
    }


def check_confirmation(
    side: str,
    mode: str,
    i: int,
    ind: dict[str, np.ndarray],
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
) -> bool:
    ci = float(c[i])
    cp = float(c[i - 1])
    if side == "sell":
        if not (ci < cp):
            return False
        if mode == "1bar":
            return True
        if mode == "2bar":
            return bool(ind["valid_bar"][i - 1]) and float(h[i]) <= float(h[i - 1]) and ci < float(o[i])
        raise ValueError(f"Unknown sell confirm mode: {mode}")

    # buy
    if not (ci > cp):
        return False
    if mode == "1bar":
        return True
    two_bar = bool(ind["valid_bar"][i - 1]) and float(l[i]) >= float(l[i - 1]) and ci > float(o[i])
    if mode == "2bar":
        return two_bar
    if mode == "2bar_or_struct":
        return two_bar or int(ind["higher_low_support"][i]) == 1 or int(ind["green_shrink_2"][i]) == 1
    raise ValueError(f"Unknown buy confirm mode: {mode}")


# LightGBM C++ kZeroThreshold is single-precision 1e-35f (1.0000000180025095e-35)
LGB_ZERO_THRESHOLD = float(np.float32(1e-35))
_MISSING_TYPE_TO_CODE = {"None": 0, "Zero": 1, "NaN": 2}
_CODE_TO_MISSING_TYPE = {0: "None", 1: "Zero", 2: "NaN"}


V5_BUY_FEATS = [
    # 1. Multi-horizon VWAP & Location
    "ds_day_norm",
    "ds_day_sig30",
    "zs_day",
    "delta_ds_norm",
    "ds_sess_norm",
    "zs_sess",
    "dr30_clean_norm",
    "zr30_clean",
    "ds_p_norm",
    "dr30_p_norm",
    "zs_p",
    "zr30_p",
    "ds_sess_vs_day",
    "vwap_r30_vs_day_sig30",
    "vwap_reclaim_cross",
    "vwap_slope_10",
    "c_above_vwap_frac_20",
    "min_ds_15_norm",
    "max_ds_15_norm",
    # 2. Intraday Return, Drawdown, Upswing & Structure
    "open_ret_norm",
    "intraday_dd_from_open_sig30",
    "pos_range",
    "pullback_from_hi_sig30",
    "bounce_from_lo_sig30",
    "retrace_upswing",
    "bars_since_hi_norm",
    "bars_since_lo_norm",
    "dist_to_lo_prior",
    "dist_to_hi_prior",
    "higher_low_support",
    # 3. Multi-horizon Momentum & Volatility
    "r1_sig",
    "v5_i",
    "v10_i",
    "v20_i",
    "v5_accel",
    "sig30_bps",
    "atr_rel",
    "sigma_ratio_day_prev",
    "er25",
    # 4. Volume Clock, Absorption & Micro-Bar Geometry
    "vr_log",
    "vr520_log",
    "vol_contract_flag",
    "signed_vol_imb5",
    "amihud_5m_rel",
    "up_down_vol_ratio_10",
    "clv",
    "bvwap_pos",
    "lower_wick_ratio",
    "body_ratio",
    "climax_buy_absorb",
    # 5. Causal MACDfs(12,26,9)
    "dif_norm",
    "hist_norm",
    "above_zero",
    "green_shrink_2",
    "hist_shrink_2",
    "bull_div_ratio",
    "bull_area_decay",
    "hist_turn_up",
    "neg_wave_bars",
    "pos_wave_bars",
    "min_hist_10",
    # 6. Prior Causal Reverse-T / Spike Memory (strictly j < i)
    "v4_sell_prior_flag",
    "bars_since_v4_sell_norm",
    "ret_since_v4_sell_sig30",
    "max_zs_day_prior",
    "max_ds_day_prior_norm",
    "min_ds_day_prior_norm",
    # 7. Masked prev48 Context (zeroed when unavailable or ex_jump; NO independent prev_close)
    "has_prev48",
    "day_ret_p48_norm",
    "overnight_gap_sig30",
    "prev_ret_1d_sig30",
    "prev_ret_last1h_sig30",
    "prev_am_vs_pm_ret",
    "prev_pos_in_range",
    "prev_range_sig30",
    "dist_prev_hi",
    "dist_prev_lo",
    # 8. Regime & Clock
    "board_lim_scale",
    "is_pm",
    "slot_norm",
    "is_early_am",
]


def extract_v5_buy_slot_features(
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
) -> dict[str, float]:
    """
    Strictly causal V5 Buy feature extractor at slot i.
    Uses ONLY [0..i], masked prev48 (never prev_close independently), and prior_sell_i < i.
    """
    ci = float(c[i])
    c_prev = float(c[i - 1])
    s1_i = float(ind["sigma_1m"][i])
    s1_p = float(ind["sigma_1m"][i - 1])
    s30_i = float(sig30[i]) if i < len(sig30) and np.isfinite(sig30[i]) else 0.0080
    s30_safe = max(s30_i, 1e-4)
    mv20 = float(ind["mean_v20"][i])
    sb_s = max(s1_i * 5.0, 0.0040)
    sb_r30 = max(s1_i * math.sqrt(15.0), 0.0040)

    vw_day_i = float(ind["vwap_day"][i])
    vw_sess_i = float(ind["vwap_sess"][i])
    vw_r30_i = float(ind["vwap_roll30_clean"][i])
    vw_sess_p = float(ind["vwap_sess"][i - 1])
    vw_r30_p = float(ind["vwap_roll30_clean"][i - 1])

    ds_day_i = float(ind["ds_day"][i]) if np.isfinite(ind["ds_day"][i]) else 0.0
    zs_day_i = float(ind["zs_day"][i])
    delta_ds_i = float(ind["delta_ds"][i])

    ds_sess_i = (ci / vw_sess_i - 1.0) if (np.isfinite(vw_sess_i) and vw_sess_i > 0.0) else 0.0
    dr30_i = (ci / vw_r30_i - 1.0) if (np.isfinite(vw_r30_i) and vw_r30_i > 0.0) else 0.0
    zs_sess_i = ds_sess_i / sb_s
    zr30_i = dr30_i / sb_r30

    ds_p = (c_prev / vw_sess_p - 1.0) if (np.isfinite(vw_sess_p) and vw_sess_p > 0.0) else 0.0
    dr30_p = (c_prev / vw_r30_p - 1.0) if (np.isfinite(vw_r30_p) and vw_r30_p > 0.0) else 0.0
    zs_p = ds_p / sb_s
    zr30_p = dr30_p / sb_r30

    ds_sess_vs_day = (
        ((vw_sess_i / vw_day_i - 1.0) * 100.0 / lim_scale)
        if (np.isfinite(vw_sess_i) and np.isfinite(vw_day_i) and vw_day_i > 0.0)
        else 0.0
    )
    vwap_r30_vs_day_sig30 = (
        ((vw_r30_i / vw_day_i - 1.0) / s30_safe)
        if (np.isfinite(vw_r30_i) and np.isfinite(vw_day_i) and vw_day_i > 0.0)
        else 0.0
    )
    ds_day_sig30 = ds_day_i / s30_safe

    open_ret = (ci / first_open - 1.0) if (np.isfinite(first_open) and first_open > 0.0) else 0.0
    intraday_dd_from_open_sig30 = open_ret / s30_safe
    hi_d = float(ind["hi_day"][i]) if np.isfinite(ind["hi_day"][i]) else ci
    lo_d = float(ind["lo_day"][i]) if np.isfinite(ind["lo_day"][i]) else ci
    lo_bh = float(ind["lo_before_hi"][i]) if np.isfinite(ind["lo_before_hi"][i]) else lo_d
    lo_pr = float(ind["lo_prior"][i]) if np.isfinite(ind["lo_prior"][i]) else lo_d

    pullback_from_hi_sig30 = (hi_d - ci) / (ci * s30_safe)
    bounce_from_lo_sig30 = (ci - lo_d) / (ci * s30_safe)
    retrace_upswing = (hi_d - ci) / max(hi_d - lo_bh, 1e-6) if hi_d > lo_bh + 1e-9 else 0.0
    dist_to_lo_prior = (ci - lo_pr) / (ci * s30_safe)

    rl = int(ind["run_len"][i])
    r1_sig = math.log(ci / c_prev) / max(s1_i, 1e-4) if (rl >= 2 and c_prev > 0.0 and i != 120) else 0.0
    v5_i = math.log(ci / float(c[i - 5])) / max(s1_i * math.sqrt(5.0), 1e-4) if (rl >= 6 and c[i - 5] > 0.0) else r1_sig
    v10_i = math.log(ci / float(c[i - 10])) / max(s1_i * math.sqrt(10.0), 1e-4) if (rl >= 11 and c[i - 10] > 0.0) else v5_i
    v20_i = math.log(ci / float(c[i - 20])) / max(s1_i * math.sqrt(20.0), 1e-4) if (rl >= 21 and c[i - 20] > 0.0) else v10_i
    if rl >= 11 and c[i - 5] > 0.0 and c[i - 10] > 0.0 and s1_p > 0.0:
        s1_m5 = float(ind["sigma_1m"][i - 5])
        v5_m5 = math.log(float(c[i - 5]) / float(c[i - 10])) / max(s1_m5 * math.sqrt(5.0), 1e-4)
        v5_accel = v5_i - v5_m5
    else:
        v5_accel = 0.0

    er_v = float(ind["er25"][i]) if np.isfinite(ind["er25"][i]) else 0.5
    vr_log = math.log((float(v_shares[i]) + 1.0) / (mv20 + 1.0))
    vr520_i = float(ind["vol_ratio_5_20"][i])
    vr520_log = math.log(max(vr520_i, 1e-4))
    atr_rel = (float(ind["atr14"][i]) / ci) / max(s1_i, 1e-4) if np.isfinite(ind["atr14"][i]) else 1.0

    has_sell_prior = (prior_sell_i >= 0) and (prior_sell_i < i) and (prior_sell_px > 0.0)
    v4_sell_prior_flag = 1.0 if has_sell_prior else 0.0
    bars_since_v4_sell_norm = float(i - prior_sell_i) / 240.0 if has_sell_prior else 0.0
    ret_since_v4_sell_sig30 = ((prior_sell_px - ci) / (ci * s30_safe)) if has_sell_prior else 0.0

    has_p48 = (
        use_prev_prior
        and (not ex_jump)
        and (prev48 is not None)
        and (len(prev48) == 48)
    )
    has_prev48_f = 1.0 if has_p48 else 0.0
    if has_p48:
        p48_last = float(prev48[47])
        p48_first = float(prev48[0])
        p48_mid = float(prev48[23])
        p48_1h = float(prev48[35])
        p48_hi = float(np.max(prev48))
        p48_lo = float(np.min(prev48))
        day_ret_p48_norm = (ci / p48_last - 1.0) * 100.0 / lim_scale
        overnight_gap_sig30 = (first_open / p48_last - 1.0) / s30_safe
        prev_ret_1d_sig30 = (p48_last / p48_first - 1.0) / s30_safe
        prev_ret_last1h_sig30 = (p48_last / p48_1h - 1.0) / s30_safe
        prev_am_vs_pm_ret = (p48_last / p48_mid - 1.0) / s30_safe
        prev_pos_in_range = (p48_last - p48_lo) / max(p48_hi - p48_lo, 1e-6) if p48_hi > p48_lo + 1e-9 else 0.5
        prev_range_sig30 = (p48_hi - p48_lo) / (p48_last * s30_safe) if p48_last > 0.0 else 0.0
        dist_prev_hi = (ci - p48_hi) / (ci * s30_safe)
        dist_prev_lo = (ci - p48_lo) / (ci * s30_safe)
        sigma_ratio_day_prev = s1_i / max(s1_prev, 1e-4)
    else:
        day_ret_p48_norm = open_ret * 100.0 / lim_scale
        overnight_gap_sig30 = 0.0
        prev_ret_1d_sig30 = 0.0
        prev_ret_last1h_sig30 = 0.0
        prev_am_vs_pm_ret = 0.0
        prev_pos_in_range = 0.5
        prev_range_sig30 = 0.0
        dist_prev_hi = 0.0
        dist_prev_lo = 0.0
        sigma_ratio_day_prev = 1.0

    return {
        "ds_day_norm": ds_day_i * 100.0 / lim_scale,
        "ds_day_sig30": ds_day_sig30,
        "zs_day": zs_day_i,
        "delta_ds_norm": delta_ds_i * 100.0 / lim_scale,
        "ds_sess_norm": ds_sess_i * 100.0 / lim_scale,
        "zs_sess": zs_sess_i,
        "dr30_clean_norm": dr30_i * 100.0 / lim_scale,
        "zr30_clean": zr30_i,
        "ds_p_norm": ds_p * 100.0 / lim_scale,
        "dr30_p_norm": dr30_p * 100.0 / lim_scale,
        "zs_p": zs_p,
        "zr30_p": zr30_p,
        "ds_sess_vs_day": ds_sess_vs_day,
        "vwap_r30_vs_day_sig30": vwap_r30_vs_day_sig30,
        "vwap_reclaim_cross": float(ind["vwap_reclaim_cross"][i]),
        "vwap_slope_10": float(ind["vwap_slope_10"][i]),
        "c_above_vwap_frac_20": float(ind["c_above_vwap_frac_20"][i]),
        "min_ds_15_norm": float(ind["min_ds_15"][i]) * 100.0 / lim_scale,
        "max_ds_15_norm": float(ind["max_ds_15"][i]) * 100.0 / lim_scale,
        "open_ret_norm": open_ret * 100.0 / lim_scale,
        "intraday_dd_from_open_sig30": intraday_dd_from_open_sig30,
        "pos_range": float(ind["pos_range"][i]) if np.isfinite(ind["pos_range"][i]) else 0.5,
        "pullback_from_hi_sig30": pullback_from_hi_sig30,
        "bounce_from_lo_sig30": bounce_from_lo_sig30,
        "retrace_upswing": retrace_upswing,
        "bars_since_hi_norm": float(ind["bars_since_hi"][i]) / 240.0,
        "bars_since_lo_norm": float(ind["bars_since_lo"][i]) / 240.0,
        "dist_to_lo_prior": dist_to_lo_prior,
        "dist_to_hi_prior": float(ind["dist_to_hi_prior"][i]),
        "higher_low_support": float(ind["higher_low_support"][i]),
        "r1_sig": r1_sig,
        "v5_i": v5_i,
        "v10_i": v10_i,
        "v20_i": v20_i,
        "v5_accel": v5_accel,
        "sig30_bps": s30_i * 1e4,
        "atr_rel": atr_rel,
        "sigma_ratio_day_prev": sigma_ratio_day_prev,
        "er25": er_v,
        "vr_log": vr_log,
        "vr520_log": vr520_log,
        "vol_contract_flag": float(ind["vol_contract_flag"][i]),
        "signed_vol_imb5": float(ind["signed_vol_imb5"][i]),
        "amihud_5m_rel": float(ind["amihud_5m_rel"][i]),
        "up_down_vol_ratio_10": float(ind["up_down_vol_ratio_10"][i]),
        "clv": float(ind["clv"][i]) if np.isfinite(ind["clv"][i]) else 0.5,
        "bvwap_pos": float(ind["bar_vwap_pos"][i]) if np.isfinite(ind["bar_vwap_pos"][i]) else 0.5,
        "lower_wick_ratio": float(ind["lower_wick_ratio"][i]),
        "body_ratio": float(ind["body_ratio"][i]),
        "climax_buy_absorb": float(ind["climax_buy_absorb"][i]),
        "dif_norm": float(ind["dif_norm"][i]),
        "hist_norm": float(ind["hist_norm"][i]),
        "above_zero": float(ind["above_zero"][i]),
        "green_shrink_2": float(ind["green_shrink_2"][i]),
        "hist_shrink_2": float(ind["hist_shrink_2"][i]),
        "bull_div_ratio": float(ind["bull_div_ratio"][i]),
        "bull_area_decay": float(ind["bull_area_decay"][i]),
        "hist_turn_up": float(ind["hist_turn_up"][i]),
        "neg_wave_bars": float(ind["neg_wave_bars"][i]),
        "pos_wave_bars": float(ind["pos_wave_bars"][i]),
        "min_hist_10": float(ind["min_hist_10"][i]),
        "v4_sell_prior_flag": v4_sell_prior_flag,
        "bars_since_v4_sell_norm": bars_since_v4_sell_norm,
        "ret_since_v4_sell_sig30": ret_since_v4_sell_sig30,
        "max_zs_day_prior": float(ind["max_zs_day_prior"][i]),
        "max_ds_day_prior_norm": float(ind["max_ds_day_prior"][i]) * 100.0 / lim_scale,
        "min_ds_day_prior_norm": float(ind["min_ds_day_prior"][i]) * 100.0 / lim_scale,
        "has_prev48": has_prev48_f,
        "day_ret_p48_norm": day_ret_p48_norm,
        "overnight_gap_sig30": overnight_gap_sig30,
        "prev_ret_1d_sig30": prev_ret_1d_sig30,
        "prev_ret_last1h_sig30": prev_ret_last1h_sig30,
        "prev_am_vs_pm_ret": prev_am_vs_pm_ret,
        "prev_pos_in_range": prev_pos_in_range,
        "prev_range_sig30": prev_range_sig30,
        "dist_prev_hi": dist_prev_hi,
        "dist_prev_lo": dist_prev_lo,
        "board_lim_scale": lim_scale,
        "is_pm": 1.0 if i >= 120 else 0.0,
        "slot_norm": float(i) / 240.0,
        "is_early_am": 1.0 if i < 30 else 0.0,
    }


def eval_gbdt_compact(
    trees: list[dict],
    base_score: float,
    output_mode: str,
    x_vec: np.ndarray | list[float],
    default_missing_type: str = "None",
) -> float:
    default_mt_code = _MISSING_TYPE_TO_CODE.get(default_missing_type, 0)
    raw = float(base_score)
    for tr in trees:
        f_arr = tr["featureIdx"]
        thr_arr = tr["threshold"]
        lc_arr = tr["leftChild"]
        rc_arr = tr["rightChild"]
        dl_arr = tr["defaultLeft"]
        lv_arr = tr["leafValue"]
        mt_arr = tr.get("missingType")
        node = 0
        while True:
            f = f_arr[node]
            if f < 0:
                raw += lv_arr[node]
                break
            v = float(x_vec[f])
            mt = mt_arr[node] if mt_arr is not None else default_mt_code
            if mt == 0:  # "None": NaN and |v| <= kZeroThreshold map to 0.0 before <= threshold
                if math.isnan(v) or abs(v) <= LGB_ZERO_THRESHOLD:
                    v = 0.0
                node = lc_arr[node] if v <= thr_arr[node] else rc_arr[node]
            elif mt == 1:  # "Zero": NaN and |v| <= kZeroThreshold follow defaultLeft
                if math.isnan(v) or abs(v) <= LGB_ZERO_THRESHOLD:
                    node = lc_arr[node] if dl_arr[node] else rc_arr[node]
                else:
                    node = lc_arr[node] if v <= thr_arr[node] else rc_arr[node]
            else:  # 2 = "NaN": only NaN follows defaultLeft
                if math.isnan(v):
                    node = lc_arr[node] if dl_arr[node] else rc_arr[node]
                else:
                    node = lc_arr[node] if v <= thr_arr[node] else rc_arr[node]
    if output_mode == "sigmoid":
        return 1.0 / (1.0 + math.exp(-max(min(raw, 30.0), -30.0)))
    return raw


V6_ADDED_FEATS = [
    # Liquidity / price / tick proxies (8)
    "log_cum_amt_per_slot",
    "log_amt_roll20",
    "amt_shock_log",
    "amihud_1m_rel",
    "tick_bps",
    "log_price",
    "bar_range_bps",
    "bar_range_sig1",
    # 1m microstructure / chop / vol shock (11)
    "upper_wick_ratio",
    "wick_asym",
    "lower_wick_max3",
    "chop_rng_ratio",
    "rv5_vs_sig30",
    "bvwap_vs_close",
    "clv_chg_1",
    "vol_surge_1_prev",
    "vol_decel_after_flush",
    "consec_down_prior",
    "rebound_from_3bar_lo_sig1",
    # Opening-10m & VWAP slope / curvature (10)
    "open_10m_ret_sig30",
    "open_10m_range_sig30",
    "reclaim_first_open",
    "vwap_day_slope_5",
    "vwap_day_accel",
    "vwap_sess_slope_5",
    "vwap_sess_slope_10",
    "vwap_r30_slope_5",
    "ds_day_slope_5",
    "c_above_vwap_frac_10",
    # Multi-horizon pullback / reclaim & MACDfs (9)
    "pos_in_roll30",
    "pos_in_roll60",
    "pullback_from_hi60_sig30",
    "bounce_from_lo30_sig30",
    "dea_norm",
    "dif_slope_3",
    "hist_slope_2",
    "macd_golden_cross",
    "bull_div_turning",
    # Richer masked prev48 context (7)
    "prev_ret_first30m_sig30",
    "prev_ret_last30m_sig30",
    "prev_ret_am_sig30",
    "prev_er_48",
    "prev_am_pm_vol_ratio",
    "prev_close_vs_mean_sig30",
    "gap_vs_prev_range",
    # Board regime (2)
    "is_star",
    "is_chinext",
]

V6_BUY_FEATS = list(V5_BUY_FEATS) + list(V6_ADDED_FEATS)


def extract_v6_buy_slot_features(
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
) -> dict[str, float]:
    """
    Strictly causal V6 Buy feature extractor at slot i.
    Uses ONLY [0..i], masked prev48 (zeroed on !use_prev_prior or ex_jump), and prior_sell_i < i.
    """
    fmap = extract_v5_buy_slot_features(
        i, ind, o, h, l, c, v_shares, sig30, first_open, lim_scale,
        use_prev_prior, ex_jump, prev48, s1_prev, prior_sell_i, prior_sell_px,
    )

    ci = float(c[i])
    hi = float(h[i])
    li = float(l[i])
    s1_i = float(ind["sigma_1m"][i])
    s1_safe = max(s1_i, 1e-4)
    s30_i = float(sig30[i]) if i < len(sig30) and np.isfinite(sig30[i]) else 0.0080
    s30_safe = max(s30_i, 1e-4)

    # Liquidity / price / tick proxies
    fmap["log_cum_amt_per_slot"] = float(ind["log_cum_amt_per_slot"][i])
    fmap["log_amt_roll20"] = float(ind["log_amt_roll20"][i])
    fmap["amt_shock_log"] = float(ind["amt_shock_log"][i])
    fmap["amihud_1m_rel"] = float(ind["amihud_1m_rel"][i])
    fmap["tick_bps"] = (100.0 / ci) if ci > 0.0 else 0.0
    fmap["log_price"] = math.log(max(ci, 0.01))
    rng_frac = (hi - li) / ci if ci > 0.0 else 0.0
    fmap["bar_range_bps"] = rng_frac * 1e4
    fmap["bar_range_sig1"] = rng_frac / s1_safe

    # 1m microstructure / chop / vol shock
    fmap["upper_wick_ratio"] = float(ind["upper_wick_ratio"][i])
    fmap["wick_asym"] = float(ind["wick_asym"][i])
    fmap["lower_wick_max3"] = float(ind["lower_wick_max3"][i])
    fmap["chop_rng_ratio"] = float(ind["chop_rng_ratio"][i])
    fmap["rv5_vs_sig30"] = float(ind["rv5_vs_sig30"][i])
    fmap["bvwap_vs_close"] = float(ind["bvwap_vs_close"][i])
    fmap["clv_chg_1"] = float(ind["clv_chg_1"][i])
    fmap["vol_surge_1_prev"] = float(ind["vol_surge_1_prev"][i])
    fmap["vol_decel_after_flush"] = float(ind["vol_decel_after_flush"][i])
    fmap["consec_down_prior"] = float(ind["consec_down_prior"][i])
    fmap["rebound_from_3bar_lo_sig1"] = float(ind["rebound_from_3bar_lo_sig1"][i])

    # Opening-10m & VWAP slope / curvature
    fmap["open_10m_ret_sig30"] = float(ind["open_10m_ret_sig30"][i])
    fmap["open_10m_range_sig30"] = float(ind["open_10m_range_sig30"][i])
    fmap["reclaim_first_open"] = float(ind["reclaim_first_open"][i])
    fmap["vwap_day_slope_5"] = float(ind["vwap_day_slope_5"][i])
    fmap["vwap_day_accel"] = float(ind["vwap_day_accel"][i])
    fmap["vwap_sess_slope_5"] = float(ind["vwap_sess_slope_5"][i])
    fmap["vwap_sess_slope_10"] = float(ind["vwap_sess_slope_10"][i])
    fmap["vwap_r30_slope_5"] = float(ind["vwap_r30_slope_5"][i])
    fmap["ds_day_slope_5"] = float(ind["ds_day_slope_5"][i])
    fmap["c_above_vwap_frac_10"] = float(ind["c_above_vwap_frac_10"][i])

    # Multi-horizon pullback / reclaim & MACDfs
    hi30_p = float(ind["hi_roll30_prior"][i])
    lo30_p = float(ind["lo_roll30_prior"][i])
    hi60_p = float(ind["hi_roll60_prior"][i])
    lo60_p = float(ind["lo_roll60_prior"][i])

    if np.isfinite(hi30_p) and np.isfinite(lo30_p):
        hi30_eff = max(hi30_p, hi)
        lo30_eff = min(lo30_p, li)
        fmap["pos_in_roll30"] = ((ci - lo30_eff) / (hi30_eff - lo30_eff)) if (hi30_eff > lo30_eff + 1e-9) else 0.5
        fmap["bounce_from_lo30_sig30"] = (ci - lo30_p) / (ci * s30_safe)
    else:
        fmap["pos_in_roll30"] = fmap["pos_range"]
        fmap["bounce_from_lo30_sig30"] = fmap["bounce_from_lo_sig30"]

    if np.isfinite(hi60_p) and np.isfinite(lo60_p):
        hi60_eff = max(hi60_p, hi)
        lo60_eff = min(lo60_p, li)
        fmap["pos_in_roll60"] = ((ci - lo60_eff) / (hi60_eff - lo60_eff)) if (hi60_eff > lo60_eff + 1e-9) else 0.5
        fmap["pullback_from_hi60_sig30"] = (hi60_p - ci) / (ci * s30_safe)
    else:
        fmap["pos_in_roll60"] = fmap["pos_range"]
        fmap["pullback_from_hi60_sig30"] = fmap["pullback_from_hi_sig30"]

    dea_i = float(ind["dea"][i])
    fmap["dea_norm"] = dea_i / (ci * s1_safe) if ci > 0.0 else 0.0
    fmap["dif_slope_3"] = float(ind["dif_slope_3"][i])
    fmap["hist_slope_2"] = float(ind["hist_slope_2"][i])
    fmap["macd_golden_cross"] = float(ind["macd_golden_cross"][i])
    fmap["bull_div_turning"] = float(ind["bull_div_ratio"][i]) * (1.0 if int(ind["hist_turn_up"][i]) == 1 else 0.0)

    # Richer masked prev48 context (zeroed when unavailable or ex_jump)
    has_p48 = (
        use_prev_prior
        and (not ex_jump)
        and (prev48 is not None)
        and (len(prev48) == 48)
    )
    if has_p48:
        p48 = np.asarray(prev48, dtype=np.float64)
        p0 = float(p48[0])
        p5 = float(p48[5])
        p23 = float(p48[23])
        p41 = float(p48[41])
        p47 = float(p48[47])
        p_hi = float(np.max(p48))
        p_lo = float(np.min(p48))
        p_mean = float(np.mean(p48))
        lp = np.log(p48)
        diffs = np.diff(lp)
        path_sum = float(np.sum(np.abs(np.diff(p48))))
        rms_am = math.sqrt(float(np.mean(diffs[:23] * diffs[:23])))
        rms_pm = math.sqrt(float(np.mean(diffs[24:] * diffs[24:])))

        fmap["prev_ret_first30m_sig30"] = (p5 / p0 - 1.0) / s30_safe if p0 > 0.0 else 0.0
        fmap["prev_ret_last30m_sig30"] = (p47 / p41 - 1.0) / s30_safe if p41 > 0.0 else 0.0
        fmap["prev_ret_am_sig30"] = (p23 / p0 - 1.0) / s30_safe if p0 > 0.0 else 0.0
        fmap["prev_er_48"] = abs(p47 - p0) / max(path_sum, 1e-9)
        fmap["prev_am_pm_vol_ratio"] = math.log((rms_am + 1e-5) / (rms_pm + 1e-5))
        fmap["prev_close_vs_mean_sig30"] = (p47 / p_mean - 1.0) / s30_safe if p_mean > 0.0 else 0.0
        fmap["gap_vs_prev_range"] = (first_open - p47) / max(p_hi - p_lo, p47 * 0.005) if (np.isfinite(first_open) and p47 > 0.0) else 0.0
    else:
        fmap["prev_ret_first30m_sig30"] = 0.0
        fmap["prev_ret_last30m_sig30"] = 0.0
        fmap["prev_ret_am_sig30"] = 0.0
        fmap["prev_er_48"] = 0.0
        fmap["prev_am_pm_vol_ratio"] = 0.0
        fmap["prev_close_vs_mean_sig30"] = 0.0
        fmap["gap_vs_prev_range"] = 0.0

    # Board indicators
    code6 = extract_code6(symbol) if symbol else ""
    fmap["is_star"] = 1.0 if (code6 and is_star_symbol(code6)) else 0.0
    fmap["is_chinext"] = 1.0 if (code6 and code6.startswith(("300", "301", "302"))) else 0.0
    return fmap


def eval_xgb_compact_f32(
    trees: list[dict],
    base_score: float,
    output_mode: str,
    x_vec: np.ndarray | list[float],
) -> float:
    acc = np.float32(base_score)
    for tr in trees:
        f_arr = tr["featureIdx"]
        thr_arr = tr["threshold"]
        lc_arr = tr["leftChild"]
        rc_arr = tr["rightChild"]
        dl_arr = tr["defaultLeft"]
        lv_arr = tr["leafValue"]
        node = 0
        while True:
            f = f_arr[node]
            if f < 0:
                acc = np.float32(acc + np.float32(lv_arr[node]))
                break
            v = np.float32(x_vec[f])
            if np.isnan(v):
                node = lc_arr[node] if dl_arr[node] else rc_arr[node]
            else:
                node = lc_arr[node] if v < np.float32(thr_arr[node]) else rc_arr[node]
    raw = float(acc)
    if output_mode == "sigmoid":
        return 1.0 / (1.0 + math.exp(-max(min(raw, 30.0), -30.0)))
    return raw


def eval_component(comp: dict, x_vec: np.ndarray | list[float]) -> float:
    eng = comp.get("engine", "lgbm")
    if eng == "lgbm":
        return eval_gbdt_compact(
            comp["trees"],
            float(comp.get("baseScore", 0.0)),
            str(comp.get("outputMode", "sigmoid")),
            x_vec,
            str(comp.get("missingType", "None")),
        )
    if eng == "xgb":
        return eval_xgb_compact_f32(
            comp["trees"],
            float(comp.get("baseScore", 0.0)),
            str(comp.get("outputMode", "linear")),
            x_vec,
        )
    raise ValueError(f"Unknown gbdt_compact_v6 component engine: {eng}")


def eval_gbdt_compact_v6(bgate: dict, x_vec: np.ndarray | list[float], sig30_bps: float = 100.0) -> float:
    comps = bgate["components"]
    outs = [eval_component(c_obj, x_vec) for c_obj in comps]
    cmode = str(bgate.get("combineMode", "weighted_sum"))
    if cmode == "weighted_sum":
        return float(sum(float(c_obj.get("weight", 1.0)) * out for c_obj, out in zip(comps, outs)))
    if cmode == "prob_times_payoff":
        if len(comps) >= 3:
            p_val = sum(float(c_obj.get("weight", 1.0)) * out for c_obj, out in zip(comps[:-1], outs[:-1]))
            r_val = max(outs[-1], 0.0)
        else:
            p_val = outs[0]
            r_val = max(outs[1], 0.0)
        cap = float(bgate.get("payoffCap", 1e9))
        return float(p_val * min(r_val, cap))
    if cmode == "prob_times_sig30_cap":
        cap_s30 = float(bgate.get("sig30ScaleCap", 150.0))
        return float(outs[0] * min(max(sig30_bps, 40.0), cap_s30))
    if cmode == "dual_gate":
        mins = bgate.get("gateMinOutputs") or []
        for k, mval in enumerate(mins):
            if mval is not None and outs[k] < float(mval):
                return -1e9
        sub = str(bgate.get("dualCombine", "weighted_sum"))
        if sub == "product":
            return float(outs[0] * max(outs[1], 0.0))
        if sub == "primary_only":
            p_idx = int(bgate.get("primaryIndex", 0))
            return float(outs[p_idx])
        return float(sum(float(c_obj.get("weight", 1.0)) * out for c_obj, out in zip(comps, outs)))
    if cmode == "sl_penalized":
        lam = float(bgate.get("slPenaltyLambda", 1.0))
        flr = float(bgate.get("slPenaltyFloor", 0.30))
        p_sl = outs[1]
        pen = max(0.0, 1.0 - lam * max(p_sl - flr, 0.0))
        return float(outs[0] * pen)
    raise ValueError(f"Unknown combineMode: {cmode}")
