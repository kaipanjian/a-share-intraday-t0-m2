# a-share-intraday-t0-m2

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](https://nodejs.org/)
[![Python >= 3.10](https://img.shields.io/badge/Python-%3E%3D3.10-3776AB.svg)](https://www.python.org/)

> **Strictly Causal 1-Minute Intraday T+0 Signal Model for China A-Shares (`m2_dual_vwap_exhaustion_v7`) + Pure Rule Baseline (`Classic Rule V2`)**  
> Zero runtime dependencies · Zero-IO pure inference · 4/4 SHA-256 verified frozen artifacts · 28/28 Golden Parity across TypeScript & Python · Zero-Lookahead verified

For the Chinese documentation, see [README.md](./README.md).

> [!TIP]
> **Positioning & Stronger Live Edition**: This open-source repository is a **complete, zero-dependency, strictly causal foundation framework** ideal for quantitative developers and researchers to learn from, backtest, extend with custom factors, or integrate into their own pipelines (MIT licensed).
> For an out-of-the-box experience with our **stronger, continuously iterated next-generation engine**—featuring full A-share 5,000+ live market/sector breadth, high-frequency order-book microstructure filtering, stronger extreme-regime risk guards, and an integrated web & mobile workstation—visit **[KaiPanJian (kaipanjian.cn)](https://kaipanjian.cn)** *(for research & visual reference only; not investment advice)*.

---

## Real A-Share Intraday Showcase

All curves, cumulative VWAP lines, and B/S markers below are generated directly by running the frozen `m2_dual_vwap_exhaustion_v7` engine on **real historical China A-share 1-minute market tapes** (zero lookahead; China convention: red = buy, green = sell; shaded band = 30-minute post-signal observation window):

![Real China A-Share 1m Intraday Showcase](./docs/images/real-market-showcase.png)

- **Live Interactive Replay (GitHub Pages)**: [https://kaipanjian.github.io/a-share-intraday-t0-m2/](https://kaipanjian.github.io/a-share-intraday-t0-m2/) (or open [`docs/demo.html`](./docs/demo.html) offline) — unified dual-engine overlay (`M2 v7` primary sniper + `Classic Rule V2` auxiliary swing + resonance badges) with a `09:31 → 15:00` zero-repaint causal scrubber across 6 curated real A-share leader sessions.
- **CLI Unified Replay**: Run `npm run example:replay` ([`examples/real-market-replay.ts`](./examples/real-market-replay.ts)) to invoke `computeUnifiedIntradayT0` on all 6 real sessions and verify exact prefix causality.

---

## Highlights

- **Strict Causality (Zero Lookahead)**: Signals emitted at slot `t` (`0..239`, `09:31..15:00` CST) depend solely on closed bars `0..t`, optional `T-1` warmup closes, `<= T-1` Layer-1 context, and `<= t` Layer-2 breadth slots. Truncating or mutating future bars `t+1..239` never shifts any prior signal.
- **3-Layer Feature Architecture + Decoupled AM/PM Heads**:
  - **Layer-1 (Daily + Prior 4-Day Intraday DNA, 39 features)**: Active elastic pool gating, multi-horizon moving averages/drawdowns, and prior `T-4..T-1` intraday swing/VWAP-cross DNA.
  - **Layer-2 (Intraday Market Breadth Resonance, 15 features)**: Market equal-weighted return, advance ratio, 15m/30m breadth slopes, limit-up/down ratio, board-relative alpha, and panic-dive gating.
  - **Layer-3 (1m Microstructure & Morphology, 208 total buy features + 30 sell features)**: Causal ZigZag waves, N-pattern above VWAP, W-bottom MACD contraction, consolidation breakout, anti-drop alpha, and reverse-T buyback — scored by **decoupled AM/PM LightGBM buy ensembles (`prob_times_payoff`)** and an **L2-regularized logistic sell gate (dual-VWAP exhaustion)**.
- **Fail-Closed Artifact Verification**: `loadAiTM2Model()` verifies SHA-256 hashes of all 4 byte-frozen files under `assets/m2_v7/` before activation.
- **Dual Runtime (TypeScript ESM + Python)**: Both runtimes are regression-tested against the same 28 frozen golden cases (`28/28 Golden Parity`).
- **Included Pure Rule Engine (`Classic Rule V2` / `M3_buy75_vturn`)**: A weight-free 5-factor causal rule engine for baseline benchmarking.

---

## Quickstart

### TypeScript (Node.js >= 20)

```bash
git clone https://github.com/kaipanjian/a-share-intraday-t0-m2.git
cd a-share-intraday-t0-m2
npm ci
npm run build
npm test
npm run example:replay
npm run example:golden
npm run example:custom
```

### Reproduce one session

After installation, replay uses the bundled data and public model offline. No market data account is needed.

```bash
npm run example:replay -- --list
npm run example:replay -- --symbol sz300394
```

For 2025-12-05, expect **one primary and five auxiliary signals**. The 10:25 resonance counts once as a primary signal. The last line reads `Verified signal slots: 6`. Pick another symbol from `--list`, or omit the flags to replay all six sessions.

- **What gets checked**: At each distinct signal minute, replay excludes later bars and market breadth, then compares every field of all primary and auxiliary signals so far. A mismatch exits with a nonzero status.
- **Reading the output**: The probability is a model estimate. The 30m column measures the price change from the signal to the close 30 trading minutes later, with the same sign convention for buys and sells. Incomplete windows show `N/A`. These curated examples cannot establish returns or win rates.

### Python (Python >= 3.10)

```bash
cd python
pip install -r requirements.txt
python -m pytest -v
```

*(Run `npm run build` in the repository root first so `pytest` also executes live Python <-> compiled TypeScript parity verification.)*

---

## Optional Layer-1 / Layer-2 Degradation

- **Missing `layer1Context` or `in_layer1_pool === false`**: Buy signals are safely gated off (since `requireLayer1Pool: true` in frozen `m2_v7`), while the Sell branch continues operating normally on 1-minute OHLCV.
- **Missing `layer2BreadthSlots`**: All 15 Layer-2 features cleanly impute to `0.0` (never `NaN`); PM buy thresholds apply a conservative fallback bump (`pmUnavailableThrBump`).
- **Ex-Dividend / Corporate-Action Gap (`exDateJumpDetected === true`)**: Cross-day price references and cross-day market alphas are automatically masked to prevent false gap triggers.

---

## Limitations & Disclaimer

1. **1-Minute OHLCV Only**: Does not use L2 tick order-book queues, cancellation flow, or real execution liquidity.
2. **No Slippage / Fee Simulation**: Emitted prices reflect closed 1-minute bar closes without brokerage fees, stamp duty, or market impact.
3. **Research & Educational Use Only**: This repository (code, frozen model weights, calibration knots, golden samples, and documentation) is provided strictly for quantitative research, algorithm study, and educational purposes. It does **not** constitute investment advice or a guarantee of trading performance. Users assume full responsibility for any research or trading use.

---

## License

[MIT](./LICENSE)
