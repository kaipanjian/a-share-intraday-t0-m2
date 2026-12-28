from __future__ import annotations

import math
from typing import Any, Mapping, Sequence

from numba import njit, prange
import numpy as np
import polars as pl

BOARDS = ("SH_MAIN", "SZ_MAIN", "CHINEXT", "STAR")
BOARD_TO_ID = {"SH_MAIN": 0, "SZ_MAIN": 1, "CHINEXT": 2, "STAR": 3}

FALLBACK_MKT_MED_AMT_20D = 80_000_000.0
FALLBACK_MKT_MED_AMP_4D = 0.032

# Reconciled single-day DNA parameters (100% aligned with 5-day 1-minute history)
DNA_MIN_VALID_BARS = 120
DNA_MIN_VWAP_BARS = 60
DNA_SWING_DELTA = 0.006
DNA_DD_DELTA = 0.006
DNA_VWAP_HYST_EPS = 0.0015

# Layer-1 Pool gates (calibrated strictly on IS <= 2025-10-31)
POOL_MIN_PRIOR_ACTIVE_20D = 15
POOL_MIN_PRIOR_ACTIVE_5D = 4
POOL_MIN_C_PREV = 5.0
POOL_MIN_MED_AMT_20D = 50_000_000.0
POOL_MAX_ONE_TICK_5D = 1
POOL_MAX_LIMIT_DOWN_5D = 1
POOL_MIN_RET_5D = -0.20

POOL_MIN_DNA_DAYS = 2
POOL_MIN_SWING_MEAN = 3.5
POOL_MIN_VWAP_CROSS_MEAN = 2.0
POOL_MIN_DD_REC_MEAN = 1.5
POOL_MIN_VWAP_OSC_AMP_MEAN = 0.0040
POOL_MIN_CHOP_MEAN = 5.0

POOL_MIN_REL_AMT_MULT = 0.90
POOL_MIN_REL_AMP_MULT = 0.90
POOL_MIN_REL_SCORE = 1.15

DNA_FEATURE_NAMES = (
    "dna_valid_bars",
    "dna_swing_cnt",
    "dna_chop_ratio",
    "dna_vwap_cross_cnt",
    "dna_dd_recovery_cnt",
    "dna_vwap_osc_amp",
    "dna_er_day",
)

LAYER1_FEATURE_NAMES = (
    # Pool & hygiene metadata
    "in_layer1_pool",
    "prior_active_20d",
    "prior_active_5d",
    "c_prev",
    "med_amt_20d",
    "one_tick_cnt_5d",
    "limit_down_cnt_5d",
    "has_ex_jump_20d",
    # MA & trend position
    "dist_ma5",
    "dist_ma10",
    "dist_ma20",
    "ma5_slope_3d",
    "ma10_slope_5d",
    "ma_align_score",
    # Pullback & support/resistance
    "pullback_days_from_hi5",
    "pullback_days_from_hi20",
    "dd_from_hi5",
    "dd_from_hi20",
    "pos_in_20d_range",
    "dist_to_lo5",
    "dist_to_hi5",
    "dist_to_lo20",
    "dist_to_hi20",
    # Multi-day return, volatility & volume-price
    "ret_1d_t1",
    "ret_3d",
    "ret_5d",
    "amp_4d_mean",
    "amp_20d_mean",
    "amp_ratio_4_20",
    "vol_ratio_5_20",
    "up_down_vol_ratio_10d",
    "log_med_amt_20d",
    "mkt_med_amt_20d",
    "mkt_med_amp_4d",
    "rel_amt_vs_mkt",
    "rel_amp_vs_mkt",
    "layer1_rel_score",
    # Prior 1-4d intraday DNA summary
    "dna_days_used",
    "dna_swing_cnt_mean",
    "dna_swing_cnt_min",
    "dna_chop_ratio_mean",
    "dna_vwap_cross_cnt_mean",
    "dna_dd_recovery_cnt_mean",
    "dna_vwap_osc_amp_mean",
    "dna_vwap_osc_amp_min",
    "dna_er_day_mean",
    "dna_t1_swing_ratio",
)


@njit(cache=True)
def _compute_single_day_dna_nb(
    close_1m: np.ndarray,
    vwap_day_1m: np.ndarray,
    vol_1m: np.ndarray,
) -> tuple[int, float, float, float, float, float, float]:
    n = close_1m.shape[0]
    vb = np.zeros(n, dtype=np.uint8)
    n_valid = 0
    for k in range(n):
        c = close_1m[k]
        v = vol_1m[k]
        if math.isfinite(c) and c > 0.0 and math.isfinite(v) and v > 0.0:
            vb[k] = 1
            n_valid += 1

    if n_valid < DNA_MIN_VALID_BARS:
        return (
            n_valid,
            math.nan,
            math.nan,
            math.nan,
            math.nan,
            math.nan,
            math.nan,
        )

    c_seq = np.empty(n_valid, dtype=np.float64)
    idx = 0
    for k in range(n):
        if vb[k] == 1:
            c_seq[idx] = close_1m[k]
            idx += 1

    # 1. Zigzag swing reversals (delta = 0.006)
    direction = 0
    ext = c_seq[0]
    swing_cnt = 0

    # 2. Drawdown & 50% recovery count (delta = 0.006)
    run_hi = c_seq[0]
    in_dd = False
    trough = run_hi
    dd_rec_cnt = 0

    # 3. Path & range for chop_ratio / er_day
    path = 0.0
    c_min = c_seq[0]
    c_max = c_seq[0]
    prev_p = c_seq[0]

    up_mult = 1.0 + DNA_SWING_DELTA
    dn_mult = 1.0 - DNA_SWING_DELTA
    dd_mult = 1.0 - DNA_DD_DELTA

    for i in range(1, n_valid):
        p = c_seq[i]
        path += abs(p - prev_p)
        prev_p = p
        if p < c_min:
            c_min = p
        if p > c_max:
            c_max = p

        # Swing state machine
        if direction == 0:
            if p >= ext * up_mult:
                direction = 1
                ext = p
            elif p <= ext * dn_mult:
                direction = -1
                ext = p
        elif direction == 1:
            if p > ext:
                ext = p
            elif p <= ext * dn_mult:
                swing_cnt += 1
                direction = -1
                ext = p
        else:
            if p < ext:
                ext = p
            elif p >= ext * up_mult:
                swing_cnt += 1
                direction = 1
                ext = p

        # Drawdown-recovery state machine
        if not in_dd:
            if p > run_hi:
                run_hi = p
            elif p <= run_hi * dd_mult:
                in_dd = True
                trough = p
        else:
            if p < trough:
                trough = p
            if p >= trough + 0.5 * (run_hi - trough) or p > run_hi:
                dd_rec_cnt += 1
                in_dd = False
                run_hi = p

    rng = c_max - c_min
    min_rng = c_seq[0] * 0.001
    if min_rng < 1e-6:
        min_rng = 1e-6
    denom_rng = rng if rng > min_rng else min_rng
    chop_ratio = path / denom_rng
    denom_path = path if path > 1e-6 else 1e-6
    er_day = abs(c_seq[n_valid - 1] - c_seq[0]) / denom_path

    # 4. VWAP cross count & oscillation amplitude
    n_vw = 0
    side = 0
    cross_cnt = 0
    abs_ratio_sum = 0.0
    for k in range(n):
        if vb[k] == 1:
            vw = vwap_day_1m[k]
            if math.isfinite(vw) and vw > 0.0:
                n_vw += 1
                ratio = close_1m[k] / vw - 1.0
                abs_ratio_sum += abs(ratio)
                if ratio > DNA_VWAP_HYST_EPS:
                    if side == -1:
                        cross_cnt += 1
                    side = 1
                elif ratio < -DNA_VWAP_HYST_EPS:
                    if side == 1:
                        cross_cnt += 1
                    side = -1

    if n_vw < DNA_MIN_VWAP_BARS:
        vwap_cross = math.nan
        vwap_osc_amp = math.nan
    else:
        vwap_cross = float(cross_cnt)
        vwap_osc_amp = abs_ratio_sum / float(n_vw)

    return (
        n_valid,
        float(swing_cnt),
        chop_ratio,
        vwap_cross,
        float(dd_rec_cnt),
        vwap_osc_amp,
        er_day,
    )


