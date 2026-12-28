import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import {
  AI_T_M2_ALGORITHM_ID,
  AI_T_M2_CALIBRATION_SHA256,
  AI_T_M2_GOLDEN_SHA256,
  AI_T_M2_MANIFEST_SHA256,
  AI_T_M2_PARAMS_SHA256,
  loadAiTM2Model,
} from '../src/index.js';

const ASSET_URL = new URL('../../assets/m2_v7/', import.meta.url);

test('all 4 frozen model assets match exact SHA-256 digests and load cleanly', async () => {
  const expected: Record<string, string> = {
    'm2_frozen_params.json': AI_T_M2_PARAMS_SHA256,
    'm2_calibration.json': AI_T_M2_CALIBRATION_SHA256,
    'm2_manifest.json': AI_T_M2_MANIFEST_SHA256,
    'm2_golden_parity.json': AI_T_M2_GOLDEN_SHA256,
  };

  for (const [file, digest] of Object.entries(expected)) {
    const buf = await readFile(new URL(file, ASSET_URL));
    const actual = createHash('sha256').update(buf).digest('hex');
    assert.equal(actual, digest, `SHA-256 mismatch for ${file}`);
  }

  const state = await loadAiTM2Model(ASSET_URL);
  assert.equal(state.ok, true, `loadAiTM2Model failed: ${state.ok ? '' : state.code}`);
  assert.equal(state.model.algorithmId, AI_T_M2_ALGORITHM_ID);
  assert.equal(state.model.paramsSha256, AI_T_M2_PARAMS_SHA256);
  assert.equal(state.model.calibrationSha256, AI_T_M2_CALIBRATION_SHA256);
  assert.equal(state.model.manifestSha256, AI_T_M2_MANIFEST_SHA256);
  assert.equal(state.model.goldenParitySha256, AI_T_M2_GOLDEN_SHA256);
});

test('runtime fails closed on tampered or missing model assets', async () => {
  const missingState = await loadAiTM2Model(new URL('../../assets/does_not_exist/', import.meta.url));
  assert.equal(missingState.ok, false);
  assert.equal(missingState.code, 'AI_T_M2_MODEL_ASSET_UNAVAILABLE');

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'm2-sha-test-'));
  try {
    await cp(new URL('../../assets/m2_v7/', import.meta.url), tmpDir, { recursive: true });
    const paramsFile = path.join(tmpDir, 'm2_frozen_params.json');
    const orig = await readFile(paramsFile);
    const tampered = Buffer.concat([orig, Buffer.from(' ')]);
    await writeFile(paramsFile, tampered);

    const tamperedUrl = pathToFileURL(`${tmpDir}${path.sep}`);
    const res = await loadAiTM2Model(tamperedUrl);
    assert.equal(res.ok, false);
    assert.equal(res.code, 'AI_T_M2_MODEL_SHA_MISMATCH');
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
