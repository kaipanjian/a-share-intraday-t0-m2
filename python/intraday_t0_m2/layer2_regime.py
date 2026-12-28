from __future__ import annotations

import math
from pathlib import Path
from typing import Any, Mapping, Sequence

import numpy as np
import polars as pl

import json

BOARD_RET_COL_MAP = {
    "SH_MAIN": "board_ret_sh",
    "SZ_MAIN": "board_ret_sz",
    "CHINEXT": "board_ret_cx",
    "STAR": "board_ret_star",
}

LAYER2_FEATURE_NAMES = (
    "layer2_available",
    "mkt_ret_eq",
    "mkt_med_ret",
    "mkt_up_ratio",
    "mkt_limit_up_cnt",
    "mkt_limit_down_cnt",
    "mkt_slope_15m",
    "mkt_slope_30m",
    "board_ret",
    "stock_alpha_vs_mkt",
    "stock_alpha_vs_board",
    "alpha_15m",
    "alpha_30m",
    "panic_dive_flag",
    "mkt_regime_score",
)


def _unavailable_layer2_dict() -> dict[str, float | int]:
    return {
        "layer2_available": 0,
        "mkt_ret_eq": math.nan,
        "mkt_med_ret": math.nan,
        "mkt_up_ratio": math.nan,
        "mkt_limit_up_cnt": math.nan,
        "mkt_limit_down_cnt": math.nan,
        "mkt_slope_15m": math.nan,
        "mkt_slope_30m": math.nan,
        "board_ret": math.nan,
        "stock_alpha_vs_mkt": math.nan,
        "stock_alpha_vs_board": math.nan,
        "alpha_15m": math.nan,
        "alpha_30m": math.nan,
        "panic_dive_flag": 0,
        "mkt_regime_score": math.nan,
    }


def _to_float_or_nan(val: Any) -> float:
    if val is None:
        return math.nan
    v = float(val)
    return v if math.isfinite(v) else math.nan


