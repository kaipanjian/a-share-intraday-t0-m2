"""Strict causality (zero-lookahead) and Layer-1 / Layer-2 smoke tests for Python M2 v7."""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import pytest

from intraday_t0_m2 import (
    DEFAULT_ASSET_DIR,
    M2V7Engine,
    compute_layer2_stock_series,
    compute_single_day_dna,
    get_board,
    get_board_limit,
    load_market_breadth_from_csv,
    load_market_breadth_from_json,
    load_v7_engine,
    reconstruct_golden_case_inputs,
)


def _breadth_day_from_slots(slots: list[dict] | None) -> dict[str, np.ndarray] | None:
    if not slots:
        return None
    n = 240
    cols = (
        "mkt_valid_cnt",
        "mkt_ret_eq",
        "mkt_med_ret",
        "mkt_up_ratio",
        "mkt_limit_up_cnt",
        "mkt_limit_down_cnt",
        "mkt_slope_15m",
        "mkt_slope_30m",
        "board_ret_sh",
        "board_ret_sz",
        "board_ret_cx",
        "board_ret_star",
    )
    day: dict[str, np.ndarray] = {c: np.full(n, np.nan, dtype=np.float64) for c in cols}
    day["mkt_valid_cnt"] = np.zeros(n, dtype=np.int32)
    for row in slots:
        s = int(row["slot"])
        if 0 <= s < n:
            day["mkt_valid_cnt"][s] = int(row.get("mkt_valid_cnt") or 0)
            for c in cols[1:]:
                val = row.get(c)
                if val is not None:
                    day[c][s] = float(val)
    return day


def _run_case_python(
    engine: M2V7Engine,
    case: dict,
    max_slot_inclusive: int | None = None,
    perturb_after_slot: int | None = None,
) -> dict:
    ohlc, vol_shares, amt_cny, prev48, prev_close, _n_vis = reconstruct_golden_case_inputs(case)
    if max_slot_inclusive is not None:
        cutoff = max_slot_inclusive + 1
        ohlc = ohlc[:cutoff].copy()
        vol_shares = vol_shares[:cutoff].copy()
        amt_cny = amt_cny[:cutoff].copy()
    elif perturb_after_slot is not None and perturb_after_slot + 1 < len(ohlc):
        ohlc = ohlc.copy()
        vol_shares = vol_shares.copy()
        amt_cny = amt_cny.copy()
        ohlc[perturb_after_slot + 1 :] *= 1.07
        vol_shares[perturb_after_slot + 1 :] *= 2.5
        amt_cny[perturb_after_slot + 1 :] *= 2.675

    board_lim = get_board_limit(case["symbol"], case["tradeDate"])
    breadth_slots = case.get("layer2BreadthSlots")
    if breadth_slots and max_slot_inclusive is not None:
        breadth_slots = [r for r in breadth_slots if int(r["slot"]) <= max_slot_inclusive]
    breadth_day = _breadth_day_from_slots(breadth_slots)

    l2_series = None
    if breadth_day is not None:
        close_240 = np.full(240, np.nan, dtype=np.float64)
        vol_240 = np.zeros(240, dtype=np.float64)
        m = min(len(ohlc), 240)
        close_240[:m] = ohlc[:m, 3]
        vol_240[:m] = vol_shares[:m]
        l2_series = compute_layer2_stock_series(
            close_1m=close_240,
            pre_close=prev_close,
            board=get_board(case["symbol"]),
            breadth_day=breadth_day,
            vol_1m=vol_240,
            ex_date_jump=bool(case["expected"]["exDateJumpDetected"]),
        )

    return engine.infer_stock_day(
        cont_ohlc=ohlc,
        cont_vol_lots=vol_shares / 100.0,
        cont_amt_cny=amt_cny,
        prev48=prev48,
        board_lim=board_lim,
        prev_close=prev_close,
        volume_unit_mult=100.0,
        symbol=case["symbol"],
        layer1_ctx=case.get("layer1Context"),
        layer2_series=l2_series,
    )


