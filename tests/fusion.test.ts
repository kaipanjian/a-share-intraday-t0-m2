import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  computeUnifiedIntradayT0,
  loadAiTM2Model,
  type AiTM2Layer1Context,
  type AiTM2Layer2BreadthSlot,
  type AiTWarmClose,
  type CanonicalDate,
  type TimesharePoint,
} from '../src/index.js';

const ASSET_URL = new URL('../../assets/m2_v7/', import.meta.url);
const SHOWCASE_URL = new URL('../../examples/data/real-showcase-sessions.json', import.meta.url);
const SLOT_TIME = Array.from({ length: 240 }, (_, s) => {
  const m = s < 120 ? 571 + s : 781 + (s - 120);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});

interface ShowcaseSession {
  symbol: string;
  tradeDate: CanonicalDate;
  previousTradeDate: CanonicalDate;
  prevClose: number;
  warmClosed5mCloses?: AiTWarmClose[] | null;
  layer1Context?: AiTM2Layer1Context | null;
  layer2BreadthSlots?: AiTM2Layer2BreadthSlot[] | null;
  bars: [number, number, number, number, number, number, number][];
}

test('Unified dual-engine fusion satisfies strict full-prefix deep causality across all primary and auxiliary slots', async () => {
  const state = await loadAiTM2Model(ASSET_URL);
  assert.equal(state.ok, true);
  const { model } = state;

  const { sessions } = JSON.parse(fs.readFileSync(SHOWCASE_URL, 'utf8')) as { sessions: ShowcaseSession[] };
  assert.ok(sessions.length >= 6);

  let foundResonance = false;
  let foundBothTiers = false;
  let checkedSlots = 0;

  for (const sess of sessions) {
    const today: TimesharePoint[] = sess.bars.map(([slot, o, h, l, c, volumeShares, turnoverCny]) => ({
      symbol: sess.symbol,
      sourceSymbol: sess.symbol,
      tradeDate: sess.tradeDate,
      tradeTime: `${sess.tradeDate}T${SLOT_TIME[slot]}:00+08:00`,
      open: o, high: h, low: l, close: c, volumeShares, turnoverCny,
    }));
    const nowMs = Date.parse(`${sess.tradeDate}T15:05:00+08:00`);

    const fused = computeUnifiedIntradayT0(
      {
        symbol: sess.symbol,
        tradeDate: sess.tradeDate,
        today,
        warmClosed5mCloses: sess.warmClosed5mCloses ?? undefined,
        nowMs,
        observedAt: `${sess.tradeDate}T15:05:00+08:00`,
        historical: true,
      },
      model,
      {
        previousTradeDate: sess.previousTradeDate,
        prevClose: sess.prevClose,
        layer1Context: sess.layer1Context ?? undefined,
        layer2BreadthSlots: sess.layer2BreadthSlots ?? undefined,
      },
    );

    assert.ok(fused.primaryCount >= 1, `${sess.symbol}: expected at least 1 primary M2 v7 signal`);
    assert.ok(fused.points.length >= fused.primaryCount);
    if (fused.resonanceCount > 0) foundResonance = true;
    if (fused.primaryCount > 0 && fused.auxiliaryCount > 0) foundBothTiers = true;

    for (let i = 1; i < fused.points.length; i++) {
      assert.ok(fused.points[i]!.originSlot >= fused.points[i - 1]!.originSlot);
    }

    // Strict zero-lookahead & zero-erasure check at EVERY emitted primary and auxiliary slot
    const uniqueSlots = [...new Set(fused.points.map(p => p.originSlot))];
    for (const t of uniqueSlots) {
      const targetPt = fused.points.find(p => p.originSlot === t)!;
      const prefixToday = today.filter((_, idx) => sess.bars[idx]![0] <= t);
      const prefixFused = computeUnifiedIntradayT0(
        {
          symbol: sess.symbol,
          tradeDate: sess.tradeDate,
          today: prefixToday,
          warmClosed5mCloses: sess.warmClosed5mCloses ?? undefined,
          nowMs: targetPt.availableTimestamp,
          observedAt: new Date(targetPt.availableTimestamp).toISOString(),
          historical: false,
        },
        model,
        {
          previousTradeDate: sess.previousTradeDate,
          prevClose: sess.prevClose,
          layer1Context: sess.layer1Context ?? undefined,
          layer2BreadthSlots: sess.layer2BreadthSlots?.filter(s => s.slot <= t),
        },
      );

      const expectedPrefix = fused.points.filter(p => p.originSlot <= t);
      assert.deepEqual(
        prefixFused.points,
        expectedPrefix,
        `${sess.symbol}@slot=${t}: prefix fusion drifted or retroactively modified/erased past points`,
      );
      checkedSlots += 1;
    }
  }

  assert.equal(foundResonance, true, 'expected at least one dual-engine resonance signal in showcase sessions');
  assert.equal(foundBothTiers, true, 'expected sessions combining both primary and auxiliary tiers');
  assert.ok(checkedSlots >= 20, `expected thorough prefix checks across >=20 slots, got ${checkedSlots}`);
});
