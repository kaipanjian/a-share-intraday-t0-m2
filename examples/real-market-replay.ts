import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import fs from 'node:fs';
import {
  computeUnifiedIntradayT0,
  loadAiTM2Model,
  type AiTM2Layer1Context,
  type AiTM2Layer2BreadthSlot,
  type AiTWarmClose,
  type CanonicalDate,
  type TimesharePoint,
} from '../src/index.js';

interface ShowcaseSession {
  readonly id: string;
  readonly symbol: string;
  readonly name: string;
  readonly boardLabel: string;
  readonly subtitle: string;
  readonly isOos: boolean;
  readonly tradeDate: CanonicalDate;
  readonly previousTradeDate: CanonicalDate;
  readonly prevClose: number;
  readonly warmClosed5mCloses?: readonly AiTWarmClose[] | null;
  readonly layer1Context?: AiTM2Layer1Context | null;
  readonly layer2BreadthSlots?: readonly AiTM2Layer2BreadthSlot[] | null;
  readonly bars: readonly (readonly [number, number, number, number, number, number, number])[];
}

const SLOT_TIME: readonly string[] = Array.from({ length: 240 }, (_, s) => {
  const m = s < 120 ? 571 + s : 781 + (s - 120);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});

/**
 * Real A-share 1-minute market tape causal replay using the Unified Dual-Engine API
 * (`computeUnifiedIntradayT0`: M2 v7 primary sniper + Classic Rule V2 auxiliary swing + resonance).
 */
async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { symbol: { type: 'string' }, list: { type: 'boolean' } },
  });
  const dataUrl = new URL('../../examples/data/real-showcase-sessions.json', import.meta.url);
  const { sessions } = JSON.parse(fs.readFileSync(dataUrl, 'utf8')) as { sessions: ShowcaseSession[] };
  if (values.list) {
    for (const s of sessions) console.log(s.symbol, s.tradeDate, s.name);
    return;
  }
  const selected = sessions.filter(s => values.symbol === undefined || s.symbol === values.symbol.toLowerCase());
  if (!selected.length) throw new Error('No matching session. Run npm run example:replay -- --list');

  const assetUrl = new URL('../../assets/m2_v7/', import.meta.url);
  const state = await loadAiTM2Model(assetUrl);
  if (!state.ok) {
    throw new Error(`Failed to load M2 v7 model: ${state.code}`);
  }

  console.log('=== A 股真实 1 分钟行情双引擎融合因果回放（M2 v7 主信号 + Classic Rule V2 辅信号）===\n');

  for (const sess of selected) {
    const today: TimesharePoint[] = sess.bars.map(([slot, o, h, l, c, volumeShares, turnoverCny]) => ({
      symbol: sess.symbol,
      sourceSymbol: sess.symbol,
      tradeDate: sess.tradeDate,
      tradeTime: `${sess.tradeDate}T${SLOT_TIME[slot]}:00+08:00`,
      open: o, high: h, low: l, close: c, volumeShares, turnoverCny,
    }));

    const first = sess.bars[0]!;
    const last = sess.bars[sess.bars.length - 1]!;
    const dayHi = Math.max(...sess.bars.map(b => b[2]));
    const dayLo = Math.min(...sess.bars.map(b => b[3]));
    const dayRetPct = ((last[4] / sess.prevClose) - 1) * 100;
    const ampPct = ((dayHi - dayLo) / sess.prevClose) * 100;
    const nowMs = Date.parse(`${sess.tradeDate}T15:05:00+08:00`);

    console.log(`[${sess.name} ${sess.symbol.toUpperCase()} | ${sess.tradeDate} | ${sess.boardLabel}] ${sess.subtitle}`);
    console.log(
      `  真实行情: 昨收=${sess.prevClose.toFixed(2)} 开=${first[1].toFixed(2)} 高=${dayHi.toFixed(2)} 低=${dayLo.toFixed(2)} 收=${last[4].toFixed(2)} (${dayRetPct >= 0 ? '+' : ''}${dayRetPct.toFixed(2)}%, 振幅 ${ampPct.toFixed(2)}%)`,
    );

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
      state.model,
      {
        previousTradeDate: sess.previousTradeDate,
        prevClose: sess.prevClose,
        layer1Context: sess.layer1Context ?? undefined,
        layer2BreadthSlots: sess.layer2BreadthSlots ?? undefined,
      },
    );

    console.log(
      `  融合信号总计 ${fused.points.length} 个（主信号 ${fused.primaryCount} / 辅信号 ${fused.auxiliaryCount} / 双引擎共振 ${fused.resonanceCount}）:`,
    );

    assert.equal(fused.status, 'REFERENCE', sess.symbol);
    const checked = new Set<number>();
    for (const pt of fused.points) {
      if (!checked.has(pt.originSlot)) {
        const prefixToday = today.filter((_, idx) => sess.bars[idx]![0] <= pt.originSlot);
        const prefixOut = computeUnifiedIntradayT0(
          {
            symbol: sess.symbol,
            tradeDate: sess.tradeDate,
            today: prefixToday,
            warmClosed5mCloses: sess.warmClosed5mCloses ?? undefined,
            nowMs: pt.availableTimestamp,
            observedAt: new Date(pt.availableTimestamp).toISOString(),
            historical: false,
          },
          state.model,
          {
            previousTradeDate: sess.previousTradeDate,
            prevClose: sess.prevClose,
            layer1Context: sess.layer1Context ?? undefined,
            layer2BreadthSlots: sess.layer2BreadthSlots?.filter(s => s.slot <= pt.originSlot),
          },
        );
        assert.deepEqual(
          prefixOut.points,
          fused.points.filter(p => p.originSlot <= pt.originSlot),
          `${sess.symbol} ${sess.tradeDate} @ ${pt.time}: signal history changed`,
        );
        checked.add(pt.originSlot);
      }

      // Forward prices are only for display, never part of the prefix input.
      const later = sess.bars.find(b => b[0] === pt.originSlot + 30);
      const change = later ? ((later[4] / pt.price - 1) * 100).toFixed(2) + '%' : 'N/A';
      const tag = pt.resonance
        ? '[⚡双引擎共振]'
        : pt.tier === 'primary'
          ? '[★M2主信号 ]'
          : '[·规则辅信号]';
      const probTxt = typeof pt.probability === 'number'
        ? `模型概率=${(pt.probability * 100).toFixed(1)}%`
        : `分=${pt.score.toFixed(0)}`;

      console.log(
        `    ${tag} ${pt.side.toUpperCase().padEnd(4)} @ ${pt.time} px=${pt.price.toFixed(2)} | ${probTxt} | 30m=${change} | [${pt.reasons.join(', ')}]`,
      );
    }
    console.log(`  Verified signal slots: ${checked.size}\n`);
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