def compute_layer2_slot_features(
    slot: int,
    close_1m_prefix: Sequence[float] | np.ndarray | None,
    pre_close: float,
    board: str,
    breadth_at_slot: Mapping[str, Any] | None = None,
    vol_1m_prefix: Sequence[float] | np.ndarray | None = None,
    ex_date_jump: bool = False,
) -> dict[str, float | int]:
    """
    Strictly causal slot-i (0..239) Layer-2 market regime & stock-vs-market Alpha features.
    Reads ONLY prefix [0..slot] of close_1m_prefix (never slots > slot).
    If breadth_at_slot is None or unavailable (mkt_valid_cnt <= 0 or mkt_ret_eq is NaN),
    returns layer2_available=0, panic_dive_flag=0, and NaN for all continuous features.
    """
    if breadth_at_slot is None or slot < 0 or slot >= 240:
        return _unavailable_layer2_dict()

    valid_cnt_raw = breadth_at_slot.get("mkt_valid_cnt", 0)
    valid_cnt = int(valid_cnt_raw) if valid_cnt_raw is not None and math.isfinite(float(valid_cnt_raw)) else 0
    mkt_ret_eq = _to_float_or_nan(breadth_at_slot.get("mkt_ret_eq"))
    if valid_cnt <= 0 or not math.isfinite(mkt_ret_eq):
        return _unavailable_layer2_dict()

    mkt_med_ret = _to_float_or_nan(breadth_at_slot.get("mkt_med_ret"))
    mkt_up_ratio = _to_float_or_nan(breadth_at_slot.get("mkt_up_ratio"))
    mkt_lu_cnt = _to_float_or_nan(breadth_at_slot.get("mkt_limit_up_cnt"))
    mkt_ld_cnt = _to_float_or_nan(breadth_at_slot.get("mkt_limit_down_cnt"))
    mkt_slope_15m = _to_float_or_nan(breadth_at_slot.get("mkt_slope_15m"))
    mkt_slope_30m = _to_float_or_nan(breadth_at_slot.get("mkt_slope_30m"))

    b_col = BOARD_RET_COL_MAP.get(board)
    if b_col is not None and b_col in breadth_at_slot:
        board_ret = _to_float_or_nan(breadth_at_slot.get(b_col))
    else:
        board_ret = _to_float_or_nan(breadth_at_slot.get("board_ret"))

    panic_dive_flag = 0
    if (
        math.isfinite(mkt_up_ratio)
        and mkt_up_ratio <= 0.25
        and mkt_ret_eq <= -0.0080
        and (
            (math.isfinite(mkt_slope_15m) and mkt_slope_15m <= -0.0040)
            or (math.isfinite(mkt_slope_30m) and mkt_slope_30m <= -0.0060)
        )
    ):
        panic_dive_flag = 1

    if math.isfinite(mkt_up_ratio) and math.isfinite(mkt_slope_15m):
        raw_score = (
            0.5 * (mkt_up_ratio - 0.5) * 4.0
            + 0.3 * (mkt_slope_15m / 0.004)
            + 0.2 * (mkt_ret_eq / 0.015)
        )
        mkt_regime_score = min(max(raw_score, -3.0), 3.0)
    else:
        mkt_regime_score = math.nan

    # Stock-level causal prefix [0..slot]
    stock_alpha_vs_mkt = math.nan
    stock_alpha_vs_board = math.nan
    alpha_15m = math.nan
    alpha_30m = math.nan

    pc = _to_float_or_nan(pre_close)
    if (
        not ex_date_jump
        and close_1m_prefix is not None
        and math.isfinite(pc)
        and pc > 0.0
        and len(close_1m_prefix) > slot
    ):
        c_arr = np.asarray(close_1m_prefix[: slot + 1], dtype=np.float64)
        if vol_1m_prefix is not None and len(vol_1m_prefix) > slot:
            v_arr = np.asarray(vol_1m_prefix[: slot + 1], dtype=np.float64)
            valid_c = np.isfinite(c_arr) & (c_arr > 0.0) & np.isfinite(v_arr) & (v_arr > 0.0)
        else:
            valid_c = np.isfinite(c_arr) & (c_arr > 0.0)

        # Causal forward-fill strictly within [0..slot]
        c_ff = np.full(slot + 1, math.nan, dtype=np.float64)
        last_c = math.nan
        for k in range(slot + 1):
            if valid_c[k]:
                last_c = float(c_arr[k])
            c_ff[k] = last_c

        c_i = c_ff[slot]
        if math.isfinite(c_i) and c_i > 0.0:
            stock_ret_i = c_i / pc - 1.0
            stock_alpha_vs_mkt = stock_ret_i - mkt_ret_eq
            if math.isfinite(board_ret):
                stock_alpha_vs_board = stock_ret_i - board_ret

            if slot >= 15:
                c_15 = c_ff[slot - 15]
                if math.isfinite(c_15) and c_15 > 0.0 and math.isfinite(mkt_slope_15m):
                    stock_ret_15 = c_15 / pc - 1.0
                    alpha_15m = (stock_ret_i - stock_ret_15) - mkt_slope_15m
            else:
                alpha_15m = stock_ret_i - mkt_ret_eq

            if slot >= 30:
                c_30 = c_ff[slot - 30]
                if math.isfinite(c_30) and c_30 > 0.0 and math.isfinite(mkt_slope_30m):
                    stock_ret_30 = c_30 / pc - 1.0
                    alpha_30m = (stock_ret_i - stock_ret_30) - mkt_slope_30m
            else:
                alpha_30m = stock_ret_i - mkt_ret_eq

    return {
        "layer2_available": 1,
        "mkt_ret_eq": mkt_ret_eq,
        "mkt_med_ret": mkt_med_ret,
        "mkt_up_ratio": mkt_up_ratio,
        "mkt_limit_up_cnt": mkt_lu_cnt,
        "mkt_limit_down_cnt": mkt_ld_cnt,
        "mkt_slope_15m": mkt_slope_15m,
        "mkt_slope_30m": mkt_slope_30m,
        "board_ret": board_ret,
        "stock_alpha_vs_mkt": stock_alpha_vs_mkt,
        "stock_alpha_vs_board": stock_alpha_vs_board,
        "alpha_15m": alpha_15m,
        "alpha_30m": alpha_30m,
        "panic_dive_flag": panic_dive_flag,
        "mkt_regime_score": mkt_regime_score,
    }