@njit(parallel=True, cache=True)
def compute_day_dna_batch_numba(
    close_mat: np.ndarray,
    vwap_mat: np.ndarray,
    vol_mat: np.ndarray,
) -> tuple[
    np.ndarray,
    np.ndarray,
    np.ndarray,
    np.ndarray,
    np.ndarray,
    np.ndarray,
    np.ndarray,
]:
    n_stocks = close_mat.shape[0]
    valid_bars = np.zeros(n_stocks, dtype=np.int16)
    swing_cnt = np.full(n_stocks, np.nan, dtype=np.float32)
    chop_ratio = np.full(n_stocks, np.nan, dtype=np.float64)
    vwap_cross = np.full(n_stocks, np.nan, dtype=np.float32)
    dd_rec = np.full(n_stocks, np.nan, dtype=np.float32)
    vwap_osc = np.full(n_stocks, np.nan, dtype=np.float64)
    er_day = np.full(n_stocks, np.nan, dtype=np.float64)

    for s in prange(n_stocks):
        vb, sw, ch, vc, dd, oa, er = _compute_single_day_dna_nb(
            close_mat[s], vwap_mat[s], vol_mat[s]
        )
        valid_bars[s] = vb
        swing_cnt[s] = sw
        chop_ratio[s] = ch
        vwap_cross[s] = vc
        dd_rec[s] = dd
        vwap_osc[s] = oa
        er_day[s] = er

    return valid_bars, swing_cnt, chop_ratio, vwap_cross, dd_rec, vwap_osc, er_day


def compute_single_day_dna(
    close_1m: Sequence[float] | np.ndarray,
    vwap_day_1m: Sequence[float] | np.ndarray,
    vol_1m: Sequence[float] | np.ndarray,
    pre_close: float,
) -> dict[str, float]:
    """
    Strictly causal single-session Intraday DNA using ONLY (close_1m, vwap_day_1m, vol_1m, pre_close),
    matching backend 5-day 1-minute history[0..239] 1:1. Never uses high_1m, low_1m, or amt_1m.
    """
    _ = pre_close  # Contract input retained for 5-day 1-minute history signature parity
    c = np.asarray(close_1m, dtype=np.float64)
    vw = np.asarray(vwap_day_1m, dtype=np.float64)
    v = np.asarray(vol_1m, dtype=np.float64)
    if c.ndim != 1 or vw.ndim != 1 or v.ndim != 1 or not (c.shape[0] == vw.shape[0] == v.shape[0]):
        raise ValueError("close_1m, vwap_day_1m, vol_1m must be 1D arrays of identical length")

    n_valid, sw, ch, vc, dd, oa, er = _compute_single_day_dna_nb(c, vw, v)
    return {
        "dna_valid_bars": float(n_valid),
        "dna_swing_cnt": float(sw),
        "dna_chop_ratio": float(ch),
        "dna_vwap_cross_cnt": float(vc),
        "dna_dd_recovery_cnt": float(dd),
        "dna_vwap_osc_amp": float(oa),
        "dna_er_day": float(er),
    }


def _get_board_limit_simple(board_id: int, date_str: str = "") -> float:
    if board_id == 3:  # STAR
        return 0.20
    if board_id == 2:  # CHINEXT
        if not date_str or date_str.replace("-", "") >= "20200824":
            return 0.20
        return 0.10
    return 0.10


