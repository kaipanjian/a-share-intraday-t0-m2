"""28/28 Golden Parity & live Python <-> TypeScript cross-runtime verification."""
from __future__ import annotations

import json
import math
from pathlib import Path
import shutil
import subprocess

import numpy as np
import pytest

from intraday_t0_m2 import (
    DEFAULT_ASSET_DIR,
    compute_layer2_stock_series,
    get_board,
    get_board_limit,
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


def test_python_28_of_28_golden_parity():
    engine = load_v7_engine(DEFAULT_ASSET_DIR)
    bundle = json.loads((DEFAULT_ASSET_DIR / "m2_golden_parity.json").read_text(encoding="utf-8"))
    cases = bundle["cases"]
    tol = bundle["tolerances"]
    assert len(cases) == 28

    total_pts = 0
    max_prob_diff = 0.0
    max_score_diff = 0.0
    max_conv_diff = 0.0

    for c in cases:
        ohlc, vol_shares, amt_cny, prev48, prev_close, _n_vis = reconstruct_golden_case_inputs(c)
        board_lim = get_board_limit(c["symbol"], c["tradeDate"])
        breadth_day = _breadth_day_from_slots(c.get("layer2BreadthSlots"))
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
                board=get_board(c["symbol"]),
                breadth_day=breadth_day,
                vol_1m=vol_240,
                ex_date_jump=bool(c["expected"]["exDateJumpDetected"]),
            )

        out = engine.infer_stock_day(
            cont_ohlc=ohlc,
            cont_vol_lots=vol_shares / 100.0,
            cont_amt_cny=amt_cny,
            prev48=prev48,
            board_lim=board_lim,
            prev_close=prev_close,
            volume_unit_mult=100.0,
            symbol=c["symbol"],
            layer1_ctx=c.get("layer1Context"),
            layer2_series=l2_series,
        )

        exp = c["expected"]
        assert out["exDateJumpDetected"] == exp["exDateJumpDetected"], f"{c['caseId']}: exDateJump"
        assert out["warmupUsed"] == exp["warmupUsed"], f"{c['caseId']}: warmupUsed"
        assert len(out["points"]) == len(exp["points"]), f"{c['caseId']}: point count mismatch"

        for idx, (gp, ep) in enumerate(zip(out["points"], exp["points"])):
            total_pts += 1
            assert gp["originSlot"] == ep["originSlot"], f"{c['caseId']}[{idx}]: originSlot"
            assert gp["side"] == ep["side"], f"{c['caseId']}[{idx}]: side"
            assert gp["reasons"] == ep["reasons"], f"{c['caseId']}[{idx}]: reasons"
            assert math.isclose(gp["price"], ep["price"], abs_tol=1e-12), f"{c['caseId']}[{idx}]: price"

            p_diff = max(
                abs(gp["probability"] - ep["probability"]),
                abs(gp["probabilityUp"] - ep["probabilityUp"]),
                abs(gp["probabilityDown"] - ep["probabilityDown"]),
                abs(gp["probabilityFlat"] - ep["probabilityFlat"]),
            )
            s_diff = abs(gp["score"] - ep["score"])
            c_diff = abs(gp["conviction"] - ep["conviction"])
            max_prob_diff = max(max_prob_diff, p_diff)
            max_score_diff = max(max_score_diff, s_diff)
            max_conv_diff = max(max_conv_diff, c_diff)

            assert p_diff < tol["probabilityMaxAbsDiff"], f"{c['caseId']}[{idx}]: prob diff {p_diff}"
            assert s_diff < tol["scoreMaxAbsDiff"], f"{c['caseId']}[{idx}]: score diff {s_diff}"
            assert c_diff < tol["convictionMaxAbsDiff"], f"{c['caseId']}[{idx}]: conv diff {c_diff}"

    assert total_pts > 0
    assert max_prob_diff < tol["probabilityMaxAbsDiff"]
    assert max_score_diff < tol["scoreMaxAbsDiff"]
    assert max_conv_diff < tol["convictionMaxAbsDiff"]


