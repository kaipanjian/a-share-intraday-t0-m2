"""Strictly causal V7 Layer-3 Intraday Wave & Morphology indicators layered on top of untouched V4 & V5/V6 indicators."""
import math
import numpy as np
from numba import njit

from .indicators_v6 import compute_v6_indicators_dict


ZIG_DELTA = 0.005
VWAP_HYST_EPS = 0.0015


@njit(cache=True)
def compute_v7_buy_indicators_numba(
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
    v_shares: np.ndarray,
    valid_bar: np.ndarray,
    ds_day: np.ndarray,
    vwap_day: np.ndarray,
    sig30: np.ndarray,
    mean_v20: np.ndarray,
    clv: np.ndarray,
    lower_wick_ratio: np.ndarray,
    hist_arr: np.ndarray,
    hist_norm: np.ndarray,
    green_shrink_2: np.ndarray,
    bull_div_ratio: np.ndarray,
    hist_turn_up: np.ndarray,
    hi_day: np.ndarray,
    lo_before_hi: np.ndarray,
    vol_ratio_5_20: np.ndarray,
    c_above_vwap_frac_20: np.ndarray,
    higher_low_support: np.ndarray,
):
    """
    Strictly causal dynamic-prefix (1 <= n <= 240) Layer-3 wave & morphology engine.
    Pure primitive loops over [0..i] (zero SciPy/Pandas, 1:1 portable to TypeScript).
    Lunch-break safe: at first valid PM bar (i >= 120), resets ONLY the uncommitted
    active zigzag leg while preserving confirmed AM wave/peak/trough counts and extrema.
    """
    n = len(o)

    wave_cnt_causal = np.zeros(n, dtype=np.int32)
    peak_cnt_causal = np.zeros(n, dtype=np.int32)
    trough_cnt_causal = np.zeros(n, dtype=np.int32)
    higher_low_seq_cnt = np.zeros(n, dtype=np.int32)
    zig_dir_causal = np.zeros(n, dtype=np.int32)

    dist_last_trough_sig30 = np.zeros(n, dtype=np.float64)
    bars_since_last_trough = np.zeros(n, dtype=np.int32)
    dist_last_peak_sig30 = np.zeros(n, dtype=np.float64)
    double_bottom_trough_diff_sig30 = np.zeros(n, dtype=np.float64)

    range_converge_ratio = np.ones(n, dtype=np.float64)
    range_converge_prev = np.ones(n, dtype=np.float64)
    hi_15_prior = np.full(n, np.nan, dtype=np.float64)
    lo_15_prior = np.full(n, np.nan, dtype=np.float64)
    breakout_15_sig30 = np.zeros(n, dtype=np.float64)

    vwap_cross_cnt_today = np.zeros(n, dtype=np.int32)
    vwap_osc_rev_amp = np.zeros(n, dtype=np.float64)
    macd_green_shrink_streak = np.zeros(n, dtype=np.int32)

    pat_n_above_vwap = np.zeros(n, dtype=np.int32)
    n_pattern_score = np.zeros(n, dtype=np.float64)
    pat_w_bottom_macd = np.zeros(n, dtype=np.int32)
    w_bottom_score = np.zeros(n, dtype=np.float64)
    pat_consol_breakout = np.zeros(n, dtype=np.int32)
    consol_breakout_score = np.zeros(n, dtype=np.float64)

    up_mult = 1.0 + ZIG_DELTA
    dn_mult = 1.0 - ZIG_DELTA

    # Zigzag state
    has_zig_init = False
    pm_zig_reset_done = False
    zig_dir = 0
    zig_ext = 0.0
    zig_ext_slot = 0

    wave_cnt = 0
    peak_cnt = 0
    trough_cnt = 0
    hl_seq = 0
    has_peak = False
    last_peak_px = 0.0
    has_trough = False
    last_trough_px = 0.0
    prev_trough_px = 0.0
    last_trough_slot = -1

    # Running VWAP cross & oscillation (matches compute_single_day_dna 1:1)
    vw_n_valid = 0
    vw_side = 0
    vw_cross_cnt = 0
    vw_abs_ratio_sum = 0.0

    # MACDfs green-bar contraction streak
    has_prev_valid_hist = False
    prev_valid_hist = 0.0
    g_streak = 0

    for i in range(n):
        sess_start = 0 if i < 120 else 120

        # Strict prior same-session 15-bar high/low [max(sess_start, i-15)..i-1]
        if i - sess_start >= 8:
            hi15 = -1e18
            lo15 = 1e18
            cnt15 = 0
            lo_w15 = max(sess_start, i - 15)
            for k in range(lo_w15, i):
                if valid_bar[k]:
                    if h[k] > hi15:
                        hi15 = h[k]
                    if l[k] < lo15:
                        lo15 = l[k]
                    cnt15 += 1
            if cnt15 >= 8:
                hi_15_prior[i] = hi15
                lo_15_prior[i] = lo15

        if i >= 1:
            range_converge_prev[i] = range_converge_ratio[i - 1]

        if not valid_bar[i]:
            wave_cnt_causal[i] = wave_cnt
            peak_cnt_causal[i] = peak_cnt
            trough_cnt_causal[i] = trough_cnt
            higher_low_seq_cnt[i] = hl_seq
            zig_dir_causal[i] = zig_dir
            vwap_cross_cnt_today[i] = vw_cross_cnt
            vwap_osc_rev_amp[i] = (vw_abs_ratio_sum / float(vw_n_valid)) if vw_n_valid > 0 else 0.0
            macd_green_shrink_streak[i] = g_streak
            if i > 0 and i != 120:
                range_converge_ratio[i] = range_converge_ratio[i - 1]
            if has_trough:
                bars_since_last_trough[i] = i - last_trough_slot
            continue

        ci = c[i]
        s30_i = sig30[i] if i < len(sig30) and np.isfinite(sig30[i]) else 0.0080
        s30_safe = max(s30_i, 1e-4)

        # 1. Lunch-safe causal zigzag state machine
        if not has_zig_init:
            has_zig_init = True
            zig_dir = 0
            zig_ext = ci
            zig_ext_slot = i
            if i >= 120:
                pm_zig_reset_done = True
        elif i >= 120 and (not pm_zig_reset_done):
            # Reset ONLY uncommitted active leg on first valid PM bar; preserve confirmed AM waves/extrema
            pm_zig_reset_done = True
            zig_dir = 0
            zig_ext = ci
            zig_ext_slot = i
        else:
            if zig_dir == 0:
                if ci >= zig_ext * up_mult:
                    zig_dir = 1
                    zig_ext = ci
                    zig_ext_slot = i
                elif ci <= zig_ext * dn_mult:
                    zig_dir = -1
                    zig_ext = ci
                    zig_ext_slot = i
            elif zig_dir == 1:
                if ci > zig_ext:
                    zig_ext = ci
                    zig_ext_slot = i
                elif ci <= zig_ext * dn_mult:
                    peak_cnt += 1
                    wave_cnt += 1
                    last_peak_px = zig_ext
                    has_peak = True
                    zig_dir = -1
                    zig_ext = ci
                    zig_ext_slot = i
            else:
                if ci < zig_ext:
                    zig_ext = ci
                    zig_ext_slot = i
                elif ci >= zig_ext * up_mult:
                    new_tr = zig_ext
                    trough_cnt += 1
                    wave_cnt += 1
                    if has_trough and new_tr > last_trough_px:
                        hl_seq += 1
                    else:
                        hl_seq = 0
                    prev_trough_px = last_trough_px
                    last_trough_px = new_tr
                    last_trough_slot = zig_ext_slot
                    has_trough = True
                    zig_dir = 1
                    zig_ext = ci
                    zig_ext_slot = i

        wave_cnt_causal[i] = wave_cnt
        peak_cnt_causal[i] = peak_cnt
        trough_cnt_causal[i] = trough_cnt
        higher_low_seq_cnt[i] = hl_seq
        zig_dir_causal[i] = zig_dir

        if has_trough and ci > 0.0:
            dist_last_trough_sig30[i] = (ci - last_trough_px) / (ci * s30_safe)
            bars_since_last_trough[i] = i - last_trough_slot
        if has_peak and ci > 0.0:
            dist_last_peak_sig30[i] = (last_peak_px - ci) / (ci * s30_safe)
        if trough_cnt >= 2 and ci > 0.0:
            double_bottom_trough_diff_sig30[i] = (last_trough_px - prev_trough_px) / (ci * s30_safe)

        # 2. Range convergence ratio: 15m same-session range / 45m base range
        hi_rec = -1e18
        lo_rec = 1e18
        cnt_rec = 0
        for k in range(max(sess_start, i - 14), i + 1):
            if valid_bar[k]:
                if h[k] > hi_rec:
                    hi_rec = h[k]
                if l[k] < lo_rec:
                    lo_rec = l[k]
                cnt_rec += 1

        if cnt_rec >= 5 and ci > 0.0:
            hi_base = -1e18
            lo_base = 1e18
            cnt_base = 0
            for k in range(max(0, i - 44), i + 1):
                if valid_bar[k]:
                    if h[k] > hi_base:
                        hi_base = h[k]
                    if l[k] < lo_base:
                        lo_base = l[k]
                    cnt_base += 1
            if cnt_base >= 5:
                denom_b = max(hi_base - lo_base, ci * 0.002)
                rc = (hi_rec - lo_rec) / denom_b
                if rc > 1.0:
                    rc = 1.0
                elif rc < 0.0:
                    rc = 0.0
                range_converge_ratio[i] = rc

        # 3. Running VWAP cross count & oscillation amplitude (0.0015 hysteresis)
        vw_i = vwap_day[i]
        if np.isfinite(vw_i) and vw_i > 0.0 and ci > 0.0:
            vw_n_valid += 1
            ratio_vw = ci / vw_i - 1.0
            vw_abs_ratio_sum += abs(ratio_vw)
            if ratio_vw > VWAP_HYST_EPS:
                if vw_side == -1:
                    vw_cross_cnt += 1
                vw_side = 1
            elif ratio_vw < -VWAP_HYST_EPS:
                if vw_side == 1:
                    vw_cross_cnt += 1
                vw_side = -1
        vwap_cross_cnt_today[i] = vw_cross_cnt
        vwap_osc_rev_amp[i] = (vw_abs_ratio_sum / float(vw_n_valid)) if vw_n_valid > 0 else 0.0

        # 4. MACDfs green-bar contraction streak
        hv = hist_arr[i]
        if has_prev_valid_hist and hv < 0.0 and hv > prev_valid_hist:
            g_streak += 1
        else:
            g_streak = 0
        has_prev_valid_hist = True
        prev_valid_hist = hv
        macd_green_shrink_streak[i] = g_streak

        # 5. Quantified Intraday Buy Morphologies
        c_up = (i >= 1 and valid_bar[i - 1] and ci > c[i - 1])
        ds_i = ds_day[i] if np.isfinite(ds_day[i]) else 0.0
        ds_sig30 = ds_i / s30_safe
        hi_d = hi_day[i] if np.isfinite(hi_day[i]) else ci
        lo_bh = lo_before_hi[i] if np.isfinite(lo_before_hi[i]) else ci
        pb_sig30 = (hi_d - ci) / (ci * s30_safe) if ci > 0.0 else 0.0
        retrace_up = (hi_d - ci) / max(hi_d - lo_bh, 1e-6) if hi_d > lo_bh + 1e-9 else 0.0
        vr520_i = vol_ratio_5_20[i] if np.isfinite(vol_ratio_5_20[i]) else 1.0
        cabv20_i = c_above_vwap_frac_20[i] if np.isfinite(c_above_vwap_frac_20[i]) else 0.5

        # (a) N-pattern above-VWAP pullback
        is_n_pat = (
            ds_sig30 >= -0.30
            and cabv20_i >= 0.60
            and 0.45 <= pb_sig30 <= 2.50
            and 0.20 <= retrace_up <= 0.70
            and vr520_i < 1.0
            and c_up
        )
        if is_n_pat:
            pat_n_above_vwap[i] = 1
        if cabv20_i >= 0.50 and ds_sig30 >= -0.40 and hi_d > lo_bh + 1e-9:
            ret_sweet = max(0.0, 1.0 - abs(retrace_up - 0.45) / 0.35)
            vw_bonus = max(0.0, (cabv20_i - 0.50) * 2.0)
            vol_dry = max(0.0, min(1.5 - vr520_i, 1.0))
            n_pattern_score[i] = ret_sweet * (0.5 + vw_bonus) * vol_dry * (1.2 if c_up else 0.6)

        # (b) W-bottom / double-bottom + MACDfs green contraction
        has_dbl_tr = (
            has_trough
            and trough_cnt >= 2
            and (i - last_trough_slot) <= 25
            and last_trough_px >= prev_trough_px * (1.0 - 0.5 * s30_safe)
        )
        has_hl_struct = (higher_low_support[i] == 1) or has_dbl_tr or (hl_seq >= 1 and has_trough and (i - last_trough_slot) <= 25)
        has_macd_shrink = (
            (green_shrink_2[i] == 1)
            or (bull_div_ratio[i] > 0.0)
            or (hist_norm[i] < 0.0 and hist_turn_up[i] == 1)
            or (g_streak >= 2)
        )
        lwr_i = lower_wick_ratio[i] if np.isfinite(lower_wick_ratio[i]) else 0.0
        turn_ok = c_up or (lwr_i >= 0.30)
        if has_hl_struct and has_macd_shrink and turn_ok:
            pat_w_bottom_macd[i] = 1
        if has_hl_struct:
            w_sc = 0.5 + (0.5 if has_dbl_tr else 0.0) + min(float(g_streak), 4.0) * 0.25 + min(max(bull_div_ratio[i], 0.0), 1.5) * 0.5
            if not turn_ok:
                w_sc *= 0.4
            w_bottom_score[i] = w_sc

        # (c) Consolidation breakout
        hi15_p = hi_15_prior[i]
        rc_prev = range_converge_prev[i]
        clv_i = clv[i] if np.isfinite(clv[i]) else 0.5
        mv20_i = mean_v20[i]
        vr_log_i = math.log((v_shares[i] + 1.0) / (mv20_i + 1.0)) if (np.isfinite(mv20_i) and mv20_i > 0.0) else 0.0
        if np.isfinite(hi15_p) and ci > 0.0:
            brk_sig = (ci - hi15_p) / (ci * s30_safe)
            breakout_15_sig30[i] = brk_sig
            if rc_prev <= 0.55 and ci > hi15_p and clv_i >= 0.60 and vr_log_i >= 0.15:
                pat_consol_breakout[i] = 1
            if brk_sig > 0.0 and rc_prev < 0.85:
                consol_breakout_score[i] = (1.0 - rc_prev) * min(brk_sig, 2.5) * max(clv_i, 0.0) * max(1.0 + vr_log_i, 0.2)

    return (
        wave_cnt_causal,
        peak_cnt_causal,
        trough_cnt_causal,
        higher_low_seq_cnt,
        zig_dir_causal,
        dist_last_trough_sig30,
        bars_since_last_trough,
        dist_last_peak_sig30,
        double_bottom_trough_diff_sig30,
        range_converge_ratio,
        range_converge_prev,
        hi_15_prior,
        lo_15_prior,
        breakout_15_sig30,
        vwap_cross_cnt_today,
        vwap_osc_rev_amp,
        macd_green_shrink_streak,
        pat_n_above_vwap,
        n_pattern_score,
        pat_w_bottom_macd,
        w_bottom_score,
        pat_consol_breakout,
        consol_breakout_score,
    )