@njit(cache=True)
def _extract_single_stock_layer1_nb(
    o_w: np.ndarray,
    h_w: np.ndarray,
    l_w: np.ndarray,
    c_w: np.ndarray,
    vol_w: np.ndarray,
    amt_w: np.ndarray,
    amp_w: np.ndarray,
    ex_w: np.ndarray,
    one_tick_w: np.ndarray,
    lim_dn_w: np.ndarray,
    dna_vb_4: np.ndarray,
    dna_sw_4: np.ndarray,
    dna_ch_4: np.ndarray,
    dna_vc_4: np.ndarray,
    dna_dd_4: np.ndarray,
    dna_oa_4: np.ndarray,
    dna_er_4: np.ndarray,
    dna_t1_idx: int,
    board_id: int,
    is_st_prev: bool,
    board_lim_t1: float,
    mkt_amt_ref: float,
    mkt_amp_ref: float,
) -> tuple[bool, np.ndarray]:
    """
    Core Layer-1 feature & pool computation on a single stock's [T-20..T-1] window (oldest->newest).
    Returns (in_layer1_pool, float64_feature_vector[46]).
    """
    out = np.full(46, np.nan, dtype=np.float64)
    m = c_w.shape[0]
    if m == 0:
        out[0] = 0.0   # prior_active_20d
        out[1] = 0.0   # prior_active_5d
        out[4] = 0.0   # one_tick_cnt_5d
        out[5] = 0.0   # limit_down_cnt_5d
        out[6] = 0.0   # has_ex_jump_20d
        out[31] = mkt_amt_ref
        out[32] = mkt_amp_ref
        out[36] = 0.0  # dna_days_used
        return False, out

    # Backward-adjust OHLC inside [T-20..T-1] on ex_date_jump so T-1 stays on current basis
    adj_o = np.empty(m, dtype=np.float64)
    adj_h = np.empty(m, dtype=np.float64)
    adj_l = np.empty(m, dtype=np.float64)
    adj_c = np.empty(m, dtype=np.float64)
    cum_factor = 1.0
    has_ex_jump = 0
    for j in range(m - 1, -1, -1):
        adj_o[j] = o_w[j] * cum_factor
        adj_h[j] = h_w[j] * cum_factor
        adj_l[j] = l_w[j] * cum_factor
        adj_c[j] = c_w[j] * cum_factor
        if ex_w[j] != 0:
            has_ex_jump = 1
            if j > 0 and c_w[j - 1] > 0.0 and math.isfinite(c_w[j - 1]) and o_w[j] > 0.0 and math.isfinite(o_w[j]):
                cum_factor *= o_w[j] / c_w[j - 1]

    c_prev = adj_c[m - 1]

    # Counts & medians
    prior_active_20d = 0
    prior_active_5d = 0
    one_tick_cnt_5d = 0
    limit_down_cnt_5d = 0
    amts_active = np.empty(m, dtype=np.float64)
    amp_20_sum = 0.0
    amp_20_cnt = 0
    amp_4_sum = 0.0
    amp_4_cnt = 0

    start_5 = m - 5 if m > 5 else 0
    start_4 = m - 4 if m > 4 else 0

    for j in range(m):
        v = vol_w[j]
        cj = adj_c[j]
        is_act = math.isfinite(v) and v > 0.0 and math.isfinite(cj) and cj > 0.0
        if is_act:
            amts_active[prior_active_20d] = amt_w[j]
            prior_active_20d += 1
            if math.isfinite(amp_w[j]):
                amp_20_sum += amp_w[j]
                amp_20_cnt += 1
            if j >= start_4 and math.isfinite(amp_w[j]):
                amp_4_sum += amp_w[j]
                amp_4_cnt += 1
        if j >= start_5:
            if is_act:
                prior_active_5d += 1
            if one_tick_w[j] != 0:
                one_tick_cnt_5d += 1
            if lim_dn_w[j] != 0:
                limit_down_cnt_5d += 1

    med_amt_20d = np.nanmedian(amts_active[:prior_active_20d]) if prior_active_20d > 0 else math.nan
    amp_20d_mean = amp_20_sum / float(amp_20_cnt) if amp_20_cnt > 0 else math.nan
    amp_4d_mean = amp_4_sum / float(amp_4_cnt) if amp_4_cnt > 0 else math.nan
    amp_ratio_4_20 = (
        amp_4d_mean / (amp_20d_mean if amp_20d_mean > 1e-6 else 1e-6)
        if math.isfinite(amp_4d_mean) and math.isfinite(amp_20d_mean)
        else math.nan
    )

    # Moving averages & trend
    ma5 = math.nan
    if m >= 5:
        s5 = 0.0
        for j in range(m - 5, m):
            s5 += adj_c[j]
        ma5 = s5 / 5.0

    ma10 = math.nan
    if m >= 10:
        s10 = 0.0
        for j in range(m - 10, m):
            s10 += adj_c[j]
        ma10 = s10 / 10.0

    ma20 = math.nan
    if m >= 15:
        s20 = 0.0
        for j in range(m):
            s20 += adj_c[j]
        ma20 = s20 / float(m)

    dist_ma5 = c_prev / ma5 - 1.0 if math.isfinite(c_prev) and math.isfinite(ma5) and ma5 > 0.0 else math.nan
    dist_ma10 = c_prev / ma10 - 1.0 if math.isfinite(c_prev) and math.isfinite(ma10) and ma10 > 0.0 else math.nan
    dist_ma20 = c_prev / ma20 - 1.0 if math.isfinite(c_prev) and math.isfinite(ma20) and ma20 > 0.0 else math.nan

    ma5_slope_3d = math.nan
    if m >= 8 and math.isfinite(ma5):
        s5_prev = 0.0
        for j in range(m - 8, m - 3):
            s5_prev += adj_c[j]
        ma5_prev = s5_prev / 5.0
        if ma5_prev > 0.0 and math.isfinite(ma5_prev):
            ma5_slope_3d = ma5 / ma5_prev - 1.0

    ma10_slope_5d = math.nan
    if m >= 15 and math.isfinite(ma10):
        s10_prev = 0.0
        for j in range(m - 15, m - 5):
            s10_prev += adj_c[j]
        ma10_prev = s10_prev / 10.0
        if ma10_prev > 0.0 and math.isfinite(ma10_prev):
            ma10_slope_5d = ma10 / ma10_prev - 1.0

    ma_align_score = math.nan
    if math.isfinite(ma5) and math.isfinite(ma10) and math.isfinite(ma20):
        ma_align_score = float((1 if ma5 > ma10 else 0) + (1 if ma10 > ma20 else 0))

    # Pullback & support/resistance
    hi5 = math.nan
    lo5 = math.nan
    pb_hi5 = math.nan
    dd_hi5 = math.nan
    dist_lo5 = math.nan
    dist_hi5 = math.nan
    if m >= 5:
        hi5 = adj_h[m - 5]
        lo5 = adj_l[m - 5]
        hi5_idx = m - 5
        for j in range(m - 4, m):
            if adj_h[j] >= hi5:
                hi5 = adj_h[j]
                hi5_idx = j
            if adj_l[j] < lo5:
                lo5 = adj_l[j]
        pb_hi5 = float((m - 1) - hi5_idx)
        if math.isfinite(c_prev):
            if hi5 > 0.0:
                dd_hi5 = c_prev / hi5 - 1.0
                dist_hi5 = dd_hi5
            if lo5 > 0.0:
                dist_lo5 = c_prev / lo5 - 1.0

    hi20 = math.nan
    lo20 = math.nan
    pb_hi20 = math.nan
    dd_hi20 = math.nan
    pos_20d = math.nan
    dist_lo20 = math.nan
    dist_hi20 = math.nan
    if m >= 15:
        hi20 = adj_h[0]
        lo20 = adj_l[0]
        hi20_idx = 0
        for j in range(1, m):
            if adj_h[j] >= hi20:
                hi20 = adj_h[j]
                hi20_idx = j
            if adj_l[j] < lo20:
                lo20 = adj_l[j]
        pb_hi20 = float((m - 1) - hi20_idx)
        if math.isfinite(c_prev):
            if hi20 > 0.0:
                dd_hi20 = c_prev / hi20 - 1.0
                dist_hi20 = dd_hi20
            if lo20 > 0.0:
                dist_lo20 = c_prev / lo20 - 1.0
            rng20 = hi20 - lo20
            if rng20 < 1e-6:
                rng20 = 1e-6
            pos_20d = (c_prev - lo20) / rng20

    # Multi-day returns & volume-price
    ret_1d_t1 = math.nan
    if math.isfinite(c_prev) and c_prev > 0.0:
        if ex_w[m - 1] != 0:
            if adj_o[m - 1] > 0.0 and math.isfinite(adj_o[m - 1]):
                ret_1d_t1 = c_prev / adj_o[m - 1] - 1.0
        elif m >= 2 and adj_c[m - 2] > 0.0 and math.isfinite(adj_c[m - 2]):
            ret_1d_t1 = c_prev / adj_c[m - 2] - 1.0

    ret_3d = c_prev / adj_c[m - 4] - 1.0 if m >= 4 and adj_c[m - 4] > 0.0 else math.nan
    if m >= 6 and adj_c[m - 6] > 0.0:
        ret_5d = c_prev / adj_c[m - 6] - 1.0
    elif m == 5 and adj_o[0] > 0.0:
        ret_5d = c_prev / adj_o[0] - 1.0
    else:
        ret_5d = math.nan

    vol_ratio_5_20 = math.nan
    if m >= 5:
        v5 = 0.0
        for j in range(m - 5, m):
            v5 += vol_w[j]
        v5 /= 5.0
        v20 = 0.0
        for j in range(m):
            v20 += vol_w[j]
        v20 /= float(m)
        denom_v = v20 if v20 > 1e-6 else 1e-6
        vol_ratio_5_20 = v5 / denom_v

    up_dn_vol_10d = math.nan
    if m >= 2:
        s10_start = m - 10 if m > 10 else 0
        up_v = 0.0
        dn_v = 0.0
        for j in range(s10_start, m):
            rj = math.nan
            if ex_w[j] != 0:
                if adj_o[j] > 0.0:
                    rj = adj_c[j] / adj_o[j] - 1.0
            elif j > 0 and adj_c[j - 1] > 0.0:
                rj = adj_c[j] / adj_c[j - 1] - 1.0
            if math.isfinite(rj):
                if rj > 0.0:
                    up_v += vol_w[j]
                elif rj < 0.0:
                    dn_v += vol_w[j]
        if up_v + dn_v > 0.0:
            ratio_ud = up_v / (dn_v if dn_v > 1e-6 else 1e-6)
            if ratio_ud > 10.0:
                ratio_ud = 10.0
            up_dn_vol_10d = ratio_ud
        else:
            up_dn_vol_10d = 1.0

    log_med_amt_20d = math.log(med_amt_20d if med_amt_20d > 1.0 else 1.0) if math.isfinite(med_amt_20d) else math.nan
    rel_amt_vs_mkt = med_amt_20d / mkt_amt_ref if math.isfinite(med_amt_20d) and mkt_amt_ref > 0.0 else math.nan
    rel_amp_vs_mkt = amp_4d_mean / mkt_amp_ref if math.isfinite(amp_4d_mean) and mkt_amp_ref > 0.0 else math.nan
    layer1_rel_score = (
        math.log(rel_amt_vs_mkt if rel_amt_vs_mkt > 1e-9 else 1e-9)
        + 1.5 * math.log(rel_amp_vs_mkt if rel_amp_vs_mkt > 1e-9 else 1e-9)
        if math.isfinite(rel_amt_vs_mkt) and math.isfinite(rel_amp_vs_mkt)
        else math.nan
    )

    # Prior 1-4d intraday DNA summary
    n_dna_rows = dna_vb_4.shape[0]
    dna_days_used = 0
    sw_sum = 0.0
    sw_min = math.inf
    ch_sum = 0.0
    vc_sum = 0.0
    dd_sum = 0.0
    oa_sum = 0.0
    oa_min = math.inf
    er_sum = 0.0
    t1_sw = math.nan

    for k in range(n_dna_rows):
        if (
            dna_vb_4[k] >= DNA_MIN_VALID_BARS
            and math.isfinite(dna_sw_4[k])
            and math.isfinite(dna_ch_4[k])
            and math.isfinite(dna_vc_4[k])
            and math.isfinite(dna_dd_4[k])
            and math.isfinite(dna_oa_4[k])
            and math.isfinite(dna_er_4[k])
        ):
            dna_days_used += 1
            sw_v = dna_sw_4[k]
            oa_v = dna_oa_4[k]
            sw_sum += sw_v
            if sw_v < sw_min:
                sw_min = sw_v
            ch_sum += dna_ch_4[k]
            vc_sum += dna_vc_4[k]
            dd_sum += dna_dd_4[k]
            oa_sum += oa_v
            if oa_v < oa_min:
                oa_min = oa_v
            er_sum += dna_er_4[k]
            if k == dna_t1_idx:
                t1_sw = sw_v

    if dna_days_used > 0:
        d_cnt = float(dna_days_used)
        sw_mean = sw_sum / d_cnt
        ch_mean = ch_sum / d_cnt
        vc_mean = vc_sum / d_cnt
        dd_mean = dd_sum / d_cnt
        oa_mean = oa_sum / d_cnt
        er_mean = er_sum / d_cnt
        t1_sw_ratio = t1_sw / (sw_mean if sw_mean > 1.0 else 1.0) if math.isfinite(t1_sw) else math.nan
    else:
        sw_mean = math.nan
        sw_min = math.nan
        ch_mean = math.nan
        vc_mean = math.nan
        dd_mean = math.nan
        oa_mean = math.nan
        oa_min = math.nan
        er_mean = math.nan
        t1_sw_ratio = math.nan

    # Populate feature array
    out[0] = float(prior_active_20d)
    out[1] = float(prior_active_5d)
    out[2] = c_prev
    out[3] = med_amt_20d
    out[4] = float(one_tick_cnt_5d)
    out[5] = float(limit_down_cnt_5d)
    out[6] = float(has_ex_jump)
    out[7] = dist_ma5
    out[8] = dist_ma10
    out[9] = dist_ma20
    out[10] = ma5_slope_3d
    out[11] = ma10_slope_5d
    out[12] = ma_align_score
    out[13] = pb_hi5
    out[14] = pb_hi20
    out[15] = dd_hi5
    out[16] = dd_hi20
    out[17] = pos_20d
    out[18] = dist_lo5
    out[19] = dist_hi5
    out[20] = dist_lo20
    out[21] = dist_hi20
    out[22] = ret_1d_t1
    out[23] = ret_3d
    out[24] = ret_5d
    out[25] = amp_4d_mean
    out[26] = amp_20d_mean
    out[27] = amp_ratio_4_20
    out[28] = vol_ratio_5_20
    out[29] = up_dn_vol_10d
    out[30] = log_med_amt_20d
    out[31] = mkt_amt_ref
    out[32] = mkt_amp_ref
    out[33] = rel_amt_vs_mkt
    out[34] = rel_amp_vs_mkt
    out[35] = layer1_rel_score
    out[36] = float(dna_days_used)
    out[37] = sw_mean
    out[38] = sw_min
    out[39] = ch_mean
    out[40] = vc_mean
    out[41] = dd_mean
    out[42] = oa_mean
    out[43] = oa_min
    out[44] = er_mean
    out[45] = t1_sw_ratio

    # Pool Eligibility Screen
    hyg_ok = (
        (not is_st_prev)
        and (0 <= board_id <= 3)
        and (prior_active_20d >= POOL_MIN_PRIOR_ACTIVE_20D)
        and (prior_active_5d >= POOL_MIN_PRIOR_ACTIVE_5D)
        and math.isfinite(c_prev)
        and (c_prev >= POOL_MIN_C_PREV)
        and math.isfinite(med_amt_20d)
        and (med_amt_20d >= POOL_MIN_MED_AMT_20D)
        and (one_tick_w[m - 1] == 0)
        and (one_tick_cnt_5d <= POOL_MAX_ONE_TICK_5D)
        and (lim_dn_w[m - 1] == 0)
        and math.isfinite(ret_1d_t1)
        and (ret_1d_t1 > -(board_lim_t1 - 0.008))
        and (limit_down_cnt_5d <= POOL_MAX_LIMIT_DOWN_5D)
        and math.isfinite(ret_5d)
        and (ret_5d > POOL_MIN_RET_5D)
    )
    dna_ok = (
        (dna_days_used >= POOL_MIN_DNA_DAYS)
        and math.isfinite(sw_mean) and (sw_mean >= POOL_MIN_SWING_MEAN)
        and math.isfinite(vc_mean) and (vc_mean >= POOL_MIN_VWAP_CROSS_MEAN)
        and math.isfinite(dd_mean) and (dd_mean >= POOL_MIN_DD_REC_MEAN)
        and math.isfinite(oa_mean) and (oa_mean >= POOL_MIN_VWAP_OSC_AMP_MEAN)
        and math.isfinite(ch_mean) and (ch_mean >= POOL_MIN_CHOP_MEAN)
    )
    mkt_ok = (
        math.isfinite(med_amt_20d)
        and (med_amt_20d >= POOL_MIN_REL_AMT_MULT * mkt_amt_ref)
        and math.isfinite(amp_4d_mean)
        and (amp_4d_mean >= POOL_MIN_REL_AMP_MULT * mkt_amp_ref)
        and math.isfinite(layer1_rel_score)
        and (layer1_rel_score >= POOL_MIN_REL_SCORE)
    )
    return (hyg_ok and dna_ok and mkt_ok), out


