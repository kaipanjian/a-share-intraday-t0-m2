import {
  computeAiTM2Points,
  loadAiTM2GoldenCases,
  loadAiTM2Model,
  type TimesharePoint,
} from '../src/index.js';

async function main(): Promise<void> {
  const assetUrl = new URL('../../assets/m2_v7/', import.meta.url);
  const state = await loadAiTM2Model(assetUrl);
  if (!state.ok) {
    throw new Error(`Failed to load M2 v7 model bundle: ${state.code}`);
  }
  const { model } = state;
  console.log(`Loaded model: ${model.algorithmId} (revision=${model.revision})`);
  console.log(`SHA-256 verified | Params: ${model.paramsSha256.slice(0, 12)}...`);

  const bundle = await loadAiTM2GoldenCases(assetUrl);
  const sampleCases = bundle.cases.filter(c => c.expected.points.length > 0).slice(0, 5);
  console.log(`\nRunning ${sampleCases.length} golden cases with active signals (out of ${bundle.cases.length} total):\n`);

  for (const c of sampleCases) {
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
        historical: c.historical,
      },
      model,
      {
        previousTradeDate: c.previousTradeDate,
        prevClose: c.prevCloseRef ?? undefined,
        layer1Context: c.layer1Context ?? undefined,
        layer2BreadthSlots: c.layer2BreadthSlots ?? undefined,
      },
    );

    console.log(`[${c.caseId}] ${c.symbol} ${c.tradeDate} -> status=${out.status}, signals=${out.points.length}`);
    for (const pt of out.points) {
      console.log(
        `  ${pt.side.toUpperCase().padEnd(4)} @ ${pt.time} (slot ${String(pt.originSlot).padStart(3)}) `
        + `px=${pt.price.toFixed(2)} | prob=${pt.probability.toFixed(4)} `
        + `(up=${pt.probabilityUp.toFixed(3)} flat=${pt.probabilityFlat.toFixed(3)} dn=${pt.probabilityDown.toFixed(3)}) `
        + `| score=${pt.score.toFixed(1)} conv=${pt.conviction.toFixed(3)} | reasons=[${pt.reasons.join(', ')}]`,
      );
    }
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
