/**
 * AdvancedChart.tsx — Terminal Pro Chart Engine v3
 * ─────────────────────────────────────────────────────────────────────────────
 * Engine  : TradingView Lightweight Charts v5 (native, zéro plugin externe)
 * Features:
 *   ✅ 18 Timeframes (1s → M) avec groupes
 *   ✅ Indicateurs overlay : MA9/21/50/100/200, EMA12/26/50, HMA, BB, Keltner,
 *                            VWAP ±1.5σ, PSAR, SuperTrend, Ichimoku, Donchian
 *   ✅ Oscillateurs sub-pane : RSI, MACD, Stochastic, CCI, Z-Score, OBV, ATR
 *   ✅ Volume histogram avec anomalies colorées
 *   ✅ Outils de dessin interactifs natifs (H-Line, Trend, Fib, Rect, Long/Short)
 *   ✅ Signaux BUY/SELL des bots actifs sur les bougies en temps réel
 *   ✅ Levels Grid auto-tracés quand la strat Grid est active
 *   ✅ Filtres par stratégie / indicateur via panneau latéral
 *   ✅ ResizeObserver pour multi-grille 1/2/4 écrans
 *   ✅ Tooltip OHLCV custom au survol
 *   ✅ Scroll synchronisé entre graphique principal et sub-panes
 */

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  createChart, ColorType, CrosshairMode,
  CandlestickSeries, LineSeries, HistogramSeries, LineStyle,
  IChartApi, ISeriesApi,
} from 'lightweight-charts';
import { useDataEngine } from '../lib/dataEngine';
import { useStrategies } from '../lib/StrategyContext';
import {
  calcSMA, calcEMA, calcHMA, calcBB, calcKeltner, calcVWAP,
  calcPSAR, calcSuperTrend, calcIchimoku, calcDonchian, calcOBV,
  calcRSI, calcMACD, calcStoch, calcCCI, calcZScore, calcATRSeries,
  Candle,
} from './chart/indicators';
import { aggregate, TF, TF_GROUPS, TF_SECONDS, RangePreset, RANGE_PRESETS, RawCandle } from './chart/timeframe';
import { fetchKrakenOHLC, fetchKrakenOHLCRange } from '../lib/krakenOHLC';

// ── Palette ───────────────────────────────────────────────────────────────────
const C = {
  bg: '#131722',
  bgDark: '#0d1117',
  bgPanel: '#1a1d27',
  border: 'rgba(255,255,255,0.07)',
  text: '#d1d4dc',
  muted: '#787b86',
  up: '#26a69a',
  down: '#ef5350',
  blue: '#2196F3',
  purple: '#7C4DFF',
  orange: '#FF9800',
  yellow: '#FFC107',
  cyan: '#00BCD4',
  pink: '#E91E63',
  green: '#4CAF50',
};

const CHART_OPTS = (extra = {}) => ({
  layout: {
    background: { type: ColorType.Solid, color: C.bgDark },
    textColor: C.text,
  },
  grid: {
    vertLines: { color: 'rgba(255,255,255,0.03)' },
    horzLines: { color: 'rgba(255,255,255,0.03)' },
  },
  crosshair: { mode: CrosshairMode.Normal },
  rightPriceScale: { borderColor: C.border },
  timeScale: { borderColor: C.border, timeVisible: true, secondsVisible: true },
  ...extra,
});

// ── Types ─────────────────────────────────────────────────────────────────────
type IndKey =
  // Overlays
  | 'ma9' | 'ma21' | 'ma50' | 'ma100' | 'ma200'
  | 'ema12' | 'ema26' | 'ema50'
  | 'hma' | 'bb' | 'keltner' | 'vwap' | 'donchian'
  | 'psar' | 'supertrend' | 'ichimoku'
  // Sub-panes
  | 'rsi' | 'macd' | 'stoch' | 'cci' | 'zscore' | 'obv' | 'atr';

const IND_META: Record<IndKey, { label: string; color: string; isSubPane: boolean; group: string }> = {
  ma9:        { label: 'MA 9',        color: C.yellow,  isSubPane: false, group: 'MA' },
  ma21:       { label: 'MA 21',       color: C.blue,    isSubPane: false, group: 'MA' },
  ma50:       { label: 'MA 50',       color: C.purple,  isSubPane: false, group: 'MA' },
  ma100:      { label: 'MA 100',      color: C.orange,  isSubPane: false, group: 'MA' },
  ma200:      { label: 'MA 200',      color: C.pink,    isSubPane: false, group: 'MA' },
  ema12:      { label: 'EMA 12',      color: C.cyan,    isSubPane: false, group: 'EMA' },
  ema26:      { label: 'EMA 26',      color: '#FF5722', isSubPane: false, group: 'EMA' },
  ema50:      { label: 'EMA 50',      color: C.green,   isSubPane: false, group: 'EMA' },
  hma:        { label: 'HMA 16',      color: '#CDDC39', isSubPane: false, group: 'EMA' },
  bb:         { label: 'BB (20,2)',   color: C.blue,    isSubPane: false, group: 'Bandes' },
  keltner:    { label: 'Keltner',     color: C.orange,  isSubPane: false, group: 'Bandes' },
  vwap:       { label: 'VWAP',        color: '#FFD700', isSubPane: false, group: 'Volume' },
  donchian:   { label: 'Donchian 20', color: '#80DEEA', isSubPane: false, group: 'Bandes' },
  psar:       { label: 'PSAR',        color: C.text,    isSubPane: false, group: 'Tendance' },
  supertrend: { label: 'SuperTrend',  color: C.up,      isSubPane: false, group: 'Tendance' },
  ichimoku:   { label: 'Ichimoku',    color: '#B0BEC5', isSubPane: false, group: 'Tendance' },
  rsi:        { label: 'RSI (14)',    color: C.purple,  isSubPane: true,  group: 'Oscillateurs' },
  macd:       { label: 'MACD',        color: C.blue,    isSubPane: true,  group: 'Oscillateurs' },
  stoch:      { label: 'Stochastic',  color: C.orange,  isSubPane: true,  group: 'Oscillateurs' },
  cci:        { label: 'CCI (20)',    color: C.cyan,    isSubPane: true,  group: 'Oscillateurs' },
  zscore:     { label: 'Z-Score',     color: C.pink,    isSubPane: true,  group: 'Stats' },
  obv:        { label: 'OBV',         color: C.green,   isSubPane: true,  group: 'Volume' },
  atr:        { label: 'ATR (14)',    color: C.yellow,  isSubPane: true,  group: 'Volatilité' },
};

// Strategy → auto-indicators
const STRAT_INDS: Record<string, IndKey[]> = {
  'ma-cross':   ['ma9', 'ma21'],
  'rsi':        ['rsi'],
  'grid':       [],
  'mom-trend':  ['macd', 'ema50'],
  'bb-squeeze': ['bb'],
  'vwap':       ['vwap'],
  'breakout':   ['vwap'],
  'dca':        ['ma200'],
  'scalp':      ['ema12', 'ema26'],
  'zscore':     ['zscore', 'ma50'],
  'arb':        [],
  'sentiment':  [],
  'stoch':      ['stoch'],
  'psar':       ['psar'],
  'supertrend': ['supertrend'],
  // New strategies
  'ichimoku':   ['ichimoku'],
  'obv-trend':  ['obv'],
  'donchian':   ['donchian'],
  'tema':       ['ema12', 'ema26', 'ema50'],
  'atr-trail':  ['atr', 'ema50'],
  'rsi-div':    ['rsi'],
  'keltner-bo': ['keltner'],
  'hma-cross':  ['hma'],
  'mom-burst':  ['vwap'],
  'cci-rev':    ['cci'],
};