def _empty_layer1_dict(mkt_amt_ref: float, mkt_amp_ref: float) -> dict[str, float | int | bool]:
    return {
        "in_layer1_pool": False,
        "prior_active_20d": 0,
        "prior_active_5d": 0,
        "c_prev": math.nan,
        "med_amt_20d": math.nan,
        "one_tick_cnt_5d": 0,
        "limit_down_cnt_5d": 0,
        "has_ex_jump_20d": 0,
        "dist_ma5": math.nan,
        "dist_ma10": math.nan,
        "dist_ma20": math.nan,
        "ma5_slope_3d": math.nan,
        "ma10_slope_5d": math.nan,
        "ma_align_score": math.nan,
        "pullback_days_from_hi5": math.nan,
        "pullback_days_from_hi20": math.nan,
        "dd_from_hi5": math.nan,
        "dd_from_hi20": math.nan,
        "pos_in_20d_range": math.nan,
        "dist_to_lo5": math.nan,
        "dist_to_hi5": math.nan,
        "dist_to_lo20": math.nan,
        "dist_to_hi20": math.nan,
        "ret_1d_t1": math.nan,
        "ret_3d": math.nan,
        "ret_5d": math.nan,
        "amp_4d_mean": math.nan,
        "amp_20d_mean": math.nan,
        "amp_ratio_4_20": math.nan,
        "vol_ratio_5_20": math.nan,
        "up_down_vol_ratio_10d": math.nan,
        "log_med_amt_20d": math.nan,
        "mkt_med_amt_20d": float(mkt_amt_ref),
        "mkt_med_amp_4d": float(mkt_amp_ref),
        "rel_amt_vs_mkt": math.nan,
        "rel_amp_vs_mkt": math.nan,
        "layer1_rel_score": math.nan,
        "dna_days_used": 0,
        "dna_swing_cnt_mean": math.nan,
        "dna_swing_cnt_min": math.nan,
        "dna_chop_ratio_mean": math.nan,
        "dna_vwap_cross_cnt_mean": math.nan,
        "dna_dd_recovery_cnt_mean": math.nan,
        "dna_vwap_osc_amp_mean": math.nan,
        "dna_vwap_osc_amp_min": math.nan,
        "dna_er_day_mean": math.nan,
        "dna_t1_swing_ratio": math.nan,
    }