def test_python_vs_compiled_typescript_live_parity():
    repo_root = Path(__file__).resolve().parents[2]
    dist_entry = repo_root / "dist" / "index.js"
    node_bin = shutil.which("node")
    if not dist_entry.exists() or not node_bin:
        pytest.skip("Run `npm run build` first to verify live Python <-> TypeScript parity")

    js_probe = """
import { computeAiTM2Points, loadAiTM2GoldenCases, loadAiTM2Model } from './dist/index.js';
const state = await loadAiTM2Model();
if (!state.ok) throw new Error('model load failed: ' + state.code);
const bundle = await loadAiTM2GoldenCases();
const summary = bundle.cases.map(c => {
  const today = c.todaySlots.map(r => ({
    symbol: c.symbol, sourceSymbol: c.symbol, tradeDate: c.tradeDate, tradeTime: r.tradeTime,
    open: r.o, high: r.h, low: r.l, close: r.c, volumeShares: r.volumeShares, turnoverCny: r.turnoverCny,
  }));
  const out = computeAiTM2Points(
    { symbol: c.symbol, tradeDate: c.tradeDate, today, warmClosed5mCloses: c.warmClosed5mCloses ?? undefined,
      nowMs: c.nowMs, observedAt: c.observedAt, historical: Boolean(c.historical) },
    state.model,
    { previousTradeDate: c.previousTradeDate, prevClose: c.prevCloseRef ?? undefined,
      layer1Context: c.layer1Context ?? undefined, layer2BreadthSlots: c.layer2BreadthSlots ?? undefined }
  );
  return {
    caseId: c.caseId,
    points: out.points.map(p => ({
      originSlot: p.originSlot, side: p.side, probability: p.probability,
      score: p.score, conviction: p.conviction, reasons: p.reasons
    }))
  };
});
process.stdout.write(JSON.stringify(summary));
"""
    proc = subprocess.run(
        [node_bin, "--input-type=module"],
        input=js_probe,
        text=True,
        capture_output=True,
        cwd=str(repo_root),
        check=True,
    )
    ts_results = {row["caseId"]: row["points"] for row in json.loads(proc.stdout)}

    engine = load_v7_engine(DEFAULT_ASSET_DIR)
    bundle = json.loads((DEFAULT_ASSET_DIR / "m2_golden_parity.json").read_text(encoding="utf-8"))
    tol = bundle["tolerances"]

    for c in bundle["cases"]:
        ohlc, vol_shares, amt_cny, prev48, prev_close, _n_vis = reconstruct_golden_case_inputs(c)
        breadth_day = _breadth_day_from_slots(c.get("layer2BreadthSlots"))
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
                board=get_board(c["symbol"]),
                breadth_day=breadth_day,
                vol_1m=vol_240,
                ex_date_jump=bool(c["expected"]["exDateJumpDetected"]),
            )
        py_pts = engine.infer_stock_day(
            cont_ohlc=ohlc,
            cont_vol_lots=vol_shares / 100.0,
            cont_amt_cny=amt_cny,
            prev48=prev48,
            board_lim=get_board_limit(c["symbol"], c["tradeDate"]),
            prev_close=prev_close,
            volume_unit_mult=100.0,
            symbol=c["symbol"],
            layer1_ctx=c.get("layer1Context"),
            layer2_series=l2_series,
        )["points"]
        ts_pts = ts_results[c["caseId"]]
        assert len(py_pts) == len(ts_pts), f"{c['caseId']}: Python vs TS point count mismatch"
        for pp, tp in zip(py_pts, ts_pts):
            assert pp["originSlot"] == tp["originSlot"]
            assert pp["side"] == tp["side"]
            assert pp["reasons"] == tp["reasons"]
            assert abs(pp["probability"] - tp["probability"]) < tol["probabilityMaxAbsDiff"]
            assert abs(pp["score"] - tp["score"]) < tol["scoreMaxAbsDiff"]
            assert abs(pp["conviction"] - tp["conviction"]) < tol["convictionMaxAbsDiff"]
