import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Zap, Briefcase, ChevronDown, X, TrendingUp, TrendingDown,
  AlertTriangle, Activity, BarChart2, Target, ShieldCheck,
  DollarSign, Clock, ArrowUpRight, ArrowDownRight, CheckCircle2,
  Layers, Eye, EyeOff, ChevronRight, Info, Bot
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip as RTooltip, ReferenceLine, ResponsiveContainer, ReferenceDot } from 'recharts';
import { useDataEngine, Pair, Position, TradeHistory } from '../lib/dataEngine';
import { useTheme } from '../lib/ThemeContext';
import { formatCurrency, cn } from '../lib/utils';
import { TooltipIcon } from './tooltips/Tooltip';
import AdvancedChart from './AdvancedChart';

// ─── Constants ────────────────────────────────────────────────────────────────

const ORDER_TYPES = [
  { id: 'Market', label: 'Marché', tip: 'Exécution immédiate au prix actuel. Idéal pour entrer ou sortir tout de suite (frais normaux).' },
  { id: 'Limit', label: 'Limite', tip: 'Tu choisis ton prix à l\'avance. L\'ordre passera uniquement si le marché touche ton prix exact (frais réduits).' },
  { id: 'Stop', label: 'Stop', tip: 'Une sécurité automatique : si le marché chute à ce prix précis, la position est vendue pour limiter tes pertes.' },
];

const LEVERAGE_OPTS = [1, 2, 3, 5, 10];
const QTY_PCTS = [25, 50, 75, 100];
const BOTTOM_TABS = ['Positions', 'Ordres Ouverts', 'Historique'];

// ─── Micro Components ─────────────────────────────────────────────────────────

const TickerStat = ({ label, value, sub, up, tip }: { label: string; value: string; sub?: string; up?: boolean; tip?: string }) => (
  <div className="flex flex-col gap-[2px] min-w-[80px]">
    <div className="flex items-center gap-0.5">
      <span className="text-[9px] font-semibold text-slate-500 uppercase tracking-widest whitespace-nowrap">{label}</span>
      {tip && <TooltipIcon text={tip} />}
    </div>
    <span className={cn(
      'text-[11px] font-mono font-bold whitespace-nowrap',
      up === true ? 'text-emerald-400' : up === false ? 'text-red-400' : 'text-slate-300'
    )}>{value}</span>
    {sub && <span className="text-[9px] text-slate-500 font-mono">{sub}</span>}
  </div>
);

// Orderbook row with depth bar
const OBRow = ({ price, amount, total, maxTotal, isBid, dec, onClick }: { key?: string | number; price: number; amount: number; total: number; maxTotal: number; isBid: boolean; dec: number; onClick?: (p: number) => void; }) => {
  const pct = Math.min(100, (total / Math.max(maxTotal, 1)) * 100);
  return (
    <div onClick={() => onClick && onClick(price)} className={cn('relative grid grid-cols-2 py-[1.5px] px-2 group cursor-pointer hover:bg-white/5 text-[10px]')}>
      <div className={cn('absolute inset-y-0 pointer-events-none', isBid ? 'right-0 bg-emerald-500/10' : 'left-0 bg-red-500/10')} style={{ width: `${pct}%`, [isBid ? 'right' : 'left']: 0 }} />
      <span className={cn('font-mono font-medium z-10', isBid ? 'text-emerald-400' : 'text-red-400')}>{price.toFixed(dec)}</span>
      <span className="font-mono text-slate-400 z-10 text-right">{amount.toFixed(4)}</span>
    </div>
  );
};

// Toast notification
function Toast({ side, pair, amount, price, onClose }: { key?: string | number; side: string; pair: string; amount: string; price: string; onClose: () => void; }) {
  useEffect(() => { const t = setTimeout(onClose, 3500); return () => clearTimeout(t); }, [onClose]);
  return (
    <motion.div initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }} className={cn('flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-2xl border text-xs font-semibold pointer-events-auto backdrop-blur-md', side === 'BUY' ? 'bg-emerald-950/95 border-emerald-500/30 text-emerald-300' : 'bg-red-950/95 border-red-500/30 text-red-300')}>
      <CheckCircle2 size={14} />
      <span><span className="font-black">{side === 'BUY' ? '▲ Achat' : '▼ Vente'}</span>{' '}{amount} {pair.split('/')[0]} @ <span className="font-mono">{price}</span></span>
    </motion.div>
  );
}

// ─── Main TradingHub ──────────────────────────────────────────────────────────

