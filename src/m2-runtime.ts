import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import {
  AI_T_M2_GOLDEN_SCHEMA,
  computeAiTM2Points,
  parseAiTM2Model,
  type AiTM2Layer1ContextInput,
  type AiTM2Layer2BreadthSlot,
  type AiTM2Model,
} from './m2-model.js';
import type { CanonicalDate, TimesharePoint } from './types.js';

export const AI_T_M2_PARAMS_SHA256 = 'e05dd62a84cfde066ebb9eb795a5dd4f42018b69bbaef52744095ebbbf760372';
export const AI_T_M2_CALIBRATION_SHA256 = '4e5f9eb787597ec76303505d21f8a693dcde820820a789770258a5a897c97480';
export const AI_T_M2_MANIFEST_SHA256 = '80f8ab56f02f2199c81169fa6d590cc4500f87f47ca343a39fa1afe1baea025c';
export const AI_T_M2_GOLDEN_SHA256 = 'ca86d3439357a29b1cd5c023f5b8ae2ae8e48103c9291fdbf2fa703aa174d4c8';
export const AI_T_M2_ASSET_URL = new URL('../assets/m2_v7/', import.meta.url);

export type AiTM2ModelState =
  | { readonly ok: true; readonly model: AiTM2Model }
  | {
    readonly ok: false;
    readonly code: 'AI_T_M2_MODEL_ASSET_UNAVAILABLE' | 'AI_T_M2_MODEL_SHA_MISMATCH' | 'AI_T_M2_MODEL_INVALID';
  };

export interface GoldenSlotRow {
  readonly slot: number;
  readonly tradeTime: string;
  readonly o: number;
  readonly h: number;
  readonly l: number;
  readonly c: number;
  readonly volumeShares: number;
  readonly turnoverCny: number;
}

export interface GoldenPoint {
  readonly side: 'buy' | 'sell';
  readonly originSlot: number;
  readonly timestamp: number;
  readonly availableTimestamp: number;
  readonly time: string;
  readonly price: number;
  readonly conviction: number;
  readonly probability: number;
  readonly probabilityUp: number;
  readonly probabilityDown: number;
  readonly probabilityFlat: number;
  readonly score: number;
  readonly horizonTradingMinutes: number;
  readonly reasons: readonly string[];
}

export interface GoldenCase {
  readonly caseId: string;
  readonly symbol: string;
  readonly tradeDate: CanonicalDate;
  readonly previousTradeDate: string;
  readonly nowMs: number;
  readonly observedAt: string;
  readonly historical: boolean;
  readonly todaySlots: readonly GoldenSlotRow[];
  readonly warmClosed5mCloses: readonly { tradeDate: string; tradeTime: string; close: number }[] | null;
  readonly prevCloseRef: number | null;
  readonly layer1Context?: AiTM2Layer1ContextInput | null;
  readonly layer2BreadthSlots?: readonly AiTM2Layer2BreadthSlot[] | null;
  readonly expected: {
    readonly status: 'REFERENCE' | 'WAIT';
    readonly completedFrontierTimestamp: number | null;
    readonly exDateJumpDetected: boolean;
    readonly warmupUsed: boolean;
    readonly points: readonly GoldenPoint[];
  };
}

