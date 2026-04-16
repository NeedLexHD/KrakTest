import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { Activity, Target, TrendingUp, TrendingDown, Clock, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import { formatCurrency, cn } from '../../lib/utils';
import { TradeHistory, useDataEngine } from '../../lib/dataEngine';
import { BOT_COLORS, BotType, BOT_NAMES_FR } from '../../lib/constants';

export default function HistoryTab() {
  const { tradeHistory, isLive } = useDataEngine();
  const [filter, setFilter] = useState('Tout');

  const combinedHistory = useMemo(() => {
    return [...tradeHistory].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [tradeHistory]);

  const totalTrades = combinedHistory.length;
  const wins = combinedHistory.filter(h => h.status === 'WIN').length;
  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
  const totalPnl = combinedHistory.reduce((acc, h) => acc + h.pnl, 0);

  return (
    <div className="flex flex-col gap-6 h-full">
      {/* Summary Cards */}
      <div className="grid grid-cols-4 gap-6 shrink-0">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          className="glass-card p-6 flex flex-col gap-4 justify-between group hover:border-apple-blue/30">
          <div className="flex items-center justify-between">
            <span className="label-text">Total des Trades</span>
            <div className="p-2 rounded-xl bg-apple-blue/10 text-apple-blue"><Activity size={18} /></div>
          </div>
          <div>
            <span className="text-3xl font-black tracking-tighter">{totalTrades}</span>
            <p className="text-[10px] font-black text-slate-400 mt-1 uppercase tracking-widest">Exécutés</p>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="glass-card p-6 flex flex-col gap-4 justify-between group hover:border-apple-green/30">
          <div className="flex items-center justify-between">
            <span className="label-text">Taux de Victoire</span>
            <div className="p-2 rounded-xl bg-apple-green/10 text-apple-green"><Target size={18} /></div>
          </div>
          <div>
            <span className="text-3xl font-black tracking-tighter text-apple-blue">{winRate.toFixed(1)}%</span>
            <div className="w-full h-1.5 bg-slate-100 dark:bg-white/5 rounded-full mt-3 overflow-hidden">
              <div className="h-full bg-apple-green rounded-full" style={{ width: `${winRate}%` }} />
            </div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          className="glass-card p-6 flex flex-col gap-4 justify-between group hover:border-apple-orange/30">
          <div className="flex items-center justify-between">
            <span className="label-text">PnL Total</span>
            <div className="p-2 rounded-xl bg-apple-orange/10 text-apple-orange"><TrendingUp size={18} /></div>
          </div>
          <div>
            <span className={cn("text-3xl font-black tracking-tighter", totalPnl >= 0 ? "text-apple-green" : "text-apple-red")}>
              {totalPnl >= 0 ? '+' : ''}{formatCurrency(totalPnl)}
            </span>
            <p className="text-[10px] font-black text-slate-400 mt-1 uppercase tracking-widest">Profit Net</p>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
          className="glass-card p-6 flex flex-col gap-4 justify-between group hover:border-apple-purple/30">
          <div className="flex items-center justify-between">
            <span className="label-text">Durée Moyenne</span>
            <div className="p-2 rounded-xl bg-apple-purple/10 text-apple-purple"><Clock size={18} /></div>
          </div>
          <div>
            <span className="text-3xl font-black tracking-tighter">
              {combinedHistory.length === 0
                ? '—'
                : (() => {
                    const withDuration = combinedHistory.filter(h => h.duration && h.duration !== '');
                    if (withDuration.length === 0) return '—';
                    // Parse "Xh Ym" -> minutes
                    const totalMins = withDuration.reduce((acc, h) => {
                      const m = h.duration.match(/(\d+)h\s*(\d+)m/);
                      if (m) return acc + parseInt(m[1]) * 60 + parseInt(m[2]);
                      return acc + 60;
                    }, 0);
                    const avg = Math.round(totalMins / withDuration.length);
                    return avg >= 60 ? `${Math.floor(avg/60)}h ${avg%60}m` : `${avg}m`;
                  })()
              }
            </span>
            <p className="text-[10px] font-black text-slate-400 mt-1 uppercase tracking-widest">Par Position</p>
          </div>
        </motion.div>
      </div>

      {/* Main Table */}
      <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4 }}
        className="flex-1 glass-card p-8 flex flex-col gap-6 overflow-hidden min-h-0">
        <div className="flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-500"><RefreshCw size={18} /></div>
            <h3 className="text-xl font-black tracking-tight">Historique des Trades</h3>
          </div>
          <div className="flex gap-1.5 p-1 bg-slate-100 dark:bg-white/5 rounded-2xl">
            {['Tout', 'Gagnants', 'Perdants'].map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={cn("px-4 py-1.5 rounded-xl text-[10px] font-black transition-all duration-300 uppercase tracking-widest",
                  filter === f ? "bg-white dark:bg-white/10 text-apple-blue shadow-sm" : "text-slate-400 hover:text-slate-900 dark:hover:text-white"
                )}>{f}</button>
            ))}
          </div>
        </div>

        <div className="overflow-y-auto flex-1 custom-scrollbar pr-2">
          {combinedHistory.length === 0 && isLive && (
            <div className="flex flex-col items-center justify-center h-48 gap-3 text-slate-400">
              <Activity size={32} className="opacity-30" />
              <p className="text-sm font-bold">Aucun trade réel pour l'instant</p>
              <p className="text-xs text-center max-w-sm">Activez des bots dans l'onglet Stratégies. Leurs trades apparaîtront ici en temps réel.</p>
            </div>
          )}
          <table className="w-full text-left border-separate border-spacing-y-3">
            <thead className="text-[10px] font-black text-slate-400 uppercase tracking-widest sticky top-0 bg-white/80 dark:bg-[#1c1c1e]/80 backdrop-blur-md z-10">
              <tr>
                <th className="px-6 pb-4">Date & Heure</th>
                <th className="px-6 pb-4">Paire</th>
                <th className="px-6 pb-4">Stratégie</th>
                <th className="px-6 pb-4">Type</th>
                <th className="px-6 pb-4">Entrée</th>
                <th className="px-6 pb-4">Sortie</th>
                <th className="px-6 pb-4">PnL Net</th>
                <th className="px-6 pb-4 text-right">Statut</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {combinedHistory
                .filter(h => filter === 'Tout' ? true : filter === 'Gagnants' ? h.status === 'WIN' : h.status === 'LOSS')
                .map(trade => (
                <tr key={trade.id} className="bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 transition-all group">
                  <td className="px-6 py-4 font-bold rounded-l-3xl whitespace-nowrap text-slate-500">
                    {format(new Date(trade.date), 'MMM dd, HH:mm')}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="font-black text-sm tracking-tight">{trade.pair}</span>
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{BOT_NAMES_FR[trade.botType] || 'Manuel'}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400 font-bold text-[10px] uppercase tracking-wider">
                      {trade.strategy}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn("px-2.5 py-1 rounded-lg text-[10px] font-black tracking-widest", trade.type === 'BUY' ? "bg-apple-green/10 text-apple-green" : "bg-apple-red/10 text-apple-red")}>
                      {trade.type === 'BUY' ? 'ACHAT' : 'VENTE'}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-mono font-bold text-slate-400">{formatCurrency(trade.entry)}</td>
                  <td className="px-6 py-4 font-mono font-bold text-slate-900 dark:text-white">{formatCurrency(trade.exit)}</td>
                  <td className="px-6 py-4">
                    <div className={cn("font-black flex flex-col", trade.pnl >= 0 ? "text-apple-green" : "text-apple-red")}>
                      <span>{trade.pnl >= 0 ? '+' : ''}{formatCurrency(trade.pnl)}</span>
                      <span className="text-[10px] opacity-70 tracking-widest">({trade.pnlPercent.toFixed(2)}%)</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right rounded-r-3xl">
                    <div className={cn("inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-black tracking-widest",
                      trade.status === 'WIN' ? "bg-apple-green/10 text-apple-green" : "bg-apple-red/10 text-apple-red")}>
                      {trade.status === 'WIN' ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                      {trade.status === 'WIN' ? 'GAGNÉ' : 'PERDU'}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}