V7_BUY_INDICATOR_NAMES = (
    "wave_cnt_causal",
    "peak_cnt_causal",
    "trough_cnt_causal",
    "higher_low_seq_cnt",
    "zig_dir_causal",
    "dist_last_trough_sig30",
    "bars_since_last_trough",
    "dist_last_peak_sig30",
    "double_bottom_trough_diff_sig30",
    "range_converge_ratio",
    "range_converge_prev",
    "hi_15_prior",
    "lo_15_prior",
    "breakout_15_sig30",
    "vwap_cross_cnt_today",
    "vwap_osc_rev_amp",
    "macd_green_shrink_streak",
    "pat_n_above_vwap",
    "n_pattern_score",
    "pat_w_bottom_macd",
    "w_bottom_score",
    "pat_consol_breakout",
    "consol_breakout_score",
)


def compute_v7_indicators_dict(
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
    v_shares: np.ndarray,
    a_cny: np.ndarray,
    sigma_1m_prev: float,
    use_prev_prior: bool,
    sig30: np.ndarray,
) -> dict[str, np.ndarray]:
    """Computes V4/V5/V6 indicators untouched + V7 Layer-3 wave & morphology indicators."""
    ind = compute_v6_indicators_dict(o, h, l, c, v_shares, a_cny, sigma_1m_prev, use_prev_prior, sig30)
    tup_v7 = compute_v7_buy_indicators_numba(
        o,
        h,
        l,
        c,
        v_shares,
        ind["valid_bar"],
        ind["ds_day"],
        ind["vwap_day"],
        sig30,
        ind["mean_v20"],
        ind["clv"],
        ind["lower_wick_ratio"],
        ind["hist"],
        ind["hist_norm"],
        ind["green_shrink_2"],
        ind["bull_div_ratio"],
        ind["hist_turn_up"],
        ind["hi_day"],
        ind["lo_before_hi"],
        ind["vol_ratio_5_20"],
        ind["c_above_vwap_frac_20"],
        ind["higher_low_support"],
    )
    ind.update(dict(zip(V7_BUY_INDICATOR_NAMES, tup_v7)))
    return ind