def compute_layer2_stock_series(
    close_1m: np.ndarray,
    pre_close: float,
    board: str,
    breadth_day: Mapping[str, np.ndarray] | None = None,
    vol_1m: np.ndarray | None = None,
    ex_date_jump: bool = False,
) -> dict[str, np.ndarray]:
    """
    Causal 240-slot series of Layer-2 features for a single stock-day.
    Slot i depends strictly on [0..i] of close_1m / vol_1m and breadth_day[i].
    """
    n_slots = 240
    out: dict[str, np.ndarray] = {
        "layer2_available": np.zeros(n_slots, dtype=np.int8),
        "mkt_ret_eq": np.full(n_slots, np.nan, dtype=np.float64),
        "mkt_med_ret": np.full(n_slots, np.nan, dtype=np.float64),
        "mkt_up_ratio": np.full(n_slots, np.nan, dtype=np.float64),
        "mkt_limit_up_cnt": np.full(n_slots, np.nan, dtype=np.float64),
        "mkt_limit_down_cnt": np.full(n_slots, np.nan, dtype=np.float64),
        "mkt_slope_15m": np.full(n_slots, np.nan, dtype=np.float64),
        "mkt_slope_30m": np.full(n_slots, np.nan, dtype=np.float64),
        "board_ret": np.full(n_slots, np.nan, dtype=np.float64),
        "stock_alpha_vs_mkt": np.full(n_slots, np.nan, dtype=np.float64),
        "stock_alpha_vs_board": np.full(n_slots, np.nan, dtype=np.float64),
        "alpha_15m": np.full(n_slots, np.nan, dtype=np.float64),
        "alpha_30m": np.full(n_slots, np.nan, dtype=np.float64),
        "panic_dive_flag": np.zeros(n_slots, dtype=np.int8),
        "mkt_regime_score": np.full(n_slots, np.nan, dtype=np.float64),
    }
    if breadth_day is None:
        return out

    vc_arr = breadth_day["mkt_valid_cnt"]
    m_ret_arr = breadth_day["mkt_ret_eq"]
    m_med_arr = breadth_day["mkt_med_ret"]
    m_up_arr = breadth_day["mkt_up_ratio"]
    m_lu_arr = breadth_day["mkt_limit_up_cnt"]
    m_ld_arr = breadth_day["mkt_limit_down_cnt"]
    m_sl15_arr = breadth_day["mkt_slope_15m"]
    m_sl30_arr = breadth_day["mkt_slope_30m"]
    b_col = BOARD_RET_COL_MAP.get(board)
    b_ret_arr = breadth_day[b_col] if b_col and b_col in breadth_day else np.full(n_slots, np.nan)

    # Causal forward-fill of stock close_1m
    c_arr = np.asarray(close_1m, dtype=np.float64)
    c_ff = np.full(n_slots, np.nan, dtype=np.float64)
    if not ex_date_jump and math.isfinite(pre_close) and pre_close > 0.0 and len(c_arr) >= n_slots:
        if vol_1m is not None:
            v_arr = np.asarray(vol_1m, dtype=np.float64)
            valid = np.isfinite(c_arr[:n_slots]) & (c_arr[:n_slots] > 0.0) & np.isfinite(v_arr[:n_slots]) & (v_arr[:n_slots] > 0.0)
        else:
            valid = np.isfinite(c_arr[:n_slots]) & (c_arr[:n_slots] > 0.0)
        last_c = math.nan
        for i in range(n_slots):
            if valid[i]:
                last_c = float(c_arr[i])
            c_ff[i] = last_c

    for i in range(n_slots):
        vc = int(vc_arr[i])
        mr = float(m_ret_arr[i])
        if vc <= 0 or not math.isfinite(mr):
            continue
        mm = float(m_med_arr[i])
        mu = float(m_up_arr[i])
        mlu = float(m_lu_arr[i])
        mld = float(m_ld_arr[i])
        s15 = float(m_sl15_arr[i])
        s30 = float(m_sl30_arr[i])
        br = float(b_ret_arr[i])

        out["layer2_available"][i] = 1
        out["mkt_ret_eq"][i] = mr
        out["mkt_med_ret"][i] = mm
        out["mkt_up_ratio"][i] = mu
        out["mkt_limit_up_cnt"][i] = mlu
        out["mkt_limit_down_cnt"][i] = mld
        out["mkt_slope_15m"][i] = s15
        out["mkt_slope_30m"][i] = s30
        out["board_ret"][i] = br

        if math.isfinite(mu) and mu <= 0.25 and mr <= -0.0080 and (
            (math.isfinite(s15) and s15 <= -0.0040) or (math.isfinite(s30) and s30 <= -0.0060)
        ):
            out["panic_dive_flag"][i] = 1

        if math.isfinite(mu) and math.isfinite(s15):
            raw_sc = 0.5 * (mu - 0.5) * 4.0 + 0.3 * (s15 / 0.004) + 0.2 * (mr / 0.015)
            out["mkt_regime_score"][i] = min(max(raw_sc, -3.0), 3.0)

        ci = c_ff[i]
        if math.isfinite(ci) and ci > 0.0:
            sr = ci / pre_close - 1.0
            out["stock_alpha_vs_mkt"][i] = sr - mr
            if math.isfinite(br):
                out["stock_alpha_vs_board"][i] = sr - br
            if i >= 15:
                c15 = c_ff[i - 15]
                if math.isfinite(c15) and c15 > 0.0 and math.isfinite(s15):
                    out["alpha_15m"][i] = (sr - (c15 / pre_close - 1.0)) - s15
            else:
                out["alpha_15m"][i] = sr - mr
            if i >= 30:
                c30 = c_ff[i - 30]
                if math.isfinite(c30) and c30 > 0.0 and math.isfinite(s30):
                    out["alpha_30m"][i] = (sr - (c30 / pre_close - 1.0)) - s30
            else:
                out["alpha_30m"][i] = sr - mr

    return out