export default function TradingHub() {
  const { prices, tickerStats, history, positions, tradeHistory, signals, updatePosition, closePosition, placeOrder, availablePairs, availableStocks, POTENTIAL_PAIRS, POTENTIAL_STOCKS, addPair, addStock, getOrderBook, orderBook, selectedPair: asset, setSelectedPair: setAsset, isLive, liveBalance } = useDataEngine();


  // Asset selector UI
  const [showSelector, setShowSelector] = useState(false);
  const [search, setSearch] = useState('');

  // Grid Layout
  const [layoutMode, setLayoutMode] = useState<1 | 2 | 4>(1);
  const [gridAssets, setGridAssets] = useState<string[]>(['BTC/EUR', 'ETH/EUR', 'SOL/EUR', 'XRP/EUR']);
  const [activeGridIdx, setActiveGridIdx] = useState(0);

  // Sync active grid cell with central asset
  useEffect(() => {
    setGridAssets(prev => {
      const next = [...prev];
      next[activeGridIdx] = asset;
      return next;
    });
  }, [asset]);

  // ── Order form ──
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [type, setType] = useState<'Market' | 'Limit' | 'Stop'>('Market');
  const [qty, setQty] = useState('');
  const [lim, setLim] = useState('');
  const [stop, setStop] = useState('');
  const [lev, setLev] = useState(1);
  const [slOn, setSlOn] = useState(false);
  const [tpOn, setTpOn] = useState(false);
  const [slVal, setSlVal] = useState('');
  const [tpVal, setTpVal] = useState('');

  // ── UI ──
  const [bottomTab, setBottomTab] = useState(0);
  const [toasts, setToasts] = useState<any[]>([]);
  const [prevPrice, setPrevPrice] = useState<number | null>(null);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);
  const [orderbook, setOrderbook] = useState(() => getOrderBook(asset, prices[asset] || 1));
  const [tape, setTape] = useState<any[]>([]);

  // ── Derived ──
  const isStock = availableStocks.includes(asset);
  const cur = isStock ? 'USD' : 'EUR';
  const price = prices[asset] || 0;
  const dec = price > 1000 ? 1 : price > 10 ? 2 : price > 1 ? 4 : 6;
  const obDec = price > 100 ? 2 : 4;

  const hist = history[asset] || [];
  const recent = hist.slice(-288);

  // Use real Kraken WebSocket stats when available (Live mode), fallback to local calc
  const ws24 = tickerStats?.[asset];
  const h24     = ws24?.high24h    ?? (recent.length ? Math.max(...recent.map(c => c.high))  : price);
  const l24     = ws24?.low24h     ?? (recent.length ? Math.min(...recent.map(c => c.low))   : price);
  const vol24   = ws24?.volume24h  ?? recent.reduce((a, c) => a + c.volume, 0);
  const chg     = ws24?.change     ?? (price - (recent[0]?.open || price));
  const chgPct  = ws24?.changePct  ?? (recent[0]?.open > 0 ? (chg / recent[0].open) * 100 : 0);
  const wsBid   = ws24?.bid;
  const wsAsk   = ws24?.ask;
  const openP   = recent[0]?.open || price;
  const spread  = ws24?.spread ?? (orderbook.asks.length && orderbook.bids.length ? orderbook.asks[0].price - orderbook.bids[0].price : 0);


  const qtyNum = parseFloat(qty) || 0;
  const execPrice = type === 'Market' ? price : (parseFloat(lim) || price);
  const notional = qtyNum * execPrice;
  const margin = notional / lev;
  const fee = notional * (type === 'Market' ? 0.0016 : 0.001);

  const maxBid = Math.max(...orderbook.bids.map(b => b.total), 1);
  const maxAsk = Math.max(...orderbook.asks.map(a => a.total), 1);

  // ── Effects ──
  useEffect(() => {
    if (asset.includes('/')) addPair(asset);
    else addStock(asset);
    setTape([]);
    setPrevPrice(null);
  }, [asset, addPair, addStock]);
  useEffect(() => { if (prevPrice !== null && price !== prevPrice) { setFlash(price > prevPrice ? 'up' : 'down'); const t = setTimeout(() => setFlash(null), 350); return () => clearTimeout(t); } setPrevPrice(price); }, [price]);

  // Sync local orderbook state whenever the real WS book data or price changes
  useEffect(() => {
    setOrderbook(getOrderBook(asset, prices[asset] || price));
  }, [orderBook, asset, price]);

  // Tape (time & sales) — simulated for visual richness
  useEffect(() => {
    const iv = setInterval(() => {
      if (Math.random() > 0.35) {
        const isBuy = Math.random() > 0.45;
        const v = price * 0.0003;
        const tp = price + (isBuy ? Math.random() * v : -Math.random() * v);
        const safeP = Math.max(price, 0.0001);
        setTape(prev => [{ id: Date.now() + Math.random(), price: tp, qty: Math.random() * (3000 / safeP), time: new Date(), isBuy }, ...prev].slice(0, 50));
      }
    }, 700);
    return () => clearInterval(iv);
  }, [asset, price]);

  // ── Bot signals → Toasts disabled (now visualized on chart natively) ──
  const prevSignalsLen = useRef(0);
  useEffect(() => {
    prevSignalsLen.current = signals.length;
  }, [signals]);

  // ── Handlers ──
  const selectAsset = (a: string, t: 'crypto' | 'stock') => { if (t === 'crypto') addPair(a); else addStock(a); setAsset(a); setShowSelector(false); setSearch(''); };

  const submitOrder = () => {
    if (!qty || qtyNum <= 0) return;

    // Envoi ordre réel à Kraken en mode Live
    if (isLive) {
      fetch('/api/kraken/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pair: asset.replace('/', ''), // BTC/EUR → BTCEUR (fallback)
          type: side.toLowerCase(),
          ordertype: type === 'Market' ? 'market' : type === 'Limit' ? 'limit' : 'stop-loss',
          volume: (qtyNum * lev).toFixed(6),
          ...(type !== 'Market' && { price: execPrice.toFixed(2) }),
        }),
      })
      .then(r => r.json())
      .then(d => { if (d.error) console.warn('[ManualOrder]', d.error); else console.log('[ManualOrder] ✅', d.txid); })
      .catch(e => console.warn('[ManualOrder] API:', e.message));
    }

    placeOrder({ pair: asset, type: side, amount: qtyNum * lev, price: execPrice });
    const id = Date.now();
    setToasts(p => [...p, { id, side, pair: asset, amount: (qtyNum * lev).toFixed(4), price: execPrice.toFixed(dec) }]);
    setQty('');
    setLim('');
  };

  // Balance disponible : réelle en Live, simulée en Paper
  const availableFunds = isLive
    ? (liveBalance['ZEUR'] || liveBalance['EUR'] || liveBalance['ZUSD'] || 0)
    : 10000;
  const quickQty = (pct: number) => { setQty(((availableFunds * pct / 100) / Math.max(execPrice, 0.0001)).toFixed(6)); };

  return (
    <div className="absolute inset-0 flex flex-col bg-[#0e1116] text-slate-200 overflow-hidden">
        
      {/* ─── TOP TICKER BAR Avec Liste Déroulante (Dropdown) ─── */}
      <div className="shrink-0 h-12 flex items-center gap-5 px-4 border-b border-white/5 bg-[#131722] z-50">
        
        {/* DROPDOWN ASSET SELECTOR */}
        <div className="relative shrink-0">
          <button
            onClick={() => setShowSelector(!showSelector)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-black text-sm border hover:shadow-lg transition-all',
              isStock ? 'bg-orange-500/10 border-orange-500/20 text-orange-400 hover:border-orange-500/50 hover:bg-orange-500/20 shadow-orange-500/10' 
                      : 'bg-blue-500/10 border-blue-500/20 text-blue-400 hover:border-blue-500/50 hover:bg-blue-500/20 shadow-blue-500/10'
            )}
          >
            {isStock ? <Briefcase size={14} /> : <Zap size={14} />}
            {asset}
            <ChevronDown size={14} className={cn('transition-transform duration-300 ml-1', showSelector && 'rotate-180')} />
          </button>

          <AnimatePresence>
            {showSelector && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="absolute top-[calc(100%+8px)] left-0 w-[320px] bg-[#1a1f2e] border border-white/10 rounded-xl shadow-2xl overflow-hidden z-[100]"
              >
                <div className="p-3 border-b border-white/5 bg-black/20">
                    <input
                      type="text" value={search} onChange={e => setSearch(e.target.value)}
                      placeholder="Rechercher une crypto ou action..."
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs font-medium focus:outline-none focus:border-blue-500/50 text-white placeholder-slate-500"
                      autoFocus
                    />
                </div>
                <div className="max-h-[300px] overflow-y-auto custom-scrollbar p-2 space-y-3">
                  {/* Section : Paires actives (favorites) */}
                  {availablePairs.filter(p => p.toLowerCase().includes(search.toLowerCase())).length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 mb-2 px-2">
                        <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">⭐ Actives</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {availablePairs.filter(p => p.toLowerCase().includes(search.toLowerCase())).map(p => (
                          <button
                            key={p} onClick={() => selectAsset(p, 'crypto')}
                            className={cn('text-left px-2.5 py-2 rounded-lg text-xs font-bold transition-all flex flex-col gap-0.5', asset === p ? 'bg-blue-500 text-white shadow-md' : 'bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20')}
                          >
                            {p}
                            {prices[p] && <span className={cn('font-mono text-[9px]', asset === p ? 'text-blue-200' : 'text-emerald-500/70')}>{prices[p].toFixed(2)}</span>}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* Section : Toutes les paires EUR */}
                  <div>
                    <div className="flex items-center gap-1.5 mb-2 px-2">
                      <Zap size={12} className="text-blue-400" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Crypto EUR</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {POTENTIAL_PAIRS
                        .filter(p => p.endsWith('/EUR') && !availablePairs.includes(p))
                        .filter(p => p.toLowerCase().includes(search.toLowerCase()))
                        .slice(0, 16)
                        .map(p => (
                          <button
                            key={p} onClick={() => selectAsset(p, 'crypto')}
                            className={cn('text-left px-2.5 py-2 rounded-lg text-xs font-bold transition-all flex flex-col gap-0.5', asset === p ? 'bg-blue-500 text-white shadow-md' : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white')}
                          >
                            {p}
                            {prices[p] && <span className={cn('font-mono text-[9px]', asset === p ? 'text-blue-200' : 'text-slate-500')}>{prices[p].toFixed(2)}</span>}
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="h-6 w-px bg-white/10 shrink-0" />

        {/* Price + change */}
        <div className="flex items-baseline gap-3 shrink-0">
          <span className={cn('text-xl font-mono font-black tracking-tight transition-all duration-200', flash === 'up' ? 'text-emerald-400' : flash === 'down' ? 'text-red-400' : 'text-white')}>
            {price > 0 ? price.toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : '—'}
          </span>
          <span className={cn('text-sm font-bold px-1.5 py-0.5 rounded', chgPct >= 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-red-400 bg-red-500/10')}>
            {chgPct >= 0 ? '+' : ''}{chgPct.toFixed(2)}%
          </span>
        </div>

        <div className="h-6 w-px bg-white/10 shrink-0" />

        {/* Stats strip */}
        <div className="flex items-center gap-6 overflow-visible flex-wrap scroolbar-hide">
          <TickerStat label="24h Chg" value={`${chg >= 0 ? '+' : ''}${chg.toFixed(dec)}`} up={chg >= 0} tip="Ce que le prix a gagné ou perdu depuis hier (sur 24h)." />
          <TickerStat label="24h Haut" value={h24.toFixed(dec)} up={true} tip="Le pic de prix maximum atteint aujourd'hui." />
          <TickerStat label="24h Bas" value={l24.toFixed(dec)} up={false} tip="Le point le plus bas touché aujourd'hui." />
          <TickerStat label="Volume 24h" value={vol24 > 1e6 ? `${(vol24 / 1e6).toFixed(2)}M` : vol24 > 1e3 ? `${(vol24 / 1e3).toFixed(1)}K` : vol24.toFixed(0)} tip="La quantité totale d'argent échangée sur cet actif en 24h." />
          <TickerStat label="Spread" value={spread.toFixed(obDec)} sub={price > 0 ? `${((spread / price) * 100).toFixed(3)}%` : ''} tip="L'écart (en centimes ou dollars) entre les acheteurs et les vendeurs. Plus c'est proche de zéro, moins tu as de frais cachés !" />
        </div>

        <div className="h-6 w-px bg-white/10 shrink-0 ml-auto" />

        {/* Layout Switcher */}
        <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/5 shrink-0">
          {[1, 2, 4].map((mode) => (
            <button
              key={mode}
              onClick={() => {
                 setLayoutMode(mode as 1 | 2 | 4);
                 // Reset active grid to 0 if out of bounds
                 if (activeGridIdx >= mode) setActiveGridIdx(0);
              }}
              className={cn(
                "px-2 py-1 flex items-center justify-center rounded transition-all",
                layoutMode === mode ? "bg-blue-600/30 text-blue-400 shadow-[0_0_10px_rgba(37,99,235,0.3)]" : "text-slate-500 hover:text-slate-300 hover:bg-white/5"
              )}
              title={`${mode} Graphique${mode > 1 ? 's' : ''}`}
            >
              {mode === 1 ? (
                <div className="w-4 h-4 border-2 border-current rounded-sm" />
              ) : mode === 2 ? (
                <div className="w-4 h-4 flex gap-[2px]">
                   <div className="w-2 h-full border-2 border-current rounded-sm" />
                   <div className="w-2 h-full border-2 border-current rounded-sm" />
                </div>
              ) : (
                <div className="w-4 h-4 grid grid-cols-2 gap-[2px]">
                   <div className="border border-current rounded-sm" />
                   <div className="border border-current rounded-sm" />
                   <div className="border border-current rounded-sm" />
                   <div className="border border-current rounded-sm" />
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ─── 3 COLUMNS WRAPPER (Form | Chart | Orderbook) ─── */}
      <div onClick={() => setShowSelector(false)} className="flex-1 flex min-h-0 overflow-hidden bg-[#0e1116] z-10">
        
        {/* ─── LEFT: ORDER FORM (280px fixed) ─── */}
        <div className="w-[280px] shrink-0 flex flex-col border-r border-white/5 bg-[#131722] overflow-y-auto custom-scrollbar">
          {/* IDENTICAL CONTENT TO BEFORE FOR ORDER FORM */}
          <div className="p-3 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-1 p-1 bg-white/5 rounded-xl">
              <button onClick={() => setSide('BUY')} className={cn('py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1', side === 'BUY' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'text-slate-400 hover:text-emerald-400')}><TrendingUp size={12} /> Acheter</button>
              <button onClick={() => setSide('SELL')} className={cn('py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1', side === 'SELL' ? 'bg-red-500 text-white shadow-lg shadow-red-500/20' : 'text-slate-400 hover:text-red-400')}><TrendingDown size={12} /> Vendre</button>
            </div>
            <div>
              <div className="flex items-center gap-1 mb-1.5">
                <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Type d'ordre</span><TooltipIcon text="Comment veux-tu acheter ? 'Marché' pour de l'instantané, ou 'Limite' pour négocier un prix plus bas." />
              </div>
              <div className="flex gap-1">
                {ORDER_TYPES.map(ot => (
                  <button key={ot.id} onClick={() => setType(ot.id as any)} className={cn('flex-1 py-1.5 rounded-lg text-[10px] font-black transition-all', type === ot.id ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-white/5 text-slate-500 border border-transparent hover:text-slate-300')}>{ot.label}</button>
                ))}
              </div>
            </div>
            <AnimatePresence>
              {type !== 'Market' && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  <div className="relative mt-2">
                    <input type="number" value={type === 'Stop' ? stop : lim} onChange={e => type === 'Stop' ? setStop(e.target.value) : setLim(e.target.value)} placeholder={`Prix ${type === 'Stop' ? 'déclencheur' : 'vendu/acheté'}...`} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] font-mono font-bold focus:outline-none focus:border-blue-500/50 text-white" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[9px] text-slate-500 font-bold">{cur}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="mt-1">
              <div className="flex items-center justify-between mb-1"><span className="text-[9px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-1">Quantité <TooltipIcon text="Combien de pièces (coins) tu veux acheter ou vendre." /></span><span className="text-[9px] text-slate-600 font-mono">{asset.split('/')[0]}</span></div>
              <input type="number" value={qty} onChange={e => setQty(e.target.value)} placeholder="0.00000" className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] font-mono font-bold focus:outline-none focus:border-blue-500/50 text-white mb-2" />
              <div className="grid grid-cols-4 gap-1">{QTY_PCTS.map(p => <button key={p} onClick={() => quickQty(p)} className="py-1 bg-white/5 hover:bg-blue-500/20 hover:text-blue-400 text-slate-500 rounded text-[9px] font-black transition-all">{p === 100 ? 'MAX' : `${p}%`}</button>)}</div>
            </div>
            <div className="mt-1">
              <div className="flex items-center justify-between mb-1"><span className="text-[9px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-1">Levier <TooltipIcon text="Le levier multiplie ta mise (et tes gains), mais attention il multiplie aussi tes pertes potentielles !" /></span><span className={cn('text-[10px] font-black', lev > 1 ? 'text-orange-400' : 'text-slate-500')}>x{lev}</span></div>
              <div className="flex gap-1">{LEVERAGE_OPTS.map(l => <button key={l} onClick={() => setLev(l)} className={cn('flex-1 py-1 rounded text-[9px] font-black transition-all border', lev === l ? (l > 1 ? 'bg-orange-500/20 border-orange-500/30 text-orange-400' : 'bg-blue-500/20 border-blue-500/30 text-blue-400') : 'bg-white/5 border-transparent text-slate-500 hover:text-slate-300')}>x{l}</button>)}</div>
            </div>
            <div className="mt-1">
              <div className="flex gap-1.5 mb-1.5">
                <button onClick={() => setSlOn(!slOn)} className={cn('flex-1 flex items-center justify-center gap-1 py-1.5 rounded text-[9px] font-black border transition-all', slOn ? 'bg-red-500/15 border-red-500/30 text-red-400' : 'bg-white/5 border-transparent text-slate-500')}><ShieldCheck size={10} /> Stop Loss</button>
                <button onClick={() => setTpOn(!tpOn)} className={cn('flex-1 flex items-center justify-center gap-1 py-1.5 rounded text-[9px] font-black border transition-all', tpOn ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'bg-white/5 border-transparent text-slate-500')}><Target size={10} /> Take Profit</button>
              </div>
              <AnimatePresence>
                {slOn && <motion.input initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} type="number" value={slVal} onChange={e => setSlVal(e.target.value)} placeholder={`SL < ${price.toFixed(dec)}`} className="w-full bg-red-500/5 border border-red-500/20 rounded-lg px-3 py-1.5 text-[10px] font-mono text-red-300 focus:outline-none focus:border-red-500/50 mb-1" />}
                {tpOn && <motion.input initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} type="number" value={tpVal} onChange={e => setTpVal(e.target.value)} placeholder={`TP > ${price.toFixed(dec)}`} className="w-full bg-emerald-500/5 border border-emerald-500/20 rounded-lg px-3 py-1.5 text-[10px] font-mono text-emerald-300 focus:outline-none focus:border-emerald-500/50" />}
              </AnimatePresence>
            </div>
            <div className="bg-white/3 border border-white/5 rounded-xl p-3 space-y-1.5 text-[10px] mt-2">
              <div className="flex justify-between"><span className="text-slate-500">Valeur totale</span><span className="font-mono text-slate-300">{notional.toFixed(2)} {cur}</span></div>
              {lev > 1 && <div className="flex justify-between"><span className="text-orange-400/80">Marge requise</span><span className="font-mono text-orange-400">{margin.toFixed(2)} {cur}</span></div>}
              <div className="flex justify-between"><span className="text-slate-500">Frais</span><span className="font-mono text-slate-500">{fee.toFixed(3)} {cur}</span></div>
              <div className="border-t border-white/5 pt-1.5 flex justify-between items-center"><span className="font-bold text-white text-xs">Total</span><span className="font-mono font-black text-white text-[11px]">{(notional + fee).toFixed(2)} {cur}</span></div>
            </div>
            <button onClick={submitOrder} disabled={!qty || qtyNum <= 0} className={cn('w-full py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all mt-4 active:scale-[0.98] disabled:opacity-30 disabled:cursor-not-allowed shadow-lg', side === 'BUY' ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-emerald-500/20' : 'bg-[#ff3b30] hover:bg-[#ff3b30]/80 text-white shadow-[#ff3b30]/20')}>
              {side === 'BUY' ? 'Acheter' : 'Vendre'} {qty ? ` ${(qtyNum * lev).toFixed(4)}` : ''}
            </button>
          </div>
        </div>

        {/* ─── CENTER: CHART + BOTTOM PANEL (FLEX COL) ─── */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#0e1116] overflow-hidden">
          <motion.div
            layout
            style={{ flex: 1, minHeight: 0, position: 'relative', zIndex: 0, padding: '4px', gap: '4px',
              display: layoutMode === 1 ? 'flex' : 'grid',
              gridTemplateColumns: layoutMode === 4 ? '1fr 1fr' : layoutMode === 2 ? '1fr 1fr' : undefined,
              gridTemplateRows: layoutMode === 4 ? '1fr 1fr' : undefined,
            }}
            transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
          >
            <AnimatePresence mode="popLayout">
            {gridAssets.slice(0, layoutMode).map((gridAsset, idx) => (
              <motion.div
                key={`${idx}-${gridAsset}`}
                layout
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: activeGridIdx === idx ? 1 : 0.82, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1], delay: idx * 0.04 }}
                onClick={() => {
                  setActiveGridIdx(idx);
                  if (asset !== gridAsset) setAsset(gridAsset);
                }}
                style={{
                  position: 'relative', overflow: 'hidden', borderRadius: '8px',
                  flex: layoutMode === 1 ? '1' : undefined,
                  width: layoutMode === 1 ? '100%' : undefined,
                  height: layoutMode === 1 ? '100%' : undefined,
                  border: activeGridIdx === idx
                    ? '2px solid rgba(59,130,246,0.5)'
                    : '2px solid rgba(255,255,255,0.03)',
                  boxShadow: activeGridIdx === idx ? '0 0 20px rgba(59,130,246,0.12)' : 'none',
                  background: '#0e1116',
                  cursor: 'pointer',
                  transition: 'border-color 0.25s ease, box-shadow 0.25s ease',
                }}
                whileHover={activeGridIdx !== idx ? { borderColor: 'rgba(255,255,255,0.1)', opacity: 1 } : {}}
              >
                {/* Asset badge */}
                <div style={{ position: 'absolute', top: '8px', right: '8px', zIndex: 110, padding: '2px 8px', background: 'rgba(0,0,0,0.65)', borderRadius: '4px', backdropFilter: 'blur(4px)', border: '1px solid rgba(255,255,255,0.07)', fontSize: '10px', fontFamily: 'monospace', color: '#fff', pointerEvents: 'none' }}>
                  {gridAsset}
                </div>
                <AdvancedChart pair={gridAsset} />
              </motion.div>
            ))}
            </AnimatePresence>
          </motion.div>
          <div className="h-[200px] max-h-[30vh] shrink-0 border-t border-white/5 bg-[#131722] flex flex-col z-10 transition-all">
            <div className="flex items-center border-b border-white/5 px-2 shrink-0 bg-[#0e1116]/30">
              {BOTTOM_TABS.map((tab, i) => (
                <button
                  key={tab} onClick={() => setBottomTab(i)}
                  className={cn('px-5 py-2.5 text-[10px] font-bold border-b-2 transition-all whitespace-nowrap', bottomTab === i ? 'border-apple-blue text-apple-blue' : 'border-transparent text-slate-500 hover:text-slate-300')}
                >
                  {tab}
                  {i === 0 && positions.length > 0 && <span className="ml-1.5 px-1.5 py-[2px] bg-blue-500/20 text-blue-400 text-[8px] rounded-sm">{positions.length}</span>}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-0">
              {bottomTab === 0 && (
                <div className="p-1 min-h-full">
                  {positions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-48 text-slate-600 gap-2">
                       <Activity size={24} />
                       <span className="text-xs font-medium">Aucune position ouverte</span>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      <div className="grid text-[9px] text-slate-600 font-bold uppercase px-4 py-2 border-b border-white/5 sticky top-0 bg-[#131722]" style={{ gridTemplateColumns: '1.5fr 1fr 1fr 1fr 1fr 1fr 80px' }}>
                        <span>Paire</span><span className="text-right">Qté</span><span className="text-right">Entrée</span><span className="text-right">Actuel</span><span className="text-right">P&L</span><span className="text-right">SL / TP</span><span className="text-right">Action</span>
                      </div>
                      {positions.map(pos => {
                        const cp = prices[pos.pair] || pos.currentPrice;
                        const isProfit = pos.pnl >= 0;
                        return (
                          <div key={pos.id} className="grid items-center px-4 py-2.5 hover:bg-white/3 transition-all border-b border-white/5 last:border-0" style={{ gridTemplateColumns: '1.5fr 1fr 1fr 1fr 1fr 1fr 80px' }}>
                            <div className="flex items-center gap-2.5">
                              <div className={cn('w-1 h-3 rounded-full shadow-[0_0_8px_currentColor]', isProfit ? 'text-emerald-400 bg-emerald-400' : 'text-red-400 bg-red-400')} />
                              <span className="text-[11px] font-black text-white tracking-wider">{pos.pair}</span>
                            </div>
                            <span className="font-mono text-[11px] text-slate-300 text-right">{pos.amount.toFixed(4)}</span>
                            <span className="font-mono text-[11px] text-slate-400 text-right">{pos.entryPrice.toFixed(obDec)}</span>
                            <span className="font-mono text-[11px] text-white text-right">{cp.toFixed(obDec)}</span>
                            <div className="text-right">
                              <span className={cn('font-mono text-[11px] font-black block', isProfit ? 'text-emerald-400' : 'text-red-400')}>{isProfit ? '+' : ''}{pos.pnlPercent.toFixed(2)}%</span>
                              <span className={cn('font-mono text-[9px]', isProfit ? 'text-emerald-400/50' : 'text-red-400/50')}>{isProfit ? '+' : ''}{pos.pnl.toFixed(2)} {cur}</span>
                            </div>
                            <div className="flex flex-col gap-0.5 items-end">
                              <span className="text-[10px] font-mono text-slate-500">{pos.stopLoss || '-'} / {pos.takeProfit || '-'}</span>
                            </div>
                            <div className="flex justify-end">
                              <button onClick={() => closePosition(pos.id)} className="px-3 py-1 flex items-center gap-1.5 text-[9px] font-black uppercase text-slate-400 border border-slate-600 rounded hover:text-red-400 hover:border-red-400 hover:bg-red-400/10 transition-colors">
                                <X size={10} /> Fermer
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              {bottomTab === 1 && <div className="flex justify-center items-center h-48 text-xs text-slate-600">Aucun ordre en attente.</div>}
              {bottomTab === 2 && (
                 <div className="p-1">
                   {tradeHistory.length === 0 ? (
                      <div className="text-center text-xs text-slate-600 mt-10">L'historique est vide.</div>
                   ) : tradeHistory.map(tr => (
                      <div key={tr.id} className="grid grid-cols-5 px-4 py-2.5 text-[11px] hover:bg-white/5 border-b border-white/5 last:border-0">
                         <span className="text-slate-500">{tr.date.toLocaleString()}</span>
                         <span className="font-bold text-white">{tr.pair}</span>
                         <span className={tr.type === 'BUY' ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>{tr.type}</span>
                         <span className={tr.pnl >= 0 ? 'text-emerald-400 font-mono font-bold' : 'text-red-400 font-mono font-bold'}>{tr.pnl >= 0 ? '+' : ''}{tr.pnl.toFixed(2)} {cur}</span>
                         <span className={tr.status === 'WIN' ? 'text-emerald-500 font-black tracking-widest' : 'text-red-500 font-black tracking-widest'}>{tr.status}</span>
                      </div>
                   ))}
                 </div>
              )}
             </div>
          </div>
        </div>

        {/* ─── RIGHT: ORDERBOOK (260px fixed) ─── */}
        <div className="hidden lg:flex w-[260px] shrink-0 flex-col border-l border-white/5 bg-[#131722] overflow-hidden z-20">
          <div className="px-4 py-3 flex items-center justify-between shrink-0 bg-[#0e1116]/50">
            <div className="flex items-center gap-2">
              <Layers size={14} className="text-slate-500" />
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-300">Carnet d'Ordres</span>
            </div>
            <TooltipIcon text="Tous les achats (en bas) et ventes (en haut) qui attendent preneur. C'est l'offre et la demande en direct !" />
          </div>
          <div className="grid grid-cols-2 px-4 py-2.5 text-[9px] text-slate-600 font-bold uppercase shrink-0 border-b border-white/5">
            <span>Prix ({cur})</span><span className="text-right">Qté ({asset.split('/')[0]})</span>
          </div>
          <div className="flex-1 overflow-hidden flex flex-col-reverse justify-end min-h-0">
            <div className="overflow-y-auto custom-scrollbar flex flex-col-reverse">
              {orderbook.asks.map((a, i) => <OBRow key={`a${i}`} price={a.price} amount={a.amount} total={a.total} maxTotal={maxAsk} isBid={false} dec={obDec} onClick={(p) => { setLim(p.toString()); setType('Limit'); }} />)}
            </div>
          </div>
          <div className="flex items-center justify-between px-4 py-2.5 border-y border-white/10 shrink-0 bg-white/5">
            <span className="text-[10px] text-slate-500 font-bold tracking-widest">SPREAD</span>
            <span className="font-mono text-[12px] font-bold text-white drop-shadow-md">{spread.toFixed(obDec)}</span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            {orderbook.bids.map((b, i) => <OBRow key={`b${i}`} price={b.price} amount={b.amount} total={b.total} maxTotal={maxBid} isBid={true} dec={obDec} onClick={(p) => { setLim(p.toString()); setType('Limit'); }} />)}
          </div>
        </div>
      </div>

      <div className="absolute top-[80px] right-[280px] z-50 flex flex-col gap-2 pointer-events-none">
        <AnimatePresence>
          {toasts.map(t => <Toast key={t.id} side={t.side} pair={t.pair} amount={t.amount} price={t.price} onClose={() => setToasts(p => p.filter(x => x.id !== t.id))} />)}
        </AnimatePresence>
      </div>

    </div>
  );
}