def test_python_strict_future_truncation_and_perturbation_causality():
    engine = load_v7_engine(DEFAULT_ASSET_DIR)
    golden = json.loads((DEFAULT_ASSET_DIR / "m2_golden_parity.json").read_text(encoding="utf-8"))
    active_cases = [c for c in golden["cases"] if len(c["expected"]["points"]) > 0]
    assert len(active_cases) >= 4

    checked = 0
    for case in active_cases[:6]:
        full = _run_case_python(engine, case)
        for pt in full["points"]:
            t = int(pt["originSlot"])
            # 1) Truncate everything after slot t
            trunc = _run_case_python(engine, case, max_slot_inclusive=t)
            expected_prefix = [p for p in full["points"] if int(p["originSlot"]) <= t]
            assert len(trunc["points"]) == len(expected_prefix), f"{case['caseId']}@t={t}: trunc count drift"
            for gp, fp in zip(trunc["points"], expected_prefix):
                assert gp["originSlot"] == fp["originSlot"]
                assert gp["side"] == fp["side"]
                assert gp["reasons"] == fp["reasons"]
                assert math.isclose(gp["probability"], fp["probability"], abs_tol=1e-12)
                assert math.isclose(gp["score"], fp["score"], abs_tol=1e-12)
                assert math.isclose(gp["conviction"], fp["conviction"], abs_tol=1e-12)

            # 2) Perturb everything strictly after slot t
            pert = _run_case_python(engine, case, perturb_after_slot=t)
            pert_prefix = [p for p in pert["points"] if int(p["originSlot"]) <= t]
            assert len(pert_prefix) == len(expected_prefix), f"{case['caseId']}@t={t}: perturbation leaked backward"
            for gp, fp in zip(pert_prefix, expected_prefix):
                assert gp["originSlot"] == fp["originSlot"]
                assert gp["side"] == fp["side"]
                assert math.isclose(gp["conviction"], fp["conviction"], abs_tol=1e-12)
            checked += 1

    assert checked > 0


def test_layer1_dna_and_layer2_io_loaders(tmp_path: Path):
    golden = json.loads((DEFAULT_ASSET_DIR / "m2_golden_parity.json").read_text(encoding="utf-8"))
    case = next(c for c in golden["cases"] if len(c["todaySlots"]) >= 200)
    ohlc, vol_shares, amt_cny, _prev48, prev_close, _n = reconstruct_golden_case_inputs(case)
    cum_vol = np.cumsum(np.where(np.isfinite(vol_shares) & (vol_shares > 0), vol_shares, 0.0))
    cum_amt = np.cumsum(np.where(np.isfinite(amt_cny) & (amt_cny > 0), amt_cny, 0.0))
    vwap_day = np.where(cum_vol > 0, cum_amt / np.maximum(cum_vol, 1e-9), np.nan)
    dna = compute_single_day_dna(ohlc[:, 3], vwap_day, vol_shares, prev_close)
    assert dna["dna_valid_bars"] >= 180
    assert dna["dna_swing_cnt"] >= 0
    assert 0.0 <= dna["dna_er_day"] <= 1.0

    # Test JSON & CSV breadth loaders
    sample_rows = [
        {
            "date": "2026-01-15",
            "slot": s,
            "mkt_valid_cnt": 5000,
            "mkt_ret_eq": 0.002,
            "mkt_med_ret": 0.001,
            "mkt_up_ratio": 0.58,
            "mkt_limit_up_cnt": 45,
            "mkt_limit_down_cnt": 8,
            "mkt_slope_15m": 0.001,
            "mkt_slope_30m": 0.0015,
            "board_ret_sh": 0.0018,
            "board_ret_sz": 0.0022,
            "board_ret_cx": 0.0030,
            "board_ret_star": 0.0025,
        }
        for s in range(240)
    ]
    json_file = tmp_path / "breadth.json"
    json_file.write_text(json.dumps(sample_rows), encoding="utf-8")
    loaded_json = load_market_breadth_from_json(json_file)
    assert "2026-01-15" in loaded_json
    assert len(loaded_json["2026-01-15"]["mkt_ret_eq"]) == 240

    csv_file = tmp_path / "breadth.csv"
    header = ",".join(sample_rows[0].keys())
    lines = [header] + [",".join(str(r[k]) for k in sample_rows[0].keys()) for r in sample_rows]
    csv_file.write_text("\n".join(lines), encoding="utf-8")
    loaded_csv = load_market_breadth_from_csv(csv_file)
    assert "2026-01-15" in loaded_csv
    assert np.allclose(loaded_csv["2026-01-15"]["mkt_ret_eq"], 0.002)
