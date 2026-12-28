# Security Policy

## Scope & Integrity Guarantees

This repository ships a pure, zero-network, deterministic inference engine and a set of SHA-256 pinned frozen model assets (`assets/m2_v7/`).

- **Fail-closed artifact loading**: `loadAiTM2Model()` verifies SHA-256 digests for `m2_frozen_params.json`, `m2_calibration.json`, `m2_manifest.json`, and `m2_golden_parity.json` against pinned constants before activating the model. Any missing, corrupted, or tampered asset causes loading to fail closed.
- **No external I/O or credentials**: The inference kernel (`computeAiTM2Points` / `computeAiTClassicRuleV2` / `M2V7Engine.infer_stock_day`) performs zero network requests, zero environment-variable secret reads, and zero disk writes.

## Reporting a Vulnerability

If you discover a security issue (such as unsafe deserialization, path traversal in custom loaders, or integrity-check bypasses):

1. Please do **not** disclose exploit details publicly before a fix is available.
2. Open a private security advisory in the repository's **Security -> Advisories** tab (or contact the maintainers privately) with:
   - Affected file(s) and runtime (TypeScript/Node.js or Python)
   - Minimal reproduction steps
   - Suggested remediation if available

We will acknowledge valid reports promptly and coordinate a patched release.