def extract_layer1_stock_features(
    daily_rows_t20_to_t1: Sequence[Mapping[str, Any]],
    dna_rows_t4_to_t1: Sequence[Mapping[str, Any]],
    board: str,
    is_st_prev: bool,
    mkt_med_amt_20d: float | None = None,
    mkt_med_amp_4d: float | None = None,
) -> dict[str, float | int | bool]:
    """
    Strictly causal single-stock Layer-1 pool screening and feature extraction.
    daily_rows_t20_to_t1: ordered oldest->newest daily rows strictly in [T-20..T-1].
    dna_rows_t4_to_t1: ordered oldest->newest single-day DNA rows strictly in [T-4..T-1].
    """
    mkt_amt_ref = (
        float(mkt_med_amt_20d)
        if mkt_med_amt_20d is not None and math.isfinite(mkt_med_amt_20d) and mkt_med_amt_20d > 0.0
        else FALLBACK_MKT_MED_AMT_20D
    )
    mkt_amp_ref = (
        float(mkt_med_amp_4d)
        if mkt_med_amp_4d is not None and math.isfinite(mkt_med_amp_4d) and mkt_med_amp_4d > 0.0
        else FALLBACK_MKT_MED_AMP_4D
    )

    rows = list(daily_rows_t20_to_t1)[-20:]
    if len(rows) == 0:
        return _empty_layer1_dict(mkt_amt_ref, mkt_amp_ref)

    m = len(rows)
    o_w = np.empty(m, dtype=np.float64)
    h_w = np.empty(m, dtype=np.float64)
    l_w = np.empty(m, dtype=np.float64)
    c_w = np.empty(m, dtype=np.float64)
    vol_w = np.empty(m, dtype=np.float64)
    amt_w = np.empty(m, dtype=np.float64)
    amp_w = np.empty(m, dtype=np.float64)
    ex_w = np.zeros(m, dtype=np.uint8)
    one_tick_w = np.zeros(m, dtype=np.uint8)
    lim_dn_w = np.zeros(m, dtype=np.uint8)

    for j, r in enumerate(rows):
        o_v = float(r.get("o", r.get("open", math.nan)))
        h_v = float(r.get("h", r.get("high", math.nan)))
        l_v = float(r.get("l", r.get("low", math.nan)))
        c_v = float(r.get("c", r.get("close", math.nan)))
        if "vol_lots" in r:
            v_v = float(r["vol_lots"])
        elif "volumeShares" in r:
            v_v = float(r["volumeShares"]) / 100.0
        else:
            v_v = 0.0
        a_v = float(r.get("amt_cny", r.get("amountCny", 0.0)))
        ex_v = bool(r.get("ex_date_jump", False))

        # Support collectedDailyHistory where preClose is provided and amp_1d may be absent
        if "amp_1d" in r and r["amp_1d"] is not None:
            amp_v = float(r["amp_1d"])
        else:
            pc_v = float(r.get("pre_close", r.get("preClose", math.nan)))
            if math.isfinite(pc_v) and pc_v > 0.0 and not ex_v:
                amp_v = (h_v - l_v) / pc_v
            elif math.isfinite(o_v) and o_v > 0.0:
                amp_v = (h_v - l_v) / o_v
            else:
                amp_v = math.nan

        if "is_one_tick" in r:
            ot_v = bool(r["is_one_tick"])
        else:
            ot_v = (v_v > 0.0) and math.isfinite(h_v) and math.isfinite(l_v) and ((h_v - l_v) <= 1e-5)

        if "is_limit_down" in r:
            ld_v = bool(r["is_limit_down"])
        else:
            pc_v = float(r.get("pre_close", r.get("preClose", math.nan)))
            d_str = str(r.get("date", r.get("tradeDate", "")))
            b_id_row = BOARD_TO_ID.get(board, -1)
            lim_row = 0.05 if (bool(r.get("is_st", is_st_prev)) and (b_id_row in (0, 1) or (b_id_row == 2 and d_str.replace("-", "") < "20200824"))) else _get_board_limit_simple(b_id_row, d_str)
            ld_v = (
                (v_v > 0.0)
                and math.isfinite(pc_v)
                and (pc_v > 0.0)
                and (not ex_v)
                and math.isfinite(c_v)
                and (c_v <= round(round(pc_v, 2) * (1.0 - lim_row) + 1e-8, 2) + 1e-4)
            )

        o_w[j] = o_v
        h_w[j] = h_v
        l_w[j] = l_v
        c_w[j] = c_v
        vol_w[j] = v_v
        amt_w[j] = a_v
        amp_w[j] = amp_v
        ex_w[j] = 1 if ex_v else 0
        one_tick_w[j] = 1 if ot_v else 0
        lim_dn_w[j] = 1 if ld_v else 0

    dna_list = list(dna_rows_t4_to_t1)[-4:]
    nd = len(dna_list)
    dna_vb_4 = np.zeros(nd, dtype=np.int16)
    dna_sw_4 = np.full(nd, np.nan, dtype=np.float64)
    dna_ch_4 = np.full(nd, np.nan, dtype=np.float64)
    dna_vc_4 = np.full(nd, np.nan, dtype=np.float64)
    dna_dd_4 = np.full(nd, np.nan, dtype=np.float64)
    dna_oa_4 = np.full(nd, np.nan, dtype=np.float64)
    dna_er_4 = np.full(nd, np.nan, dtype=np.float64)

    t1_date = str(rows[-1].get("date", rows[-1].get("tradeDate", "")))
    dna_t1_idx = nd - 1 if nd > 0 else -1
    for k, dr in enumerate(dna_list):
        vb_val = dr.get("dna_valid_bars", 0)
        dna_vb_4[k] = int(vb_val) if vb_val is not None and math.isfinite(float(vb_val)) else 0
        dna_sw_4[k] = float(dr.get("dna_swing_cnt", math.nan))
        dna_ch_4[k] = float(dr.get("dna_chop_ratio", math.nan))
        dna_vc_4[k] = float(dr.get("dna_vwap_cross_cnt", math.nan))
        dna_dd_4[k] = float(dr.get("dna_dd_recovery_cnt", math.nan))
        dna_oa_4[k] = float(dr.get("dna_vwap_osc_amp", math.nan))
        dna_er_4[k] = float(dr.get("dna_er_day", math.nan))
        if t1_date and ("date" in dr or "tradeDate" in dr):
            dr_date = str(dr.get("date", dr.get("tradeDate", "")))
            if dr_date == t1_date:
                dna_t1_idx = k
            elif k == nd - 1 and dr_date != t1_date:
                dna_t1_idx = -1

    board_id = BOARD_TO_ID.get(board, -1)
    board_lim_t1 = _get_board_limit_simple(board_id, t1_date)

    in_pool, vec = _extract_single_stock_layer1_nb(
        o_w, h_w, l_w, c_w, vol_w, amt_w, amp_w, ex_w, one_tick_w, lim_dn_w,
        dna_vb_4, dna_sw_4, dna_ch_4, dna_vc_4, dna_dd_4, dna_oa_4, dna_er_4,
        dna_t1_idx, board_id, bool(is_st_prev), board_lim_t1, mkt_amt_ref, mkt_amp_ref,
    )

    return {
        "in_layer1_pool": bool(in_pool),
        "prior_active_20d": int(vec[0]),
        "prior_active_5d": int(vec[1]),
        "c_prev": float(vec[2]),
        "med_amt_20d": float(vec[3]),
        "one_tick_cnt_5d": int(vec[4]),
        "limit_down_cnt_5d": int(vec[5]),
        "has_ex_jump_20d": int(vec[6]),
        "dist_ma5": float(vec[7]),
        "dist_ma10": float(vec[8]),
        "dist_ma20": float(vec[9]),
        "ma5_slope_3d": float(vec[10]),
        "ma10_slope_5d": float(vec[11]),
        "ma_align_score": float(vec[12]),
        "pullback_days_from_hi5": float(vec[13]),
        "pullback_days_from_hi20": float(vec[14]),
        "dd_from_hi5": float(vec[15]),
        "dd_from_hi20": float(vec[16]),
        "pos_in_20d_range": float(vec[17]),
        "dist_to_lo5": float(vec[18]),
        "dist_to_hi5": float(vec[19]),
        "dist_to_lo20": float(vec[20]),
        "dist_to_hi20": float(vec[21]),
        "ret_1d_t1": float(vec[22]),
        "ret_3d": float(vec[23]),
        "ret_5d": float(vec[24]),
        "amp_4d_mean": float(vec[25]),
        "amp_20d_mean": float(vec[26]),
        "amp_ratio_4_20": float(vec[27]),
        "vol_ratio_5_20": float(vec[28]),
        "up_down_vol_ratio_10d": float(vec[29]),
        "log_med_amt_20d": float(vec[30]),
        "mkt_med_amt_20d": float(vec[31]),
        "mkt_med_amp_4d": float(vec[32]),
        "rel_amt_vs_mkt": float(vec[33]),
        "rel_amp_vs_mkt": float(vec[34]),
        "layer1_rel_score": float(vec[35]),
        "dna_days_used": int(vec[36]),
        "dna_swing_cnt_mean": float(vec[37]),
        "dna_swing_cnt_min": float(vec[38]),
        "dna_chop_ratio_mean": float(vec[39]),
        "dna_vwap_cross_cnt_mean": float(vec[40]),
        "dna_dd_recovery_cnt_mean": float(vec[41]),
        "dna_vwap_osc_amp_mean": float(vec[42]),
        "dna_vwap_osc_amp_min": float(vec[43]),
        "dna_er_day_mean": float(vec[44]),
        "dna_t1_swing_ratio": float(vec[45]),
    }


