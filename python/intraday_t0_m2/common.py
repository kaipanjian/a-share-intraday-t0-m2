"""Shared A-share intraday utilities, causal volatility estimator, and golden case helpers."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
import math
from pathlib import Path
import numpy as np

SHANGHAI_TZ = timezone(timedelta(hours=8))
DEFAULT_ASSET_DIR = Path(__file__).resolve().parents[2] / "assets" / "m2_v7"

SLOT_TIME_STRS: tuple[str, ...] = tuple(
    f"{(571 + s if s < 120 else 781 + (s - 120)) // 60:02d}:"
    f"{(571 + s if s < 120 else 781 + (s - 120)) % 60:02d}"
    for s in range(240)
)


@dataclass(frozen=True)
class SignalEvent:
    origin: int
    side: str  # 'buy' or 'sell'
    score: float = 0.0


def extract_code6(symbol: str) -> str:
    s = str(symbol or "").strip().lower()
    if s.startswith(("sh", "sz", "bj")) and len(s) >= 8 and s[2:8].isdigit():
        return s[2:8]
    if "." in s:
        head = s.split(".", 1)[0]
        if len(head) == 6 and head.isdigit():
            return head
    digits = "".join(ch for ch in s if ch.isdigit())
    return digits[:6] if len(digits) >= 6 else s


def is_star_symbol(symbol: str) -> bool:
    return extract_code6(symbol).startswith(("688", "689"))


def get_board(symbol: str) -> str:
    code6 = extract_code6(symbol)
    if code6.startswith(("688", "689")):
        return "STAR"
    if code6.startswith(("300", "301")):
        return "CHINEXT"
    if code6.startswith(("600", "601", "603", "605")):
        return "SH_MAIN"
    if code6.startswith(("000", "001", "002", "003")):
        return "SZ_MAIN"
    return "OTHER"


def get_board_limit(symbol: str, trade_date: str | date) -> float:
    code6 = extract_code6(symbol)
    d_str = trade_date.isoformat() if isinstance(trade_date, date) else str(trade_date)
    if code6.startswith(("688", "689")):
        return 0.20
    if code6.startswith(("300", "301")) and d_str >= "2020-08-24":
        return 0.20
    return 0.10


def slot_to_end_ms(trade_date: str, slot: int) -> int:
    y, m, d = (int(x) for x in str(trade_date)[:10].split("-"))
    minute = (571 + slot) if slot < 120 else (781 + (slot - 120))
    dt_obj = datetime(y, m, d, minute // 60, minute % 60, 0, tzinfo=SHANGHAI_TZ)
    return int(dt_obj.timestamp() * 1000)


def first_valid_open(cont_ohlc: np.ndarray) -> float:
    for k in range(len(cont_ohlc)):
        ok = float(cont_ohlc[k, 0])
        if np.isfinite(ok) and ok > 0.0:
            return ok
    return float("nan")


def check_ex_date_jump(
    o0: float,
    prev48: np.ndarray | None,
    board_lim: float,
    prev_close: float = float("nan"),
) -> bool:
    if not (np.isfinite(o0) and o0 > 0.0):
        return False
    ref_p = float("nan")
    if prev48 is not None and len(prev48) == 48:
        p47 = float(prev48[47])
        if np.isfinite(p47) and p47 > 0.0:
            ref_p = p47
    if not (np.isfinite(ref_p) and ref_p > 0.0):
        if np.isfinite(prev_close) and prev_close > 0.0:
            ref_p = float(prev_close)
        else:
            return False
    return abs(o0 / ref_p - 1.0) > board_lim + 0.015


def causal_sigma_30m_series_dyn(
    cont_ohlc: np.ndarray,
    prev48: np.ndarray | None,
    ex_date_jump: bool,
) -> np.ndarray:
    """
    Dynamic-prefix causal 30m volatility estimate (sigma_30m), supporting 1 <= len(cont_ohlc) <= 240.
    Clipped to [0.0040, 0.0200] (40..200 bps).
    """
    n = len(cont_ohlc)
    m = min(n, 237)
    out = np.full(n, 0.0080, dtype=np.float64)
    if n == 0:
        return out

    c = cont_ohlc[:m, 3].astype(np.float64)
    o0 = float(cont_ohlc[0, 0]) if np.isfinite(cont_ohlc[0, 0]) and cont_ohlc[0, 0] > 0 else np.nan

    use_prev = (
        prev48 is not None
        and len(prev48) == 48
        and (not ex_date_jump)
        and bool(np.all(np.isfinite(prev48) & (prev48 > 0)))
    )
    if use_prev and np.isfinite(o0):
        lp = np.log(prev48.astype(np.float64))
        diffs = np.diff(lp)
        s5 = max(math.sqrt(float(np.mean(diffs * diffs))), 1e-4)
        sprev = s5 * math.sqrt(12.0)
        prior = 4.0 * sprev * sprev
        sq = 0.0
        k = 0
        prev_lc = math.log(o0)
        for t in range(m):
            ct = float(c[t])
            if np.isfinite(ct) and ct > 0.0:
                if t % 5 == 4:
                    lc = math.log(ct)
                    r = lc - prev_lc
                    prev_lc = lc
                    sq += r * r
                    k += 1
                tv = math.sqrt((prior + 12.0 * sq) / (4.0 + k))
                out[t] = min(max(tv / math.sqrt(2.0), 0.0040), 0.0200)
            elif t > 0:
                out[t] = out[t - 1]
        for t in range(m, n):
            out[t] = out[t - 1]
        return out

    sq = 0.0
    cnt = 0
    prior_var_1m = (0.0015 ** 2) * 15.0
    for t in range(m):
        ct = float(c[t])
        if np.isfinite(ct) and ct > 0.0:
            if t > 0 and t != 120:
                cp = float(c[t - 1])
                if np.isfinite(cp) and cp > 0.0:
                    r = math.log(ct / cp)
                    sq += r * r
                    cnt += 1
            s1 = math.sqrt((prior_var_1m + sq) / (15.0 + cnt))
            out[t] = min(max(s1 * math.sqrt(30.0), 0.0040), 0.0200)
        elif t > 0:
            out[t] = out[t - 1]
    for t in range(m, n):
        out[t] = out[t - 1]
    return out


def reconstruct_golden_case_inputs(
    case: dict,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray | None, float, int]:
    """Reconstruct dense (n_vis, 4) OHLC, volume_shares, turnover_cny, prev48, prev_close from a golden case dict."""
    trade_date = case["tradeDate"]
    now_ms = int(case["nowMs"])
    max_vis = -1
    for s in range(240):
        if slot_to_end_ms(trade_date, s) + 60_000 <= now_ms:
            max_vis = s
    today_slots = case.get("todaySlots") or []
    if today_slots:
        max_vis = max(max_vis, max(int(r["slot"]) for r in today_slots))
    n_vis = max_vis + 1
    ohlc = np.full((n_vis, 4), np.nan, dtype=np.float64)
    vol_shares = np.zeros(n_vis, dtype=np.float64)
    amt_cny = np.zeros(n_vis, dtype=np.float64)
    for row in today_slots:
        sl = int(row["slot"])
        ohlc[sl] = [float(row["o"]), float(row["h"]), float(row["l"]), float(row["c"])]
        vol_shares[sl] = float(row["volumeShares"])
        amt_cny[sl] = float(row["turnoverCny"])
    warm = case.get("warmClosed5mCloses")
    prev48 = np.array([float(x["close"]) for x in warm], dtype=np.float64) if warm is not None else None
    pc_raw = case.get("prevCloseRef")
    prev_close = float("nan") if pc_raw is None else float(pc_raw)
    return ohlc, vol_shares, amt_cny, prev48, prev_close, n_vis
