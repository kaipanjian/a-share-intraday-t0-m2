# a-share-intraday-t0-m2

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](https://nodejs.org/)
[![Python >= 3.10](https://img.shields.io/badge/Python-%3E%3D3.10-3776AB.svg)](https://www.python.org/)
[![TypeScript ESM](https://img.shields.io/badge/TypeScript-ESM-3178C6.svg)](https://www.typescriptlang.org/)

> **A 股 1 分钟级别双引擎融合日内 T+0 信号模型（M2 v7 狙击主引擎 + Classic Rule V2 纯规则波段辅引擎）**  
> 零外部业务依赖 · 零网络 IO 纯函数推理 · 4 项 SHA-256 资产强校验 · 28/28 Golden Parity 跨语言一致性 · 严格防未来函数（Zero-Lookahead）  
> **在线交互式逐分钟因果回放演示**：[https://kaipanjian.github.io/a-share-intraday-t0-m2/](https://kaipanjian.github.io/a-share-intraday-t0-m2/)

> **English Summary**: `a-share-intraday-t0-m2` is a standalone, zero-IO, strictly causal 1-minute intraday T+0 signal inference engine for China A-shares (`m2_dual_vwap_exhaustion_v7`), shipping with byte-frozen SHA-256 verified LightGBM/logistic model artifacts, a pure rule-based baseline (`Classic Rule V2`), a TypeScript ESM package, and a reference Python implementation verified to 28/28 Golden Parity. See [README.en.md](./README.en.md) for the full English guide.

---

## 真实 A 股行情演示

下图全部由本仓库内置的冻结模型（`m2_dual_vwap_exhaustion_v7`）直接对 **A 股真实历史 1 分钟分时 K 线**（含 `2025-11 ~ 2026-01` 样本外盲测期 OOS 龙头股）做零未来函数因果推理生成（A 股红买绿卖，金线为全天累计 VWAP，阴影区为波段实盘捕获窗）：

![A 股真实 1 分钟行情演示](./docs/images/real-market-showcase.png)

| 股票 / 交易日 | 板块与样本属性 | 模型触发信号（严格因果） | 校准胜率 | 30m 实盘 / 波段极值 | 核心触发因子 |
| --- | --- | --- | :---: | :---: | --- |
| **天孚通信** (`sz300394` · 2025-12-05) | 创业板 20% · 样本外 OOS | `BUY @ 10:25 (¥189.60)` | `51.4%` | `+4.69%` / **波段最高 `+8.12%`**（30m 最大浮亏 `-0.38%`） | W 底 MACD 绿柱缩脚 |
| **国盾量子** (`sh688027` · 2025-10-31) | 科创板 20% · 黄金回归集 | `BUY @ 09:41 (¥580.00)` | `51.1%` | `+2.63%` / **波段最高 `+5.00%`** | W 底 MACD 绿柱缩脚 |
| **中国中免** (`sh601888` · 2025-11-11) | 沪市主板 10% · 样本外 OOS | `SELL @ 13:39 (¥92.07)` | `73.9%` | `-1.93%` / **卖后回落 `-2.93%`** | 双 VWAP 冲高衰竭 · 前高压力拒绝 |
| **统联精密** (`sh688210` · 2025-10-29) | 科创板 20% · 黄金回归集 | `SELL @ 13:11 (¥61.90)` | `65.1%` | `-5.85%` / **1h 回落 `-7.00%`**（距全天最高仅 `0.10` 元） | 双 VWAP 冲高衰竭 · MACD 顶背离 · 前高拒绝 |
| **紫光国微** (`sz002049` · 2026-01-16) | 深市主板 10% · 样本外 OOS | `SELL @ 13:37 (¥88.56)` | `68.5%` | `-1.08%` / **卖后回落 `-3.43%`** | 双 VWAP 冲高衰竭 · MACD 顶背离 |
| **拓维信息** (`sz002261` · 2026-01-07) | 深市主板 10% · 样本外 OOS | `SELL @ 13:22 (¥34.36)` | `69.1%` | `-1.48%` / **卖后回落 `-1.86%`**（30m **零踏空 `0.00%`**） | 双 VWAP 冲高衰竭 · 前高压力拒绝 |

- **在线 / 离线交互式双引擎回放终端**：在线访问 [https://kaipanjian.github.io/a-share-intraday-t0-m2/](https://kaipanjian.github.io/a-share-intraday-t0-m2/) 或本地直接打开 [`docs/demo.html`](./docs/demo.html)，默认以**双引擎融合视图**同屏叠加主/辅信号，支持切换 6 只龙头股、拖动 `09:31 → 15:00` 时间滑块直观验证**零未来函数不重绘**。
- **终端实时复现上述 6 组真实行情**：运行 `npm run example:replay`（对应 [`examples/real-market-replay.ts`](./examples/real-market-replay.ts)），直接调用 `computeUnifiedIntradayT0` 输出融合主/辅/共振信号，并在每个主信号点截断未来 K 线校验 100% 因果一致性。

---

## 核心特性

- **严格因果（Zero-Lookahead / 不重绘）**：第 `t` 分钟（`slot 0..239`）的所有特征、波动率、VWAP、波形转折、市场宽度与买卖点，严格只读取 `[0..t]` 已闭合 1 分钟 K 线与 `<= T-1` 历史上下文。截断或篡改第 `t` 分钟之后的未来 K 线，已输出信号、时间戳与概率 100% 不漂移。
- **三层因果特征架构 + 早午盘解耦双头**：
  - **Layer-1（日线与前 4 日盘中 DNA）**：活跃弹性股票池门禁、多周期均线/回撤位置及 `T-4..T-1` 分时振幅与换手 DNA（39 维）。
  - **Layer-2（盘中市场宽度共振）**：全市场等权涨幅、上涨家数占比、15m/30m 斜率、涨跌停比、板块相对 Alpha 与恐慌急跌门禁（15 维）。
  - **Layer-3（盘中 1 分钟微观波形 + 双头决策）**：208 维特征（128 维 V6 盘中特征 + 39 维 L1 + 15 维 L2 + 26 维因果 ZigZag/N 字/W 底/收敛突破/反 T 形态），配合 **AM / PM 解耦 GBDT 买点双头（`prob_times_payoff`）** 与 **30 维 L2 逻辑回归卖点门（双 VWAP 衰竭）**，经单调分段概率校准输出 `probability`、`score`、`conviction` 与可读触发原因。
- **Fail-Closed 资产强校验**：加载 `assets/m2_v7/` 时强制校验 4 份 JSON 资产的 SHA-256，防缺失、防损坏、防篡改。
- **开箱即用的 TS + Python 双运行时**：
  - TypeScript ESM 零运行时第三方依赖，直接嵌入 Node.js 服务、回测脚本或本地工具；
  - Python 参考包（NumPy + Numba + Polars）内置 Layer-1 DNA 计算、Layer-2 JSON/CSV 市场宽度加载器与严格因果 / 跨语言一致测试。
- **双引擎同屏融合 + 共振识别（`computeUnifiedIntradayT0`）**：一次调用即可融合输出 **M2 v7 三层 GBDT 狙击主信号（`tier: 'primary'`）** 与 **Classic Rule V2 纯规则波段辅信号（`tier: 'auxiliary'`）**；当两套引擎在 `±3` 分钟内同向触发时自动合并标记为 **`resonance: true`（双引擎共振）**。

---

## 核心架构图

```mermaid
flowchart TD
    subgraph Inputs["输入数据（全部严格 <= t 或 <= T-1）"]
        M1["1 分钟 K 线流\n09:31..15:00 (slot 0..239)"]
        W48["可选: T-1 48 根 5m 收盘价\n(波动率冷启动预热)"]
        L1In["可选: Layer-1 上下文\n(<= T-1 日线 + T-4..T-1 DNA)"]
        L2In["可选: Layer-2 市场宽度\n(slot 0..t 全市场/板块情绪)"]
    end

    subgraph Guard["因果前置与异常保护"]
        G1["闭合前沿判定 completedFrontier\n除权缺口检测 exDateJump\n午休保护槽 & 涨跌停边距保护"]
        G2["因果动态波动率 sigma_30m\n会话/滚动30m VWAP · MACD · 因果ZigZag"]
    end

    subgraph BuyHead["买点分支 (AM / PM 解耦 GBDT 双头)"]
        B1["Layer-1 弹性池门禁\n+ Layer-2 恐慌急跌/强弱动态阈值调整"]
        B2["208 维特征向量\n(128 V6 + 39 L1 + 15 L2 + 26 L3 形态)"]
        B3["LightGBM 紧凑树集成\nAM Heads / PM Heads\nscore = P(win) * min(payoff, cap)"]
    end

    subgraph SellHead["卖点分支 (双 VWAP 衰竭 + 30 维逻辑回归)"]
        S1["会话 VWAP + 滚动 30m VWAP 偏离\n+ 1bar/2bar 冲高回落确认"]
        S2["30 维微观衰竭特征\n(背离/缩量/前高拒绝)"]
        S3["L2 Logistic Gate\nAM / PM 独立阈值"]
    end

    subgraph Output["概率校准与标准化输出"]
        Cal["单调分段概率校准 (m2_calibration.json)\n输出 buy/sell 点位 · 概率 · 分数 · 触发原因"]
    end

    M1 --> G1
    W48 --> G1
    G1 --> G2
    G2 --> B1
    L1In --> B1
    L2In --> B1
    B1 --> B2 --> B3 --> Cal
    G2 --> S1 --> S2 --> S3 --> Cal
```

---

## 仓库结构

```text
a-share-intraday-t0-m2/
├── src/                        # TypeScript (ESM) 零依赖纯推理引擎
│   ├── index.ts                # 统一导出入口
│   ├── types.ts                # 独立公开输入/输出数据结构
│   ├── m2-model.ts             # M2 v7 纯因果特征工程、树推理与概率校准（无 IO）
│   ├── m2-runtime.ts           # Fail-closed 资产加载器与 SHA-256 强校验
│   ├── classic-rule-v2.ts      # 同期纯规则波段辅引擎（Classic Rule V2 / M3_buy75_vturn）
│   └── fusion.ts               # 双引擎因果融合与共振识别入口（computeUnifiedIntradayT0）
├── assets/m2_v7/               # 原字节冻结的模型资产（4 项 SHA-256 强校验）
│   ├── m2_frozen_params.json   # 冻结模型参数与 GBDT 树权重 (~785 KB)
│   ├── m2_calibration.json     # 买卖点概率校准节点 (~3.8 KB)
│   ├── m2_manifest.json        # 资产清单与 SHA-256 摘要 (~1.4 KB)
│   ├── m2_golden_parity.json   # 28 组黄金回归样例 (~2.5 MB)
│   └── README.md               # 资产说明与校验摘要
├── docs/                       # 真实行情可视化演示与 GitHub Pages 回放终端
│   ├── images/real-market-showcase.png  # 4 板块真实 A 股龙头双引擎信号高清总览图
│   ├── index.html              # GitHub Pages 在线演示入口（双引擎融合默认开启）
│   └── demo.html               # 离线可双击打开的同款逐分钟因果回放终端
├── examples/                   # 开箱即用运行示例
│   ├── data/real-showcase-sessions.json # 6 组精选真实 A 股 1m 分时回放数据（含样本外 OOS）
│   ├── real-market-replay.ts   # 真实 A 股行情逐分钟因果回放与双引擎对比
│   ├── run-golden-sample.ts    # 加载模型并运行内置黄金样例
│   └── custom-1m-bars.ts       # 自定义 1 分钟 K 线 + Layer-1/2 数据源接入模板
├── tests/                      # TypeScript 自动化测试套件 (node:test)
│   ├── asset-integrity.test.ts # 4/4 SHA-256 与篡改/缺失 Fail-Closed 测试
│   ├── golden-parity.test.ts   # 28/28 Golden Parity 逐点精度回归
│   ├── causality.test.ts       # 截断与未来扰动零漂移因果性测试
│   ├── classic-rule-v2.test.ts # Classic Rule V2 规则与因果性测试
│   └── fusion.test.ts          # 双引擎融合严格前缀深等因果性测试
├── python/                     # Python 参考推理与验证包
│   ├── intraday_t0_m2/         # 发动机、指标 v4..v7、Layer-1 DNA、Layer-2 加载器
│   ├── tests/                  # 因果性测试 + 28/28 Python/TS 跨语言一致性测试
│   ├── pyproject.toml
│   └── requirements.txt
├── README.md                   # 中文主文档
├── README.en.md                # 英文文档
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE                     # MIT
```

---

## 5 分钟快速开始

### 1. TypeScript / Node.js（推荐 Node.js >= 20）

```bash
# 安装开发依赖（仅 typescript 与 @types/node，运行时零外部依赖）
npm install

# 编译产出 dist/
npm run build

# 运行全套测试（4/4 SHA-256 + 28/28 Golden Parity + 因果性 + Classic Rule V2）
npm test

# 运行示例 1：真实 A 股行情逐分钟因果回放 + M2 v7 vs Classic Rule V2 对比
npm run example:replay

# 运行示例 2：跑通内置黄金样例
npm run example:golden

# 运行示例 3：自定义 1 分钟 K 线接入模板（含 Layer-1/2 与无上下文降级对比）
npm run example:custom
```

### 2. Python 参考包（Python >= 3.10）

```bash
cd python
pip install -r requirements.txt

# 运行 Python 严格因果性与 28/28 Python <-> TypeScript 实时跨语言一致性测试
# （建议先在根目录执行 npm run build，自动触发与 dist/index.js 的跨语言比对）
PYTHONPATH=. pytest -v
```

### 3. 最小调用代码（TypeScript）

```ts
import {
  computeUnifiedIntradayT0,
  loadAiTM2Model,
  type TimesharePoint,
} from 'a-share-intraday-t0-m2';

const state = await loadAiTM2Model();
if (!state.ok) {
  throw new Error(`Model asset load failed: ${state.code}`);
}

const todayBars: TimesharePoint[] = [
  {
    symbol: 'sh600519',
    sourceSymbol: 'sh600519',
    tradeDate: '2026-01-15',
    tradeTime: '2026-01-15T09:31:00+08:00',
    open: 1500.0,
    high: 1503.2,
    low: 1499.0,
    close: 1502.5,
    volumeShares: 42000,
    turnoverCny: 63084000,
  },
  // ... 更多按时间升序排列的 1 分钟 K 线（09:31..11:30, 13:01..15:00）
];

// 双引擎融合调用：一次返回 M2 v7 主信号（tier='primary'）、Classic Rule V2 辅信号（tier='auxiliary'）及双引擎共振标记
const fused = computeUnifiedIntradayT0(
  {
    symbol: 'sh600519',
    tradeDate: '2026-01-15',
    today: todayBars,
    nowMs: Date.parse('2026-01-15T15:05:00+08:00'),
    observedAt: '2026-01-15T15:05:00+08:00',
    historical: true,
  },
  state.model,
  {
    prevClose: 1498.0,
    // layer1Context: 可选，见下方降级说明
    // layer2BreadthSlots: 可选，见下方降级说明
  },
);

console.log(fused.points);
// 如需单独调用某一引擎，也可分别导入 computeAiTM2Points / computeAiTClassicRuleV2
```

---

## 输入输出数据协议与降级说明

### 输入字段（`AiTIndicatorInput` + `AiTM2ComputeOptions`）

| 参数 | 必填 | 说明 |
| --- | :---: | --- |
| `input.symbol` | 是 | 股票代码，支持 `sh600519`、`sz000001`、`sh688981`、`300750.SZ` 等格式，用于自动识别主板 10% / 创业板与科创板 20% 涨跌停板宽。 |
| `input.tradeDate` | 是 | 交易日 `YYYY-MM-DD`（北京时间 `UTC+8`）。 |
| `input.today` | 是 | 当日 1 分钟 K 线数组（`TimesharePoint[]`），包含 `tradeTime`（如 `2026-01-15T09:31:00+08:00`）、`open/high/low/close`、`volumeShares`（**股数**，非手数）、`turnoverCny`（成交额，人民币元）。 |
| `input.warmClosed5mCloses` | 否 | `T-1` 交易日 48 根 5 分钟收盘价，用于开盘初期因果波动率 `sigma_30m` 先验预热；缺失时自动切换为当日 1 分钟冷启动波动率估计。 |
| `input.nowMs` / `historical` | 否 | 实时推理前沿控制：`historical: false` 时自动仅纳入已闭合分钟（`barEndMs + 60_000 <= nowMs`），防止读取未走完的当前分钟。 |
| `options.prevClose` | 建议 | 前收盘价，用于涨跌幅、除权缺口检测（`exDateJump`）和相对大盘 Alpha 计算。 |
| `options.layer1Context` | 否（见下） | `T-1` 及之前构造的 Layer-1 活跃弹性池与前 4 日 DNA 上下文（可使用 `extractLayer1StockFeatures` + `computeSingleDayDna` 生成）。 |
| `options.layer2BreadthSlots` | 否（见下） | 当日 `[0..t]` 全市场与分板块宽度序列（`mkt_valid_cnt`、`mkt_ret_eq`、`mkt_up_ratio`、`mkt_slope_15m` 等）。 |

### Layer-1 / Layer-2 缺失时的安全降级行为

- **未提供 `layer1Context` 或 `in_layer1_pool === false`**：
  - 冻结的 `m2_v7` 参数启用了 `requireLayer1Pool: true`，因此 **买点分支会安全跳过（不误发非弹性池买点）**；
  - **卖点分支完全不受影响**，仍按双 VWAP 衰竭逻辑正常输出卖点。
- **未提供 `layer2BreadthSlots` 或某分钟 `mkt_valid_cnt <= 0`**：
  - 所有 15 维 Layer-2 特征以中性值 `0.0` 安全填充（绝不产生 `NaN` 崩溃）；
  - 午盘买点在缺失市场宽度时自动应用保守阈值抬升（`pmUnavailableThrBump`），早盘与卖点保持正常运行。
- **除权除息跳空（`exDateJumpDetected === true`）**：
  - 自动禁用跨日 `T-1` 价格参考与个股-大盘跨日 Alpha，回退至当日首根有效开盘价，防止除权缺口制造虚假买卖信号。

### 输出字段（`AiTIndicatorData` / `AiTPoint`）

每个触发信号包含：
- `originSlot`（`0..239`）、`time`（`HH:mm`）、`timestamp`（触发分钟收盘时间戳 ms）、`availableTimestamp`（最早可见时间戳 ms，恒满足 `availableTimestamp >= timestamp`）；
- `side`（`'buy' | 'sell'`）、`price`（触发分钟收盘价）；
- `probability`（胜率校准值）、`probabilityUp` / `probabilityDown` / `probabilityFlat`（三分类概率，和为 `1`）；
- `score`（`0..100` 综合置信分）、`conviction`（过阈值超额置信度 `q`）；
- `horizonTradingMinutes`（`30` 分钟评估窗口）、`reasons`（可读触发因子数组，如 `VWAP_EXHAUSTION_SPIKE`、`N_PATTERN_ABOVE_VWAP`、`W_BOTTOM_MACD_CONTRACTION`、`REVERSE_T_BUYBACK` 等）。

---

## 局限性说明与合规免责声明

### 已知局限性

1. **输入口径限制**：本模型仅使用 1 分钟 OHLCV + 可选日线/市场宽度输入，不包含 L2 逐笔委托、撤单队列或真实撮合盘口深度。
2. **滑点与交易成本**：模型输出的是基于 1 分钟闭合收盘价的信号点位，未内建实盘冲击成本、印花税、过户费、券商佣金与涨跌停排队成交失败模拟。
3. **市场结构漂移**：历史冻结权重基于 2020–2025 年样本训练与样本外验证，在极端流动性枯竭、单边连板或监管规则重大变更环境下表现可能显著退化。
4. **A 股 T+1 制度约束**：日内 T+0 仅适用于已有底仓的日内高抛低吸研究场景，不改变 A 股现货市场 T+1 交收制度。

### 合规免责声明

> **本项目（包含全部源代码、冻结模型参数、校准表、示例与文档）仅供量化研究、特征工程学习、因果检验方法示范与学术/工程教学用途，不构成任何形式的证券投资建议、投资咨询、收益承诺或实盘交易指令。**
>
> 历史样本回测或黄金回归样例的表现不代表未来实际收益。任何个人或机构基于本项目进行的二次开发、研究或交易决策，均应自行独立评估风险并承担全部法律与财务责任，项目作者及贡献者不对任何直接或间接损失承担责任。

---

## 许可证

本项目基于 [MIT License](./LICENSE) 开源。