def load_market_breadth_from_dataframe(
    df: pl.DataFrame,
) -> dict[str, dict[str, np.ndarray]]:
    """
    Convert a Polars DataFrame containing `date`, `slot`, and breadth columns into
    `{date_str: {col_name: np.ndarray(240)}}`.
    """
    sorted_df = df.sort(["date", "slot"])
    cols = [c for c in sorted_df.columns if c not in ("date", "slot")]
    lookup: dict[str, dict[str, np.ndarray]] = {}
    for key, sub in sorted_df.partition_by("date", as_dict=True, maintain_order=True).items():
        d_str = str(key[0] if isinstance(key, tuple) else key)
        lookup[d_str] = {col: sub[col].to_numpy() for col in cols}
    return lookup


def load_market_breadth_from_csv(csv_path: str | Path) -> dict[str, dict[str, np.ndarray]]:
    """Load market breadth slots from a standard CSV file."""
    return load_market_breadth_from_dataframe(pl.read_csv(Path(csv_path)))


def load_market_breadth_from_json(json_path: str | Path) -> dict[str, dict[str, np.ndarray]]:
    """Load market breadth slots from a JSON array of records or `{date: [slots...]}` map."""
    raw = json.loads(Path(json_path).read_text(encoding="utf-8"))
    if isinstance(raw, list):
        return load_market_breadth_from_dataframe(pl.DataFrame(raw))
    if isinstance(raw, dict):
        rows: list[dict[str, Any]] = []
        for d_str, slots in raw.items():
            for row in slots:
                rows.append({"date": str(d_str), **row})
        return load_market_breadth_from_dataframe(pl.DataFrame(rows))
    raise ValueError("Unsupported JSON format for market breadth data")
