# Contributing

Thank you for your interest in contributing to `a-share-intraday-t0-m2`!

## Core Invariants (Must Never Break)

1. **Strict Causality (Zero Lookahead)**:
   - Every signal emitted at minute slot `t` must depend **strictly** on bars `0..t`, prior-day `T-1` warmup data, `<= T-1` Layer-1 daily/DNA context, and `<= t` Layer-2 market breadth slots.
   - Truncating or mutating bars `t+1..239` must leave all signals and timestamps in `0..t` 100% unchanged.
2. **Frozen Artifact Integrity**:
   - Do not modify the 4 byte-frozen files under `assets/m2_v7/` unless intentionally publishing a new versioned model bundle with updated SHA-256 pins and golden parity cases.
3. **Zero External Business / Data-Feed Coupling**:
   - Keep `src/` and `python/intraday_t0_m2/` pure, deterministic, and independent of any specific broker, market-data vendor, database, or HTTP server.

## Development Workflow

### TypeScript (Node.js >= 20)

```bash
npm install
npm run typecheck
npm run build
npm test
npm run example:golden
npm run example:custom
```

### Python (Python >= 3.10)

```bash
cd python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
```

Note: Run `npm run build` before `pytest` so the live Python <-> TypeScript cross-runtime parity test executes automatically.

## Pull Request Checklist

- [ ] `npm run typecheck`, `npm run build`, and `npm test` all pass.
- [ ] `pytest -v` in `python/` passes (including 28/28 golden parity and causality checks).
- [ ] New features include focused tests for boundary conditions and causality.
- [ ] No private credentials, local absolute paths, or proprietary market data files are committed.