@njit(parallel=True, cache=True)
def _compute_mkt_scalars_pass_nb(
    present: np.ndarray,
    is_st_mat: np.ndarray,
    board_arr: np.ndarray,
    c_mat: np.ndarray,
    vol_mat: np.ndarray,
    amt_mat: np.ndarray,
    amp_mat: np.ndarray,
    mkt_med_amt_out: np.ndarray,
    mkt_med_amp_out: np.ndarray,
) -> None:
    """
    First causal pass: for each date t, compute cross-sectional market medians
    (mkt_med_amt_20d, mkt_med_amp_4d) strictly from [t-20..t-1] over eligible stocks.
    """
    n_c, n_d = present.shape
    for t in prange(n_d):
        if t == 0:
            mkt_med_amt_out[t] = FALLBACK_MKT_MED_AMT_20D
            mkt_med_amp_out[t] = FALLBACK_MKT_MED_AMP_4D
            continue
        w_start = t - 20 if t > 20 else 0
        w4_start = t - 4 if t > 4 else 0

        amt_buf = np.empty(n_c, dtype=np.float64)
        amp_buf = np.empty(n_c, dtype=np.float64)
        n_elig = 0

        for ci in range(n_c):
            if present[ci, t] == 0:
                continue
            b_id = board_arr[ci]
            if b_id < 0 or b_id > 3:
                continue
            if present[ci, t - 1] == 0 or is_st_mat[ci, t - 1] != 0:
                continue
            c_prev = c_mat[ci, t - 1]
            if not (math.isfinite(c_prev) and c_prev >= POOL_MIN_C_PREV):
                continue

            act_20 = 0
            amts = np.empty(20, dtype=np.float64)
            amp4_sum = 0.0
            amp4_cnt = 0
            for d in range(w_start, t):
                if present[ci, d] != 0 and vol_mat[ci, d] > 0.0 and math.isfinite(c_mat[ci, d]) and c_mat[ci, d] > 0.0:
                    amts[act_20] = amt_mat[ci, d]
                    act_20 += 1
                    if d >= w4_start and math.isfinite(amp_mat[ci, d]):
                        amp4_sum += amp_mat[ci, d]
                        amp4_cnt += 1
            if act_20 >= POOL_MIN_PRIOR_ACTIVE_20D and amp4_cnt > 0:
                med_a = np.nanmedian(amts[:act_20])
                amp4_m = amp4_sum / float(amp4_cnt)
                if math.isfinite(med_a) and med_a > 0.0 and math.isfinite(amp4_m) and amp4_m > 0.0:
                    amt_buf[n_elig] = med_a
                    amp_buf[n_elig] = amp4_m
                    n_elig += 1

        if n_elig >= 50:
            mkt_med_amt_out[t] = np.nanmedian(amt_buf[:n_elig])
            mkt_med_amp_out[t] = np.nanmedian(amp_buf[:n_elig])
        else:
            mkt_med_amt_out[t] = FALLBACK_MKT_MED_AMT_20D
            mkt_med_amp_out[t] = FALLBACK_MKT_MED_AMP_4D