/** Startup-only bounded asset loading with SHA-256 and >=24-case golden parity gate. */
export async function loadAiTM2Model(assetUrl: URL = AI_T_M2_ASSET_URL): Promise<AiTM2ModelState> {
  let paramsBuf: Buffer;
  let calibrationBuf: Buffer;
  let manifestBuf: Buffer;
  let goldenBuf: Buffer;

  try {
    const paramsUrl = new URL('m2_frozen_params.json', assetUrl);
    const calUrl = new URL('m2_calibration.json', assetUrl);
    const manUrl = new URL('m2_manifest.json', assetUrl);
    const goldUrl = new URL('m2_golden_parity.json', assetUrl);
    const sizes = await Promise.all([stat(paramsUrl), stat(calUrl), stat(manUrl), stat(goldUrl)]);
    if (
      !sizes[0].isFile() || !sizes[1].isFile() || !sizes[2].isFile() || !sizes[3].isFile()
      || sizes[0].size > 2 * 1024 * 1024
      || sizes[1].size > 2 * 1024 * 1024
      || sizes[2].size > 1024 * 1024
      || sizes[3].size > 16 * 1024 * 1024
    ) {
      return { ok: false, code: 'AI_T_M2_MODEL_INVALID' };
    }
    [paramsBuf, calibrationBuf, manifestBuf, goldenBuf] = await Promise.all([
      readFile(paramsUrl),
      readFile(calUrl),
      readFile(manUrl),
      readFile(goldUrl),
    ]);
  } catch {
    return { ok: false, code: 'AI_T_M2_MODEL_ASSET_UNAVAILABLE' };
  }

  const sha = (raw: Buffer) => createHash('sha256').update(raw).digest('hex');
  const paramsSha256 = sha(paramsBuf);
  const calibrationSha256 = sha(calibrationBuf);
  const manifestSha256 = sha(manifestBuf);
  const goldenParitySha256 = sha(goldenBuf);
  if (
    paramsSha256 !== AI_T_M2_PARAMS_SHA256
    || calibrationSha256 !== AI_T_M2_CALIBRATION_SHA256
    || manifestSha256 !== AI_T_M2_MANIFEST_SHA256
    || goldenParitySha256 !== AI_T_M2_GOLDEN_SHA256
  ) {
    return { ok: false, code: 'AI_T_M2_MODEL_SHA_MISMATCH' };
  }

  try {
    const paramsJson = JSON.parse(paramsBuf.toString('utf8'));
    const calibrationJson = JSON.parse(calibrationBuf.toString('utf8'));
    const manifestJson = JSON.parse(manifestBuf.toString('utf8'));
    const goldenJson = JSON.parse(goldenBuf.toString('utf8')) as {
      schema?: unknown;
      paramsSha256?: unknown;
      calibrationSha256?: unknown;
      tolerances?: {
        probabilityMaxAbsDiff?: unknown;
        scoreMaxAbsDiff?: unknown;
        convictionMaxAbsDiff?: unknown;
      };
      cases?: unknown;
    };

    const model = parseAiTM2Model(paramsJson, calibrationJson, manifestJson, {
      paramsSha256,
      calibrationSha256,
      manifestSha256,
      goldenParitySha256,
    });

    if (
      goldenJson.schema !== AI_T_M2_GOLDEN_SCHEMA
      || goldenJson.paramsSha256 !== AI_T_M2_PARAMS_SHA256
      || goldenJson.calibrationSha256 !== AI_T_M2_CALIBRATION_SHA256
      || !Array.isArray(goldenJson.cases)
      || goldenJson.cases.length < 24
    ) {
      throw new Error('GOLDEN_SCHEMA');
    }

    const probTol = Number(goldenJson.tolerances?.probabilityMaxAbsDiff);
    const scoreTol = Number(goldenJson.tolerances?.scoreMaxAbsDiff);
    const convTol = Number(goldenJson.tolerances?.convictionMaxAbsDiff);
    if (!Number.isFinite(probTol) || !Number.isFinite(scoreTol) || !Number.isFinite(convTol)) {
      throw new Error('GOLDEN_TOLERANCES');
    }

    for (const c of goldenJson.cases as GoldenCase[]) {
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
      const exp = c.expected;
      if (
        out.status !== exp.status
        || out.completedFrontierTimestamp !== exp.completedFrontierTimestamp
        || out.exDateJumpDetected !== exp.exDateJumpDetected
        || out.warmupUsed !== exp.warmupUsed
        || out.points.length !== exp.points.length
      ) {
        throw new Error(`GOLDEN_CASE_STATE:${c.caseId}`);
      }
      for (let i = 0; i < exp.points.length; i++) {
        const gp = out.points[i]!;
        const ep = exp.points[i]!;
        if (
          gp.originSlot !== ep.originSlot
          || gp.side !== ep.side
          || gp.timestamp !== ep.timestamp
          || gp.availableTimestamp !== ep.availableTimestamp
          || gp.time !== ep.time
          || gp.horizonTradingMinutes !== ep.horizonTradingMinutes
          || gp.reasons.length !== ep.reasons.length
          || !gp.reasons.every((r, idx) => r === ep.reasons[idx])
          || Math.abs(gp.price - ep.price) > 1e-12
          || Math.abs(gp.probability - ep.probability) >= probTol
          || Math.abs(gp.probabilityUp - ep.probabilityUp) >= probTol
          || Math.abs(gp.probabilityDown - ep.probabilityDown) >= probTol
          || Math.abs(gp.probabilityFlat - ep.probabilityFlat) >= probTol
          || Math.abs(gp.score - ep.score) >= scoreTol
          || Math.abs(gp.conviction - ep.conviction) >= convTol
        ) {
          throw new Error(`GOLDEN_CASE_POINT:${c.caseId}`);
        }
      }
    }

    return { ok: true, model };
  } catch {
    return { ok: false, code: 'AI_T_M2_MODEL_INVALID' };
  }
}

export interface GoldenParityBundle {
  readonly schema: string;
  readonly paramsSha256: string;
  readonly calibrationSha256: string;
  readonly tolerances: {
    readonly probabilityMaxAbsDiff: number;
    readonly scoreMaxAbsDiff: number;
    readonly convictionMaxAbsDiff: number;
  };
  readonly cases: readonly GoldenCase[];
}

/** Read and parse the frozen golden parity cases from the asset directory. */
export async function loadAiTM2GoldenCases(assetUrl: URL = AI_T_M2_ASSET_URL): Promise<GoldenParityBundle> {
  const goldUrl = new URL('m2_golden_parity.json', assetUrl);
  const raw = await readFile(goldUrl, 'utf8');
  return JSON.parse(raw) as GoldenParityBundle;
}
