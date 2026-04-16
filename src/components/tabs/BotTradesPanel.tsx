import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Activity, Clock, TrendingUp, TrendingDown } from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip as RTooltip,
  ResponsiveContainer, ReferenceDot, CartesianGrid
} from 'recharts';
import { StrategyConfig } from '../../lib/StrategyContext';
import { BOT_NAMES_FR, BOT_COLORS, BotType } from '../../lib/constants';
import { useDataEngine } from '../../lib/dataEngine';
import { cn } from '../../lib/utils';

// ── Seed RNG (pour historique simulé stable) ──────────────────────────────────
function seedRng(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  return () => { h ^= h << 13; h ^= h >> 17; h ^= h << 5; return (h >>> 0) / 0xffffffff; };
}

function generateTrades(strat: StrategyConfig, count = 18) {
  const rng = seedRng(strat.id + 'trades');
  const pair = strat.settings.pair || strat.settings.base || 'BTC/EUR';
  const basePrices: Record<string, number> = {
    'BTC/EUR': 84000, 'ETH/EUR': 1850, 'SOL/EUR': 128, 'XRP/EUR': 2.1,
    'ADA/EUR': 0.65, 'DOT/EUR': 6.4, 'MATIC/EUR': 0.7,
  };
  const basePrice = basePrices[pair] || 100;
  const now = Date.now();

  return Array.from({ length: count }, (_, i) => {
    const isLong = rng() > 0.45;
    const entry = basePrice * (1 + (rng() - 0.5) * 0.06);
    const maxMove = strat.botType === 'Scalper' ? 0.008 : strat.botType === 'Arbitrage' ? 0.003 : 0.025;
    const move = (rng() * maxMove - maxMove * 0.38) * (isLong ? 1 : -1);
    const exit = entry * (1 + move);
    const pnl = parseFloat(((exit - entry) * (rng() * 0.08 + 0.01)).toFixed(2));
    const durationMin = Math.floor(rng() * 120 + 1);
    const timestamp = new Date(now - (count - i) * durationMin * 60 * 1000 * 8);

    return {
      id: `${strat.id}-t${i}`,
      pair,
      direction: isLong ? 'LONG' : 'SHORT',
      entry: parseFloat(entry.toFixed(entry > 100 ? 0 : 4)),
      exit: parseFloat(exit.toFixed(exit > 100 ? 0 : 4)),
      pnl,
      duration: durationMin < 60 ? `${durationMin}m` : `${Math.floor(durationMin / 60)}h ${durationMin % 60}m`,
      timestamp,
      status: 'closed' as const,
    };
  }).reverse();
}

// ── Dot personnalisé pour les signaux ─────────────────────────────────────────
const TradeDot = (props: any) => {
  const { cx, cy, payload } = props;
  if (!payload?.signal) return null;
  const isBuy = payload.signal === 'BUY';
  return (
    <g>
      <circle cx={cx} cy={cy} r={6} fill={isBuy ? '#34C759' : '#FF3B30'} opacity={0.9} />
      <text x={cx} y={isBuy ? cy - 10 : cy + 16} textAnchor="middle" fontSize={9} fontWeight="900" fill={isBuy ? '#34C759' : '#FF3B30'}>
        {isBuy ? '▲' : '▼'}
      </text>
    </g>
  );
};

// ── Tooltip personnalisé ──────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-[#1a1f2e]/95 border border-white/10 rounded-xl px-3 py-2 text-[10px] shadow-xl backdrop-blur-md">
      <div className="font-mono text-slate-300 font-bold">{d.price?.toFixed(2)} EUR</div>
      {d.signal && (
        <div className={cn("font-black mt-0.5 uppercase", d.signal === 'BUY' ? 'text-emerald-400' : 'text-red-400')}>
          {d.signal === 'BUY' ? '▲ Achat Bot' : '▼ Vente Bot'}
        </div>
      )}
    </div>
  );
};

// ── Composant principal ────────────────────────────────────────────────────────
interface Props {
  strategy: StrategyConfig | null;
  liveStats: { pnl: number; trades: number; winRate: number } | null;
  onClose: () => void;
}

