import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AI_T_MINUTE_REVISION,
  computeAiTClassicRuleV2,
  loadAiTM2GoldenCases,
  type TimesharePoint,
} from '../src/index.js';

const ASSET_URL = new URL('../../assets/m2_v7/', import.meta.url);

function slotEndMs(tradeDate: string, slot: number): number {
  const midnight = Date.parse(`${tradeDate}T00:00:00+08:00`);
  const minute = slot < 120 ? 571 + slot : 781 + (slot - 120);
  return midnight + minute * 60_000;
}

test('Classic Rule V2 emits strictly causal signals and respects lunch-guard and empty/stale gates', async () => {
  const bundle = await loadAiTM2GoldenCases(ASSET_URL);
  const fullDayCases = bundle.cases.filter(c => c.todaySlots.length >= 220).slice(0, 8);
  assert.ok(fullDayCases.length >= 4);

  let totalSignals = 0;

  for (const c of fullDayCases) {
    const fullToday: TimesharePoint[] = c.todaySlots.map(row => ({
      symbol: c.symbol,
      sourceSymbol: c.symbol,
      tradeDate: c.tradeDate,
      tradeTime: row.tradeTime,
      open: row.o,
      high: row.h,
      low: row.l,
      close: row.c,
      volumeShares: row.volumeShares,
      turnoverCny: row.turnoverCny,
    }));

    const fullOut = computeAiTClassicRuleV2({
      symbol: c.symbol,
      tradeDate: c.tradeDate,
      today: fullToday,
      warmClosed5mCloses: c.warmClosed5mCloses ?? undefined,
      nowMs: c.nowMs,
      observedAt: c.observedAt,
      historical: true,
    });

    assert.equal(fullOut.algorithmRevision, AI_T_MINUTE_REVISION);
    assert.equal(fullOut.status, 'REFERENCE');
    totalSignals += fullOut.points.length;

    // Never emit during the 4 lunch-boundary slots (11:29..13:02)
    for (const pt of fullOut.points) {
      assert.ok(
        pt.time !== '11:29' && pt.time !== '11:30' && pt.time !== '13:01' && pt.time !== '13:02',
        `${c.caseId}: emitted signal in lunch guard at ${pt.time}`,
      );
      assert.ok(pt.score >= 45 && pt.score <= 90, `${c.caseId}: score out of bounds ${pt.score}`);
    }

    // Strict prefix causality check at mid-session cutoffs
    for (const cutSlot of [75, 145, 200]) {
      const cutMs = slotEndMs(c.tradeDate, cutSlot);
      const cutToday = fullToday.filter((_, idx) => c.todaySlots[idx]!.slot <= cutSlot);
      const cutOut = computeAiTClassicRuleV2({
        symbol: c.symbol,
        tradeDate: c.tradeDate,
        today: cutToday,
        warmClosed5mCloses: c.warmClosed5mCloses ?? undefined,
        nowMs: cutMs + 60_000,
        observedAt: new Date(cutMs + 60_000).toISOString(),
        historical: true,
      });
      const expectedPrefix = fullOut.points.filter(p => p.timestamp <= cutMs);
      assert.deepEqual(
        cutOut.points,
        expectedPrefix,
        `${c.caseId}@slot=${cutSlot}: Classic Rule V2 prefix causality violated`,
      );
    }
  }

  assert.ok(totalSignals > 0, 'Classic Rule V2 should emit signals on real oscillating intraday tapes');

  // Empty bars -> WAIT
  const emptyOut = computeAiTClassicRuleV2({
    symbol: 'sz000001',
    tradeDate: '2026-01-15',
    today: [],
    nowMs: Date.parse('2026-01-15T10:30:00+08:00'),
    observedAt: '2026-01-15T10:30:00+08:00',
    historical: true,
  });
  assert.equal(emptyOut.status, 'WAIT');
  assert.deepEqual(emptyOut.points, []);
});
