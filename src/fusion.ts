/**
 * Unified Dual-Engine Intraday T+0 Fusion (`M2 v7` primary sniper + `Classic Rule V2` auxiliary swing).
 * Purely causal, zero IO: satisfies strict prefix invariance (`fused(0..t) === fused(0..239).filter(slot <= t)`).
 * - When a same-side auxiliary rule signal fired at or before a primary M2 signal (`0 <= pm.slot - rSlot <= window`),
 *   the primary signal is marked `resonance: true` (`source: 'dual_resonance'`) without erasing historical emissions.
 * - Same-bar (`rSlot === pm.slot`) or trailing (`0 < rSlot - pm.slot <= window`) same-side auxiliary duplicates
 *   are suppressed causally without mutating any previously emitted primary signal.
 */
import { computeAiTClassicRuleV2, type AiTMinuteTurnData } from './classic-rule-v2.js';
import {
  computeAiTM2Points,
  type AiTM2ComputeOptions,
  type AiTM2Data,
  type AiTM2Model,
} from './m2-model.js';
import type { AiTIndicatorInput, AiTPoint, AiTSide } from './types.js';

const SLOT_TIME_STRS: readonly string[] = Array.from({ length: 240 }, (_, s) => {
  const m = s < 120 ? 571 + s : 781 + (s - 120);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});

export type UnifiedSignalTier = 'primary' | 'auxiliary';
export type UnifiedSignalSource = 'm2_v7' | 'classic_rule_v2' | 'dual_resonance';

export interface UnifiedT0Point extends AiTPoint {
  readonly originSlot: number;
  readonly availableTimestamp: number;
  readonly probability?: number;
  readonly probabilityUp?: number;
  readonly probabilityDown?: number;
  readonly probabilityFlat?: number;
  readonly conviction?: number;
  readonly horizonTradingMinutes?: number;
  readonly tier: UnifiedSignalTier;
  readonly source: UnifiedSignalSource;
  readonly resonance: boolean;
}

export interface UnifiedT0Options extends AiTM2ComputeOptions {
  /** Backward-looking causal window (in minute slots) for marking M2 v7 + Classic Rule V2 same-side resonance. Default: 3. */
  readonly resonanceWindowSlots?: number;
}

export interface UnifiedT0Data {
  readonly status: AiTM2Data['status'];
  readonly completedFrontierTimestamp: number | null;
  readonly exDateJumpDetected: boolean;
  readonly warmupUsed: boolean;
  readonly points: readonly UnifiedT0Point[];
  readonly primaryCount: number;
  readonly auxiliaryCount: number;
  readonly resonanceCount: number;
  readonly m2Raw: AiTM2Data;
  readonly ruleRaw: AiTMinuteTurnData;
}

function resolveSlot(pt: AiTPoint & { readonly originSlot?: number }): number {
  if (typeof pt.originSlot === 'number' && Number.isFinite(pt.originSlot)) {
    return pt.originSlot;
  }
  const idx = SLOT_TIME_STRS.indexOf(pt.time);
  return idx >= 0 ? idx : 0;
}

/**
 * Compute unified strictly-causal intraday T+0 signals combining:
 * - Primary sniper signals from frozen `M2 v7` (`tier: 'primary'`)
 * - Auxiliary high-coverage swing signals from `Classic Rule V2` (`tier: 'auxiliary'`)
 * - Strictly causal dual-engine resonance detection (reads only `<= currentSlot`, never peeks ahead or erases past points)
 */
export function computeUnifiedIntradayT0(
  input: AiTIndicatorInput,
  model: AiTM2Model,
  options: UnifiedT0Options = {},
): UnifiedT0Data {
  const windowSlots = Math.max(0, options.resonanceWindowSlots ?? 3);
  const m2Raw = computeAiTM2Points(input, model, options);
  const ruleRaw = computeAiTClassicRuleV2(input);

  const ruleIndexed = ruleRaw.points.map(rp => ({
    rp,
    slot: resolveSlot(rp),
    side: rp.side as AiTSide,
  }));

  const primaryIndexed = m2Raw.points.map(pt => ({
    pt,
    slot: resolveSlot(pt),
    side: pt.side as AiTSide,
  }));

  // 1) Primary M2 v7 points: strictly backward/same-bar resonance check (`0 <= pm.slot - rSlot <= windowSlots`)
  const primaryPoints: UnifiedT0Point[] = primaryIndexed.map(({ pt, slot, side }) => {
    const matchedReasons: string[] = [];
    let resonance = false;
    for (const r of ruleIndexed) {
      if (r.side === side && r.slot <= slot && slot - r.slot <= windowSlots) {
        resonance = true;
        for (const reason of r.rp.reasons) {
          if (!pt.reasons.includes(reason) && !matchedReasons.includes(reason)) {
            matchedReasons.push(reason);
          }
        }
      }
    }
    return {
      ...pt,
      originSlot: slot,
      reasons: resonance ? [...pt.reasons, ...matchedReasons] : [...pt.reasons],
      tier: 'primary',
      source: resonance ? 'dual_resonance' : 'm2_v7',
      resonance,
    };
  });

  // 2) Auxiliary Classic Rule V2 points: keep any earlier point (`rSlot < pm.slot`) so past emissions NEVER vanish;
  //    causally suppress only when a same-side primary already fired at `0 <= rSlot - pm.slot <= windowSlots`.
  const auxPoints: UnifiedT0Point[] = [];
  for (const { rp, slot, side } of ruleIndexed) {
    const coveredByPriorOrSamePrimary = primaryIndexed.some(
      pm => pm.side === side && pm.slot <= slot && slot - pm.slot <= windowSlots,
    );
    if (coveredByPriorOrSamePrimary) {
      continue;
    }
    auxPoints.push({
      ...rp,
      originSlot: slot,
      availableTimestamp: rp.timestamp + 60_000,
      tier: 'auxiliary',
      source: 'classic_rule_v2',
      resonance: false,
    });
  }

  const merged = [...primaryPoints, ...auxPoints].sort((a, b) => {
    if (a.originSlot !== b.originSlot) return a.originSlot - b.originSlot;
    if (a.tier !== b.tier) return a.tier === 'primary' ? -1 : 1;
    return a.side.localeCompare(b.side);
  });

  return {
    status: m2Raw.status,
    completedFrontierTimestamp: m2Raw.completedFrontierTimestamp ?? ruleRaw.completedFrontierTimestamp,
    exDateJumpDetected: m2Raw.exDateJumpDetected,
    warmupUsed: m2Raw.warmupUsed,
    points: merged,
    primaryCount: primaryPoints.length,
    auxiliaryCount: auxPoints.length,
    resonanceCount: primaryPoints.filter(p => p.resonance).length,
    m2Raw,
    ruleRaw,
  };
}
