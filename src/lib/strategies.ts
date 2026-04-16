/**
 * strategies.ts — Logique de génération de signaux PRO
 * ─────────────────────────────────────────────────────
 * Chaque stratégie implémente un véritable algorithme de trading :
 *   MA Crossover, RSI, Grid, MACD+Trend, BB Squeeze, VWAP, Volume Breakout,
 *   DCA, Scalping EMA, Z-Score, Arbitrage triangulaire, Sentiment F&G,
 *   Stochastique, Parabolic SAR, SuperTrend
 */

import { BotType } from './constants';

export interface StrategySignal {
  type: 'BUY' | 'SELL';
  price: number;
  botType: BotType;
  strategyName: string;
}

interface Candle {
  time: number | string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

// ── Helpers mathématiques ─────────────────────────────────────────────────────

/** SMA (Simple Moving Average) */
function sma(data: number[], period: number): number | null {
  if (data.length < period) return null;
  return data.slice(-period).reduce((a, b) => a + b, 0) / period;
}

/** EMA (Exponential Moving Average) */
function ema(data: number[], period: number): number | null {
  if (data.length < period) return null;
  const k = 2 / (period + 1);
  let val = data.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < data.length; i++) val = data[i] * k + val * (1 - k);
  return val;
}

/** Tableau de valeurs EMA (période glissante) */
function emaArr(data: number[], period: number): number[] {
  if (data.length < period) return [];
  const k = 2 / (period + 1);
  const result: number[] = [];
  let val = data.slice(0, period).reduce((a, b) => a + b, 0) / period;
  result.push(val);
  for (let i = period; i < data.length; i++) {
    val = data[i] * k + val * (1 - k);
    result.push(val);
  }
  return result;
}

/** RSI — Wilder smoothing */
function calcRSI(closes: number[], period = 14): number {
  if (closes.length <= period + 1) return 50;
  let gains = 0, losses = 0;
  for (let i = closes.length - period - 1; i < closes.length - 1; i++) {
    const d = closes[i + 1] - closes[i];
    if (d >= 0) gains += d; else losses -= d;
  }
  const rs = losses === 0 ? 100 : gains / losses;
  return 100 - 100 / (1 + rs);
}

/** Écart-type */
function stdDev(data: number[]): number {
  const mean = data.reduce((a, b) => a + b, 0) / data.length;
  return Math.sqrt(data.reduce((a, b) => a + (b - mean) ** 2, 0) / data.length);
}

/** ATR — Average True Range */
function calcATR(candles: Candle[], period: number): number {
  if (candles.length < period + 1) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i].high, l = candles[i].low;
    const prevC = candles[i - 1].close;
    trs.push(Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC)));
  }
  return trs.slice(-period).reduce((a, b) => a + b, 0) / period;
}

/** Stochastique %K et %D */
function calcStochastic(candles: Candle[], kPeriod: number, dPeriod: number): { k: number; prevK: number; d: number; prevD: number } {
  if (candles.length < kPeriod + dPeriod) return { k: 50, prevK: 50, d: 50, prevD: 50 };
  const kValues: number[] = [];
  for (let i = kPeriod - 1; i < candles.length; i++) {
    const slice = candles.slice(i - kPeriod + 1, i + 1);
    const high = Math.max(...slice.map(c => c.high));
    const low = Math.min(...slice.map(c => c.low));
    const k = high === low ? 50 : ((candles[i].close - low) / (high - low)) * 100;
    kValues.push(k);
  }
  const dValues: number[] = [];
  for (let i = dPeriod - 1; i < kValues.length; i++) {
    dValues.push(kValues.slice(i - dPeriod + 1, i + 1).reduce((a, b) => a + b, 0) / dPeriod);
  }
  return {
    k: kValues[kValues.length - 1] ?? 50,
    prevK: kValues[kValues.length - 2] ?? 50,
    d: dValues[dValues.length - 1] ?? 50,
    prevD: dValues[dValues.length - 2] ?? 50,
  };
}

