/**
 * indicators.ts — Calculs d'indicateurs techniques
 * Retourne des séries {time, value} compatibles lightweight-charts v5
 */

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TimeSeries { time: number; value: number }
export interface BBSeries { time: number; upper: number; middle: number; lower: number }
export interface VWAPSeries { time: number; value: number; upper: number; lower: number }
export interface MACDSeries { time: number; macd: number; signal: number; histogram: number }
export interface StochSeries { time: number; k: number; d: number }
export interface PSARSeries { time: number; value: number; isUp: boolean }
export interface STSeries { time: number; value: number; isUp: boolean }
export interface IchimokuSeries {
  time: number;
  tenkan: number | null;
  kijun: number | null;
  senkouA: number | null;
  senkouB: number | null;
  chikou: number | null;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function mean(arr: number[]) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr: number[]) {
  const m = mean(arr);
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / arr.length);
}

function emaArr(data: number[], period: number): number[] {
  if (data.length < period) return [];
  const k = 2 / (period + 1);
  const result: number[] = [];
  let val = mean(data.slice(0, period));
  result.push(val);
  for (let i = period; i < data.length; i++) {
    val = data[i] * k + val * (1 - k);
    result.push(val);
  }
  return result;
}

function atr(candles: Candle[], period: number): number[] {
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    trs.push(Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)
    ));
  }
  const result: number[] = [];
  let val = mean(trs.slice(0, period));
  result.push(val);
  for (let i = period; i < trs.length; i++) {
    val = (val * (period - 1) + trs[i]) / period;
    result.push(val);
  }
  return result;
}

// ── Indicateurs de tendance ────────────────────────────────────────────────────

export function calcSMA(candles: Candle[], period: number): TimeSeries[] {
  const result: TimeSeries[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    result.push({ time: candles[i].time, value: mean(slice.map(c => c.close)) });
  }
  return result;
}

export function calcEMA(candles: Candle[], period: number): TimeSeries[] {
  if (candles.length < period) return [];
  const closes = candles.map(c => c.close);
  const emas = emaArr(closes, period);
  return emas.map((value, i) => ({ time: candles[period - 1 + i].time, value }));
}

export function calcHMA(candles: Candle[], period: number): TimeSeries[] {
  // Hull Moving Average: HMA = WMA(2*WMA(n/2) − WMA(n), sqrt(n))
  if (candles.length < period) return [];
  const half = Math.floor(period / 2);
  const sqrtP = Math.floor(Math.sqrt(period));

  function wma(data: number[], p: number): number[] {
    const result: number[] = [];
    for (let i = p - 1; i < data.length; i++) {
      const slice = data.slice(i - p + 1, i + 1);
      const weights = slice.map((_, j) => j + 1);
      const wSum = weights.reduce((a, b) => a + b, 0);
      result.push(slice.reduce((a, v, j) => a + v * weights[j], 0) / wSum);
    }
    return result;
  }

  const closes = candles.map(c => c.close);
  const wma1 = wma(closes, half);
  const wma2 = wma(closes, period);
  const diff = wma1.slice(-wma2.length).map((v, i) => 2 * v - wma2[i]);
  const hma = wma(diff, sqrtP);

  const offset = candles.length - hma.length;
  return hma.map((value, i) => ({ time: candles[offset + i].time, value }));
}

export function calcTEMA(candles: Candle[], fast: number, mid: number, slow: number): {
  ema1: TimeSeries[]; ema2: TimeSeries[]; ema3: TimeSeries[]
} {
  return {
    ema1: calcEMA(candles, fast),
    ema2: calcEMA(candles, mid),
    ema3: calcEMA(candles, slow),
  };
}

export function calcBB(candles: Candle[], period = 20, stdMult = 2): BBSeries[] {
  const result: BBSeries[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1).map(c => c.close);
    const m = mean(slice);
    const s = std(slice);
    result.push({ time: candles[i].time, upper: m + stdMult * s, middle: m, lower: m - stdMult * s });
  }
  return result;
}

export function calcKeltner(candles: Candle[], period = 20, mult = 2): BBSeries[] {
  const emas = calcEMA(candles, period);
  const atrs = atr(candles, period);
  const offset = candles.length - Math.min(emas.length, atrs.length);
  const result: BBSeries[] = [];
  const minLen = Math.min(emas.length, atrs.length);
  for (let i = 0; i < minLen; i++) {
    result.push({
      time: emas[emas.length - minLen + i].time,
      upper: emas[emas.length - minLen + i].value + mult * atrs[atrs.length - minLen + i],
      middle: emas[emas.length - minLen + i].value,
      lower: emas[emas.length - minLen + i].value - mult * atrs[atrs.length - minLen + i],
    });
  }
  return result;
}

