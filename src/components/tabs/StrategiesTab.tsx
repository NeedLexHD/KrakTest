import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { Activity, Play, Square, Settings, Zap, Briefcase, Clock, BarChart2 } from 'lucide-react';
import { useStrategies, StrategyConfig, BotRiskConfig, BotSchedule } from '../../lib/StrategyContext';
import { useDataEngine } from '../../lib/dataEngine';
import { BotType, BOT_NAMES_FR, BOT_COLORS } from '../../lib/constants';
import { cn } from '../../lib/utils';
import StrategyConfigModal from './StrategyConfigModal';
import BotTradesPanel from './BotTradesPanel';

// ── Seed RNG ──────────────────────────────────────────────────────────────────
function seedRng(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  return () => { h ^= h << 13; h ^= h >> 17; h ^= h << 5; return (h >>> 0) / 0xffffffff; };
}

function getInitialStats(id: string) {
  const rng = seedRng(id);
  return {
    pnl: parseFloat(((rng() * 600 - 100)).toFixed(2)),
    trades: Math.floor(rng() * 280 + 12),
    winRate: parseFloat((rng() * 30 + 52).toFixed(1)),
  };
}

function getBotBadges(settings: Record<string, any>) {
  const pair = settings.pair || settings.base || null;
  const timeframe = settings.timeframe || null;
  let extra: string | undefined;
  if (settings.frequency) extra = settings.frequency;
  else if (settings.session) extra = settings.session;
  else if (settings.levels) extra = `${settings.levels} niveaux`;
  else if (settings.multiplier) extra = `×${settings.multiplier}`;
  return { pair, timeframe, extra };
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function StrategiesTab() {
  const { strategies, toggleStrategy, updateStrategySettings, updateStrategyRisk, updateStrategySchedule } = useStrategies();
  const { isLive, tradeHistory } = useDataEngine();
  const [activeFilter, setActiveFilter] = useState('ALL');

  // Modals state
  const [configTarget, setConfigTarget] = useState<StrategyConfig | null>(null);
  const [tradesTarget, setTradesTarget] = useState<StrategyConfig | null>(null);

  // Callbacks stables pour que React.memo sur StrategyConfigModal soit efficace
  const handleConfigClose = useCallback(() => setConfigTarget(null), []);
  const handleConfigSave = useCallback((id: string, settings: Record<string, any>, risk: BotRiskConfig, schedule: BotSchedule) => {
    updateStrategySettings(id, settings);
    updateStrategyRisk(id, risk);
    updateStrategySchedule(id, schedule);
  }, [updateStrategySettings, updateStrategyRisk, updateStrategySchedule]);
  const handleTradesClose = useCallback(() => setTradesTarget(null), []);

  // Stats simulées (Paper mode uniquement)
  const [paperStats, setPaperStats] = useState<Record<string, { pnl: number; trades: number; winRate: number }>>(() =>
    Object.fromEntries(strategies.map(s => [s.id, getInitialStats(s.id)]))
  );

  useEffect(() => {
    if (isLive) return; // Pas de simulation en mode live
    const interval = setInterval(() => {
      if (configTarget !== null || tradesTarget !== null) return;
      setPaperStats(prev => {
        const next = { ...prev };
        strategies.forEach(s => {
          if (!s.isActive) return;
          const delta = (Math.random() - 0.44) * 3.5;
          next[s.id] = {
            pnl: parseFloat((prev[s.id].pnl + delta).toFixed(2)),
            trades: prev[s.id].trades + (Math.random() > 0.7 ? 1 : 0),
            winRate: Math.min(95, Math.max(40, parseFloat((prev[s.id].winRate + (Math.random() - 0.5) * 0.3).toFixed(1)))),
          };
        });
        return next;
      });
    }, 5000);
    return () => clearInterval(interval);
  }, [strategies, configTarget, tradesTarget, isLive]);

  // En mode Live : stats calculées depuis les vrais trades
  const liveStats = React.useMemo(() => {
    if (!isLive) return paperStats;
    return Object.fromEntries(strategies.map(s => {
      const botTrades = tradeHistory.filter(t => t.strategy === s.name);
      const pnl = botTrades.reduce((sum, t) => sum + t.pnl, 0);
      const wins = botTrades.filter(t => t.status === 'WIN').length;
      return [s.id, {
        pnl: parseFloat(pnl.toFixed(2)),
        trades: botTrades.length,
        winRate: botTrades.length > 0 ? parseFloat(((wins / botTrades.length) * 100).toFixed(1)) : 0,
      }];
    }));
  }, [isLive, tradeHistory, strategies, paperStats]);

  const activeStrategies = strategies.filter(s => s.isActive);
  const pausedStrategies = strategies.filter(s => !s.isActive);

  return (
    <>
      <div className="flex flex-col h-full overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-apple-purple/10 text-apple-purple">
              <Activity size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-black tracking-tight text-white">Stratégies & Bots</h2>
              <p className="text-xs text-slate-400 font-medium">Gérez vos algorithmes de trading automatisés</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-apple-green/10 border border-apple-green/20">
              <div className="w-1.5 h-1.5 rounded-full bg-apple-green animate-pulse" />
              <span className="text-[10px] font-black text-apple-green">{activeStrategies.length} actives</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10">
              <span className="text-[10px] font-black text-slate-500">{pausedStrategies.length} en pause</span>
            </div>
          </div>
        </div>

        {/* Live Mode Banner — avertit que des vrais ordres partent */}
        {isLive && (
          <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-apple-green/10 border border-apple-green/30 mb-2">
            <div className="w-2 h-2 rounded-full bg-apple-green animate-pulse shrink-0" />
            <div className="flex-1">
              <span className="text-xs font-black text-apple-green uppercase tracking-widest">Mode Live — Trading Réel Actif</span>
              <p className="text-[10px] text-apple-green/70 mt-0.5">⚠️ Les bots actifs envoient de vrais ordres sur Kraken. Activez uniquement les bots que vous avez configurés.</p>
            </div>
          </div>
        )}

        {/* ── ACTIVES ── */}
        {activeStrategies.length > 0 && (
          <>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-2 h-2 rounded-full bg-apple-green animate-pulse" />
              <span className="text-xs font-black text-apple-green uppercase tracking-widest">Actives — {activeStrategies.length} bot{activeStrategies.length > 1 ? 's' : ''} en cours</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 mb-8">
              {activeStrategies.map(strat => {
            const colorHex = BOT_COLORS[strat.botType as BotType] || '#007AFF';
            const stats = liveStats[strat.id] || getInitialStats(strat.id);
            const badges = getBotBadges(strat.settings);
            const isProfitable = stats.pnl >= 0;

            return (
              <motion.div
                key={strat.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "glass-card p-6 flex flex-col gap-4 border transition-all duration-300 cursor-default",
                  strat.isActive
                    ? "border-apple-purple/30 shadow-[0_0_20px_rgba(191,90,242,0.15)]"
                    : "border-white/5 opacity-70"
                )}
              >
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl" style={{ background: colorHex + '18', color: colorHex }}>
                      <Zap size={20} />
                    </div>
                    <div>
                      <h3 className="font-black text-white">{strat.name}</h3>
                      <div className="text-[10px] uppercase font-black tracking-widest mt-0.5" style={{ color: colorHex }}>
                        {BOT_NAMES_FR[strat.botType as BotType] || strat.botType}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleStrategy(strat.id)}
                    className={cn(
                      "flex items-center justify-center p-2 rounded-xl transition-all",
                      strat.isActive
                        ? "bg-apple-red/10 text-apple-red hover:bg-apple-red hover:text-white"
                        : "bg-apple-green/10 text-apple-green hover:bg-apple-green hover:text-white"
                    )}
                    title={strat.isActive ? "Désactiver" : "Activer"}
                  >
                    {strat.isActive
                      ? <Square size={16} className="fill-current" />
                      : <Play size={16} className="fill-current" />}
                  </button>
                </div>

                {/* Description */}
                <p className="text-xs text-slate-400 leading-relaxed">{strat.description}</p>

                {/* Live Stats */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-white/5 rounded-xl p-2.5 flex flex-col gap-0.5">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">P&L</span>
                    <motion.span
                      key={stats.pnl}
                      initial={{ opacity: 0.5 }}
                      animate={{ opacity: 1 }}
                      className={cn("text-sm font-black tabular-nums", isProfitable ? "text-apple-green" : "text-apple-red")}
                    >
                      {isProfitable ? '+' : ''}{stats.pnl.toFixed(2)}€
                    </motion.span>
                  </div>
                  <div className="bg-white/5 rounded-xl p-2.5 flex flex-col gap-0.5">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Trades</span>
                    <span className="text-sm font-black text-white tabular-nums">{stats.trades}</span>
                  </div>
                  <div className="bg-white/5 rounded-xl p-2.5 flex flex-col gap-0.5">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Win%</span>
                    <span className={cn("text-sm font-black tabular-nums", stats.winRate >= 55 ? "text-apple-green" : "text-amber-400")}>
                      {stats.winRate}%
                    </span>
                  </div>
                </div>

                {/* Badges */}
                <div className="flex items-center gap-2 flex-wrap">
                  {badges.pair && (
                    <div className="px-2 py-1 rounded border text-[9px] font-black uppercase tracking-widest" style={{ borderColor: colorHex + '40', background: colorHex + '12', color: colorHex }}>
                      {badges.pair}
                    </div>
                  )}
                  {badges.timeframe && (
                    <div className="px-2 py-1 rounded border border-white/10 bg-white/5 text-slate-300 text-[9px] font-mono flex items-center gap-1">
                      <Clock size={9} />
                      {badges.timeframe}
                    </div>
                  )}
                  {badges.extra && (
                    <div className="px-2 py-1 rounded border border-white/10 bg-white/5 text-slate-300 text-[9px] font-mono">
                      {badges.extra}
                    </div>
                  )}
                  {strat.isActive && isLive && (
                    <div className="ml-auto px-2 py-1 rounded border border-apple-green/20 bg-apple-green/10 text-apple-green text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                      <div className="w-1.5 h-1.5 rounded-full bg-apple-green animate-pulse" />
                      Live
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="border-t border-white/5 pt-3 mt-auto flex gap-2">
                  {/* Voir trades (only if active) */}
                  {strat.isActive && (
                    <button
                      onClick={() => setTradesTarget(strat)}
                      className="flex-1 py-2 bg-white/5 hover:bg-apple-green/10 border border-white/10 hover:border-apple-green/30 text-slate-300 hover:text-apple-green rounded-xl text-[10px] font-black uppercase tracking-widest transition-all gap-2 flex items-center justify-center"
                    >
                      <BarChart2 size={13} />
                      Voir les trades
                    </button>
                  )}
                  {/* Config */}
                  <button
                    onClick={() => setConfigTarget(strat)}
                    className={cn(
                      "py-2 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-apple-purple/30 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all gap-2 flex items-center justify-center",
                      strat.isActive ? "flex-1" : "w-full"
                    )}
                  >
                    <Settings size={13} />
                    Configurer
                  </button>
                </div>
              </motion.div>
            );
          })}
            </div>
          </>
        )}

        {/* ── EN PAUSE ── */}
        {pausedStrategies.length > 0 && (
          <>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-2 h-2 rounded-full bg-slate-600" />
              <span className="text-xs font-black text-slate-500 uppercase tracking-widest">En Pause — {pausedStrategies.length} bot{pausedStrategies.length > 1 ? 's' : ''} inactif{pausedStrategies.length > 1 ? 's' : ''}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {pausedStrategies.map(strat => {
                const colorHex = BOT_COLORS[strat.botType as BotType] || '#007AFF';
                const stats = liveStats[strat.id] || getInitialStats(strat.id);
                const badges = getBotBadges(strat.settings);
                return (
                  <motion.div
                    key={strat.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="glass-card p-6 flex flex-col gap-4 border border-white/5 opacity-60 hover:opacity-80 transition-opacity"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-white/5 text-slate-500">
                          <Zap size={20} />
                        </div>
                        <div>
                          <h3 className="font-black text-slate-400">{strat.name}</h3>
                          <div className="text-[10px] uppercase font-black tracking-widest mt-0.5 text-slate-600">
                            {BOT_NAMES_FR[strat.botType as BotType] || strat.botType}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => toggleStrategy(strat.id)}
                        className="flex items-center justify-center p-2 rounded-xl bg-apple-green/10 text-apple-green hover:bg-apple-green hover:text-white transition-all"
                        title="Activer"
                      >
                        <Play size={16} className="fill-current" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{strat.description}</p>
                    {badges.pair && (
                      <div className="flex items-center gap-2">
                        <div className="px-2 py-1 rounded border border-white/5 bg-white/3 text-slate-600 text-[9px] font-black uppercase tracking-widest">
                          {badges.pair}
                        </div>
                        {badges.timeframe && (
                          <div className="px-2 py-1 rounded border border-white/5 bg-white/3 text-slate-600 text-[9px] font-mono flex items-center gap-1">
                            <Clock size={9} />
                            {badges.timeframe}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="border-t border-white/5 pt-3 mt-auto">
                      <button
                        onClick={() => setConfigTarget(strat)}
                        className="w-full py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-400 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all gap-2 flex items-center justify-center"
                      >
                        <Settings size={13} />
                        Configurer
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modals */}
      <StrategyConfigModal
        strategy={configTarget}
        onClose={handleConfigClose}
        onSave={handleConfigSave}
      />

      <BotTradesPanel
        strategy={tradesTarget}
        liveStats={tradesTarget ? liveStats[tradesTarget.id] : null}
        onClose={handleTradesClose}
      />
    </>
  );
}
