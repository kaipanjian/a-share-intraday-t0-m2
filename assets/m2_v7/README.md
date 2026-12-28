# Frozen Intraday-T M2 v7 Model Bundle (`assets/m2_v7`)

- **Algorithm ID**: `m2_dual_vwap_exhaustion_v7`
- **Revision**: `intraday_t_rebuild_A_v1`
- **Architecture**: 3-Layer Dual-Side Intraday-T v7 (`sideMode: "both"`, `buyEnabled: true`, `sellEnabled: true`, `excludeStar: false` covering SH Main, SZ Main, ChiNext, and STAR boards)
  - **Buy Head**: Decoupled AM/PM `gbdt_compact_v6` + `prob_times_payoff` over 208 strictly causal features across Layer-1 active-elastic pool & `T-4..T-1` intraday DNA, Layer-2 causal market breadth resonance, and Layer-3 causal intraday wave/VWAP/MACD morphology (`thresholdBuyAm: 4.64`, `thresholdBuyPm: 4.30`, `thresholdBuyStarBump: 0.04`, `maxPerSidePerStockDay: 2`).
  - **Sell Head**: Dual-VWAP exhaustion 30-dim L2 logistic gate (`l2_logistic_stationary_sell_v4`, `thresholdSellAm: 0.565`, `thresholdSellPm: 0.535`, `maxPerSidePerStockDay: 1`).

## SHA-256 Checksums

All 4 files below are frozen byte-for-byte and verified at runtime before inference:

| File | Size (bytes) | SHA-256 |
| --- | ---: | --- |
| `m2_frozen_params.json` | 803,542 | `e05dd62a84cfde066ebb9eb795a5dd4f42018b69bbaef52744095ebbbf760372` |
| `m2_calibration.json` | 3,839 | `4e5f9eb787597ec76303505d21f8a693dcde820820a789770258a5a897c97480` |
| `m2_manifest.json` | 1,430 | `80f8ab56f02f2199c81169fa6d590cc4500f87f47ca343a39fa1afe1baea025c` |
| `m2_golden_parity.json` | 2,595,425 | `ca86d3439357a29b1cd5c023f5b8ae2ae8e48103c9291fdbf2fa703aa174d4c8` |

## Integrity & Parity Gate

- `loadAiTM2Model()` in `src/m2-runtime.ts` verifies all 4 SHA-256 digests and replays all **28 golden parity cases** (`m2_golden_parity.json`) before returning a ready model instance.
- Any missing file, byte modification, or parity drift fails closed with an explicit error code (`AI_T_M2_MODEL_ASSET_UNAVAILABLE`, `AI_T_M2_MODEL_SHA_MISMATCH`, or `AI_T_M2_MODEL_INVALID`).
