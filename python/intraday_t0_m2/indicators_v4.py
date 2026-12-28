import math
import numpy as np
from numba import njit

from .indicators import sigma_1m_prev_from_prev48


@njit(cache=True)
def compute_v4_indicators_numba(
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
    v_shares: np.ndarray,
    a_cny: np.ndarray,
    sigma_1m_prev: float,
    use_prev_prior: bool,
    sig30: np.ndarray,
):
    """
    Strictly causal dynamic-prefix (1 <= n <= 240) v4 indicator engine.
    Implements v4_r2 §4.2 Modules (A)-(D) with explicit cross-language NaN/index/session guards.
    """
    n = len(o)

    # Core + Module (A) Clean VWAP family
    vwap_day = np.full(n, np.nan, dtype=np.float64)
    vwap_sess = np.full(n, np.nan, dtype=np.float64)
    vwap_roll30_clean = np.full(n, np.nan, dtype=np.float64)
    sigma_1m = np.full(n, sigma_1m_prev, dtype=np.float64)
    atr14 = np.full(n, np.nan, dtype=np.float64)
    mean_v20 = np.full(n, np.nan, dtype=np.float64)
    valid_bar = np.zeros(n, dtype=np.bool_)
    run_len = np.zeros(n, dtype=np.int32)
    hi_day = np.full(n, np.nan, dtype=np.float64)
    lo_day = np.full(n, np.nan, dtype=np.float64)
    pos_range = np.full(n, np.nan, dtype=np.float64)
    er25 = np.full(n, np.nan, dtype=np.float64)
    clv = np.full(n, np.nan, dtype=np.float64)
    bar_vwap_pos = np.full(n, np.nan, dtype=np.float64)
    zero_vol_rat20 = np.full(n, 0.0, dtype=np.float64)

    t_eff = np.zeros(n, dtype=np.int32)
    ds_day = np.full(n, np.nan, dtype=np.float64)
    zs_day = np.zeros(n, dtype=np.float64)
    delta_ds = np.zeros(n, dtype=np.float64)

    # Module (B) Causal MACDfs(12,26,9) + Gated Dual-Wave State Machine
    dif_arr = np.zeros(n, dtype=np.float64)
    dea_arr = np.zeros(n, dtype=np.float64)
    hist_arr = np.zeros(n, dtype=np.float64)
    dif_norm = np.zeros(n, dtype=np.float64)
    hist_norm = np.zeros(n, dtype=np.float64)
    above_zero = np.zeros(n, dtype=np.int32)
    hist_shrink_2 = np.zeros(n, dtype=np.int32)
    green_shrink_2 = np.zeros(n, dtype=np.int32)
    bear_div_ratio = np.zeros(n, dtype=np.float64)
    bear_area_decay = np.zeros(n, dtype=np.float64)
    bull_div_ratio = np.zeros(n, dtype=np.float64)
    bull_area_decay = np.zeros(n, dtype=np.float64)

    # Module (C) Volume-Bias Compound & Climax Stall
    vol_ratio_5_20 = np.ones(n, dtype=np.float64)
    vol_contract_flag = np.zeros(n, dtype=np.int32)
    climax_stall_sell = np.zeros(n, dtype=np.float64)

    # Module (D) Prior High/Low Structure, Breakout Guard, Higher-Low Support
    hi_prior = np.full(n, np.nan, dtype=np.float64)
    lo_prior = np.full(n, np.nan, dtype=np.float64)
    hi_roll60_prior = np.full(n, np.nan, dtype=np.float64)
    lo_roll60_prior = np.full(n, np.nan, dtype=np.float64)
    dist_to_hi_prior = np.zeros(n, dtype=np.float64)
    just_broke_hi = np.zeros(n, dtype=np.int32)
    higher_low_support = np.zeros(n, dtype=np.int32)

    cum_pv = 0.0
    cum_v = 0.0
    sess_pv = 0.0
    sess_v = 0.0
    sq_r1 = 0.0
    n_r1 = 0
    n_prior = 30.0 if use_prev_prior else 15.0
    streak = 0
    valid_total = 0
    tr_buf = np.zeros(14, dtype=np.float64)
    tr_cnt = 0

    cur_hi = -1e18
    cur_lo = 1e18
    has_prior_bar = False
    hi_prior_prev = np.full(n, np.nan, dtype=np.float64)
    lo_prior_prev = np.full(n, np.nan, dtype=np.float64)

    pref_pv = np.zeros(n + 1, dtype=np.float64)
    pref_v = np.zeros(n + 1, dtype=np.float64)

    # MACD state (never resets at i == 120; holds on !valid_bar)
    a12 = 2.0 / 13.0
    a26 = 2.0 / 27.0
    a9 = 2.0 / 10.0
    macd_init = False
    ema12 = 0.0
    ema26 = 0.0
    dif_v = 0.0
    dea_v = 0.0
    hist_v = 0.0

    # Gated dual-wave state machine
    eps_amp = 0.05
    has_prev_pos = False
    prev_pos_max_hist = 0.0
    prev_pos_area_hist = 0.0
    prev_pos_max_px = -1e18
    cur_pos_max_hist = 0.0
    cur_pos_area_hist = 0.0
    cur_pos_max_px = -1e18
    cur_pos_len = 0

    has_prev_neg = False
    prev_neg_min_hist = 0.0
    prev_neg_area_hist = 0.0
    prev_neg_min_px = 1e18
    cur_neg_min_hist = 0.0
    cur_neg_area_hist = 0.0
    cur_neg_min_px = 1e18
    cur_neg_len = 0

    for i in range(n):
        if i == 120:
            streak = 0
            sess_pv = 0.0
            sess_v = 0.0

        sess_start = 0 if i < 120 else 120

        # Record strict [0..i-1] prior hi/lo BEFORE bar i updates cur_hi/cur_lo
        if has_prior_bar:
            hi_prior_prev[i] = cur_hi
            lo_prior_prev[i] = cur_lo
        if i >= 2:
            hi_prior[i] = hi_prior_prev[i - 1]
            lo_prior[i] = lo_prior_prev[i - 1]
            hi60 = -1e18
            lo60 = 1e18
            has60 = False
            lo_w60 = max(0, i - 60)
            for k in range(lo_w60, i - 1):
                if valid_bar[k]:
                    if h[k] > hi60:
                        hi60 = h[k]
                    if l[k] < lo60:
                        lo60 = l[k]
                    has60 = True
            if has60:
                hi_roll60_prior[i] = hi60
                lo_roll60_prior[i] = lo60

        oi, hi, li, ci, vi, ai = o[i], h[i], l[i], c[i], v_shares[i], a_cny[i]
        ok = (
            np.isfinite(oi) and np.isfinite(hi) and np.isfinite(li) and np.isfinite(ci)
            and oi > 0.0 and hi > 0.0 and li > 0.0 and ci > 0.0
            and hi >= max(oi, ci) and li <= min(oi, ci)
            and np.isfinite(vi) and vi > 0.0
        )
        valid_bar[i] = ok

        # Zero-vol ratio over [max(0, i-19)..i]
        lo_zv = max(0, i - 19)
        zv_cnt = 0
        for k in range(lo_zv, i + 1):
            if not valid_bar[k]:
                zv_cnt += 1
        zero_vol_rat20[i] = zv_cnt / float(i - lo_zv + 1)

        if not ok:
            streak = 0
            t_eff[i] = valid_total
            pref_pv[i + 1] = pref_pv[i]
            pref_v[i + 1] = pref_v[i]
            if i > 0:
                vwap_day[i] = vwap_day[i - 1]
                vwap_sess[i] = vwap_sess[i - 1] if i != 120 else np.nan
                vwap_roll30_clean[i] = vwap_roll30_clean[i - 1] if i > sess_start else np.nan
                sigma_1m[i] = sigma_1m[i - 1]
                atr14[i] = atr14[i - 1]
                hi_day[i] = hi_day[i - 1]
                lo_day[i] = lo_day[i - 1]
                pos_range[i] = pos_range[i - 1]
                ds_day[i] = ds_day[i - 1]
                dif_arr[i] = dif_arr[i - 1]
                dea_arr[i] = dea_arr[i - 1]
                hist_arr[i] = hist_arr[i - 1]
                dif_norm[i] = dif_norm[i - 1]
                hist_norm[i] = hist_norm[i - 1]
                above_zero[i] = above_zero[i - 1]
            if valid_total >= 1 and np.isfinite(ds_day[i]):
                denom_z = max(sigma_1m[i] * math.sqrt(float(valid_total)), 0.0040)
                zs_day[i] = ds_day[i] / denom_z
            continue

        streak += 1
        valid_total += 1
        run_len[i] = streak
        t_eff[i] = valid_total

        has_prior_bar = True
        if hi > cur_hi:
            cur_hi = hi
        if li < cur_lo:
            cur_lo = li
        hi_day[i] = cur_hi
        lo_day[i] = cur_lo
        if cur_hi > cur_lo:
            pos_range[i] = (ci - cur_lo) / (cur_hi - cur_lo)
        else:
            pos_range[i] = 0.5

        rng_i = hi - li
        if rng_i > 1e-9:
            clv[i] = (ci - li) / rng_i
            if np.isfinite(ai) and ai > 0.0:
                bvwap = ai / vi
                if bvwap < li:
                    bvwap = li
                elif bvwap > hi:
                    bvwap = hi
                bar_vwap_pos[i] = (bvwap - li) / rng_i
            else:
                bar_vwap_pos[i] = ((hi + li + ci) / 3.0 - li) / rng_i
        else:
            clv[i] = 0.5
            bar_vwap_pos[i] = 0.5

        if np.isfinite(ai) and ai > 0.0:
            pv_i = ai
        else:
            pv_i = ((hi + li + ci) / 3.0) * vi
        cum_pv += pv_i
        cum_v += vi
        vwap_day[i] = cum_pv / cum_v

        sess_pv += pv_i
        sess_v += vi
        vwap_sess[i] = sess_pv / sess_v

        pref_pv[i + 1] = pref_pv[i] + pv_i
        pref_v[i + 1] = pref_v[i] + vi

        lo30 = max(sess_start, i - 29)
        dv30 = pref_v[i + 1] - pref_v[lo30]
        if dv30 > 0.0:
            vwap_roll30_clean[i] = (pref_pv[i + 1] - pref_pv[lo30]) / dv30
        elif i > sess_start:
            vwap_roll30_clean[i] = vwap_roll30_clean[i - 1]

        if streak >= 2 and i != 120:
            r = math.log(ci / c[i - 1])
            sq_r1 += r * r
            n_r1 += 1
        sigma_1m[i] = math.sqrt((n_prior * sigma_1m_prev * sigma_1m_prev + sq_r1) / (n_prior + n_r1))

        # Module (A) ds_day, zs_day, delta_ds
        if np.isfinite(vwap_day[i]) and vwap_day[i] > 0.0:
            ds_day[i] = ci / vwap_day[i] - 1.0
        elif i > 0:
            ds_day[i] = ds_day[i - 1]
        if valid_total >= 1 and np.isfinite(ds_day[i]):
            denom_z = max(sigma_1m[i] * math.sqrt(float(valid_total)), 0.0040)
            zs_day[i] = ds_day[i] / denom_z
        if i >= 1 and np.isfinite(ds_day[i]) and np.isfinite(ds_day[i - 1]):
            delta_ds[i] = ds_day[i] - ds_day[i - 1]

        # ATR14
        if streak >= 2 and i != 120:
            pc_bar = c[i - 1]
            tr = max(hi - li, max(abs(hi - pc_bar), abs(li - pc_bar)))
        else:
            tr = hi - li
        tr_buf[tr_cnt % 14] = tr
        tr_cnt += 1
        cnt_tr = min(tr_cnt, 14)
        s_tr = 0.0
        for k in range(cnt_tr):
            s_tr += tr_buf[k]
        atr14[i] = s_tr / cnt_tr

        # Prior 20-bar mean volume across valid bars in [i-20..i-1]
        if i >= 1:
            sv = 0.0
            cv = 0
            lo_w = max(0, i - 20)
            for k in range(lo_w, i):
                if valid_bar[k]:
                    sv += v_shares[k]
                    cv += 1
            if cv >= 5:
                mean_v20[i] = sv / cv

        # ER25 over contiguous streak
        if streak >= 26:
            path_sum = 0.0
            for k in range(i - 24, i + 1):
                path_sum += abs(c[k] - c[k - 1])
            er25[i] = abs(c[i] - c[i - 25]) / max(path_sum, 1e-9)

        # Module (B) MACDfs(12,26,9)
        if not macd_init:
            macd_init = True
            ema12 = ci
            ema26 = ci
            dif_v = 0.0
            dea_v = 0.0
            hist_v = 0.0
        else:
            ema12 = a12 * ci + (1.0 - a12) * ema12
            ema26 = a26 * ci + (1.0 - a26) * ema26
            dif_v = ema12 - ema26
            dea_v = a9 * dif_v + (1.0 - a9) * dea_v
            hist_v = 2.0 * (dif_v - dea_v)

        dif_arr[i] = dif_v
        dea_arr[i] = dea_v
        hist_arr[i] = hist_v
        scale_i = ci * max(sigma_1m[i], 1e-4)
        dif_norm[i] = dif_v / scale_i
        hist_norm[i] = hist_v / scale_i
        above_zero[i] = 1 if (dif_v > 0.0 and dea_v > 0.0) else 0

        if i >= 2 and valid_bar[i] and valid_bar[i - 1] and valid_bar[i - 2]:
            if hist_arr[i] > 0.0 and hist_arr[i] < hist_arr[i - 1] and hist_arr[i - 1] < hist_arr[i - 2]:
                hist_shrink_2[i] = 1
            if hist_arr[i] < 0.0 and hist_arr[i] > hist_arr[i - 1] and hist_arr[i - 1] > hist_arr[i - 2]:
                green_shrink_2[i] = 1

        # Gated O(1) Dual-Wave State Machine (commit exiting wave BEFORE starting entering wave)
        if cur_pos_len > 0 and hist_v <= 0.0:
            if cur_pos_len >= 3 and (cur_pos_max_hist / scale_i) >= eps_amp:
                has_prev_pos = True
                prev_pos_max_hist = cur_pos_max_hist
                prev_pos_area_hist = cur_pos_area_hist
                prev_pos_max_px = cur_pos_max_px
            cur_pos_len = 0
            cur_pos_max_hist = 0.0
            cur_pos_area_hist = 0.0
            cur_pos_max_px = -1e18

        if cur_neg_len > 0 and hist_v >= 0.0:
            if cur_neg_len >= 3 and (abs(cur_neg_min_hist) / scale_i) >= eps_amp:
                has_prev_neg = True
                prev_neg_min_hist = cur_neg_min_hist
                prev_neg_area_hist = cur_neg_area_hist
                prev_neg_min_px = cur_neg_min_px
            cur_neg_len = 0
            cur_neg_min_hist = 0.0
            cur_neg_area_hist = 0.0
            cur_neg_min_px = 1e18

        if hist_v > 0.0:
            if cur_pos_len == 0:
                cur_pos_len = 1
                cur_pos_max_hist = hist_v
                cur_pos_area_hist = hist_v
                cur_pos_max_px = hi
            else:
                cur_pos_len += 1
                if hist_v > cur_pos_max_hist:
                    cur_pos_max_hist = hist_v
                cur_pos_area_hist += hist_v
                if hi > cur_pos_max_px:
                    cur_pos_max_px = hi
            if has_prev_pos and cur_pos_max_px > prev_pos_max_px and prev_pos_max_hist > 0.0:
                r_b = 1.0 - (cur_pos_max_hist / prev_pos_max_hist)
                bear_div_ratio[i] = min(max(r_b, -1.0), 1.0)
                if prev_pos_area_hist > 0.0:
                    ar_b = 1.0 - (cur_pos_area_hist / prev_pos_area_hist)
                    bear_area_decay[i] = min(max(ar_b, -1.0), 1.0)
        elif hist_v < 0.0:
            if cur_neg_len == 0:
                cur_neg_len = 1
                cur_neg_min_hist = hist_v
                cur_neg_area_hist = abs(hist_v)
                cur_neg_min_px = li
            else:
                cur_neg_len += 1
                if hist_v < cur_neg_min_hist:
                    cur_neg_min_hist = hist_v
                cur_neg_area_hist += abs(hist_v)
                if li < cur_neg_min_px:
                    cur_neg_min_px = li
            if has_prev_neg and cur_neg_min_px < prev_neg_min_px and prev_neg_min_hist < 0.0:
                r_u = 1.0 - (abs(cur_neg_min_hist) / abs(prev_neg_min_hist))
                bull_div_ratio[i] = min(max(r_u, -1.0), 1.0)
                if prev_neg_area_hist > 0.0:
                    ar_u = 1.0 - (cur_neg_area_hist / prev_neg_area_hist)
                    bull_area_decay[i] = min(max(ar_u, -1.0), 1.0)

        # Module (C) vol_ratio_5_20 & climax_stall_sell (strict valid-only + finite mean_v20 guard)
        mv20_i = mean_v20[i]
        if np.isfinite(mv20_i) and mv20_i > 0.0:
            sv5 = 0.0
            cnt5 = 0
            lo5 = max(0, i - 4)
            for k in range(lo5, i + 1):
                if valid_bar[k]:
                    sv5 += v_shares[k]
                    cnt5 += 1
            if cnt5 >= 1:
                vr520 = (sv5 / float(cnt5)) / mv20_i
                vol_ratio_5_20[i] = vr520
                if vr520 < 1.0:
                    vol_contract_flag[i] = 1
            if np.isfinite(clv[i]):
                vr_log_i = math.log((vi + 1.0) / (mv20_i + 1.0))
                climax_stall_sell[i] = vr_log_i * (1.0 - clv[i])

        # Module (D) dist_to_hi_prior, just_broke_hi, higher_low_support
        s30_i = sig30[i] if i < len(sig30) else np.nan
        if np.isfinite(hi_prior[i]) and np.isfinite(s30_i) and s30_i > 0.0:
            dist_to_hi_prior[i] = (hi_prior[i] - ci) / (ci * s30_i)

        if streak >= 26 and np.isfinite(er25[i]) and er25[i] > 0.45:
            lo_jb = max(1, i - 3)
            for k in range(lo_jb, i + 1):
                if (
                    valid_bar[k]
                    and np.isfinite(hi_prior_prev[k])
                    and h[k] > hi_prior_prev[k]
                    and np.isfinite(mean_v20[k])
                    and mean_v20[k] > 0.0
                ):
                    vr_log_k = math.log((v_shares[k] + 1.0) / (mean_v20[k] + 1.0))
                    if vr_log_k > 0.3:
                        just_broke_hi[i] = 1
                        break

        # higher_low_support: disjoint [0..i-16] vs [i-15..i], i >= 25
        if (
            i >= 25
            and np.isfinite(s30_i)
            and s30_i > 0.0
            and valid_bar[i - 1]
            and ci > c[i - 1]
        ):
            lo_early = 1e18
            arg_early = -1
            cnt_early = 0
            for k in range(0, i - 15):
                if valid_bar[k]:
                    cnt_early += 1
                    if l[k] < lo_early:
                        lo_early = l[k]
                        arg_early = k

            lo_rec = 1e18
            arg_rec = -1
            cnt_rec = 0
            for k in range(i - 15, i + 1):
                if valid_bar[k]:
                    cnt_rec += 1
                    if l[k] <= lo_rec:
                        lo_rec = l[k]
                        arg_rec = k

            if (
                cnt_early >= 10
                and cnt_rec >= 3
                and arg_early >= 0
                and arg_rec >= 0
                and (arg_rec - arg_early) >= 2
                and (i - arg_rec) <= 10
            ):
                has_between = False
                hi_between = -1e18
                for k in range(arg_early + 1, arg_rec):
                    if valid_bar[k] and h[k] > hi_between:
                        hi_between = h[k]
                        has_between = True
                if (
                    has_between
                    and hi_between > lo_early * (1.0 + s30_i)
                    and lo_early * (1.0 - 0.15 * s30_i) <= lo_rec <= lo_early * (1.0 + 0.40 * s30_i)
                    and ci > lo_rec
                ):
                    higher_low_support[i] = 1

    return (
        vwap_day,
        vwap_sess,
        vwap_roll30_clean,
        sigma_1m,
        atr14,
        mean_v20,
        valid_bar,
        run_len,
        pos_range,
        er25,
        clv,
        bar_vwap_pos,
        zero_vol_rat20,
        t_eff,
        ds_day,
        zs_day,
        delta_ds,
        dif_arr,
        dea_arr,
        hist_arr,
        dif_norm,
        hist_norm,
        above_zero,
        hist_shrink_2,
        green_shrink_2,
        bear_div_ratio,
        bear_area_decay,
        bull_div_ratio,
        bull_area_decay,
        vol_ratio_5_20,
        vol_contract_flag,
        climax_stall_sell,
        hi_prior,
        lo_prior,
        hi_roll60_prior,
        lo_roll60_prior,
        dist_to_hi_prior,
        just_broke_hi,
        higher_low_support,
        hi_day,
        lo_day,
    )


