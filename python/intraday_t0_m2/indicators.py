import math
import numpy as np
from numba import njit


def sigma_1m_prev_from_prev48(prev48: np.ndarray | None) -> tuple[float, bool]:
    """
    Ex-date-invariant intra-day 5m log-return volatility from yesterday's 48x5m closes.
    Excludes k == 24 (11:30 -> 13:05 lunch gap). Falls back to 0.0015 if prev48 unavailable.
    """
    if prev48 is None or len(prev48) != 48:
        return 0.0015, False
    if not bool(np.all(np.isfinite(prev48) & (prev48 > 0.0))):
        return 0.0015, False
    lp = np.log(prev48.astype(np.float64))
    sq = 0.0
    cnt = 0
    for k in range(1, 48):
        if k == 24:
            continue
        d = lp[k] - lp[k - 1]
        sq += d * d
        cnt += 1
    s1 = math.sqrt(sq / max(cnt, 1) / 5.0)
    return min(max(s1, 0.0003), 0.015), True


@njit(cache=True)
def compute_m2_indicators_numba(
    o: np.ndarray,
    h: np.ndarray,
    l: np.ndarray,
    c: np.ndarray,
    v_shares: np.ndarray,
    a_cny: np.ndarray,
    sigma_1m_prev: float,
    use_prev_prior: bool,
) -> tuple[
    np.ndarray, np.ndarray, np.ndarray, np.ndarray,
    np.ndarray, np.ndarray, np.ndarray, np.ndarray,
    np.ndarray, np.ndarray, np.ndarray, np.ndarray,
    np.ndarray, np.ndarray, np.ndarray, np.ndarray,
    np.ndarray, np.ndarray, np.ndarray
]:
    """
    Dynamic-prefix (n = len(o), 1 <= n <= 240) strictly causal indicator computation.
    Canonical slot indexing: 0..119 AM (09:31..11:30), 120..239 PM (13:01..15:00).
    Handles sparse missing/zero-vol bars without index shifting; resets streaks at gaps and slot == 120.
    """
    n = len(o)
    vwap_cum = np.full(n, np.nan, dtype=np.float64)
    vwap_sess = np.full(n, np.nan, dtype=np.float64)
    vwap_roll30 = np.full(n, np.nan, dtype=np.float64)
    vwap_roll20 = np.full(n, np.nan, dtype=np.float64)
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
    signed_vol_imb5 = np.full(n, np.nan, dtype=np.float64)
    avg_rng10 = np.full(n, np.nan, dtype=np.float64)
    zero_vol_rat20 = np.full(n, 0.0, dtype=np.float64)
    amihud_5m_rel = np.full(n, np.nan, dtype=np.float64)

    cum_pv = 0.0
    cum_v = 0.0
    sess_pv = 0.0
    sess_v = 0.0
    sq_r1 = 0.0
    n_r1 = 0
    n_prior = 30.0 if use_prev_prior else 15.0
    streak = 0
    tr_buf = np.zeros(14, dtype=np.float64)
    tr_cnt = 0

    cur_hi = -1e18
    cur_lo = 1e18

    # Prefix sums for rolling VWAP & Amihud baseline
    pref_pv = np.zeros(n + 1, dtype=np.float64)
    pref_v = np.zeros(n + 1, dtype=np.float64)
    amihud_hist_sum = 0.0
    amihud_hist_cnt = 0

    for i in range(n):
        if i == 120:
            streak = 0
            sess_pv = 0.0
            sess_v = 0.0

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
            pref_pv[i + 1] = pref_pv[i]
            pref_v[i + 1] = pref_v[i]
            if i > 0:
                vwap_cum[i] = vwap_cum[i - 1]
                vwap_sess[i] = vwap_sess[i - 1] if i != 120 else np.nan
                vwap_roll30[i] = vwap_roll30[i - 1]
                vwap_roll20[i] = vwap_roll20[i - 1]
                sigma_1m[i] = sigma_1m[i - 1]
                atr14[i] = atr14[i - 1]
                hi_day[i] = hi_day[i - 1]
                lo_day[i] = lo_day[i - 1]
                pos_range[i] = pos_range[i - 1]
            continue

        streak += 1
        run_len[i] = streak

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

        # Typical price or exact amount/vol
        if np.isfinite(ai) and ai > 0.0:
            pv_i = ai
        else:
            pv_i = ((hi + li + ci) / 3.0) * vi
        cum_pv += pv_i
        cum_v += vi
        vwap_cum[i] = cum_pv / cum_v

        sess_pv += pv_i
        sess_v += vi
        vwap_sess[i] = sess_pv / sess_v

        pref_pv[i + 1] = pref_pv[i] + pv_i
        pref_v[i + 1] = pref_v[i] + vi

        lo30 = max(0, i - 29)
        dv30 = pref_v[i + 1] - pref_v[lo30]
        if dv30 > 0.0:
            vwap_roll30[i] = (pref_pv[i + 1] - pref_pv[lo30]) / dv30

        lo20 = max(0, i - 19)
        dv20 = pref_v[i + 1] - pref_v[lo20]
        if dv20 > 0.0:
            vwap_roll20[i] = (pref_pv[i + 1] - pref_pv[lo20]) / dv20

        if streak >= 2 and i != 120:
            r = math.log(ci / c[i - 1])
            sq_r1 += r * r
            n_r1 += 1
        sigma_1m[i] = math.sqrt((n_prior * sigma_1m_prev * sigma_1m_prev + sq_r1) / (n_prior + n_r1))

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

        # 10-bar average bar range
        srng = 0.0
        crng = 0
        for k in range(max(0, i - 9), i + 1):
            if valid_bar[k]:
                srng += (h[k] - l[k]) / c[k]
                crng += 1
        if crng >= 3:
            avg_rng10[i] = srng / crng

        # ER25 over contiguous streak
        if streak >= 26:
            path_sum = 0.0
            for k in range(i - 24, i + 1):
                path_sum += abs(c[k] - c[k - 1])
            er25[i] = abs(c[i] - c[i - 25]) / max(path_sum, 1e-9)

        # 5m signed volume imbalance & Amihud 5m relative
        if streak >= 6:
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
            if amt5 > 0.0:
                am5 = abs(math.log(ci / c[i - 5])) / (amt5 * 1e-6 + 1e-6)
                amihud_hist_sum += am5
                amihud_hist_cnt += 1
                am_mean = amihud_hist_sum / amihud_hist_cnt
                if am_mean > 0.0:
                    amihud_5m_rel[i] = am5 / am_mean

    return (
        vwap_cum, vwap_sess, vwap_roll30, vwap_roll20,
        sigma_1m, atr14, mean_v20, valid_bar, run_len,
        hi_day, lo_day, pos_range, er25, clv, bar_vwap_pos,
        signed_vol_imb5, avg_rng10, zero_vol_rat20, amihud_5m_rel,
    )
