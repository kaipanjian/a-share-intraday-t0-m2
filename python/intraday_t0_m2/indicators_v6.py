"""Strictly causal V6 Buy-side indicators layered on top of untouched V4 & V5 indicators."""
import math
import numpy as np
from numba import njit

from .indicators_v4 import compute_v4_indicators_dict
from .indicators_v5 import V5_BUY_INDICATOR_NAMES, compute_v5_buy_indicators_numba


@njit(cache=True)
def compute_v6_buy_indicators_numba(
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
    v_shares: np.ndarray,
    a_cny: np.ndarray,
    valid_bar: np.ndarray,
    run_len: np.ndarray,
    ds_day: np.ndarray,
    vwap_day: np.ndarray,
    vwap_sess: np.ndarray,
    vwap_roll30_clean: np.ndarray,
    sigma_1m: np.ndarray,
    sig30: np.ndarray,
    clv: np.ndarray,
    bar_vwap_pos: np.ndarray,
    lower_wick_ratio: np.ndarray,
    dif_norm: np.ndarray,
    hist_norm: np.ndarray,
):
    """
    Strictly causal dynamic-prefix (1 <= n <= 240) V6 Buy-side indicator engine.
    Uses ONLY [0..i] inputs + typical-price fallback when a_cny[i] <= 0.
    """
    n = len(o)

    log_cum_amt_per_slot = np.zeros(n, dtype=np.float64)
    log_amt_roll20 = np.zeros(n, dtype=np.float64)
    amt_shock_log = np.zeros(n, dtype=np.float64)
    amihud_1m_rel = np.ones(n, dtype=np.float64)

    upper_wick_ratio = np.zeros(n, dtype=np.float64)
    wick_asym = np.zeros(n, dtype=np.float64)
    lower_wick_max3 = np.zeros(n, dtype=np.float64)
    chop_rng_ratio = np.full(n, 1.0, dtype=np.float64)
    rv5_vs_sig30 = np.full(n, 1.0, dtype=np.float64)
    bvwap_vs_close = np.zeros(n, dtype=np.float64)
    clv_chg_1 = np.zeros(n, dtype=np.float64)
    vol_surge_1_prev = np.zeros(n, dtype=np.float64)
    vol_decel_after_flush = np.zeros(n, dtype=np.float64)
    consec_down_prior = np.zeros(n, dtype=np.int32)
    rebound_from_3bar_lo_sig1 = np.zeros(n, dtype=np.float64)

    open_10m_ret_sig30 = np.zeros(n, dtype=np.float64)
    open_10m_range_sig30 = np.zeros(n, dtype=np.float64)
    reclaim_first_open = np.zeros(n, dtype=np.int32)
    vwap_day_slope_5 = np.zeros(n, dtype=np.float64)
    vwap_day_accel = np.zeros(n, dtype=np.float64)
    vwap_sess_slope_5 = np.zeros(n, dtype=np.float64)
    vwap_sess_slope_10 = np.zeros(n, dtype=np.float64)
    vwap_r30_slope_5 = np.zeros(n, dtype=np.float64)
    ds_day_slope_5 = np.zeros(n, dtype=np.float64)
    c_above_vwap_frac_10 = np.full(n, 0.5, dtype=np.float64)

    hi_roll30_prior = np.full(n, np.nan, dtype=np.float64)
    lo_roll30_prior = np.full(n, np.nan, dtype=np.float64)
    dif_slope_3 = np.zeros(n, dtype=np.float64)
    hist_slope_2 = np.zeros(n, dtype=np.float64)
    macd_golden_cross = np.zeros(n, dtype=np.int32)

    pv_arr = np.zeros(n, dtype=np.float64)
    cum_amt = 0.0
    valid_cnt = 0
    amihud1_sum = 0.0
    amihud1_cnt = 0
    consec_dn = 0

    has_first_open = False
    first_open_px = np.nan
    open10_hi = -1e18
    open10_lo = 1e18
    open10_last_c = np.nan
    has_open10 = False
    day_dipped_below_open = False

    for i in range(n):
        if i == 120:
            consec_dn = 0

        sess_start = 0 if i < 120 else 120

        # Strict prior 30-bar high/low [max(0, i-30)..i-1]
        if i >= 1:
            hi30 = -1e18
            lo30 = 1e18
            has30 = False
            lo_w30 = max(0, i - 30)
            for k in range(lo_w30, i):
                if valid_bar[k]:
                    if h[k] > hi30:
                        hi30 = h[k]
                    if l[k] < lo30:
                        lo30 = l[k]
                    has30 = True
            if has30:
                hi_roll30_prior[i] = hi30
                lo_roll30_prior[i] = lo30

        consec_down_prior[i] = consec_dn

        if not valid_bar[i]:
            consec_dn = 0
            if i > 0:
                log_cum_amt_per_slot[i] = log_cum_amt_per_slot[i - 1]
                log_amt_roll20[i] = log_amt_roll20[i - 1]
                open_10m_ret_sig30[i] = open_10m_ret_sig30[i - 1]
                open_10m_range_sig30[i] = open_10m_range_sig30[i - 1]
                c_above_vwap_frac_10[i] = c_above_vwap_frac_10[i - 1]
            continue

        oi, hi, li, ci, vi, ai = o[i], h[i], l[i], c[i], v_shares[i], a_cny[i]
        pv_i = ai if (np.isfinite(ai) and ai > 0.0) else (((hi + li + ci) / 3.0) * vi)
        pv_arr[i] = pv_i
        cum_amt += pv_i
        valid_cnt += 1

        if not has_first_open:
            has_first_open = True
            first_open_px = oi
        if ci < first_open_px:
            day_dipped_below_open = True

        if i <= 9:
            if not has_open10:
                has_open10 = True
                open10_hi = hi
                open10_lo = li
            else:
                if hi > open10_hi:
                    open10_hi = hi
                if li < open10_lo:
                    open10_lo = li
            open10_last_c = ci

        s1_i = sigma_1m[i]
        s1_safe = max(s1_i, 1e-4)
        s30_i = sig30[i] if i < len(sig30) and np.isfinite(sig30[i]) else 0.0080
        s30_safe = max(s30_i, 1e-4)

        if has_open10 and has_first_open and first_open_px > 0.0:
            open_10m_ret_sig30[i] = (open10_last_c / first_open_px - 1.0) / s30_safe
            open_10m_range_sig30[i] = (open10_hi - open10_lo) / (first_open_px * s30_safe)

        if has_first_open and ci >= first_open_px and day_dipped_below_open:
            reclaim_first_open[i] = 1

        # Liquidity proxies
        avg_slot_amt = cum_amt / float(i + 1)
        log_cum_amt_per_slot[i] = math.log(max(avg_slot_amt, 1.0))

        sa = 0.0
        ca = 0
        lo_w20 = max(0, i - 20)
        for k in range(lo_w20, i):
            if valid_bar[k]:
                sa += pv_arr[k]
                ca += 1
        mean_amt_20 = (sa / float(ca)) if ca >= 5 else (cum_amt / float(valid_cnt))
        log_amt_roll20[i] = math.log(max(mean_amt_20, 1.0))
        amt_shock_log[i] = math.log((pv_i + 1.0) / (mean_amt_20 + 1.0))

        # 1m Amihud relative (same-session)
        if run_len[i] >= 2 and i != 120 and c[i - 1] > 0.0 and pv_i > 0.0:
            am1 = abs(math.log(ci / c[i - 1])) / (pv_i * 1e-6 + 1e-6)
            amihud1_sum += am1
            amihud1_cnt += 1
            am1_mean = amihud1_sum / float(amihud1_cnt)
            if am1_mean > 0.0:
                amihud_1m_rel[i] = am1 / am1_mean

        # Candlestick & microstructure
        rng_i = hi - li
        if rng_i > 1e-9:
            body_hi = oi if oi > ci else ci
            upper_wick_ratio[i] = (hi - body_hi) / rng_i
            wick_asym[i] = lower_wick_ratio[i] - upper_wick_ratio[i]
        if np.isfinite(bar_vwap_pos[i]) and np.isfinite(clv[i]):
            bvwap_vs_close[i] = bar_vwap_pos[i] - clv[i]

        lw_m3 = 0.0
        lo_m3 = max(sess_start, i - 2)
        for k in range(lo_m3, i + 1):
            if valid_bar[k] and lower_wick_ratio[k] > lw_m3:
                lw_m3 = lower_wick_ratio[k]
        lower_wick_max3[i] = lw_m3

        # 10-bar chop range ratio
        r_sum = 0.0
        r_cnt = 0
        lo_r10 = max(0, i - 9)
        for k in range(lo_r10, i + 1):
            if valid_bar[k]:
                r_sum += (h[k] - l[k])
                r_cnt += 1
        if r_cnt >= 3 and ci > 0.0:
            chop_rng_ratio[i] = (r_sum / float(r_cnt)) / (ci * s1_safe)

        # 5-bar realized vol vs sig30 (same-session via run_len >= 6)
        if run_len[i] >= 6:
            sq5 = 0.0
            for k in range(i - 4, i + 1):
                if c[k - 1] > 0.0:
                    lr = math.log(c[k] / c[k - 1])
                    sq5 += lr * lr
            rv5_vs_sig30[i] = math.sqrt((sq5 / 5.0) * 30.0) / s30_safe

        # 1-bar CLV change, volume surge & flush deceleration (same-session)
        if run_len[i] >= 2 and i != 120:
            if np.isfinite(clv[i]) and np.isfinite(clv[i - 1]):
                clv_chg_1[i] = clv[i] - clv[i - 1]
            vol_surge_1_prev[i] = math.log((vi + 1.0) / (v_shares[i - 1] + 1.0))
            if run_len[i] >= 3 and c[i - 2] > 0.0:
                prev_drop_sig1 = max(-math.log(c[i - 1] / c[i - 2]) / s1_safe, 0.0)
                if prev_drop_sig1 > 0.0:
                    vol_decel_after_flush[i] = math.log((v_shares[i - 1] + 1.0) / (vi + 1.0)) * prev_drop_sig1

        # Rebound from 3-bar low
        lo3 = 1e18
        has3 = False
        for k in range(max(sess_start, i - 2), i + 1):
            if valid_bar[k] and l[k] < lo3:
                lo3 = l[k]
                has3 = True
        if has3 and ci > 0.0:
            rebound_from_3bar_lo_sig1[i] = (ci - lo3) / (ci * s1_safe)

        # Update consecutive down closes tracker AFTER recording consec_down_prior[i]
        if run_len[i] >= 2 and i != 120:
            if ci < c[i - 1]:
                consec_dn += 1
            else:
                consec_dn = 0
        else:
            consec_dn = 0

        # VWAP slopes & acceleration
        if i >= 5 and np.isfinite(vwap_day[i]) and np.isfinite(vwap_day[i - 5]) and vwap_day[i - 5] > 0.0:
            vwap_day_slope_5[i] = (vwap_day[i] / vwap_day[i - 5] - 1.0) / s30_safe
        if i >= 10 and np.isfinite(vwap_day[i - 5]) and np.isfinite(vwap_day[i - 10]) and vwap_day[i - 10] > 0.0:
            vwap_day_accel[i] = vwap_day_slope_5[i] - vwap_day_slope_5[i - 5]

        if i - sess_start >= 5:
            if np.isfinite(vwap_sess[i]) and np.isfinite(vwap_sess[i - 5]) and vwap_sess[i - 5] > 0.0:
                vwap_sess_slope_5[i] = (vwap_sess[i] / vwap_sess[i - 5] - 1.0) / s30_safe
            if np.isfinite(vwap_roll30_clean[i]) and np.isfinite(vwap_roll30_clean[i - 5]) and vwap_roll30_clean[i - 5] > 0.0:
                vwap_r30_slope_5[i] = (vwap_roll30_clean[i] / vwap_roll30_clean[i - 5] - 1.0) / s30_safe

        if i - sess_start >= 10:
            if np.isfinite(vwap_sess[i]) and np.isfinite(vwap_sess[i - 10]) and vwap_sess[i - 10] > 0.0:
                vwap_sess_slope_10[i] = (vwap_sess[i] / vwap_sess[i - 10] - 1.0) / s30_safe

        if i >= 5 and np.isfinite(ds_day[i]) and np.isfinite(ds_day[i - 5]):
            ds_day_slope_5[i] = (ds_day[i] - ds_day[i - 5]) / s30_safe

        cnt_v10 = 0
        cnt_abv10 = 0
        for k in range(max(0, i - 9), i + 1):
            if valid_bar[k] and np.isfinite(ds_day[k]):
                cnt_v10 += 1
                if ds_day[k] >= 0.0:
                    cnt_abv10 += 1
        if cnt_v10 >= 3:
            c_above_vwap_frac_10[i] = cnt_abv10 / float(cnt_v10)

        # MACD slopes & golden cross
        if i >= 3 and valid_bar[i - 3]:
            dif_slope_3[i] = dif_norm[i] - dif_norm[i - 3]
        if i >= 2 and valid_bar[i - 2]:
            hist_slope_2[i] = hist_norm[i] - hist_norm[i - 2]
        if i >= 1 and valid_bar[i - 1]:
            if hist_norm[i] > 0.0 and hist_norm[i - 1] <= 0.0:
                macd_golden_cross[i] = 1

    return (
        log_cum_amt_per_slot,
        log_amt_roll20,
        amt_shock_log,
        amihud_1m_rel,
        upper_wick_ratio,
        wick_asym,
        lower_wick_max3,
        chop_rng_ratio,
        rv5_vs_sig30,
        bvwap_vs_close,
        clv_chg_1,
        vol_surge_1_prev,
        vol_decel_after_flush,
        consec_down_prior,
        rebound_from_3bar_lo_sig1,
        open_10m_ret_sig30,
        open_10m_range_sig30,
        reclaim_first_open,
        vwap_day_slope_5,
        vwap_day_accel,
        vwap_sess_slope_5,
        vwap_sess_slope_10,
        vwap_r30_slope_5,
        ds_day_slope_5,
        c_above_vwap_frac_10,
        hi_roll30_prior,
        lo_roll30_prior,
        dif_slope_3,
        hist_slope_2,
        macd_golden_cross,
    )