V4_INDICATOR_NAMES = (
    "vwap_day",
    "vwap_sess",
    "vwap_roll30_clean",
    "sigma_1m",
    "atr14",
    "mean_v20",
    "valid_bar",
    "run_len",
    "pos_range",
    "er25",
    "clv",
    "bar_vwap_pos",
    "zero_vol_rat20",
    "t_eff",
    "ds_day",
    "zs_day",
    "delta_ds",
    "dif",
    "dea",
    "hist",
    "dif_norm",
    "hist_norm",
    "above_zero",
    "hist_shrink_2",
    "green_shrink_2",
    "bear_div_ratio",
    "bear_area_decay",
    "bull_div_ratio",
    "bull_area_decay",
    "vol_ratio_5_20",
    "vol_contract_flag",
    "climax_stall_sell",
    "hi_prior",
    "lo_prior",
    "hi_roll60_prior",
    "lo_roll60_prior",
    "dist_to_hi_prior",
    "just_broke_hi",
    "higher_low_support",
    "hi_day",
    "lo_day",
)


def compute_v4_indicators_dict(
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
    tup = compute_v4_indicators_numba(
        o, h, l, c, v_shares, a_cny, sigma_1m_prev, use_prev_prior, sig30
    )
    return dict(zip(V4_INDICATOR_NAMES, tup))