@njit(parallel=True, cache=True)
def _build_layer1_panel_nb(
    row_c_idx: np.ndarray,
    row_d_idx: np.ndarray,
    present: np.ndarray,
    is_st_mat: np.ndarray,
    board_arr: np.ndarray,
    board_lim_cx_by_d: np.ndarray,
    o_mat: np.ndarray,
    h_mat: np.ndarray,
    l_mat: np.ndarray,
    c_mat: np.ndarray,
    vol_mat: np.ndarray,
    amt_mat: np.ndarray,
    amp_mat: np.ndarray,
    ex_mat: np.ndarray,
    ot_mat: np.ndarray,
    ld_mat: np.ndarray,
    dna_vb_mat: np.ndarray,
    dna_sw_mat: np.ndarray,
    dna_ch_mat: np.ndarray,
    dna_vc_mat: np.ndarray,
    dna_dd_mat: np.ndarray,
    dna_oa_mat: np.ndarray,
    dna_er_mat: np.ndarray,
    mkt_med_amt_by_d: np.ndarray,
    mkt_med_amp_by_d: np.ndarray,
    out_in_pool: np.ndarray,
    out_is_st_prev: np.ndarray,
    out_feats: np.ndarray,
) -> None:
    n_rows = row_c_idx.shape[0]
    for r in prange(n_rows):
        ci = row_c_idx[r]
        t = row_d_idx[r]
        mkt_amt_ref = mkt_med_amt_by_d[t]
        mkt_amp_ref = mkt_med_amp_by_d[t]

        if t == 0:
            out_in_pool[r] = 0
            out_is_st_prev[r] = 1
            out_feats[r, 0] = 0.0
            out_feats[r, 1] = 0.0
            out_feats[r, 4] = 0.0
            out_feats[r, 5] = 0.0
            out_feats[r, 6] = 0.0
            out_feats[r, 31] = mkt_amt_ref
            out_feats[r, 32] = mkt_amp_ref
            out_feats[r, 36] = 0.0
            continue

        is_st_prev = True if (present[ci, t - 1] == 0 or is_st_mat[ci, t - 1] != 0) else False
        out_is_st_prev[r] = 1 if is_st_prev else 0

        w_start = t - 20 if t > 20 else 0
        # Collect valid present rows in [t-20..t-1] (identical to extract_layer1_stock_features)
        m = 0
        o_w = np.empty(20, dtype=np.float64)
        h_w = np.empty(20, dtype=np.float64)
        l_w = np.empty(20, dtype=np.float64)
        c_w = np.empty(20, dtype=np.float64)
        vol_w = np.empty(20, dtype=np.float64)
        amt_w = np.empty(20, dtype=np.float64)
        amp_w = np.empty(20, dtype=np.float64)
        ex_w = np.empty(20, dtype=np.uint8)
        ot_w = np.empty(20, dtype=np.uint8)
        ld_w = np.empty(20, dtype=np.uint8)

        for d in range(w_start, t):
            if present[ci, d] != 0:
                o_w[m] = o_mat[ci, d]
                h_w[m] = h_mat[ci, d]
                l_w[m] = l_mat[ci, d]
                c_w[m] = c_mat[ci, d]
                vol_w[m] = vol_mat[ci, d]
                amt_w[m] = amt_mat[ci, d]
                amp_w[m] = amp_mat[ci, d]
                ex_w[m] = ex_mat[ci, d]
                ot_w[m] = ot_mat[ci, d]
                ld_w[m] = ld_mat[ci, d]
                m += 1

        w4_start = t - 4 if t > 4 else 0
        nd = 0
        dna_vb_4 = np.empty(4, dtype=np.int16)
        dna_sw_4 = np.empty(4, dtype=np.float64)
        dna_ch_4 = np.empty(4, dtype=np.float64)
        dna_vc_4 = np.empty(4, dtype=np.float64)
        dna_dd_4 = np.empty(4, dtype=np.float64)
        dna_oa_4 = np.empty(4, dtype=np.float64)
        dna_er_4 = np.empty(4, dtype=np.float64)
        dna_t1_idx = -1

        for d in range(w4_start, t):
            if present[ci, d] != 0:
                dna_vb_4[nd] = dna_vb_mat[ci, d]
                dna_sw_4[nd] = dna_sw_mat[ci, d]
                dna_ch_4[nd] = dna_ch_mat[ci, d]
                dna_vc_4[nd] = dna_vc_mat[ci, d]
                dna_dd_4[nd] = dna_dd_mat[ci, d]
                dna_oa_4[nd] = dna_oa_mat[ci, d]
                dna_er_4[nd] = dna_er_mat[ci, d]
                if d == t - 1:
                    dna_t1_idx = nd
                nd += 1

        b_id = int(board_arr[ci])
        if b_id == 3:
            b_lim_t1 = 0.20
        elif b_id == 2:
            b_lim_t1 = board_lim_cx_by_d[t - 1]
        else:
            b_lim_t1 = 0.10

        in_pool, vec = _extract_single_stock_layer1_nb(
            o_w[:m], h_w[:m], l_w[:m], c_w[:m], vol_w[:m], amt_w[:m], amp_w[:m],
            ex_w[:m], ot_w[:m], ld_w[:m],
            dna_vb_4[:nd], dna_sw_4[:nd], dna_ch_4[:nd], dna_vc_4[:nd],
            dna_dd_4[:nd], dna_oa_4[:nd], dna_er_4[:nd],
            dna_t1_idx, b_id, is_st_prev, b_lim_t1, mkt_amt_ref, mkt_amp_ref,
        )
        out_in_pool[r] = 1 if in_pool else 0
        for f in range(46):
            out_feats[r, f] = vec[f]


