# Python Reference Inference Package (`intraday_t0_m2`)

Reference causal Python implementation of **M2 v7 (`m2_dual_vwap_exhaustion_v7`)**, verified to match the TypeScript engine on **28/28 Golden Parity** cases and under strict zero-lookahead causality checks.

## Setup & Tests

```bash
cd python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
```

*(Run `npm run build` in the repository root first so `test_ts_parity.py` also executes live Python <-> compiled TypeScript parity verification.)*

## Minimal Usage

```python
import json
from intraday_t0_m2 import (
    DEFAULT_ASSET_DIR,
    get_board_limit,
    load_v7_engine,
    reconstruct_golden_case_inputs,
)

engine = load_v7_engine(DEFAULT_ASSET_DIR)
golden = json.loads((DEFAULT_ASSET_DIR / "m2_golden_parity.json").read_text(encoding="utf-8"))
case = golden["cases"][0]

ohlc, vol_shares, amt_cny, prev48, prev_close, _n_vis = reconstruct_golden_case_inputs(case)
result = engine.infer_stock_day(
    cont_ohlc=ohlc,
    cont_vol_lots=vol_shares / 100.0,
    cont_amt_cny=amt_cny,
    prev48=prev48,
    board_lim=get_board_limit(case["symbol"], case["tradeDate"]),
    prev_close=prev_close,
    volume_unit_mult=100.0,
    symbol=case["symbol"],
    layer1_ctx=case.get("layer1Context"),
    layer2_series=None,  # Optional: pass compute_layer2_stock_series(...) for Layer-2 resonance
)
print(result["points"])
```