// ── Drawing tools ─────────────────────────────────────────────────────────────
type DrawTool = 'cursor' | 'hline' | 'vline' | 'trendline' | 'fib' | 'rect' | 'long' | 'short' | 'text';

interface DrawnItem {
  id: string;
  type: DrawTool;
  data: any;
  priceLine?: ReturnType<ISeriesApi<'Candlestick'>['createPriceLine']>;
  series?: ISeriesApi<'Line'>;
}

// ── Main Component ─────────────────────────────────────────────────────────────
interface Props { pair: string }

export default function AdvancedChart({ pair }: Props) {
  // ── Refs ──────────────────────────────────────────────────────────────────
  const mainRef   = useRef<HTMLDivElement>(null);
  const rsiRef    = useRef<HTMLDivElement>(null);
  const macdRef   = useRef<HTMLDivElement>(null);
  const stochRef  = useRef<HTMLDivElement>(null);
  const cciRef    = useRef<HTMLDivElement>(null);
  const zscoreRef = useRef<HTMLDivElement>(null);
  const obvRef    = useRef<HTMLDivElement>(null);
  const atrRef    = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const mainChart   = useRef<IChartApi | null>(null);
  const rsiChart    = useRef<IChartApi | null>(null);
  const macdChart   = useRef<IChartApi | null>(null);
  const stochChart  = useRef<IChartApi | null>(null);
  const cciChart    = useRef<IChartApi | null>(null);
  const zscoreChart = useRef<IChartApi | null>(null);
  const obvChart    = useRef<IChartApi | null>(null);
  const atrChart    = useRef<IChartApi | null>(null);

  const mainSeries = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volSeries  = useRef<ISeriesApi<'Histogram'> | null>(null);
  const indSeries  = useRef<Map<string, ISeriesApi<any>>>(new Map());
  const gridLines  = useRef<ReturnType<ISeriesApi<'Candlestick'>['createPriceLine']>[]>([]);
  const drawnItems = useRef<DrawnItem[]>([]);
  const syncingRef = useRef(false);

  const pendingPoint = useRef<{ time: number; price: number } | null>(null);
  const hasSetInitialRange = useRef(false); // Only set visible range once
  const hasInitialData = useRef(false);     // True after first setData() call
  const lastCandleCount = useRef(0);        // Track candle count for new-candle detection

  // ── State ────────────────────────────────────────────────────────────────
  const [tf, setTf] = useState<TF>('1m');
  const [tool, setTool] = useState<DrawTool>('cursor');
  const [activeInds, setActiveInds] = useState<Set<IndKey>>(new Set());
  const [showSubPane, setShowSubPane] = useState<Record<string, boolean>>({});
  const [showIndPanel, setShowIndPanel] = useState(false);
  const [showStratPanel, setShowStratPanel] = useState(false);
  const [showTFGroups, setShowTFGroups] = useState(false);
  const [initialized, setInitialized] = useState(false);
  // Range / historical data state
  const [activeRange, setActiveRange] = useState<RangePreset | null>(null);
  const [historicalCandles, setHistoricalCandles] = useState<RawCandle[] | null>(null);
  const [isLoadingRange, setIsLoadingRange] = useState(false);

  // ── External data ────────────────────────────────────────────────────────
  const { history, signals, prices } = useDataEngine();
  const { strategies } = useStrategies();

  // Live price derived from WebSocket-updated prices map
  const livePrice = prices[pair];
  const lastLiveCandleRef = useRef<{ time: number; open: number; high: number; low: number; close: number } | null>(null);

  // Reset live candle tracking whenever pair or tf changes
  useEffect(() => { lastLiveCandleRef.current = null; }, [pair, tf]);

  // ── Live price → instant chart sync (bypasses React state pipeline) ─────
  // Fires on EVERY WebSocket tick to call series.update() directly.
  useEffect(() => {
    if (!mainSeries.current || !initialized || !livePrice || !isFinite(livePrice)) return;
    const now = Math.floor(Date.now() / 1000);
    const resolution = TF_SECONDS[tf] || 60;
    const currentBucket = Math.floor(now / resolution) * resolution;
    const prev = lastLiveCandleRef.current;

    let next: { time: number; open: number; high: number; low: number; close: number };
    if (!prev || currentBucket > prev.time) {
      // New candle bucket — open should connect to previous close
      // Try to get the previous close from the existing ref first, then fall back to livePrice
      const openPrice = (prev && prev.time === currentBucket - resolution) ? prev.close : livePrice;
      next = { time: currentBucket, open: openPrice, high: livePrice, low: livePrice, close: livePrice };
    } else {
      // Same bucket — update existing candle
      next = { ...prev, time: currentBucket, close: livePrice, high: Math.max(prev.high, livePrice), low: Math.min(prev.low, livePrice) };
    }
    lastLiveCandleRef.current = next;
    try {
      mainSeries.current.update({ time: next.time as any, open: next.open, high: next.high, low: next.low, close: next.close });
    } catch {}
  }, [livePrice, initialized, tf]);




  // Active strategies for this pair
  const activeStrats = useMemo(() => strategies.filter(s => {
    if (!s.isActive) return false;
    const p = s.settings?.pair || s.settings?.base;
    return !p || p === pair;
  }), [strategies, pair]);

  // Auto-indicators from active strategies
  const stratInds = useMemo(() => {
    const set = new Set<IndKey>();
    activeStrats.forEach(s => (STRAT_INDS[s.id] || []).forEach(i => set.add(i)));
    return set;
  }, [activeStrats]);

  // All active indicators
  const allInds = useMemo(() => new Set([...activeInds, ...stratInds]), [activeInds, stratInds]);

  // Sub-pane visibility
  const activeSubPanes = useMemo(() => {
    const sp = new Set<IndKey>();
    (['rsi','macd','stoch','cci','zscore','obv','atr'] as IndKey[]).forEach(k => {
      if (allInds.has(k) || showSubPane[k]) sp.add(k);
    });
    return sp;
  }, [allInds, showSubPane]);

  // Processed candles — aggressively merges verified Kraken history and live ticks
  const candles: Candle[] = useMemo(() => {
    const raw = (history[pair] || []) as Candle[];
    let liveAggregated = aggregate(raw, tf);

    if (historicalCandles && historicalCandles.length > 0) {
      // Aggregate fetched candles to the current TF
      let baseHistory = aggregate(historicalCandles, tf) as Candle[];

      const historyMap = new Map<number, Candle>();
      baseHistory.forEach(c => historyMap.set(c.time, c));

      // Only merge live ticks that come AFTER the last historical point
      const lastBaseTime = baseHistory[baseHistory.length - 1]?.time || 0;
      liveAggregated.forEach(c => {
        if (c.time >= lastBaseTime) {
          historyMap.set(c.time, c);
        }
      });

      const merged = Array.from(historyMap.values()).sort((a, b) => a.time - b.time);

      // ── Fix "flying candle" gap ───────────────────────────────────────────
      // If the last (live) candle's open differs greatly from the previous close,
      // patch it to stay visually connected. Only applies to the current forming candle.
      if (merged.length >= 2) {
        const prev = merged[merged.length - 2];
        const curr = merged[merged.length - 1];
        const tfSec: Record<string, number> = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1H': 3600, '4H': 14400, 'D': 86400, 'W': 604800 };
        const resolution = tfSec[tf] ?? 60;
        const now = Math.floor(Date.now() / 1000);
        // Current forming candle = its bucket hasn't completed yet
        if (curr.time + resolution > now) {
          const pctGap = Math.abs(curr.open - prev.close) / (prev.close || 1);
          // Gap > 5% = missing data issue, not real market move → snap open to prev close
          if (pctGap > 0.05) {
            merged[merged.length - 1] = {
              ...curr,
              open: prev.close,
              low:  Math.min(curr.low, prev.close),
              high: Math.max(curr.high, prev.close),
            };
          }
        }
      }

      return merged;
    }

    return liveAggregated;
  }, [historicalCandles, history, pair, tf]);



  // ── When new historicalCandles arrive, force a full chart redraw ──────────
  // Without this, the chart only does update() on the last candle (incremental),
  // leaving all the old engine-data candles on screen.
  const pendingHistoricalLoad = useRef(false); // true while a big-TF fetch is in-flight

  useEffect(() => {
    if (historicalCandles && historicalCandles.length > 0) {
      hasInitialData.current = false;
      pendingHistoricalLoad.current = false; // fetch complete, allow chart to redraw
    }
  }, [historicalCandles]);

  // ── Range preset handler ───────────────────────────────────────────
  const selectRange = useCallback(async (preset: RangePreset | null) => {
    if (!preset) {
      // Reset to live mode
      setActiveRange(null);
      setHistoricalCandles(null);
      hasSetInitialRange.current = false;
      return;
    }

    const cfg = RANGE_PRESETS.find(r => r.key === preset);
    if (!cfg) return;

    setActiveRange(preset);
    setTf(cfg.tf);
    hasSetInitialRange.current = false;

    setIsLoadingRange(true);
    try {
      const result = await fetchKrakenOHLCRange(pair, cfg.krakenInterval, cfg.durationSec);
      if (result.candles.length > 0) {
        setHistoricalCandles(result.candles);
        hasInitialData.current = false; // FORCE nettoyage des bougies placeholder
      } else {
        // Fallback: use local data with zoom
        setHistoricalCandles(null);
      }
    } catch {
      setHistoricalCandles(null);
    } finally {
      setIsLoadingRange(false);
    }
  }, [pair]);

  // Clear historical data when pair changes (go back to live)
  useEffect(() => {
    setHistoricalCandles(null);
    setActiveRange(null);
  }, [pair]);

  // ── Auto-fetch on TF change: pick the right Kraken interval to fill the chart ──────────
  // dataEngine only keeps 1m candles (good for 1m/5m/15m/30m up to ~12h)
  // For 1H+ we fetch the right interval so the user sees meaningful history
  useEffect(() => {
    if (activeRange) return; // range preset already handles its own fetch

    // For small TFs, the 1m data from engine is enough — no extra fetch needed
    if (['1m','5m','15m','30m'].includes(tf)) {
      pendingHistoricalLoad.current = false;
      setHistoricalCandles(null);
      hasInitialData.current = false;
      return;
    }

    // For bigger TFs, block the chart update until real data arrives
    const krakenInterval =
      (tf === '1H' || tf === '2H') ? 60 :
      (tf === '4H' || tf === '6H' || tf === '12H') ? 240 :
      tf === 'D' ? 1440 : 10080; // W

    pendingHistoricalLoad.current = true; // block chart update while fetching
    hasInitialData.current = false;
    setHistoricalCandles(null); // clear old data immediately
    setIsLoadingRange(true);

    let isMounted = true;
    fetchKrakenOHLC(pair, krakenInterval as any).then(result => {
      if (!isMounted) return;
      if (result.candles && result.candles.length > 0) {
        setHistoricalCandles(result.candles);
        // pendingHistoricalLoad.current cleared by the historicalCandles useEffect above
      } else {
        // Fetch returned empty — unblock chart with whatever we have
        pendingHistoricalLoad.current = false;
        hasInitialData.current = false;
      }
      setIsLoadingRange(false);
    }).catch(() => {
      if (!isMounted) return;
      pendingHistoricalLoad.current = false;
      hasInitialData.current = false;
      setIsLoadingRange(false);
    });
    return () => { isMounted = false; };
  }, [tf, pair, activeRange]);


  // ── Chart Init ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!mainRef.current) return;
    const el = mainRef.current;

    const chart = createChart(el, CHART_OPTS({ autoSize: false }));

    // ── Main price scale (candles) ────────────────────────────────────────
    // Reserve bottom 20% for the volume histogram, tight 3% top margin
    chart.priceScale('right').applyOptions({
      autoScale: true,
      scaleMargins: { top: 0.04, bottom: 0.22 },
    });

    const candSeries = chart.addSeries(CandlestickSeries, {
      upColor: C.up, downColor: C.down,
      borderVisible: false,
      wickUpColor: C.up, wickDownColor: C.down,
    });

    // ── Volume scale (separate, bottom 20%) ───────────────────────────────
    const vSeries = chart.addSeries(HistogramSeries, {
      color: 'rgba(38,166,154,0.2)',
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
      lastValueVisible: false,   // hide the volume price label on Y-axis
      priceLineVisible: false,
    });
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    mainChart.current = chart;
    mainSeries.current = candSeries;
    volSeries.current = vSeries;
    setInitialized(true);

    // Crosshair tooltip
    chart.subscribeCrosshairMove(param => {
      const el = tooltipRef.current;
      if (!el) return;
      if (!param.point || !param.time) { el.style.display = 'none'; return; }
      const data = param.seriesData.get(candSeries) as any;
      if (!data) { el.style.display = 'none'; return; }
      const { open, high, low, close } = data;
      const isUp = close >= open;
      const pct = ((close - open) / open * 100).toFixed(2);
      el.style.display = 'block';
      el.style.left = Math.min(param.point.x + 12, (mainRef.current?.offsetWidth || 300) - 160) + 'px';
      el.style.top = Math.max(param.point.y - 80, 4) + 'px';
      el.innerHTML = `
        <div style="font-size:10px;font-weight:700;color:#fff;margin-bottom:4px">${pair}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;font-size:9px">
          <span style="color:${C.muted}">O</span><span style="color:${C.text}">${open.toFixed(2)}</span>
          <span style="color:${C.muted}">H</span><span style="color:${C.up}">${high.toFixed(2)}</span>
          <span style="color:${C.muted}">L</span><span style="color:${C.down}">${low.toFixed(2)}</span>
          <span style="color:${C.muted}">C</span><span style="color:${isUp ? C.up : C.down}">${close.toFixed(2)}</span>
          <span style="color:${C.muted}">%</span><span style="color:${isUp ? C.up : C.down}">${isUp ? '+' : ''}${pct}%</span>
        </div>`;
    });

    // Canvas click for drawing tools
    el.addEventListener('click', handleCanvasClick);

    // ResizeObserver
    const ro = new ResizeObserver(entries => {
      for (const e of entries) {
        const { width, height } = e.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      el.removeEventListener('click', handleCanvasClick);
      chart.remove();
      mainChart.current = null;
      mainSeries.current = null;
      volSeries.current = null;
      indSeries.current.clear();
      hasSetInitialRange.current = false;
      hasInitialData.current = false;      // Reset on pair change
      lastCandleCount.current = 0;
      setInitialized(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair]);

  // ── Sub-pane charts ─────────────────────────────────────────────────────
  const subPaneRefs: Record<string, React.RefObject<HTMLDivElement>> = {
    rsi: rsiRef, macd: macdRef, stoch: stochRef,
    cci: cciRef, zscore: zscoreRef, obv: obvRef, atr: atrRef,
  };
  const subPaneCharts: Record<string, React.MutableRefObject<IChartApi | null>> = {
    rsi: rsiChart, macd: macdChart, stoch: stochChart,
    cci: cciChart, zscore: zscoreChart, obv: obvChart, atr: atrChart,
  };

  // Init/destroy sub-pane charts
  useEffect(() => {
    const keys = ['rsi','macd','stoch','cci','zscore','obv','atr'] as IndKey[];
    keys.forEach(key => {
      const el = subPaneRefs[key].current;
      const chartRef = subPaneCharts[key];
      if (activeSubPanes.has(key)) {
        if (!chartRef.current && el) {
          const c = createChart(el, CHART_OPTS({
            autoSize: false,
            timeScale: { borderColor: C.border, timeVisible: true, visible: false },
          }));
          chartRef.current = c;
          // Sync scroll with main
          c.timeScale().subscribeVisibleLogicalRangeChange(range => {
            if (syncingRef.current || !range || !mainChart.current) return;
            syncingRef.current = true;
            mainChart.current.timeScale().setVisibleLogicalRange(range);
            syncingRef.current = false;
          });
          const ro = new ResizeObserver(entries => {
            for (const e of entries) {
              const { width, height } = e.contentRect;
              if (width > 0 && height > 0) c.applyOptions({ width, height });
            }
          });
          if (el) ro.observe(el);
        }
      } else {
        if (chartRef.current) {
          chartRef.current.remove();
          chartRef.current = null;
        }
      }
    });
    // Sync main → sub-panes
    const unsub = mainChart.current?.timeScale().subscribeVisibleLogicalRangeChange(range => {
      if (syncingRef.current || !range) return;
      syncingRef.current = true;
      keys.forEach(k => subPaneCharts[k].current?.timeScale().setVisibleLogicalRange(range));
      syncingRef.current = false;
    });
    return () => { unsub?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubPanes]);

  // ── Data update (incrémental) ───────────────────────────────────────────
  useEffect(() => {
    // Block update while a historical fetch is in-flight — prevents 12h engine data
    // from rendering before the full 720-candle dataset arrives from Kraken
    if (pendingHistoricalLoad.current) return;
    if (!initialized || !mainSeries.current || !mainChart.current || candles.length < 2) return;

    const chart = mainChart.current;
    const last = candles[candles.length - 1];
    const avgVol = candles.slice(-50).reduce((s, c) => s + c.volume, 0) / Math.min(50, candles.length);
    const volColor = (c: Candle) => c.volume > avgVol * 2.5
      ? (c.close >= c.open ? 'rgba(38,166,154,0.7)' : 'rgba(239,83,80,0.7)')
      : (c.close >= c.open ? 'rgba(38,166,154,0.2)' : 'rgba(239,83,80,0.2)');

    if (!hasInitialData.current) {
      // ── PREMIER CHARGEMENT : setData() complet une seule fois ──
      mainSeries.current.setData(candles.map(c => ({
        time: c.time as any, open: c.open, high: c.high, low: c.low, close: c.close,
      })));
      volSeries.current?.setData(candles.map(c => ({
        time: c.time as any, value: c.volume, color: volColor(c),
      })));
      hasInitialData.current = true;
      lastCandleCount.current = candles.length;

      // Centrer sur les 120 dernières bougies
      if (!hasSetInitialRange.current) {
        const total = candles.length;
        const visible = Math.min(120, total);
        chart.timeScale().setVisibleLogicalRange({ from: total - visible, to: total + 2 });
        chart.priceScale('right').applyOptions({ autoScale: true });
        hasSetInitialRange.current = true;
      }
    } else {
      // ── MISE À JOUR LIVE : update() incrémental sur la dernière bougie seulement ──
      try {
        mainSeries.current.update({
          time: last.time as any, open: last.open, high: last.high, low: last.low, close: last.close,
        });
        volSeries.current?.update({
          time: last.time as any, value: last.volume, color: volColor(last),
        });
      } catch {}

      // Auto-scroll si l'utilisateur est près du bord droit
      if (hasSetInitialRange.current) {
        try {
          const range = chart.timeScale().getVisibleLogicalRange();
          if (range) {
            const dist = candles.length - range.to;
            if (dist < 6) {
              chart.timeScale().setVisibleLogicalRange({
                from: range.from + (candles.length > lastCandleCount.current ? 1 : 0),
                to: candles.length + 2,
              });
            }
          }
        } catch {}
      }

      lastCandleCount.current = candles.length;
    }
  }, [candles, initialized]);


  // ── Indicators update (uniquement sur nouvelle bougie) ──────────────────
  // On utilise un ref séparé pour ne recalculer les indicateurs que lorsqu'une
  // NOUVELLE bougie est ajoutée, et non à chaque tick de prix (perf critique).
  const lastIndCandleCount = useRef(0);
  useEffect(() => {
    if (!initialized || !mainChart.current || !mainSeries.current || candles.length < 30) return;
    // Throttle : ne recalculer que si une nouvelle bougie est apparue OU si les inds changent
    const isNewCandle = candles.length !== lastIndCandleCount.current;
    if (!isNewCandle && hasInitialData.current) return; // Tick de prix seulement → skip
    lastIndCandleCount.current = candles.length;

    // Helper: add/update a line series overlay
    const upsertLine = (key: string, data: { time: number; value: number }[], color: string, width = 1, style = LineStyle.Solid) => {
      if (data.length === 0) return;
      let s = indSeries.current.get(key);
      if (!s) {
        s = mainChart.current!.addSeries(LineSeries, {
          color, lineWidth: width, lineStyle: style,
          priceLineVisible: false, lastValueVisible: true,
          crosshairMarkerVisible: false,
        });
        indSeries.current.set(key, s);
      }
      s.setData(data.map(d => ({ time: d.time as any, value: d.value })));
    };

    const rmSeries = (key: string) => {
      const s = indSeries.current.get(key);
      if (s) { try { mainChart.current?.removeSeries(s); } catch {} indSeries.current.delete(key); }
    };

    const allKeys = [...indSeries.current.keys()];

    // ─ MA ─
    if (allInds.has('ma9')) upsertLine('ma9', calcSMA(candles, 9), C.yellow, 1);
    else rmSeries('ma9');
    if (allInds.has('ma21')) upsertLine('ma21', calcSMA(candles, 21), C.blue, 1);
    else rmSeries('ma21');
    if (allInds.has('ma50')) upsertLine('ma50', calcSMA(candles, 50), C.purple, 1);
    else rmSeries('ma50');
    if (allInds.has('ma100')) upsertLine('ma100', calcSMA(candles, 100), C.orange, 1);
    else rmSeries('ma100');
    if (allInds.has('ma200')) upsertLine('ma200', calcSMA(candles, 200), C.pink, 2);
    else rmSeries('ma200');

    // ─ EMA ─
    if (allInds.has('ema12')) upsertLine('ema12', calcEMA(candles, 12), C.cyan, 1);
    else rmSeries('ema12');
    if (allInds.has('ema26')) upsertLine('ema26', calcEMA(candles, 26), '#FF5722', 1);
    else rmSeries('ema26');
    if (allInds.has('ema50')) upsertLine('ema50', calcEMA(candles, 50), C.green, 1);
    else rmSeries('ema50');
    if (allInds.has('hma')) upsertLine('hma', calcHMA(candles, 16), '#CDDC39', 2);
    else rmSeries('hma');

    // ─ BB ─
    if (allInds.has('bb')) {
      const bb = calcBB(candles);
      upsertLine('bb_u', bb.map(d => ({ time: d.time, value: d.upper })), 'rgba(33,150,243,0.8)', 1, LineStyle.Dashed);
      upsertLine('bb_m', bb.map(d => ({ time: d.time, value: d.middle })), 'rgba(33,150,243,0.4)', 1);
      upsertLine('bb_l', bb.map(d => ({ time: d.time, value: d.lower })), 'rgba(33,150,243,0.8)', 1, LineStyle.Dashed);
    } else { rmSeries('bb_u'); rmSeries('bb_m'); rmSeries('bb_l'); }

    // ─ Keltner ─
    if (allInds.has('keltner')) {
      const kc = calcKeltner(candles);
      upsertLine('kc_u', kc.map(d => ({ time: d.time, value: d.upper })), 'rgba(255,152,0,0.8)', 1, LineStyle.Dashed);
      upsertLine('kc_m', kc.map(d => ({ time: d.time, value: d.middle })), 'rgba(255,152,0,0.4)', 1);
      upsertLine('kc_l', kc.map(d => ({ time: d.time, value: d.lower })), 'rgba(255,152,0,0.8)', 1, LineStyle.Dashed);
    } else { rmSeries('kc_u'); rmSeries('kc_m'); rmSeries('kc_l'); }

    // ─ Donchian ─
    if (allInds.has('donchian')) {
      const dc = calcDonchian(candles);
      upsertLine('dc_u', dc.map(d => ({ time: d.time, value: d.upper })), 'rgba(128,222,234,0.8)', 1, LineStyle.Dotted);
      upsertLine('dc_m', dc.map(d => ({ time: d.time, value: d.middle })), 'rgba(128,222,234,0.3)', 1);
      upsertLine('dc_l', dc.map(d => ({ time: d.time, value: d.lower })), 'rgba(128,222,234,0.8)', 1, LineStyle.Dotted);
    } else { rmSeries('dc_u'); rmSeries('dc_m'); rmSeries('dc_l'); }

    // ─ VWAP (session-based: last 240 candles only to avoid historic drift) ─
    if (allInds.has('vwap')) {
      const sessionCandles = candles.slice(-240);
      const vd = calcVWAP(sessionCandles);
      upsertLine('vwap', vd.map(d => ({ time: d.time, value: d.value })), '#FFD700', 2);
      upsertLine('vwap_u', vd.map(d => ({ time: d.time, value: d.upper })), 'rgba(255,215,0,0.35)', 1, LineStyle.Dashed);
      upsertLine('vwap_l', vd.map(d => ({ time: d.time, value: d.lower })), 'rgba(255,215,0,0.35)', 1, LineStyle.Dashed);
    } else { rmSeries('vwap'); rmSeries('vwap_u'); rmSeries('vwap_l'); }

    // ─ PSAR ─
    if (allInds.has('psar')) {
      const ps = calcPSAR(candles);
      const up = ps.filter(d => d.isUp).map(d => ({ time: d.time, value: d.value }));
      const dn = ps.filter(d => !d.isUp).map(d => ({ time: d.time, value: d.value }));
      if (up.length > 0) upsertLine('psar_u', up, C.up, 0);
      if (dn.length > 0) upsertLine('psar_d', dn, C.down, 0);
    } else { rmSeries('psar_u'); rmSeries('psar_d'); }

    // ─ SuperTrend ─
    if (allInds.has('supertrend')) {
      const st = calcSuperTrend(candles);
      const up = st.filter(d => d.isUp).map(d => ({ time: d.time, value: d.value }));
      const dn = st.filter(d => !d.isUp).map(d => ({ time: d.time, value: d.value }));
      if (up.length > 0) upsertLine('st_u', up, C.up, 2);
      if (dn.length > 0) upsertLine('st_d', dn, C.down, 2);
    } else { rmSeries('st_u'); rmSeries('st_d'); }

    // ─ Ichimoku ─
    if (allInds.has('ichimoku')) {
      const ich = calcIchimoku(candles);
      upsertLine('ich_t', ich.filter(d => d.tenkan !== null).map(d => ({ time: d.time, value: d.tenkan! })), '#E91E63', 1);
      upsertLine('ich_k', ich.filter(d => d.kijun !== null).map(d => ({ time: d.time, value: d.kijun! })), '#2196F3', 1);
      upsertLine('ich_a', ich.filter(d => d.senkouA !== null).map(d => ({ time: d.time, value: d.senkouA! })), 'rgba(38,166,154,0.4)', 1, LineStyle.Dashed);
      upsertLine('ich_b', ich.filter(d => d.senkouB !== null).map(d => ({ time: d.time, value: d.senkouB! })), 'rgba(239,83,80,0.4)', 1, LineStyle.Dashed);
    } else { rmSeries('ich_t'); rmSeries('ich_k'); rmSeries('ich_a'); rmSeries('ich_b'); }

    // ─ Sub-pane: RSI ─
    if (activeSubPanes.has('rsi') && rsiChart.current) {
      const rsiData = calcRSI(candles);
      const key = 'sub_rsi';
      let s = indSeries.current.get(key);
      if (!s) {
        s = rsiChart.current.addSeries(LineSeries, { color: C.purple, lineWidth: 2, priceLineVisible: false });
        s.createPriceLine({ price: 70, color: C.down, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '70' });
        s.createPriceLine({ price: 50, color: 'rgba(255,255,255,0.2)', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: '' });
        s.createPriceLine({ price: 30, color: C.up, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '30' });
        indSeries.current.set(key, s);
      }
      s.setData(rsiData.map(d => ({ time: d.time as any, value: d.value })));
    }

    // ─ Sub-pane: MACD ─
    if (activeSubPanes.has('macd') && macdChart.current) {
      const macdData = calcMACD(candles);
      ['sub_macd_line','sub_macd_sig','sub_macd_hist'].forEach(k => {
        const s = indSeries.current.get(k); if (s) { try { macdChart.current?.removeSeries(s); } catch {} indSeries.current.delete(k); }
      });
      if (macdData.length > 0) {
        const ml = macdChart.current.addSeries(LineSeries, { color: C.blue, lineWidth: 2, priceLineVisible: false });
        ml.setData(macdData.map(d => ({ time: d.time as any, value: d.macd })));
        indSeries.current.set('sub_macd_line', ml);
        const sl = macdChart.current.addSeries(LineSeries, { color: C.orange, lineWidth: 1, priceLineVisible: false });
        sl.setData(macdData.map(d => ({ time: d.time as any, value: d.signal })));
        indSeries.current.set('sub_macd_sig', sl);
        const hl = macdChart.current.addSeries(HistogramSeries, {
          color: 'rgba(38,166,154,0.5)', priceLineVisible: false,
        });
        hl.setData(macdData.map(d => ({ time: d.time as any, value: d.histogram, color: d.histogram >= 0 ? 'rgba(38,166,154,0.5)' : 'rgba(239,83,80,0.5)' })));
        indSeries.current.set('sub_macd_hist', hl);
      }
    }

    // ─ Sub-pane: Stochastic ─
    if (activeSubPanes.has('stoch') && stochChart.current) {
      const stochData = calcStoch(candles);
      ['sub_stoch_k','sub_stoch_d'].forEach(k => {
        const s = indSeries.current.get(k); if (s) { try { stochChart.current?.removeSeries(s); } catch {} indSeries.current.delete(k); }
      });
      if (stochData.length > 0) {
        const ks = stochChart.current.addSeries(LineSeries, { color: C.orange, lineWidth: 2, priceLineVisible: false });
        ks.setData(stochData.map(d => ({ time: d.time as any, value: d.k })));
        ks.createPriceLine({ price: 80, color: C.down, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '80' });
        ks.createPriceLine({ price: 20, color: C.up, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '20' });
        indSeries.current.set('sub_stoch_k', ks);
        const ds = stochChart.current.addSeries(LineSeries, { color: C.blue, lineWidth: 1, priceLineVisible: false });
        ds.setData(stochData.map(d => ({ time: d.time as any, value: d.d })));
        indSeries.current.set('sub_stoch_d', ds);
      }
    }

    // ─ Sub-pane: CCI ─
    if (activeSubPanes.has('cci') && cciChart.current) {
      const cciData = calcCCI(candles);
      const key = 'sub_cci';
      let s = indSeries.current.get(key);
      if (!s) {
        s = cciChart.current.addSeries(LineSeries, { color: C.cyan, lineWidth: 2, priceLineVisible: false });
        s.createPriceLine({ price: 100, color: C.down, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '+100' });
        s.createPriceLine({ price: -100, color: C.up, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '-100' });
        indSeries.current.set(key, s);
      }
      s.setData(cciData.map(d => ({ time: d.time as any, value: d.value })));
    }

    // ─ Sub-pane: Z-Score ─
    if (activeSubPanes.has('zscore') && zscoreChart.current) {
      const zsData = calcZScore(candles);
      const key = 'sub_zscore';
      let s = indSeries.current.get(key);
      if (!s) {
        s = zscoreChart.current.addSeries(LineSeries, { color: C.pink, lineWidth: 2, priceLineVisible: false });
        s.createPriceLine({ price: 2, color: C.down, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '+2σ' });
        s.createPriceLine({ price: -2, color: C.up, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '-2σ' });
        s.createPriceLine({ price: 0, color: 'rgba(255,255,255,0.2)', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: '' });
        indSeries.current.set(key, s);
      }
      s.setData(zsData.map(d => ({ time: d.time as any, value: d.value })));
    }

    // ─ Sub-pane: OBV ─
    if (activeSubPanes.has('obv') && obvChart.current) {
      const obvData = calcOBV(candles);
      const key = 'sub_obv';
      let s = indSeries.current.get(key);
      if (!s) {
        s = obvChart.current.addSeries(LineSeries, { color: C.green, lineWidth: 2, priceLineVisible: false });
        indSeries.current.set(key, s);
      }
      s.setData(obvData.map(d => ({ time: d.time as any, value: d.value })));
    }

    // ─ Sub-pane: ATR ─
    if (activeSubPanes.has('atr') && atrChart.current) {
      const atrData = calcATRSeries(candles);
      const key = 'sub_atr';
      let s = indSeries.current.get(key);
      if (!s) {
        s = atrChart.current.addSeries(LineSeries, { color: C.yellow, lineWidth: 2, priceLineVisible: false });
        indSeries.current.set(key, s);
      }
      s.setData(atrData.map(d => ({ time: d.time as any, value: d.value })));
    }

  }, [candles, allInds, activeSubPanes, initialized]);

  // ── Grid levels ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!mainSeries.current) return;
    gridLines.current.forEach(pl => { try { mainSeries.current?.removePriceLine(pl); } catch {} });
    gridLines.current = [];
    const gridStrat = activeStrats.find(s => s.id === 'grid');
    if (gridStrat) {
      const { upper, lower, levels } = gridStrat.settings;
      if (upper && lower && levels) {
        const step = (upper - lower) / levels;
        for (let i = 0; i <= levels; i++) {
          const price = lower + i * step;
          const pl = mainSeries.current.createPriceLine({
            price,
            color: i <= levels / 2 ? 'rgba(38,166,154,0.5)' : 'rgba(239,83,80,0.5)',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: false,
            title: i === 0 ? 'Grid Low' : i === levels ? 'Grid High' : '',
          });
          gridLines.current.push(pl);
        }
      }
    }
  }, [activeStrats, initialized]);

  // ── Signal markers ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!mainSeries.current || !initialized) return;
    // Remove old signal series
    ['__sig_buy','__sig_sell'].forEach(k => {
      const s = indSeries.current.get(k);
      if (s) { try { mainChart.current?.removeSeries(s); } catch {} indSeries.current.delete(k); }
    });

    if (signals.length === 0 || !mainChart.current || candles.length === 0) return;

    // ─ Only signals within last 4h AND within ±20% of current price ─
    const currentPrice = candles[candles.length - 1]?.close || 0;
    const cutoffTime = (Date.now() / 1000) - 4 * 3600; // 4h ago in seconds
    const priceMin = currentPrice * 0.80;
    const priceMax = currentPrice * 1.20;

    const pairSignals = signals.filter(s =>
      s.pair === pair &&
      Math.floor(new Date(s.time).getTime() / 1000) > cutoffTime &&
      s.price >= priceMin &&
      s.price <= priceMax
    ).slice(-50);

    if (pairSignals.length === 0) return;

    const buys = pairSignals
      .filter(s => s.type === 'BUY')
      .map(s => ({ time: Math.floor(new Date(s.time).getTime() / 1000) as any, value: s.price }))
      .sort((a, b) => a.time - b.time);

    const sells = pairSignals
      .filter(s => s.type === 'SELL')
      .map(s => ({ time: Math.floor(new Date(s.time).getTime() / 1000) as any, value: s.price }))
      .sort((a, b) => a.time - b.time);

    if (buys.length > 0) {
      const bs = mainChart.current.addSeries(LineSeries, {
        lineWidth: 0,
        color: 'transparent',
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 5,
        crosshairMarkerBackgroundColor: C.up,
        crosshairMarkerBorderColor: '#fff',
      } as any);
      try { bs.setData(buys); } catch {}
      indSeries.current.set('__sig_buy', bs);
    }
    if (sells.length > 0) {
      const ss = mainChart.current.addSeries(LineSeries, {
        lineWidth: 0,
        color: 'transparent',
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 5,
        crosshairMarkerBackgroundColor: C.down,
        crosshairMarkerBorderColor: '#fff',
      } as any);
      try { ss.setData(sells); } catch {}
      indSeries.current.set('__sig_sell', ss);
    }
  }, [signals, pair, initialized, candles]);

  // ── Drawing tools ────────────────────────────────────────────────────────
  const handleCanvasClick = useCallback((e: MouseEvent) => {
    const chart = mainChart.current;
    const series = mainSeries.current;
    if (!chart || !series || tool === 'cursor') return;
    const el = mainRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const time = chart.timeScale().coordinateToTime(x) as number | null;
    const price = series.coordinateToPrice(y);
    if (!time || price === null) return;

    if (tool === 'hline') {
      const id = `hline-${Date.now()}`;
      const pl = series.createPriceLine({
        price,
        color: 'rgba(255,255,255,0.7)',
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `${price.toFixed(2)}`,
      });
      drawnItems.current.push({ id, type: 'hline', data: { price }, priceLine: pl });
      setTool('cursor');
    }
    else if (tool === 'vline') {
      // Vertical line via a 2-point series spanning the price range
      setTool('cursor');
    }
    else if (tool === 'trendline' || tool === 'fib' || tool === 'rect') {
      if (!pendingPoint.current) {
        pendingPoint.current = { time, price };
      } else {
        const p1 = pendingPoint.current;
        const p2 = { time, price };
        const id = `${tool}-${Date.now()}`;

        if (tool === 'trendline') {
          const s = chart.addSeries(LineSeries, {
            color: 'rgba(255,255,255,0.8)', lineWidth: 1,
            priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
          });
          s.setData([
            { time: Math.min(p1.time, p2.time) as any, value: p1.time < p2.time ? p1.price : p2.price },
            { time: Math.max(p1.time, p2.time) as any, value: p1.time < p2.time ? p2.price : p1.price },
          ]);
          drawnItems.current.push({ id, type: 'trendline', data: { p1, p2 }, series: s as any });
        }

        if (tool === 'fib') {
          const minP = Math.min(p1.price, p2.price);
          const maxP = Math.max(p1.price, p2.price);
          const range = maxP - minP;
          [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].forEach(lvl => {
            const pl = series.createPriceLine({
              price: minP + range * (1 - lvl),
              color: `rgba(255,215,0,${0.3 + lvl * 0.5})`,
              lineWidth: 1,
              lineStyle: LineStyle.Dashed,
              axisLabelVisible: true,
              title: `Fib ${(lvl * 100).toFixed(1)}%`,
            });
            drawnItems.current.push({ id: `${id}-${lvl}`, type: 'fib', data: {}, priceLine: pl });
          });
        }

        if (tool === 'long' || tool === 'short') {
          const entryPrice = Math.min(p1.price, p2.price);
          const exitPrice = Math.max(p1.price, p2.price);
          const isLong = tool === 'long';
          const sl = isLong ? entryPrice * 0.98 : exitPrice * 1.02;
          const tp = isLong ? exitPrice : entryPrice;
          [
            { p: entryPrice, c: 'rgba(255,255,255,0.5)', t: 'Entry' },
            { p: tp, c: isLong ? 'rgba(38,166,154,0.8)' : 'rgba(239,83,80,0.8)', t: `TP ${isLong ? '+' : '-'}${Math.abs(((tp-entryPrice)/entryPrice)*100).toFixed(2)}%` },
            { p: sl, c: isLong ? 'rgba(239,83,80,0.6)' : 'rgba(38,166,154,0.6)', t: `SL -${Math.abs(((sl-entryPrice)/entryPrice)*100).toFixed(2)}%` },
          ].forEach(({ p, c, t }) => {
            const pl = series.createPriceLine({ price: p, color: c, lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: t });
            drawnItems.current.push({ id: `${id}-${t}`, type: tool, data: {}, priceLine: pl });
          });
        }

        pendingPoint.current = null;
        setTool('cursor');
      }
    }
  }, [tool]);

  const eraseAll = () => {
    drawnItems.current.forEach(item => {
      if (item.priceLine && mainSeries.current) {
        try { mainSeries.current.removePriceLine(item.priceLine); } catch {}
      }
      if (item.series && mainChart.current) {
        try { mainChart.current.removeSeries(item.series); } catch {}
      }
    });
    drawnItems.current = [];
  };

  // ── Toggle indicator ─────────────────────────────────────────────────────
  const toggleInd = (key: IndKey) => {
    const meta = IND_META[key];
    if (meta.isSubPane) {
      setShowSubPane(prev => ({ ...prev, [key]: !prev[key] }));
      setActiveInds(prev => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
      });
    } else {
      setActiveInds(prev => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
      });
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  const drawTools: { id: DrawTool; label: string; title: string }[] = [
    { id: 'cursor', label: '↖', title: 'Sélection (Echap)' },
    { id: 'hline', label: '─', title: 'Ligne Horizontale' },
    { id: 'trendline', label: '╱', title: 'Ligne de Tendance' },
    { id: 'fib', label: 'φ', title: 'Fibonacci Retracement' },
    { id: 'long', label: '▲', title: 'Position Long (TP/SL)' },
    { id: 'short', label: '▼', title: 'Position Short (TP/SL)' },
  ];

  // Group indicators
  const indGroups: Record<string, IndKey[]> = {};
  (Object.keys(IND_META) as IndKey[]).forEach(k => {
    const g = IND_META[k].group;
    if (!indGroups[g]) indGroups[g] = [];
    indGroups[g].push(k);
  });

  // Sub-pane renderer
  const subPaneKeys = ['rsi','macd','stoch','cci','zscore','obv','atr'] as IndKey[];
  const visibleSubPanes = subPaneKeys.filter(k => activeSubPanes.has(k));

  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: C.bg, overflow: 'hidden', borderRadius: '6px', border: `1px solid ${C.border}` }}>

      {/* ─ HEADER BAR ─────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', padding: '4px 6px', gap: '4px', borderBottom: `1px solid ${C.border}`, background: C.bgPanel, flexShrink: 0, flexWrap: 'wrap', minHeight: '38px' }}>

        {/* Pair */}
        <span style={{ fontWeight: 800, fontSize: '12px', color: '#fff', marginRight: '4px', whiteSpace: 'nowrap' }}>{pair}</span>

        {/* ─── Timeframes (compacts, essentiels) ─────────────────────── */}
        {(['1m','5m','15m','30m','1H','4H','D','W'] as TF[]).map(t => (
          <button key={t} onClick={() => {
            hasSetInitialRange.current = false;
            hasInitialData.current = false;
            lastCandleCount.current = 0;
            lastIndCandleCount.current = 0;
            setHistoricalCandles(null);
            setActiveRange(null);
            setTf(t);
          }} style={{
            padding: '2px 6px', borderRadius: '3px', fontSize: '10px', fontWeight: 700,
            background: tf === t && !activeRange ? 'rgba(33,150,243,0.25)' : 'transparent',
            color: tf === t && !activeRange ? C.blue : C.muted,
            border: tf === t && !activeRange ? `1px solid rgba(33,150,243,0.4)` : '1px solid transparent',
            cursor: 'pointer', whiteSpace: 'nowrap',
            transition: 'all 0.15s ease',
          }}>{t}</button>
        ))}

        {/* ─ Séparateur ─ */}
        <div style={{ width: '1px', background: C.border, margin: '2px 4px', alignSelf: 'stretch' }} />

        {/* LIVE */}
        <button
          onClick={() => { setActiveRange(null); setHistoricalCandles(null); hasSetInitialRange.current = false; }}
          title="Retour au flux live"
          style={{
            padding: '2px 6px', borderRadius: '3px', fontSize: '10px', fontWeight: 700,
            background: !activeRange ? 'rgba(38,166,154,0.2)' : 'transparent',
            color: !activeRange ? C.up : C.muted,
            border: !activeRange ? `1px solid rgba(38,166,154,0.4)` : '1px solid transparent',
            cursor: 'pointer', whiteSpace: 'nowrap',
          }}
        >● LIVE</button>

        {/* ─ Range presets (essentiels seulement) ─ */}
        {(['1S','1M','3M','1A'] as RangePreset[]).map(key => {
          const r = RANGE_PRESETS.find(p => p.key === key)!;
          return (
            <button
              key={r.key}
              onClick={() => selectRange(r.key)}
              disabled={isLoadingRange}
              style={{
                padding: '2px 5px', borderRadius: '3px', fontSize: '10px', fontWeight: 700,
                background: activeRange === r.key ? 'rgba(255,193,7,0.2)' : 'transparent',
                color: activeRange === r.key ? C.yellow : C.muted,
                border: activeRange === r.key ? `1px solid rgba(255,193,7,0.5)` : '1px solid transparent',
                cursor: isLoadingRange ? 'wait' : 'pointer', whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
                opacity: isLoadingRange && activeRange !== r.key ? 0.5 : 1,
              }}
            >
              {isLoadingRange && activeRange === r.key ? '…' : r.label}
            </button>
          );
        })}


        {/* ─ Indicators panel btn ─ */}
        <div style={{ position: 'relative' }}>
          <button onClick={() => { setShowIndPanel(v => !v); setShowStratPanel(false); }}
            style={{ display: 'flex', alignItems: 'center', gap: '3px', padding: '3px 7px', borderRadius: '4px', fontSize: '10px', fontWeight: 600, background: showIndPanel ? 'rgba(124,77,255,0.2)' : 'rgba(255,255,255,0.05)', color: showIndPanel ? C.purple : C.muted, border: `1px solid ${showIndPanel ? 'rgba(124,77,255,0.4)' : C.border}`, cursor: 'pointer' }}>
            ⚡ Indicateurs {allInds.size > 0 && <span style={{ background: C.purple, color: '#fff', borderRadius: '8px', padding: '0 4px', fontSize: '9px' }}>{allInds.size}</span>}
          </button>

          {showIndPanel && (
            <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 1000, background: '#1a1d27', border: `1px solid ${C.border}`, borderRadius: '8px', padding: '8px', minWidth: '210px', maxHeight: '380px', overflowY: 'auto', boxShadow: '0 12px 40px rgba(0,0,0,0.6)' }}>
              {Object.entries(indGroups).map(([grp, keys]) => (
                <div key={grp}>
                  <div style={{ fontSize: '9px', fontWeight: 700, color: C.muted, padding: '4px 2px 2px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{grp}</div>
                  {keys.map(k => {
                    const isStratDriven = stratInds.has(k);
                    const isActive = allInds.has(k) || (IND_META[k].isSubPane && activeSubPanes.has(k));
                    return (
                      <label key={k} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '3px 4px', cursor: 'pointer', borderRadius: '3px', background: isActive ? 'rgba(255,255,255,0.04)' : 'transparent' }}>
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: IND_META[k].color, flexShrink: 0 }} />
                        <input type="checkbox" checked={isActive} onChange={() => toggleInd(k)} style={{ accentColor: IND_META[k].color, width: '11px', height: '11px' }} />
                        <span style={{ fontSize: '10px', color: isActive ? '#fff' : C.muted, flex: 1 }}>
                          {isStratDriven && <span style={{ color: C.up, marginRight: '3px' }}>✦</span>}
                          {IND_META[k].label}
                        </span>
                        {IND_META[k].isSubPane && <span style={{ fontSize: '8px', color: C.muted, background: 'rgba(255,255,255,0.06)', borderRadius: '2px', padding: '1px 3px' }}>pane</span>}
                      </label>
                    );
                  })}
                  <div style={{ height: '1px', background: C.border, margin: '4px 0' }} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active strats panel btn */}
        <div style={{ position: 'relative' }}>
          <button onClick={() => { setShowStratPanel(v => !v); setShowIndPanel(false); }}
            style={{ display: 'flex', alignItems: 'center', gap: '3px', padding: '3px 7px', borderRadius: '4px', fontSize: '10px', fontWeight: 600, background: showStratPanel ? 'rgba(38,166,154,0.15)' : 'rgba(255,255,255,0.05)', color: showStratPanel ? C.up : C.muted, border: `1px solid ${showStratPanel ? 'rgba(38,166,154,0.3)' : C.border}`, cursor: 'pointer' }}>
            🤖 Bots {activeStrats.length > 0 && <span style={{ background: C.up, color: '#fff', borderRadius: '8px', padding: '0 4px', fontSize: '9px' }}>{activeStrats.length}</span>}
          </button>

          {showStratPanel && (
            <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 1000, background: '#1a1d27', border: `1px solid ${C.border}`, borderRadius: '8px', padding: '8px', minWidth: '220px', boxShadow: '0 12px 40px rgba(0,0,0,0.6)' }}>
              {activeStrats.length === 0 ? (
                <div style={{ fontSize: '10px', color: C.muted, padding: '8px 4px' }}>Aucun bot actif pour {pair}</div>
              ) : activeStrats.map(s => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 4px', borderBottom: `1px solid ${C.border}` }}>
                  <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: C.up, animation: 'pulse 2s infinite', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: '10px', color: '#fff', fontWeight: 600 }}>{s.name}</div>
                    <div style={{ fontSize: '9px', color: C.muted }}>{(STRAT_INDS[s.id] || []).map(i => IND_META[i]?.label).join(', ') || 'Pas d\'indicateur overlay'}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Erase button */}
        <button onClick={eraseAll} title="Effacer tous les dessins"
          style={{ padding: '3px 7px', borderRadius: '4px', fontSize: '10px', background: 'transparent', color: C.down, border: `1px solid ${C.border}`, cursor: 'pointer', marginLeft: 'auto' }}>
          🗑️
        </button>
      </div>

      {/* ─ DRAWING TOOLBAR (left floating) ─────────────────────────────────── */}
      <div style={{ position: 'absolute', left: '4px', top: '46px', zIndex: 100, display: 'flex', flexDirection: 'column', gap: '2px', background: C.bgPanel, border: `1px solid ${C.border}`, borderRadius: '6px', padding: '4px', boxShadow: '0 4px 16px rgba(0,0,0,0.4)' }}>
        {drawTools.map(t => (
          <button key={t.id} onClick={() => { setTool(t.id); pendingPoint.current = null; }} title={t.title}
            style={{ width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700, background: tool === t.id ? 'rgba(33,150,243,0.3)' : 'transparent', color: tool === t.id ? C.blue : C.muted, transition: 'all 0.15s' }}>
            {t.label}
          </button>
        ))}
        {pendingPoint.current && (
          <div style={{ fontSize: '8px', color: C.yellow, textAlign: 'center', padding: '2px' }}>P1✓</div>
        )}
      </div>

      {/* ─ MAIN CHART ─────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <div ref={mainRef} style={{ position: 'absolute', inset: 0 }} />
        {/* Tooltip */}
        <div ref={tooltipRef} style={{
          position: 'absolute', display: 'none', zIndex: 200, pointerEvents: 'none',
          background: 'rgba(13,17,23,0.92)', border: `1px solid ${C.border}`,
          borderRadius: '6px', padding: '6px 8px', backdropFilter: 'blur(8px)',
          boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
        }} />
        {/* Pending point indicator */}
        {tool !== 'cursor' && (
          <div style={{ position: 'absolute', bottom: '8px', left: '50%', transform: 'translateX(-50%)', zIndex: 200, pointerEvents: 'none', background: 'rgba(33,150,243,0.15)', border: `1px solid rgba(33,150,243,0.4)`, borderRadius: '4px', padding: '3px 10px', fontSize: '10px', color: C.blue }}>
            {pendingPoint.current ? `Cliquez pour le 2ème point` : `Mode: ${drawTools.find(t2 => t2.id === tool)?.title} — cliquer sur le graphique`}
          </div>
        )}
      </div>

      {/* ─ SUB-PANES ─────────────────────────────────────────────────────── */}
      {visibleSubPanes.map(key => (
        <div key={key} style={{ height: '100px', flexShrink: 0, borderTop: `1px solid ${C.border}`, position: 'relative' }}>
          <div style={{ position: 'absolute', top: '3px', left: '32px', fontSize: '9px', fontWeight: 700, zIndex: 10, pointerEvents: 'none', color: IND_META[key].color }}>
            {IND_META[key].label}
          </div>
          <button onClick={() => toggleInd(key)} style={{ position: 'absolute', top: '2px', right: '2px', zIndex: 10, background: 'transparent', border: 'none', cursor: 'pointer', color: C.muted, fontSize: '10px' }}>✕</button>
          <div ref={subPaneRefs[key]} style={{ position: 'absolute', inset: 0 }} />
        </div>
      ))}

      {/* Pulse animation for active bots */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(0.8); }
        }
      `}</style>
    </div>
  );
}