export function calcVWAP(candles: Candle[]): VWAPSeries[] {
  let cumPV = 0, cumVol = 0;
  const tps: number[] = [];
  return candles.map(c => {
    const tp = (c.high + c.low + c.close) / 3;
    const vol = c.volume || 1;
    cumPV += tp * vol;
    cumVol += vol;
    tps.push(tp);
    const vwap = cumPV / cumVol;
    const s = tps.length > 1 ? std(tps) : 0;
    return { time: c.time, value: vwap, upper: vwap + 1.5 * s, lower: vwap - 1.5 * s };
  });
}

export function calcDonchian(candles: Candle[], period = 20): BBSeries[] {
  const result: BBSeries[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const upper = Math.max(...slice.map(c => c.high));
    const lower = Math.min(...slice.map(c => c.low));
    result.push({ time: candles[i].time, upper, middle: (upper + lower) / 2, lower });
  }
  return result;
}

export function calcPSAR(candles: Candle[], step = 0.02, maxAF = 0.2): PSARSeries[] {
  if (candles.length < 4) return [];
  let af = step, ep = candles[0].high, sar = candles[0].low, isUp = true;
  const result: PSARSeries[] = [{ time: candles[0].time, value: sar, isUp }];
  for (let i = 1; i < candles.length; i++) {
    const { high, low, close } = candles[i];
    const pL = candles[i - 1].low, pH = candles[i - 1].high;
    const p2L = candles[i - 2]?.low ?? pL, p2H = candles[i - 2]?.high ?? pH;
    if (isUp) {
      sar = sar + af * (ep - sar);
      sar = Math.min(sar, pL, p2L);
      if (close < sar) { isUp = false; sar = ep; ep = low; af = step; }
      else if (high > ep) { ep = high; af = Math.min(af + step, maxAF); }
    } else {
      sar = sar + af * (ep - sar);
      sar = Math.max(sar, pH, p2H);
      if (close > sar) { isUp = true; sar = ep; ep = high; af = step; }
      else if (low < ep) { ep = low; af = Math.min(af + step, maxAF); }
    }
    result.push({ time: candles[i].time, value: sar, isUp });
  }
  return result;
}

export function calcSuperTrend(candles: Candle[], period = 10, mult = 3): STSeries[] {
  if (candles.length < period + 2) return [];
  const atrs = atr(candles, period);
  const offset = candles.length - atrs.length - 1;
  let ub = 0, lb = 0, isUp = true;
  const result: STSeries[] = [];
  for (let i = 0; i < atrs.length; i++) {
    const c = candles[offset + i + 1];
    const mid = (c.high + c.low) / 2;
    const rawUB = mid + mult * atrs[i];
    const rawLB = mid - mult * atrs[i];
    const finalUB = rawUB < ub || (i > 0 && candles[offset + i].close > ub) ? rawUB : ub;
    const finalLB = rawLB > lb || (i > 0 && candles[offset + i].close < lb) ? rawLB : lb;
    const prevIsUp = isUp;
    if (isUp) isUp = c.close > finalLB;
    else isUp = c.close > finalUB;
    ub = finalUB; lb = finalLB;
    result.push({ time: c.time, value: isUp ? finalLB : finalUB, isUp });
  }
  return result;
}

export function calcIchimoku(candles: Candle[], conv = 9, base = 26, span = 52): IchimokuSeries[] {
  function mid(slice: Candle[]) {
    return (Math.max(...slice.map(c => c.high)) + Math.min(...slice.map(c => c.low))) / 2;
  }
  const result: IchimokuSeries[] = [];
  for (let i = 0; i < candles.length; i++) {
    const tenkan = i >= conv - 1 ? mid(candles.slice(i - conv + 1, i + 1)) : null;
    const kijun = i >= base - 1 ? mid(candles.slice(i - base + 1, i + 1)) : null;
    const senkouA = tenkan !== null && kijun !== null ? (tenkan + kijun) / 2 : null;
    const senkouB = i >= span - 1 ? mid(candles.slice(i - span + 1, i + 1)) : null;
    const chikou = candles[i - base]?.close ?? null;
    result.push({ time: candles[i].time, tenkan, kijun, senkouA, senkouB, chikou });
  }
  return result;
}

