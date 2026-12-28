"""Strictly causal V5 Buy-side indicators layered on top of untouched V4 indicators."""
import math
import numpy as np
from numba import njit

from .indicators_v4 import compute_v4_indicators_dict


@njit(cache=True)
def compute_v5_buy_indicators_numba(
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
    v_shares: np.ndarray,
    a_cny: np.ndarray,
    valid_bar: np.ndarray,
    run_len: np.ndarray,
    ds_day: np.ndarray,
    zs_day: np.ndarray,
    vwap_day: np.ndarray,
    vwap_sess: np.ndarray,
    vwap_roll30_clean: np.ndarray,
    sigma_1m: np.ndarray,
    sig30: np.ndarray,
    mean_v20: np.ndarray,
    hist_arr: np.ndarray,
    hist_norm: np.ndarray,
    hi_day: np.ndarray,
    lo_day: np.ndarray,
    clv: np.ndarray,
):
    """
    Strictly causal dynamic-prefix (1 <= n <= 240) V5 Buy-side indicator engine.
    Consumes only [0..i] arrays from V4 (untouched) + raw [0..i] bar inputs.
    """
    n = len(o)

    signed_vol_imb5 = np.zeros(n, dtype=np.float64)
    amihud_5m_rel = np.ones(n, dtype=np.float64)
    up_down_vol_ratio_10 = np.zeros(n, dtype=np.float64)

    max_zs_day_prior = np.zeros(n, dtype=np.float64)
    max_ds_day_prior = np.zeros(n, dtype=np.float64)
    min_ds_day_prior = np.zeros(n, dtype=np.float64)

    bars_since_hi = np.zeros(n, dtype=np.int32)
    bars_since_lo = np.zeros(n, dtype=np.int32)
    lo_before_hi = np.full(n, np.nan, dtype=np.float64)

    neg_wave_bars = np.zeros(n, dtype=np.int32)
    pos_wave_bars = np.zeros(n, dtype=np.int32)
    min_ds_15 = np.zeros(n, dtype=np.float64)
    max_ds_15 = np.zeros(n, dtype=np.float64)
    min_hist_10 = np.zeros(n, dtype=np.float64)

    lower_wick_ratio = np.zeros(n, dtype=np.float64)
    body_ratio = np.zeros(n, dtype=np.float64)
    vwap_reclaim_cross = np.zeros(n, dtype=np.int32)
    hist_turn_up = np.zeros(n, dtype=np.int32)
    vwap_slope_10 = np.zeros(n, dtype=np.float64)
    c_above_vwap_frac_20 = np.full(n, 0.5, dtype=np.float64)
    climax_buy_absorb = np.zeros(n, dtype=np.float64)

    amihud_hist_sum = 0.0
    amihud_hist_cnt = 0

    cur_max_zs = -1e18
    cur_max_ds = -1e18
    cur_min_ds = 1e18
    has_ds_prior = False

    cur_hi = -1e18
    cur_lo = 1e18
    arg_hi = 0
    arg_lo = 0
    cur_lo_before_hi = np.nan
    has_hl = False

    cur_neg_bars = 0
    cur_pos_bars = 0

    for i in range(n):
        if has_ds_prior:
            max_zs_day_prior[i] = cur_max_zs
            max_ds_day_prior[i] = cur_max_ds
            min_ds_day_prior[i] = cur_min_ds

        if i >= 1:
            # Strict prior windows [max(0, i-W)..i-1]
            m_ds_min = 1e18
            m_ds_max = -1e18
            has_w15 = False
            lo15 = max(0, i - 15)
            for k in range(lo15, i):
                if valid_bar[k] and np.isfinite(ds_day[k]):
                    if ds_day[k] < m_ds_min:
                        m_ds_min = ds_day[k]
                    if ds_day[k] > m_ds_max:
                        m_ds_max = ds_day[k]
                    has_w15 = True
            if has_w15:
                min_ds_15[i] = m_ds_min
                max_ds_15[i] = m_ds_max

            m_hn = 1e18
            has_h10 = False
            lo10 = max(0, i - 10)
            for k in range(lo10, i):
                if valid_bar[k] and np.isfinite(hist_norm[k]):
                    if hist_norm[k] < m_hn:
                        m_hn = hist_norm[k]
                    has_h10 = True
            if has_h10:
                min_hist_10[i] = m_hn

        ok = valid_bar[i]
        if not ok:
            if has_hl:
                bars_since_hi[i] = i - arg_hi
                bars_since_lo[i] = i - arg_lo
                lo_before_hi[i] = cur_lo_before_hi
            neg_wave_bars[i] = cur_neg_bars
            pos_wave_bars[i] = cur_pos_bars
            if i > 0:
                c_above_vwap_frac_20[i] = c_above_vwap_frac_20[i - 1]
            continue

        oi, hi, li, ci, vi = o[i], h[i], l[i], c[i], v_shares[i]

        # Running high/low and lo_before_hi strictly over [0..i]
        if not has_hl:
            has_hl = True
            cur_lo = li
            arg_lo = i
            cur_hi = hi
            arg_hi = i
            cur_lo_before_hi = li
        else:
            if li < cur_lo:
                cur_lo = li
                arg_lo = i
            if hi > cur_hi:
                cur_hi = hi
                arg_hi = i
                cur_lo_before_hi = cur_lo
        bars_since_hi[i] = i - arg_hi
        bars_since_lo[i] = i - arg_lo
        lo_before_hi[i] = cur_lo_before_hi

        # Update prior ds/zs trackers AFTER writing max_*_prior[i]
        if np.isfinite(ds_day[i]):
            if not has_ds_prior:
                has_ds_prior = True
                cur_max_zs = zs_day[i]
                cur_max_ds = ds_day[i]
                cur_min_ds = ds_day[i]
            else:
                if zs_day[i] > cur_max_zs:
                    cur_max_zs = zs_day[i]
                if ds_day[i] > cur_max_ds:
                    cur_max_ds = ds_day[i]
                if ds_day[i] < cur_min_ds:
                    cur_min_ds = ds_day[i]

        # Candlestick geometry
        rng_i = hi - li
        if rng_i > 1e-9:
            body_lo = oi if oi < ci else ci
            lower_wick_ratio[i] = (body_lo - li) / rng_i
            body_ratio[i] = (ci - oi) / rng_i

        # MACD wave bar lengths and turn-up
        hv = hist_arr[i]
        if hv < 0.0:
            cur_neg_bars += 1
            cur_pos_bars = 0
        elif hv > 0.0:
            cur_pos_bars += 1
            cur_neg_bars = 0
        else:
            cur_neg_bars = 0
            cur_pos_bars = 0
        neg_wave_bars[i] = cur_neg_bars
        pos_wave_bars[i] = cur_pos_bars

        if i >= 1 and valid_bar[i - 1] and hv > hist_arr[i - 1]:
            hist_turn_up[i] = 1

        if i >= 1 and np.isfinite(ds_day[i]) and np.isfinite(ds_day[i - 1]):
            if ds_day[i] >= 0.0 and ds_day[i - 1] < 0.0:
                vwap_reclaim_cross[i] = 1

        # 5m signed volume imbalance & Amihud 5m relative (run_len >= 6 guarantees same session, no 120 jump)
        if run_len[i] >= 6:
            sv_net = 0.0
            sv_tot = 0.0
            amt5 = 0.0
            for k in range(i - 4, i + 1):
                sgn = 1.0 if c[k] > c[k - 1] else (-1.0 if c[k] < c[k - 1] else 0.0)
                sv_net += sgn * v_shares[k]
                sv_tot += v_shares[k]
                amt5 += a_cny[k] if (np.isfinite(a_cny[k]) and a_cny[k] > 0.0) else (c[k] * v_shares[k])
            if sv_tot > 0.0:
                signed_vol_imb5[i] = sv_net / sv_tot
            if amt5 > 0.0 and c[i - 5] > 0.0:
                am5 = abs(math.log(ci / c[i - 5])) / (amt5 * 1e-6 + 1e-6)
                amihud_hist_sum += am5
                amihud_hist_cnt += 1
                am_mean = amihud_hist_sum / amihud_hist_cnt
                if am_mean > 0.0:
                    amihud_5m_rel[i] = am5 / am_mean

        # 10-bar up/down volume log ratio
        mv20_i = mean_v20[i]
        if run_len[i] >= 11 and np.isfinite(mv20_i) and mv20_i > 0.0:
            up_v = 0.0
            dn_v = 0.0
            for k in range(i - 9, i + 1):
                if c[k] > c[k - 1]:
                    up_v += v_shares[k]
                elif c[k] < c[k - 1]:
                    dn_v += v_shares[k]
            up_down_vol_ratio_10[i] = math.log((up_v + mv20_i) / (dn_v + mv20_i))

        if np.isfinite(mv20_i) and mv20_i > 0.0 and np.isfinite(clv[i]):
            vr_log_i = math.log((vi + 1.0) / (mv20_i + 1.0))
            climax_buy_absorb[i] = vr_log_i * clv[i]

        # VWAP slope over 10 bars normalized by sig30
        s30_i = sig30[i] if i < len(sig30) else np.nan
        if i >= 10 and np.isfinite(vwap_day[i]) and np.isfinite(vwap_day[i - 10]) and vwap_day[i - 10] > 0.0:
            if np.isfinite(s30_i) and s30_i > 0.0:
                vwap_slope_10[i] = (vwap_day[i] / vwap_day[i - 10] - 1.0) / s30_i

        # Fraction of recent 20 valid bars closing >= vwap_day
        cnt_v20 = 0
        cnt_abv = 0
        lo20 = max(0, i - 19)
        for k in range(lo20, i + 1):
            if valid_bar[k] and np.isfinite(ds_day[k]):
                cnt_v20 += 1
                if ds_day[k] >= 0.0:
                    cnt_abv += 1
        if cnt_v20 >= 5:
            c_above_vwap_frac_20[i] = cnt_abv / float(cnt_v20)

    return (
        signed_vol_imb5,
        amihud_5m_rel,
        up_down_vol_ratio_10,
        max_zs_day_prior,
        max_ds_day_prior,
        min_ds_day_prior,
        bars_since_hi,
        bars_since_lo,
        lo_before_hi,
        neg_wave_bars,
        pos_wave_bars,
        min_ds_15,
        max_ds_15,
        min_hist_10,
        lower_wick_ratio,
        body_ratio,
        vwap_reclaim_cross,
        hist_turn_up,
        vwap_slope_10,
        c_above_vwap_frac_20,
        climax_buy_absorb,
    )


V5_BUY_INDICATOR_NAMES = (
    "signed_vol_imb5",
    "amihud_5m_rel",
    "up_down_vol_ratio_10",
    "max_zs_day_prior",
    "max_ds_day_prior",
    "min_ds_day_prior",
    "bars_since_hi",
    "bars_since_lo",
    "lo_before_hi",
    "neg_wave_bars",
    "pos_wave_bars",
    "min_ds_15",
    "max_ds_15",
    "min_hist_10",
    "lower_wick_ratio",
    "body_ratio",
    "vwap_reclaim_cross",
    "hist_turn_up",
    "vwap_slope_10",
    "c_above_vwap_frac_20",
    "climax_buy_absorb",
)


def compute_v5_indicators_dict(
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
    """Computes V4 indicators untouched + V5 Buy indicators layered cleanly."""
    ind = compute_v4_indicators_dict(o, h, l, c, v_shares, a_cny, sigma_1m_prev, use_prev_prior, sig30)
    tup_b = compute_v5_buy_indicators_numba(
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
    ind.update(dict(zip(V5_BUY_INDICATOR_NAMES, tup_b)))
    return ind