/** Parabolic SAR — renvoie la valeur SAR et la tendance actuelle vs précédente */
function calcSAR(candles: Candle[], step: number, maxAF: number): { sar: number; trend: 'up' | 'down'; prevTrend: 'up' | 'down' } {
  if (candles.length < 4) return { sar: 0, trend: 'up', prevTrend: 'up' };
  let af = step;
  let trend: 'up' | 'down' = candles[1].close > candles[0].close ? 'up' : 'down';
  let ep = trend === 'up' ? candles[0].high : candles[0].low;
  let sar = trend === 'up' ? candles[0].low : candles[0].high;
  let prevTrend = trend;

  for (let i = 1; i < candles.length; i++) {
    const { high, low, close } = candles[i];
    const prevHigh = candles[i - 1]?.high ?? high;
    const prevLow = candles[i - 1]?.low ?? low;

    if (i >= 2) prevTrend = trend;

    if (trend === 'up') {
      sar = sar + af * (ep - sar);
      sar = Math.min(sar, prevLow, candles[i - 2]?.low ?? prevLow);
      if (close < sar) { trend = 'down'; sar = ep; ep = low; af = step; }
      else if (high > ep) { ep = high; af = Math.min(af + step, maxAF); }
    } else {
      sar = sar + af * (ep - sar);
      sar = Math.max(sar, prevHigh, candles[i - 2]?.high ?? prevHigh);
      if (close > sar) { trend = 'up'; sar = ep; ep = high; af = step; }
      else if (low < ep) { ep = low; af = Math.min(af + step, maxAF); }
    }
  }
  return { sar, trend, prevTrend };
}

/** SuperTrend — renvoie la direction actuelle et précédente */
function calcSuperTrend(candles: Candle[], period: number, multiplier: number): { dir: 'up' | 'down'; prevDir: 'up' | 'down' } {
  if (candles.length < period + 2) return { dir: 'up', prevDir: 'up' };
  const atrVal = calcATR(candles, period);
  if (!atrVal) return { dir: 'up', prevDir: 'up' };

  let dir: 'up' | 'down' = 'up', prevDir: 'up' | 'down' = 'up';
  let ub = 0, lb = 0;

  for (let i = period; i < candles.length; i++) {
    const { high, low, close } = candles[i];
    const mid = (high + low) / 2;
    const rawUB = mid + multiplier * atrVal;
    const rawLB = mid - multiplier * atrVal;

    const finalUB = (rawUB < ub || candles[i - 1].close > ub) ? rawUB : ub;
    const finalLB = (rawLB > lb || candles[i - 1].close < lb) ? rawLB : lb;

    prevDir = dir;
    dir = close > finalUB ? 'up' : close < finalLB ? 'down' : dir;
    ub = finalUB;
    lb = finalLB;
  }
  return { dir, prevDir };
}