export default function BotTradesPanel({ strategy, liveStats, onClose }: Props) {
  const { history, signals, isLive, tradeHistory } = useDataEngine();

  const pair = (strategy?.settings?.pair || strategy?.settings?.base || 'BTC/EUR') as string;

  // En mode Live : seulement les vrais trades du bot
  // En mode Paper/Sim : trades simulés pour la démo
  const liveBotTrades = useMemo(() => {
    if (!isLive || !strategy) return [];
    return tradeHistory
      .filter(t => t.botType === strategy.botType && t.pair === pair)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [isLive, tradeHistory, strategy?.botType, pair]);

  const demoTrades = useMemo(() => strategy && !isLive ? generateTrades(strategy) : [], [strategy?.id, isLive]);
  const trades = isLive ? liveBotTrades : demoTrades;

  const candles = history[pair as any] || [];
  const pairSignals = signals.filter(s => s.pair === pair && s.botType === strategy?.botType);

  // ── Courbe de prix réelle — DOIT être avant le return null ──
  const chartData = useMemo(() => {
    const last80 = candles.slice(-80);
    return last80.map((c, i) => {
      const sig = pairSignals.find(s => {
        const st = new Date(s.time).getTime();
        const ct = c.time * 1000;
        return Math.abs(st - ct) < 120000;
      });
      return {
        i,
        price: c.close,
        time: new Date(c.time * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        signal: sig?.type || null,
      };
    });
  }, [candles.length, pairSignals.length]);

  const cumPnl: number[] = useMemo(() => {
    const arr: number[] = [];
    let r = 0;
    trades.forEach(t => { r += t.pnl; arr.push(r); });
    return arr;
  }, [trades]);

  if (!strategy || !liveStats) return null;

  const colorHex = BOT_COLORS[strategy.botType as BotType] || '#007AFF';
  const typeName = BOT_NAMES_FR[strategy.botType as BotType] || strategy.botType;
  const isProfitable = liveStats.pnl >= 0;

  const wins = trades.filter(t => t.pnl > 0).length;
  const losses = trades.filter(t => t.pnl <= 0).length;
  const avgWin = trades.filter(t => t.pnl > 0).reduce((s, t) => s + t.pnl, 0) / (wins || 1);
  const avgLoss = Math.abs(trades.filter(t => t.pnl <= 0).reduce((s, t) => s + t.pnl, 0)) / (losses || 1);
  // En Live mode, Ratio G/P -> depuis les vraies stats
  const gpRatio = isLive
    ? (liveStats.winRate > 0 ? (liveStats.winRate / (100 - liveStats.winRate || 1)).toFixed(2) : '—')
    : (avgWin / (avgLoss || 1)).toFixed(2);

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        style={{ background: 'rgba(0,0,0,0.80)', backdropFilter: 'blur(16px)' }}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="bg-[#0e1116] border border-white/10 rounded-t-3xl sm:rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center gap-4 p-5 border-b border-white/5 shrink-0">
            <div className="p-2.5 rounded-xl" style={{ background: colorHex + '20', color: colorHex }}>
              <Activity size={20} />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h2 className="font-black text-white text-lg">{strategy.name}</h2>
                <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-apple-green/10 border border-apple-green/20">
                  <div className="w-1.5 h-1.5 rounded-full bg-apple-green animate-pulse" />
                  <span className="text-[9px] font-black text-apple-green uppercase tracking-widest">Live</span>
                </div>
              </div>
              <p className="text-[10px] uppercase font-black tracking-widest mt-0.5" style={{ color: colorHex }}>
                {typeName} · {pair}
              </p>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-colors">
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar">
            {/* Stats */}
            <div className="grid grid-cols-4 gap-3 p-5 pb-3">
              {[
                { label: 'P&L Total', value: `${isProfitable ? '+' : ''}${liveStats.pnl.toFixed(2)}€`, color: isProfitable ? '#34C759' : '#FF3B30', tip: 'Profit ou perte total depuis l\'activation du bot' },
                { label: 'Win Rate', value: `${liveStats.winRate.toFixed(1)}%`, color: liveStats.winRate >= 55 ? '#34C759' : '#FF9500', tip: 'Pourcentage de trades gagnants sur le total' },
                { label: 'Trades', value: String(isLive ? liveStats.trades : trades.length), color: '#fff', tip: isLive ? 'Nombre de vrais ordres exécutés sur Kraken' : 'Trades simulés (mode démo)' },
                { label: 'Ratio G/P', value: gpRatio, color: '#fff', tip: 'Gain moyen / Perte moyenne — >1 est favorable' },
              ].map(s => (
                <div key={s.label} className="bg-white/5 rounded-2xl p-4 border border-white/5" title={s.tip}>
                  <div className="flex items-center gap-1 mb-1">
                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{s.label}</p>
                    <span className="text-[8px] text-slate-600 cursor-help" title={s.tip}>?</span>
                  </div>
                  <p className="text-xl font-black tabular-nums" style={{ color: s.color }}>{s.value}</p>
                </div>
              ))}
            </div>

            {/* ── COURBE PRIX + MARQUEURS BOT ── */}
            <div className="px-5 pb-3">
              <div className="flex items-center gap-3 mb-2">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">
                  Cours {pair} — Signaux bot en temps réel
                </p>
                <div className="flex items-center gap-3 text-[9px] font-black">
                  <span className="text-emerald-400">▲ Achat</span>
                  <span className="text-red-400">▼ Vente</span>
                </div>
              </div>
              <div className="h-[200px] w-full bg-white/3 rounded-2xl border border-white/5 overflow-hidden">
                {chartData.length < 5 ? (
                  <div className="flex items-center justify-center h-full text-slate-600 text-xs font-medium gap-2">
                    <Activity size={16} className="opacity-40" />
                    Historique en cours de chargement...
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
                      <defs>
                        <linearGradient id={`botGrad-${strategy.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={colorHex} stopOpacity={0.25} />
                          <stop offset="95%" stopColor={colorHex} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.03)" />
                      <XAxis dataKey="time" hide />
                      <YAxis
                        domain={['auto', 'auto']}
                        tickFormatter={v => v >= 1000 ? `${(v/1000).toFixed(0)}k` : v.toFixed(2)}
                        tick={{ fontSize: 9, fill: '#64748b', fontFamily: 'monospace' }}
                        width={48}
                        axisLine={false}
                        tickLine={false}
                      />
                      <RTooltip content={<CustomTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="price"
                        stroke={colorHex}
                        strokeWidth={1.5}
                        fill={`url(#botGrad-${strategy.id})`}
                        dot={<TradeDot />}
                        activeDot={{ r: 4, fill: colorHex }}
                        animationDuration={800}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
              {pairSignals.length === 0 && (
                <p className="text-[9px] text-slate-600 mt-1.5 text-center">
                  Aucun signal bot pour l'instant — les marqueurs ▲▼ apparaîtront dès la prochaine exécution
                </p>
              )}
            </div>

            {/* Win/Loss bar — seulement si trades réels */}
            {trades.length > 0 && (
              <div className="px-5 pb-3 flex items-center gap-3">
                <div className="flex-1 bg-apple-green/10 border border-apple-green/20 rounded-xl px-3 py-2 flex items-center justify-between">
                  <span className="text-[10px] font-black text-apple-green uppercase tracking-widest">Gagnants</span>
                  <span className="text-sm font-black text-apple-green">{wins} · moy +{avgWin.toFixed(2)}€</span>
                </div>
                <div className="flex-1 bg-apple-red/10 border border-apple-red/20 rounded-xl px-3 py-2 flex items-center justify-between">
                  <span className="text-[10px] font-black text-apple-red uppercase tracking-widest">Perdants</span>
                  <span className="text-sm font-black text-apple-red">{losses} · moy -{avgLoss.toFixed(2)}€</span>
                </div>
              </div>
            )}

            {/* Trade list */}
            <div className="px-5 pb-6">
              <div className="flex items-center gap-2 mb-3">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">
                  {isLive ? 'Trades réels exécutés' : 'Historique simulé (mode démo)'}
                </p>
                {!isLive && (
                  <span className="text-[8px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-black">
                    DÉMO
                  </span>
                )}
              </div>

              {isLive && trades.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 gap-3 text-slate-600">
                  <Activity size={28} className="opacity-30" />
                  <p className="text-sm font-bold text-center">Aucun trade réel pour l\'instant</p>
                  <p className="text-xs text-center text-slate-600 max-w-[260px] leading-relaxed">
                    Le bot est actif. Les trades s\'afficheront ici dès que Kraken exécutera un ordre. Le délai dépend de la stratégie et du marché.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {trades.map((trade: any) => (
                    <div key={trade.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/3 hover:bg-white/5 border border-white/5 transition-colors">
                      <div className={cn('w-16 text-center py-0.5 rounded-md text-[9px] font-black uppercase tracking-widest shrink-0',
                        (trade.direction === 'LONG' || trade.type === 'BUY') ? 'bg-apple-green/10 text-apple-green' : 'bg-apple-red/10 text-apple-red'
                      )}>
                        {(trade.direction === 'LONG' || trade.type === 'BUY') ? '▲ LONG' : '▼ SHORT'}
                      </div>
                      <span className="text-[10px] font-mono text-slate-300 flex-1 truncate">{trade.pair}</span>
                      <div className="hidden sm:flex items-center gap-1.5 text-[9px] font-mono text-slate-600">
                        <span>{trade.entry?.toFixed ? trade.entry.toFixed(0) : trade.entry}</span><span>→</span><span>{trade.exit?.toFixed ? trade.exit.toFixed(0) : trade.exit}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[9px] text-slate-600 shrink-0">
                        <Clock size={9} />{trade.duration}
                      </div>
                      <div className={cn('w-20 text-right text-[11px] font-black tabular-nums shrink-0', trade.pnl >= 0 ? 'text-apple-green' : 'text-apple-red')}>
                        {trade.pnl >= 0 ? '+' : ''}{trade.pnl.toFixed(2)}€
                      </div>
                      <div className="hidden sm:block text-[8px] text-slate-600 w-20 text-right shrink-0">
                        {new Date(trade.timestamp || trade.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} {new Date(trade.timestamp || trade.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
