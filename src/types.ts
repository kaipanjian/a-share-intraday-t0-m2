/**
 * Standalone public TypeScript data types for A-share intraday T+0 causal signal inference.
 * Pure data structures — zero IO, zero network/provider coupling.
 */

export type CanonicalDate = `${number}-${number}-${number}`;

export interface TimesharePoint {
  /** Prefixed A-share symbol, e.g. `sh600519`, `sz000001`, `sz300750`, `sh688981`. */
  readonly symbol: string;
  /** Optional raw source symbol identifier (defaults to `symbol`). */
  readonly sourceSymbol?: string;
  /** Bar end timestamp in ISO-8601 with explicit timezone offset, e.g. `2026-01-15T09:31:00+08:00`. */
  readonly tradeTime: string;
  /** Trading date `YYYY-MM-DD` in Asia/Shanghai time. */
  readonly tradeDate: CanonicalDate;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  /** Bar volume in shares (not lots). */
  readonly volumeShares: number;
  /** Bar turnover in CNY. */
  readonly turnoverCny: number;
}

export type AiTSide = 'buy' | 'sell';

export interface AiTPoint {
  readonly id: string;
  readonly side: AiTSide;
  readonly time: string;
  readonly timestamp: number;
  readonly price: number;
  readonly score: number;
  readonly reasons: readonly string[];
}

export interface AiTWarmClose {
  readonly tradeTime: string;
  readonly tradeDate: string;
  readonly close: number;
}

export interface AiTBookContext {
  readonly status: 'AVAILABLE' | 'UNAVAILABLE' | 'HISTORICAL_NOT_RECORDED';
  readonly reasonCodes: readonly string[];
  readonly sourceId: string | null;
  readonly sourceObservedAt: string | null;
  readonly receivedAt: string | null;
  readonly snapshotId: string | null;
  readonly decisionAt: string;
  readonly imbalance5: number | null;
  readonly imbalance1: number | null;
  readonly spreadBps: number | null;
  readonly forSignalId: string | null;
  readonly confirmation: 'SUPPORT' | 'CONFLICT' | 'NEUTRAL' | 'WIDE_SPREAD' | null;
}

export interface AiTIndicatorInput {
  readonly symbol: string;
  readonly tradeDate: string;
  readonly today: readonly TimesharePoint[];
  readonly previous?: readonly TimesharePoint[];
  readonly previousTradeDate?: string;
  /** Optional 48 closed 5-minute closes from the previous trading day for cold-start volatility calibration. */
  readonly warmClosed5mCloses?: readonly AiTWarmClose[];
  /** Decision clock in epoch milliseconds (strict causal cutoff). */
  readonly nowMs: number;
  /** Observation clock in ISO-8601 with explicit timezone offset. */
  readonly observedAt: string;
  /** True for offline/historical replay, false for live intraday mode (enforces 1-minute close lag). */
  readonly historical: boolean;
}

export interface AiTIndicatorData {
  readonly algorithmVersion: string;
  readonly tradeDate: string;
  readonly points: readonly AiTPoint[];
  readonly status: 'REFERENCE' | 'WAIT';
  readonly reasonCodes: readonly string[];
  readonly scoreKind: 'combination_not_probability' | 'model_probability';
  readonly actionable: false;
  readonly qualification: { readonly financialVerified: false; readonly productionReady: false };
  readonly sourceClockVerified: false;
  readonly arrivalTimeVerified: false;
  readonly vwapMethod: 'typical_price_volume_proxy';
  readonly dataBarTimestamp: number | null;
  readonly completedFrontierTimestamp: number | null;
  readonly warmup: {
    readonly required5mBars: 35;
    readonly squeezePriorWidths: 20;
    readonly effectiveMinSegmentBars: 40;
    readonly total5mBars: number;
    readonly today5mBars: number;
    readonly previousDayUsed: boolean;
    readonly sourceKind: 'previous_ohlcv' | 'previous_price_only' | 'today_only';
  };
  readonly bookContext: AiTBookContext;
}

export class AiTIndicatorError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
    this.name = 'AiTIndicatorError';
  }
}