export function calcOBV(candles: Candle[]): TimeSeries[] {
  let obv = 0;
  return candles.map((c, i) => {
    if (i > 0) {
      if (c.close > candles[i - 1].close) obv += c.volume || 0;
      else if (c.close < candles[i - 1].close) obv -= c.volume || 0;
    }
    return { time: c.time, value: obv };
  });
}

// ── Oscillateurs ───────────────────────────────────────────────────────────────

export function calcRSI(candles: Candle[], period = 14): TimeSeries[] {
  if (candles.length < period + 1) return [];
  const result: TimeSeries[] = [];
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = candles[i].close - candles[i - 1].close;
    if (d > 0) gains += d; else losses -= d;
  }
  let ag = gains / period, al = losses / period;
  result.push({ time: candles[period].time, value: al === 0 ? 100 : 100 - 100 / (1 + ag / al) });
  for (let i = period + 1; i < candles.length; i++) {
    const d = candles[i].close - candles[i - 1].close;
    ag = (ag * (period - 1) + (d > 0 ? d : 0)) / period;
    al = (al * (period - 1) + (d < 0 ? -d : 0)) / period;
    result.push({ time: candles[i].time, value: al === 0 ? 100 : 100 - 100 / (1 + ag / al) });
  }
  return result;
}

export function calcMACD(candles: Candle[], fast = 12, slow = 26, sig = 9): MACDSeries[] {
  const e12 = calcEMA(candles, fast);
  const e26 = calcEMA(candles, slow);
  const e26Map = new Map(e26.map(e => [e.time, e.value]));
  const macdLine = e12.filter(e => e26Map.has(e.time)).map(e => ({ time: e.time, value: e.value - e26Map.get(e.time)! }));
  if (macdLine.length < sig) return [];
  const k = 2 / (sig + 1);
  let sigVal = mean(macdLine.slice(0, sig).map(m => m.value));
  const result: MACDSeries[] = [];
  result.push({ time: macdLine[sig - 1].time, macd: macdLine[sig - 1].value, signal: sigVal, histogram: macdLine[sig - 1].value - sigVal });
  for (let i = sig; i < macdLine.length; i++) {
    sigVal = macdLine[i].value * k + sigVal * (1 - k);
    result.push({ time: macdLine[i].time, macd: macdLine[i].value, signal: sigVal, histogram: macdLine[i].value - sigVal });
  }
  return result;
}

export function calcStoch(candles: Candle[], kPeriod = 14, dPeriod = 3): StochSeries[] {
  const kVals: TimeSeries[] = [];
  for (let i = kPeriod - 1; i < candles.length; i++) {
    const slice = candles.slice(i - kPeriod + 1, i + 1);
    const h = Math.max(...slice.map(c => c.high));
    const l = Math.min(...slice.map(c => c.low));
    kVals.push({ time: candles[i].time, value: h === l ? 50 : ((candles[i].close - l) / (h - l)) * 100 });
  }
  const result: StochSeries[] = [];
  for (let i = dPeriod - 1; i < kVals.length; i++) {
    const d = mean(kVals.slice(i - dPeriod + 1, i + 1).map(k => k.value));
    result.push({ time: kVals[i].time, k: kVals[i].value, d });
  }
  return result;
}

export function calcCCI(candles: Candle[], period = 20): TimeSeries[] {
  const result: TimeSeries[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const tps = slice.map(c => (c.high + c.low + c.close) / 3);
    const m = mean(tps);
    const mad = mean(tps.map(tp => Math.abs(tp - m)));
    result.push({ time: candles[i].time, value: mad === 0 ? 0 : (tps[tps.length - 1] - m) / (0.015 * mad) });
  }
  return result;
}

export function calcZScore(candles: Candle[], period = 50): TimeSeries[] {
  const result: TimeSeries[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1).map(c => c.close);
    const m = mean(slice);
    const s = std(slice);
    result.push({ time: candles[i].time, value: s === 0 ? 0 : (candles[i].close - m) / s });
  }
  return result;
}

export function calcATRSeries(candles: Candle[], period = 14): TimeSeries[] {
  const atrs = atr(candles, period);
  return atrs.map((value, i) => ({ time: candles[candles.length - atrs.length + i].time, value }));
}