V6_BUY_INDICATOR_NAMES = (
    "log_cum_amt_per_slot",
    "log_amt_roll20",
    "amt_shock_log",
    "amihud_1m_rel",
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
    "hi_roll30_prior",
    "lo_roll30_prior",
    "dif_slope_3",
    "hist_slope_2",
    "macd_golden_cross",
)


def compute_v6_indicators_dict(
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
    """Computes V4 indicators untouched + V5 + V6 Buy indicators layered cleanly."""
    ind = compute_v4_indicators_dict(o, h, l, c, v_shares, a_cny, sigma_1m_prev, use_prev_prior, sig30)
    tup_v5 = compute_v5_buy_indicators_numba(
        o,
        h,
        l,
        c,
        v_shares,
        a_cny,
        ind["valid_bar"],
        ind["run_len"],
        ind["ds_day"],
        ind["zs_day"],
        ind["vwap_day"],
        ind["vwap_sess"],
        ind["vwap_roll30_clean"],
        ind["sigma_1m"],
        sig30,
        ind["mean_v20"],
        ind["hist"],
        ind["hist_norm"],
        ind["hi_day"],
        ind["lo_day"],
        ind["clv"],
    )
    ind.update(dict(zip(V5_BUY_INDICATOR_NAMES, tup_v5)))
    tup_v6 = compute_v6_buy_indicators_numba(
        o,
        h,
        l,
        c,
        v_shares,
        a_cny,
        ind["valid_bar"],
        ind["run_len"],
        ind["ds_day"],
        ind["vwap_day"],
        ind["vwap_sess"],
        ind["vwap_roll30_clean"],
        ind["sigma_1m"],
        sig30,
        ind["clv"],
        ind["bar_vwap_pos"],
        ind["lower_wick_ratio"],
        ind["dif_norm"],
        ind["hist_norm"],
    )
    ind.update(dict(zip(V6_BUY_INDICATOR_NAMES, tup_v6)))
    return ind