def build_layer1_panel_and_features(
    df_daily_dna: pl.DataFrame,
    start_date: str | None = None,
    end_date: str | None = None,
) -> pl.DataFrame:
    """
    Strictly causal vectorized/Numba batch builder for Layer-1 stock pool & multi-day features.
    Note: Even when start_date/end_date is specified, df_daily_dna should include at least 20
    prior trading days before start_date so [T-20..T-1] warmups are complete.
    """
    df = df_daily_dna.sort(["date", "code"])
    all_dates = sorted(df["date"].unique().to_list())
    all_codes = sorted(df["code"].unique().to_list())
    date_to_idx = {d: i for i, d in enumerate(all_dates)}
    code_to_idx = {c: i for i, c in enumerate(all_codes)}
    n_c = len(all_codes)
    n_d = len(all_dates)

    d_idx_all = df["date"].replace_strict(date_to_idx).to_numpy().astype(np.int32)
    c_idx_all = df["code"].replace_strict(code_to_idx).to_numpy().astype(np.int32)

    board_arr = np.full(n_c, -1, dtype=np.int8)
    # Derive board per code cleanly
    code_board_df = df.select(["code", "board"]).unique(subset=["code"])
    for c_str, b_str in zip(code_board_df["code"].to_list(), code_board_df["board"].to_list()):
        board_arr[code_to_idx[c_str]] = BOARD_TO_ID.get(str(b_str), -1)

    board_lim_cx_by_d = np.array(
        [0.20 if d.replace("-", "") >= "20200824" else 0.10 for d in all_dates],
        dtype=np.float64,
    )

    present = np.zeros((n_c, n_d), dtype=np.uint8)
    is_st_mat = np.ones((n_c, n_d), dtype=np.uint8)
    o_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    h_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    l_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    c_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    vol_mat = np.zeros((n_c, n_d), dtype=np.float64)
    amt_mat = np.zeros((n_c, n_d), dtype=np.float64)
    amp_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    ex_mat = np.zeros((n_c, n_d), dtype=np.uint8)
    ot_mat = np.zeros((n_c, n_d), dtype=np.uint8)
    ld_mat = np.zeros((n_c, n_d), dtype=np.uint8)

    dna_vb_mat = np.zeros((n_c, n_d), dtype=np.int16)
    dna_sw_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    dna_ch_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    dna_vc_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    dna_dd_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    dna_oa_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)
    dna_er_mat = np.full((n_c, n_d), np.nan, dtype=np.float64)

    present[c_idx_all, d_idx_all] = 1
    is_st_mat[c_idx_all, d_idx_all] = df["is_st"].to_numpy().astype(np.uint8)
    o_mat[c_idx_all, d_idx_all] = df["o"].to_numpy().astype(np.float64)
    h_mat[c_idx_all, d_idx_all] = df["h"].to_numpy().astype(np.float64)
    l_mat[c_idx_all, d_idx_all] = df["l"].to_numpy().astype(np.float64)
    c_mat[c_idx_all, d_idx_all] = df["c"].to_numpy().astype(np.float64)
    vol_mat[c_idx_all, d_idx_all] = df["vol_lots"].to_numpy().astype(np.float64)
    amt_mat[c_idx_all, d_idx_all] = df["amt_cny"].to_numpy().astype(np.float64)
    amp_mat[c_idx_all, d_idx_all] = df["amp_1d"].to_numpy().astype(np.float64)
    ex_mat[c_idx_all, d_idx_all] = df["ex_date_jump"].to_numpy().astype(np.uint8)
    ot_mat[c_idx_all, d_idx_all] = df["is_one_tick"].to_numpy().astype(np.uint8)
    ld_mat[c_idx_all, d_idx_all] = df["is_limit_down"].to_numpy().astype(np.uint8)

    dna_vb_mat[c_idx_all, d_idx_all] = df["dna_valid_bars"].to_numpy().astype(np.int16)
    dna_sw_mat[c_idx_all, d_idx_all] = df["dna_swing_cnt"].to_numpy().astype(np.float64)
    dna_ch_mat[c_idx_all, d_idx_all] = df["dna_chop_ratio"].to_numpy().astype(np.float64)
    dna_vc_mat[c_idx_all, d_idx_all] = df["dna_vwap_cross_cnt"].to_numpy().astype(np.float64)
    dna_dd_mat[c_idx_all, d_idx_all] = df["dna_dd_recovery_cnt"].to_numpy().astype(np.float64)
    dna_oa_mat[c_idx_all, d_idx_all] = df["dna_vwap_osc_amp"].to_numpy().astype(np.float64)
    dna_er_mat[c_idx_all, d_idx_all] = df["dna_er_day"].to_numpy().astype(np.float64)

    mkt_med_amt_by_d = np.empty(n_d, dtype=np.float64)
    mkt_med_amp_by_d = np.empty(n_d, dtype=np.float64)
    _compute_mkt_scalars_pass_nb(
        present, is_st_mat, board_arr, c_mat, vol_mat, amt_mat, amp_mat,
        mkt_med_amt_by_d, mkt_med_amp_by_d,
    )

    # Filter target rows if start_date / end_date specified
    mask_rows = np.ones(df.height, dtype=np.bool_)
    dates_series = df["date"]
    if start_date is not None:
        mask_rows &= (dates_series >= start_date).to_numpy()
    if end_date is not None:
        mask_rows &= (dates_series <= end_date).to_numpy()

    target_idx = np.flatnonzero(mask_rows)
    df_target = df.filter(pl.Series(mask_rows))
    row_c_idx = c_idx_all[target_idx]
    row_d_idx = d_idx_all[target_idx]

    n_target = df_target.height
    out_in_pool = np.zeros(n_target, dtype=np.uint8)
    out_is_st_prev = np.ones(n_target, dtype=np.uint8)
    out_feats = np.full((n_target, 46), np.nan, dtype=np.float64)

    _build_layer1_panel_nb(
        row_c_idx, row_d_idx,
        present, is_st_mat, board_arr, board_lim_cx_by_d,
        o_mat, h_mat, l_mat, c_mat, vol_mat, amt_mat, amp_mat,
        ex_mat, ot_mat, ld_mat,
        dna_vb_mat, dna_sw_mat, dna_ch_mat, dna_vc_mat, dna_dd_mat, dna_oa_mat, dna_er_mat,
        mkt_med_amt_by_d, mkt_med_amp_by_d,
        out_in_pool, out_is_st_prev, out_feats,
    )

    cols = [
        pl.Series("date", df_target["date"]),
        pl.Series("code", df_target["code"]),
        pl.Series("board", df_target["board"]),
        pl.Series("is_st_prev", out_is_st_prev.astype(np.bool_)),
        pl.Series("in_layer1_pool", out_in_pool.astype(np.bool_)),
        pl.Series("prior_active_20d", out_feats[:, 0].astype(np.int16)),
        pl.Series("prior_active_5d", out_feats[:, 1].astype(np.int16)),
        pl.Series("c_prev", out_feats[:, 2]),
        pl.Series("med_amt_20d", out_feats[:, 3]),
        pl.Series("one_tick_cnt_5d", out_feats[:, 4].astype(np.int16)),
        pl.Series("limit_down_cnt_5d", out_feats[:, 5].astype(np.int16)),
        pl.Series("has_ex_jump_20d", out_feats[:, 6].astype(np.int8)),
        pl.Series("dist_ma5", out_feats[:, 7]),
        pl.Series("dist_ma10", out_feats[:, 8]),
        pl.Series("dist_ma20", out_feats[:, 9]),
        pl.Series("ma5_slope_3d", out_feats[:, 10]),
        pl.Series("ma10_slope_5d", out_feats[:, 11]),
        pl.Series("ma_align_score", out_feats[:, 12]),
        pl.Series("pullback_days_from_hi5", out_feats[:, 13]),
        pl.Series("pullback_days_from_hi20", out_feats[:, 14]),
        pl.Series("dd_from_hi5", out_feats[:, 15]),
        pl.Series("dd_from_hi20", out_feats[:, 16]),
        pl.Series("pos_in_20d_range", out_feats[:, 17]),
        pl.Series("dist_to_lo5", out_feats[:, 18]),
        pl.Series("dist_to_hi5", out_feats[:, 19]),
        pl.Series("dist_to_lo20", out_feats[:, 20]),
        pl.Series("dist_to_hi20", out_feats[:, 21]),
        pl.Series("ret_1d_t1", out_feats[:, 22]),
        pl.Series("ret_3d", out_feats[:, 23]),
        pl.Series("ret_5d", out_feats[:, 24]),
        pl.Series("amp_4d_mean", out_feats[:, 25]),
        pl.Series("amp_20d_mean", out_feats[:, 26]),
        pl.Series("amp_ratio_4_20", out_feats[:, 27]),
        pl.Series("vol_ratio_5_20", out_feats[:, 28]),
        pl.Series("up_down_vol_ratio_10d", out_feats[:, 29]),
        pl.Series("log_med_amt_20d", out_feats[:, 30]),
        pl.Series("mkt_med_amt_20d", out_feats[:, 31]),
        pl.Series("mkt_med_amp_4d", out_feats[:, 32]),
        pl.Series("rel_amt_vs_mkt", out_feats[:, 33]),
        pl.Series("rel_amp_vs_mkt", out_feats[:, 34]),
        pl.Series("layer1_rel_score", out_feats[:, 35]),
        pl.Series("dna_days_used", out_feats[:, 36].astype(np.int8)),
        pl.Series("dna_swing_cnt_mean", out_feats[:, 37]),
        pl.Series("dna_swing_cnt_min", out_feats[:, 38]),
        pl.Series("dna_chop_ratio_mean", out_feats[:, 39]),
        pl.Series("dna_vwap_cross_cnt_mean", out_feats[:, 40]),
        pl.Series("dna_dd_recovery_cnt_mean", out_feats[:, 41]),
        pl.Series("dna_vwap_osc_amp_mean", out_feats[:, 42]),
        pl.Series("dna_vwap_osc_amp_min", out_feats[:, 43]),
        pl.Series("dna_er_day_mean", out_feats[:, 44]),
        pl.Series("dna_t1_swing_ratio", out_feats[:, 45]),
    ]
    return pl.DataFrame(cols)
