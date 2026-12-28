import assert from 'node:assert/strict';
import test from 'node:test';

import {
  computeAiTM2Points,
  loadAiTM2GoldenCases,
  loadAiTM2Model,
  type TimesharePoint,
} from '../src/index.js';

const ASSET_URL = new URL('../../assets/m2_v7/', import.meta.url);

test('28/28 golden parity cases match expected signals, probabilities, scores, and reasons within tolerance', async () => {
  const state = await loadAiTM2Model(ASSET_URL);
  assert.equal(state.ok, true, `model load failed: ${state.ok ? '' : state.code}`);
  const { model } = state;

  const bundle = await loadAiTM2GoldenCases(ASSET_URL);
  assert.equal(bundle.cases.length, 28, 'expected exactly 28 frozen golden parity cases');

  let totalPointsChecked = 0;
  let maxProbDiff = 0;
  let maxScoreDiff = 0;
  let maxConvDiff = 0;

  for (const c of bundle.cases) {
    const today: TimesharePoint[] = c.todaySlots.map(row => ({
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

    const out = computeAiTM2Points(
      {
        symbol: c.symbol,
        tradeDate: c.tradeDate,
        today,
        warmClosed5mCloses: c.warmClosed5mCloses ?? undefined,
        nowMs: c.nowMs,
        observedAt: c.observedAt,
        historical: Boolean(c.historical),
      },
      model,
      {
        previousTradeDate: c.previousTradeDate,
        prevClose: c.prevCloseRef ?? undefined,
        layer1Context: c.layer1Context ?? undefined,
        layer2BreadthSlots: c.layer2BreadthSlots ?? undefined,
      },
    );

    assert.equal(out.status, c.expected.status, `${c.caseId}: status mismatch`);
    assert.equal(out.completedFrontierTimestamp, c.expected.completedFrontierTimestamp, `${c.caseId}: frontier mismatch`);
    assert.equal(out.exDateJumpDetected, c.expected.exDateJumpDetected, `${c.caseId}: exDateJump mismatch`);
    assert.equal(out.warmupUsed, c.expected.warmupUsed, `${c.caseId}: warmupUsed mismatch`);
    assert.equal(out.points.length, c.expected.points.length, `${c.caseId}: point count mismatch`);

    for (let i = 0; i < c.expected.points.length; i++) {
      const gp = out.points[i]!;
      const ep = c.expected.points[i]!;
      totalPointsChecked += 1;

      assert.equal(gp.originSlot, ep.originSlot, `${c.caseId}[${i}]: originSlot`);
      assert.equal(gp.side, ep.side, `${c.caseId}[${i}]: side`);
      assert.equal(gp.timestamp, ep.timestamp, `${c.caseId}[${i}]: timestamp`);
      assert.equal(gp.availableTimestamp, ep.availableTimestamp, `${c.caseId}[${i}]: availableTimestamp`);
      assert.equal(gp.time, ep.time, `${c.caseId}[${i}]: time`);
      assert.equal(gp.horizonTradingMinutes, ep.horizonTradingMinutes, `${c.caseId}[${i}]: horizon`);
      assert.deepEqual(gp.reasons, ep.reasons, `${c.caseId}[${i}]: reasons`);
      assert.ok(Math.abs(gp.price - ep.price) <= 1e-12, `${c.caseId}[${i}]: price diff`);

      const pDiff = Math.max(
        Math.abs(gp.probability - ep.probability),
        Math.abs(gp.probabilityUp - ep.probabilityUp),
        Math.abs(gp.probabilityDown - ep.probabilityDown),
        Math.abs(gp.probabilityFlat - ep.probabilityFlat),
      );
      const sDiff = Math.abs(gp.score - ep.score);
      const cDiff = Math.abs(gp.conviction - ep.conviction);
      maxProbDiff = Math.max(maxProbDiff, pDiff);
      maxScoreDiff = Math.max(maxScoreDiff, sDiff);
      maxConvDiff = Math.max(maxConvDiff, cDiff);

      assert.ok(pDiff < bundle.tolerances.probabilityMaxAbsDiff, `${c.caseId}[${i}]: prob diff ${pDiff}`);
      assert.ok(sDiff < bundle.tolerances.scoreMaxAbsDiff, `${c.caseId}[${i}]: score diff ${sDiff}`);
      assert.ok(cDiff < bundle.tolerances.convictionMaxAbsDiff, `${c.caseId}[${i}]: conviction diff ${cDiff}`);
    }
  }

  assert.ok(totalPointsChecked > 0, 'golden bundle must validate active buy/sell signals');
  assert.ok(maxProbDiff < bundle.tolerances.probabilityMaxAbsDiff);
  assert.ok(maxScoreDiff < bundle.tolerances.scoreMaxAbsDiff);
  assert.ok(maxConvDiff < bundle.tolerances.convictionMaxAbsDiff);
});
