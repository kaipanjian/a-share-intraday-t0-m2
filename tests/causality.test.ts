import assert from 'node:assert/strict';
import test from 'node:test';

import {
  computeAiTM2Points,
  loadAiTM2GoldenCases,
  loadAiTM2Model,
  type TimesharePoint,
} from '../src/index.js';

const ASSET_URL = new URL('../../assets/m2_v7/', import.meta.url);

function slotEndMs(tradeDate: string, slot: number): number {
  const midnight = Date.parse(`${tradeDate}T00:00:00+08:00`);
  const minute = slot < 120 ? 571 + slot : 781 + (slot - 120);
  return midnight + minute * 60_000;
}

test('M2 v7 satisfies strict zero-lookahead causality under both future truncation and future perturbation', async () => {
  const state = await loadAiTM2Model(ASSET_URL);
  assert.equal(state.ok, true);
  const { model } = state;

  const bundle = await loadAiTM2GoldenCases(ASSET_URL);
  const activeCases = bundle.cases.filter(c => c.expected.points.length > 0 && c.todaySlots.length >= 180);
  assert.ok(activeCases.length >= 5, 'need at least 5 full-day active cases for causality testing');

  for (const c of activeCases) {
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

    const fullOut = computeAiTM2Points(
      {
        symbol: c.symbol,
        tradeDate: c.tradeDate,
        today: fullToday,
        warmClosed5mCloses: c.warmClosed5mCloses ?? undefined,
        nowMs: c.nowMs,
        observedAt: c.observedAt,
        historical: true,
      },
      model,
      {
        previousTradeDate: c.previousTradeDate,
        prevClose: c.prevCloseRef ?? undefined,
        layer1Context: c.layer1Context ?? undefined,
        layer2BreadthSlots: c.layer2BreadthSlots ?? undefined,
      },
    );

    // Build cutoffs right at signal originSlots + standard checkpoints across AM and PM
    const cutoffs = new Set<number>([60, 115, 150, 200]);
    for (const pt of fullOut.points) {
      cutoffs.add(pt.originSlot);
      if (pt.originSlot > 5) cutoffs.add(pt.originSlot - 1);
    }

    for (const cutSlot of cutoffs) {
      const cutEndMs = slotEndMs(c.tradeDate, cutSlot);
      // 1) Future truncation: drop all bars strictly after cutSlot
      const truncatedToday = fullToday.filter((_, idx) => c.todaySlots[idx]!.slot <= cutSlot);
      const truncatedBreadth = c.layer2BreadthSlots
        ? c.layer2BreadthSlots.filter(b => b.slot <= cutSlot)
        : undefined;
      const truncOut = computeAiTM2Points(
        {
          symbol: c.symbol,
          tradeDate: c.tradeDate,
          today: truncatedToday,
          warmClosed5mCloses: c.warmClosed5mCloses ?? undefined,
          nowMs: cutEndMs + 60_000,
          observedAt: new Date(cutEndMs + 60_000).toISOString(),
          historical: true,
        },
        model,
        {
          previousTradeDate: c.previousTradeDate,
          prevClose: c.prevCloseRef ?? undefined,
          layer1Context: c.layer1Context ?? undefined,
          layer2BreadthSlots: truncatedBreadth,
        },
      );

      const expectedPrefix = fullOut.points.filter(p => p.originSlot <= cutSlot);
      assert.equal(
        truncOut.points.length,
        expectedPrefix.length,
        `${c.caseId}@slot=${cutSlot}: truncated point count drifted (${truncOut.points.length} vs ${expectedPrefix.length})`,
      );
      for (let i = 0; i < expectedPrefix.length; i++) {
        const a = truncOut.points[i]!;
        const b = expectedPrefix[i]!;
        assert.equal(a.originSlot, b.originSlot, `${c.caseId}@${cutSlot}[${i}]: originSlot`);
        assert.equal(a.side, b.side, `${c.caseId}@${cutSlot}[${i}]: side`);
        assert.equal(a.timestamp, b.timestamp, `${c.caseId}@${cutSlot}[${i}]: timestamp`);
        assert.equal(a.price, b.price, `${c.caseId}@${cutSlot}[${i}]: price`);
        assert.equal(a.probability, b.probability, `${c.caseId}@${cutSlot}[${i}]: probability`);
        assert.equal(a.score, b.score, `${c.caseId}@${cutSlot}[${i}]: score`);
        assert.deepEqual(a.reasons, b.reasons, `${c.caseId}@${cutSlot}[${i}]: reasons`);
      }

      // 2) Future perturbation: radically shock all bars strictly after cutSlot
      const perturbedToday = fullToday.map((bar, idx) => {
        if (c.todaySlots[idx]!.slot <= cutSlot) return bar;
        const mult = 1.07;
        return {
          ...bar,
          open: Number((bar.open * mult).toFixed(2)),
          high: Number((bar.high * mult * 1.01).toFixed(2)),
          low: Number((bar.low * mult * 0.99).toFixed(2)),
          close: Number((bar.close * mult).toFixed(2)),
          volumeShares: bar.volumeShares * 5 + 10_000,
          turnoverCny: bar.turnoverCny * 5.35 + 100_000,
        };
      });
      const pertOut = computeAiTM2Points(
        {
          symbol: c.symbol,
          tradeDate: c.tradeDate,
          today: perturbedToday,
          warmClosed5mCloses: c.warmClosed5mCloses ?? undefined,
          nowMs: c.nowMs,
          observedAt: c.observedAt,
          historical: true,
        },
        model,
        {
          previousTradeDate: c.previousTradeDate,
          prevClose: c.prevCloseRef ?? undefined,
          layer1Context: c.layer1Context ?? undefined,
          layer2BreadthSlots: c.layer2BreadthSlots ?? undefined,
        },
      );
      const pertPrefix = pertOut.points.filter(p => p.originSlot <= cutSlot);
      assert.deepEqual(
        pertPrefix,
        expectedPrefix,
        `${c.caseId}@slot=${cutSlot}: future perturbation mutated historical signals`,
      );
    }
  }
});
