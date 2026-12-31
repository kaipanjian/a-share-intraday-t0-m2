import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const replay = fileURLToPath(new URL('../examples/real-market-replay.js', import.meta.url));

function runReplay(...args: string[]) {
  return spawnSync(process.execPath, [replay, ...args], { encoding: 'utf8' });
}

test('replay lists sessions and reproduces the documented single-session result', () => {
  const list = runReplay('--list');
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /sz300394 2025-12-05/);
  assert.match(list.stdout, /sh688027/);

  const one = runReplay('--symbol', 'SZ300394');
  assert.equal(one.status, 0, one.stderr);
  assert.match(one.stdout, /SZ300394/);
  assert.doesNotMatch(one.stdout, /SH688027/);
  assert.match(one.stdout, /Verified signal slots: 6\s*$/);
});

test('unknown symbols fail with a discovery hint instead of replaying other sessions', () => {
  const result = runReplay('--symbol', 'unknown');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--list/);
  assert.equal(result.stdout, '');
});