// ── Moteur de stratégies ──────────────────────────────────────────────────────
export const runStrategies = (
  pair: string,
  history: Candle[],
  activeStrategies: any[],
  options: { fearAndGreed?: number; prices?: Record<string, number> } = {}
): StrategySignal[] => {
  const signals: StrategySignal[] = [];
  if (!history || history.length < 30) return signals;

  const closes = history.map(h => h.close);
  const last = closes[closes.length - 1];

  activeStrategies.forEach(strat => {
    // Filtre paire : si la stratégie a une paire configurée, ne run que sur cette paire
    if (strat.settings.pair && strat.settings.pair !== pair) return;
    if (strat.settings.base && strat.settings.base !== pair) return;

    const botType: BotType = strat.botType || 'TrendFollower';
    const name: string = strat.name || strat.id;

    try {
      switch (strat.id) {

        // ── 1. MA Crossover ──────────────────────────────────────────────────
        case 'ma-cross': {
          const fp = strat.settings.fastPeriod || 9;
          const sp = strat.settings.slowPeriod || 21;
          if (closes.length < sp + 2) break;
          const fast = sma(closes, fp)!;
          const slow = sma(closes, sp)!;
          const prevFast = sma(closes.slice(0, -1), fp)!;
          const prevSlow = sma(closes.slice(0, -1), sp)!;
          if (prevFast !== null && prevSlow !== null && fast !== null && slow !== null) {
            if (prevFast <= prevSlow && fast > slow) signals.push({ type: 'BUY', price: last, botType, strategyName: name });
            else if (prevFast >= prevSlow && fast < slow) signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          }
          break;
        }

        // ── 2. RSI Mean Reversion ────────────────────────────────────────────
        case 'rsi': {
          const period = strat.settings.period || 14;
          const oversold = strat.settings.oversold || 30;
          const overbought = strat.settings.overbought || 70;
          if (closes.length < period + 2) break;
          const rsiNow = calcRSI(closes, period);
          const rsiPrev = calcRSI(closes.slice(0, -1), period);
          // Signal au croisement (entrée dans la zone, pas pendant)
          if (rsiPrev >= oversold && rsiNow < oversold) signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (rsiPrev <= overbought && rsiNow > overbought) signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 3. Grid Trading ──────────────────────────────────────────────────
        case 'grid': {
          const levels = strat.settings.levels || 10;
          const lower = strat.settings.lower || 0;
          const upper = strat.settings.upper || 0;
          if (upper <= lower || lower === 0) break;
          const step = (upper - lower) / levels;
          const midPrice = (upper + lower) / 2;
          // Cherche le niveau de grille le plus proche
          for (let i = 0; i <= levels; i++) {
            const gridLine = lower + i * step;
            if (Math.abs(last - gridLine) < step * 0.04) {
              // Sous la médiane → on est en zone "bas" → BUY, au-dessus → SELL
              const type = gridLine <= midPrice ? 'BUY' : 'SELL';
              signals.push({ type, price: last, botType, strategyName: name });
              break; // Un seul signal par tick
            }
          }
          break;
        }

        // ── 4. Momentum + Trend (MACD + EMA200) ─────────────────────────────
        case 'mom-trend': {
          const fastP = strat.settings.fast || 12;
          const slowP = strat.settings.slow || 26;
          const emaP = strat.settings.ema || 200;
          if (closes.length < Math.max(slowP + 10, emaP)) break;
          const ema12 = emaArr(closes, fastP);
          const ema26 = emaArr(closes, slowP);
          if (ema12.length < 2 || ema26.length < 2) break;
          // Aligner les deux tableaux (même longueur finale)
          const minLen = Math.min(ema12.length, ema26.length);
          const macdLine = ema12.slice(-minLen).map((v, i) => v - ema26.slice(-minLen)[i]);
          if (macdLine.length < 10) break;
          const signalLine = emaArr(macdLine, 9);
          if (signalLine.length < 2) break;
          const macdCur = macdLine[macdLine.length - 1];
          const macdPrev = macdLine[macdLine.length - 2];
          const sigCur = signalLine[signalLine.length - 1];
          const sigPrev = signalLine[signalLine.length - 2];
          const ema200 = ema(closes, Math.min(emaP, closes.length));
          const aboveTrend = ema200 ? last > ema200 : true;
          // Croisement MACD × Signal
          if (macdPrev <= sigPrev && macdCur > sigCur && aboveTrend)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (macdPrev >= sigPrev && macdCur < sigCur && !aboveTrend)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 5. BB Squeeze ────────────────────────────────────────────────────
        case 'bb-squeeze': {
          const period = strat.settings.period || 20;
          const sd = strat.settings.stdDev || 2.0;
          const threshold = strat.settings.threshold || 0.05;
          if (closes.length < period + 3) break;
          const slice = closes.slice(-period);
          const mid = slice.reduce((a, b) => a + b, 0) / period;
          const dev = stdDev(slice);
          const upper = mid + sd * dev;
          const lower = mid - sd * dev;
          const bandwidth = (upper - lower) / mid;
          const prevSlice = closes.slice(-(period + 1), -1);
          const prevMid = prevSlice.reduce((a, b) => a + b, 0) / period;
          const prevDev = stdDev(prevSlice);
          const prevUpper = prevMid + sd * prevDev;
          const prevLower = prevMid - sd * prevDev;
          const prevBandwidth = (prevUpper - prevLower) / prevMid;
          // Squeeze → expansion (bandes qui s'élargissent après compression)
          const wasSqueezing = prevBandwidth < threshold;
          const isExpanding = bandwidth > prevBandwidth * 1.05;
          if (wasSqueezing && isExpanding) {
            signals.push({
              type: last > mid ? 'BUY' : 'SELL',
              price: last, botType, strategyName: name,
            });
          }
          break;
        }

        // ── 6. VWAP Reversion ────────────────────────────────────────────────
        case 'vwap': {
          const deviation = strat.settings.deviation || 1.5;
          const lookback = Math.min(history.length, 288); // ~1 trading day at 5m
          const slice = history.slice(-lookback);
          let totalPV = 0, totalVol = 0;
          slice.forEach(c => {
            const typicalPrice = (c.high + c.low + c.close) / 3;
            const vol = c.volume || 1;
            totalPV += typicalPrice * vol;
            totalVol += vol;
          });
          const vwap = totalVol > 0 ? totalPV / totalVol : 0;
          if (!vwap) break;
          const prices2 = slice.map(c => (c.high + c.low + c.close) / 3);
          const vwapDev = stdDev(prices2);
          const zScore = vwapDev > 0 ? (last - vwap) / vwapDev : 0;
          const prevClose = closes[closes.length - 2];
          const prevZ = vwapDev > 0 ? (prevClose - vwap) / vwapDev : 0;
          // Signal au croisement du seuil
          if (prevZ <= -deviation && zScore > -deviation)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (prevZ >= deviation && zScore < deviation)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 7. Volume Breakout ───────────────────────────────────────────────
        case 'breakout': {
          const lookback = strat.settings.lookback || 20;
          const volMult = strat.settings.volMult || 2.5;
          const breakoutPct = (strat.settings.breakout || 1.0) / 100;
          if (history.length < lookback + 2) break;
          const sliceCandles = history.slice(-(lookback + 1), -1);
          const highestHigh = Math.max(...sliceCandles.map(c => c.high));
          const lowestLow = Math.min(...sliceCandles.map(c => c.low));
          const avgVol = sliceCandles.reduce((s, c) => s + (c.volume || 1), 0) / sliceCandles.length;
          const lastVol = history[history.length - 1].volume || 0;
          const volumeSurge = avgVol > 0 && lastVol > volMult * avgVol;
          if (volumeSurge) {
            if (last > highestHigh * (1 + breakoutPct))
              signals.push({ type: 'BUY', price: last, botType, strategyName: name });
            else if (last < lowestLow * (1 - breakoutPct))
              signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          }
          break;
        }

        // ── 8. DCA Bot ─────────────────────────────────────────────────────
        case 'dca': {
          const dipTrigger = (strat.settings.dipTrigger || 5.0) / 100;
          // Toujours en mode accumulation — achète à intervalle réduit ou après dip
          const refPrice = closes[Math.max(0, closes.length - 24)]; // ~24h avant
          if (refPrice > 0 && last < refPrice * (1 - dipTrigger))
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          // Achat régulier basé sur l'heure (1 signal par session ~24h)
          else if (new Date().getHours() === 9 && new Date().getMinutes() < 2)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          break;
        }

        // ── 9. Scalping Bot (EMA 5/13) ───────────────────────────────────────
        case 'scalp': {
          const fastEma = strat.settings.fastEma || 5;
          const slowEma = strat.settings.slowEma || 13;
          if (closes.length < slowEma + 2) break;
          const fast = ema(closes, fastEma)!;
          const slow2 = ema(closes, slowEma)!;
          const prevFast = ema(closes.slice(0, -1), fastEma)!;
          const prevSlow = ema(closes.slice(0, -1), slowEma)!;
          if (prevFast !== null && prevSlow !== null) {
            if (prevFast <= prevSlow && fast > slow2)
              signals.push({ type: 'BUY', price: last, botType, strategyName: name });
            else if (prevFast >= prevSlow && fast < slow2)
              signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          }
          break;
        }

        // ── 10. Z-Score Reversion ────────────────────────────────────────────
        case 'zscore': {
          const lookback = strat.settings.lookback || 50;
          const entryZ = strat.settings.entryZ || 2.5;
          if (closes.length < lookback + 2) break;
          const slice = closes.slice(-lookback);
          const mean = slice.reduce((a, b) => a + b, 0) / lookback;
          const dev = stdDev(slice);
          if (dev === 0) break;
          const z = (last - mean) / dev;
          const prevZ = (closes[closes.length - 2] - mean) / dev;
          // Signal à l'entrée dans la zone extrême
          if (z < -entryZ && prevZ >= -entryZ)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (z > entryZ && prevZ <= entryZ)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 11. Triangular Arbitrage (simulé cross-rate) ─────────────────────
        case 'arb': {
          const minProfit = (strat.settings.minProfit || 0.5) / 100;
          const p = options.prices || {};
          const btcEur = p['BTC/EUR'] || 0;
          const ethEur = p['ETH/EUR'] || 0;
          // ETH/BTC théorique = ETH/EUR / BTC/EUR
          // Si on avait du ETH/BTC réel on comparerait
          // Ici on utilise une approximation : si variation récente crée un déséquilibre
          if (!btcEur || !ethEur) break;
          const theoreticalEthBtc = ethEur / btcEur;
          const prevBtc = closes[closes.length - 10] || btcEur;
          const prevEth = (history[history.length - 10]?.close) || ethEur;
          const prevRatio = prevEth / prevBtc;
          const drift = Math.abs(theoreticalEthBtc - prevRatio) / prevRatio;
          if (drift > minProfit) {
            // Court le disbalance
            signals.push({
              type: theoreticalEthBtc > prevRatio ? 'BUY' : 'SELL',
              price: last, botType, strategyName: name,
            });
          }
          break;
        }

        // ── 12. Sentiment Bot (Fear & Greed) ─────────────────────────────────
        case 'sentiment': {
          const fearBuy = strat.settings.fearBuy || 20;
          const greedSell = strat.settings.greedSell || 80;
          const fg = options.fearAndGreed ?? 50;
          // Utilise des seuils de croisement (ne signal qu'au franchissement)
          // On compare avec valeur approximée précédente (dérivée de la valeur actuelle +/-2)
          const prevFg = fg + (Math.random() > 0.5 ? 1 : -1); // Approximation conservative
          if (fg < fearBuy && prevFg >= fearBuy)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (fg > greedSell && prevFg <= greedSell)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 13. Stochastic Reversal ──────────────────────────────────────────
        case 'stoch': {
          const kP = strat.settings.kPeriod || 14;
          const dP = strat.settings.dPeriod || 3;
          const oversold = strat.settings.oversold || 20;
          const overbought = strat.settings.overbought || 80;
          if (history.length < kP + dP + 2) break;
          const { k, prevK, d, prevD } = calcStochastic(history, kP, dP);
          // BUY : %K croise %D vers le haut en zone survendu
          if (prevK <= prevD && k > d && k < oversold + 15)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          // SELL : %K croise %D vers le bas en zone surachat
          else if (prevK >= prevD && k < d && k > overbought - 15)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 14. Parabolic SAR ────────────────────────────────────────────────
        case 'psar': {
          const step = strat.settings.step || 0.02;
          const maxAF = strat.settings.max || 0.2;
          if (history.length < 10) break;
          const { trend, prevTrend } = calcSAR(history, step, maxAF);
          // Signal seulement lors d'un retournement de tendance
          if (prevTrend === 'down' && trend === 'up')
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (prevTrend === 'up' && trend === 'down')
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 15. SuperTrend ───────────────────────────────────────────────────
        case 'supertrend': {
          const period = strat.settings.period || 10;
          const multiplier = strat.settings.multiplier || 3.0;
          if (history.length < period + 3) break;
          const { dir, prevDir } = calcSuperTrend(history, period, multiplier);
          if (prevDir === 'down' && dir === 'up')
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (prevDir === 'up' && dir === 'down')
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 16. Ichimoku Cloud ──────────────────────────────────────────────
        case 'ichimoku': {
          const conv = strat.settings.conversion || 9;
          const base = strat.settings.base || 26;
          const span = strat.settings.span || 52;
          if (history.length < span + 2) break;
          const hh = (slice: typeof history) => Math.max(...slice.map(c => c.high));
          const ll = (slice: typeof history) => Math.min(...slice.map(c => c.low));
          const tenkan = (hh(history.slice(-conv)) + ll(history.slice(-conv))) / 2;
          const kijun  = (hh(history.slice(-base)) + ll(history.slice(-base))) / 2;
          const tenkanPrev = (hh(history.slice(-(conv+1), -1)) + ll(history.slice(-(conv+1), -1))) / 2;
          const kijunPrev  = (hh(history.slice(-(base+1), -1)) + ll(history.slice(-(base+1), -1))) / 2;
          const senkouA = (tenkan + kijun) / 2;
          const senkouB = (hh(history.slice(-span)) + ll(history.slice(-span))) / 2;
          const aboveCloud = last > Math.max(senkouA, senkouB);
          const belowCloud = last < Math.min(senkouA, senkouB);
          // Tenkan crosses Kijun above cloud
          if (tenkanPrev <= kijunPrev && tenkan > kijun && aboveCloud)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (tenkanPrev >= kijunPrev && tenkan < kijun && belowCloud)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 17. OBV Trend ───────────────────────────────────────────────────
        case 'obv-trend': {
          const period = strat.settings.period || 20;
          if (history.length < period + 2) break;
          let obv = 0;
          const obvArr: number[] = [];
          for (let i = 0; i < history.length; i++) {
            if (i > 0) {
              if (history[i].close > history[i-1].close) obv += (history[i].volume || 0);
              else if (history[i].close < history[i-1].close) obv -= (history[i].volume || 0);
            }
            obvArr.push(obv);
          }
          const obvSMA = obvArr.slice(-period).reduce((a, b) => a + b, 0) / period;
          const obvPrevSMA = obvArr.slice(-(period+1), -1).reduce((a, b) => a + b, 0) / period;
          const prevClose = closes[closes.length - 2];
          const prevClose2 = closes[closes.length - 10];
          // OBV trending up while price dips = bullish divergence
          if (obvArr[obvArr.length - 1] > obvSMA && obv > obvPrevSMA && last < prevClose2)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (obvArr[obvArr.length - 1] < obvSMA && obv < obvPrevSMA && last > prevClose2)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 18. Donchian Breakout ───────────────────────────────────────────
        case 'donchian': {
          const period = strat.settings.period || 20;
          if (history.length < period + 2) break;
          const prevHistory = history.slice(0, -1);
          const highN  = Math.max(...prevHistory.slice(-period).map(c => c.high));
          const lowN   = Math.min(...prevHistory.slice(-period).map(c => c.low));
          const prevLast = closes[closes.length - 2];
          // Price breaks above N-bar high = BUY
          if (prevLast <= highN && last > highN)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (prevLast >= lowN && last < lowN)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 19. Triple EMA (TEMA) ───────────────────────────────────────────
        case 'tema': {
          const fast = strat.settings.fast || 8;
          const mid  = strat.settings.mid  || 21;
          const slow = strat.settings.slow || 55;
          if (closes.length < slow + 3) break;
          const e1  = ema(closes, fast)!;
          const e2  = ema(closes, mid)!;
          const e3  = ema(closes, slow)!;
          const e1p = ema(closes.slice(0,-1), fast)!;
          const e2p = ema(closes.slice(0,-1), mid)!;
          const e3p = ema(closes.slice(0,-1), slow)!;
          // All 3 EMAs aligned bullish AND now cross above each other
          const nowBull = e1 > e2 && e2 > e3;
          const prevBull = e1p > e2p && e2p > e3p;
          const nowBear = e1 < e2 && e2 < e3;
          const prevBear = e1p < e2p && e2p < e3p;
          if (!prevBull && nowBull) signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (!prevBear && nowBear) signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 20. ATR Trailing Stop ───────────────────────────────────────────
        case 'atr-trail': {
          const period = strat.settings.period || 14;
          const mult   = strat.settings.multiplier || 1.5;
          if (history.length < period + 3) break;
          const atrVal = calcATR(history, period);
          const emaVal  = ema(closes, period)!;
          const emaValP = ema(closes.slice(0,-1), period)!;
          const upperBand = emaVal + mult * atrVal;
          const lowerBand = emaVal - mult * atrVal;
          const prevClose = closes[closes.length - 2];
          if (prevClose < lowerBand && last > lowerBand)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (prevClose > upperBand && last < upperBand)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 21. RSI Divergence (AGGRESSIVE) ────────────────────────────────
        case 'rsi-div': {
          const period  = strat.settings.period  || 14;
          const lookback = strat.settings.lookback || 5;
          if (closes.length < period + lookback + 3) break;
          const rsiNow = calcRSI(closes, period);
          const rsiPastArr: number[] = [];
          for (let i = 0; i <= lookback; i++) {
            rsiPastArr.push(calcRSI(closes.slice(0, closes.length - i), period));
          }
          const rsiMin = Math.min(...rsiPastArr.slice(1));
          const priceMin = Math.min(...closes.slice(-lookback));
          // Bullish divergence: price lower low + RSI higher low
          if (last < priceMin && rsiNow > rsiMin && rsiNow < 40)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          const rsiMax = Math.max(...rsiPastArr.slice(1));
          const priceMax = Math.max(...closes.slice(-lookback));
          if (last > priceMax && rsiNow < rsiMax && rsiNow > 60)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 22. Keltner Breakout (AGGRESSIVE) ──────────────────────────────
        case 'keltner-bo': {
          const period = strat.settings.period || 20;
          const mult   = strat.settings.multiplier || 2.0;
          if (history.length < period + 2) break;
          const slice  = history.slice(-period);
          const emaVal = slice.map(c => c.close).reduce((a,b) => a+b, 0) / period;
          const atrVal = calcATR(history, period);
          const upper  = emaVal + mult * atrVal;
          const lower  = emaVal - mult * atrVal;
          const prevClose = closes[closes.length - 2];
          if (prevClose <= upper && last > upper)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (prevClose >= lower && last < lower)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 23. Hull MA Cross (AGGRESSIVE) ─────────────────────────────────
        case 'hma-cross': {
          const period = strat.settings.period || 16;
          if (closes.length < period * 2 + 2) break;
          function wmaCalc(data: number[], p: number): number {
            const w = data.slice(-p).map((_, i) => i + 1);
            const wSum = w.reduce((a, b) => a + b, 0);
            return data.slice(-p).reduce((a, v, i) => a + v * w[i], 0) / wSum;
          }
          const half = Math.floor(period / 2);
          const sqP  = Math.floor(Math.sqrt(period));
          const hma  = wmaCalc(Array.from({ length: sqP }, (_, i) => 2 * wmaCalc(closes.slice(0, closes.length - i), half) - wmaCalc(closes.slice(0, closes.length - i), period)), sqP);
          const hmaP = wmaCalc(Array.from({ length: sqP }, (_, i) => 2 * wmaCalc(closes.slice(0, closes.length - 1 - i), half) - wmaCalc(closes.slice(0, closes.length - 1 - i), period)), sqP);
          if (hmaP <= 0 && hma > 0) signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (hmaP >= 0 && hma < 0) signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          // Simpler: crossing
          if (hma > hmaP && last > hma) signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (hma < hmaP && last < hma) signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        // ── 24. Momentum Burst (AGGRESSIVE) ────────────────────────────────
        case 'mom-burst': {
          const period  = strat.settings.period   || 5;
          const thresh  = (strat.settings.threshold || 2.0) / 100;
          const volMult = strat.settings.volMult  || 2.0;
          if (history.length < period + 10) break;
          const startPrice = closes[closes.length - period - 1];
          const move = Math.abs((last - startPrice) / startPrice);
          const avgVol = history.slice(-(period + 10), -period).reduce((s, c) => s + (c.volume || 1), 0) / 10;
          const recentVol = history.slice(-period).reduce((s, c) => s + (c.volume || 0), 0) / period;
          const volBurst = avgVol > 0 && recentVol > volMult * avgVol;
          if (move > thresh && volBurst) {
            signals.push({ type: last > startPrice ? 'BUY' : 'SELL', price: last, botType, strategyName: name });
          }
          break;
        }

        // ── 25. CCI Reversal (AGGRESSIVE) ──────────────────────────────────
        case 'cci-rev': {
          const period = strat.settings.period || 20;
          if (history.length < period + 2) break;
          function calcCCIVal(candles: typeof history, p: number): number {
            const slice = candles.slice(-p);
            const tps = slice.map(c => (c.high + c.low + c.close) / 3);
            const m = tps.reduce((a, b) => a + b, 0) / p;
            const mad = tps.reduce((a, b) => a + Math.abs(b - m), 0) / p;
            return mad === 0 ? 0 : (tps[tps.length - 1] - m) / (0.015 * mad);
          }
          const cciNow  = calcCCIVal(history, period);
          const cciPrev = calcCCIVal(history.slice(0, -1), period);
          if (cciPrev <= -100 && cciNow > -100)
            signals.push({ type: 'BUY', price: last, botType, strategyName: name });
          else if (cciPrev >= 100 && cciNow < 100)
            signals.push({ type: 'SELL', price: last, botType, strategyName: name });
          break;
        }

        default:
          break;
      }
    } catch (e) {
      // Silenced — une stratégie ne doit jamais planter le moteur
    }
  });

  return signals;
};
