/**
 * Unified Dual-Engine Intraday T+0 Fusion (`M2 v7` primary sniper + `Classic Rule V2` auxiliary swing).
 * Purely causal, zero IO: merges same-side signals within +/-3 minutes into a single `resonance` primary point.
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
  /** Merge window (in minute slots) for marking M2 v7 + Classic Rule V2 same-side resonance. Default: 3. */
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
 * - Automatic dual-engine resonance detection when both engines agree on the same side within `resonanceWindowSlots`
 */
export function computeUnifiedIntradayT0(
  input: AiTIndicatorInput,
  model: AiTM2Model,
  options: UnifiedT0Options = {},
): UnifiedT0Data {
  const windowSlots = Math.max(0, options.resonanceWindowSlots ?? 3);
  const m2Raw = computeAiTM2Points(input, model, options);
  const ruleRaw = computeAiTClassicRuleV2(input);

  const primarySlots = m2Raw.points.map(pt => ({
    pt,
    slot: resolveSlot(pt),
    side: pt.side as AiTSide,
    matchedRuleReasons: [] as string[],
    resonance: false,
  }));

  const auxPoints: UnifiedT0Point[] = [];

  for (const rp of ruleRaw.points) {
    const rSlot = resolveSlot(rp);
    const match = primarySlots.find(
      pm => pm.side === rp.side && Math.abs(pm.slot - rSlot) <= windowSlots,
    );
    if (match) {
      match.resonance = true;
      for (const reason of rp.reasons) {
        if (!match.pt.reasons.includes(reason) && !match.matchedRuleReasons.includes(reason)) {
          match.matchedRuleReasons.push(reason);
        }
      }
      continue;
    }

    auxPoints.push({
      ...rp,
      originSlot: rSlot,
      availableTimestamp: rp.timestamp + 60_000,
      tier: 'auxiliary',
      source: 'classic_rule_v2',
      resonance: false,
    });
  }

  const primaryPoints: UnifiedT0Point[] = primarySlots.map(pm => ({
    ...pm.pt,
    originSlot: pm.slot,
    reasons: pm.resonance ? [...pm.pt.reasons, ...pm.matchedRuleReasons] : [...pm.pt.reasons],
    tier: 'primary',
    source: pm.resonance ? 'dual_resonance' : 'm2_v7',
    resonance: pm.resonance,
  }));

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
