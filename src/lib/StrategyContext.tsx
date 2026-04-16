import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { BotType } from './constants';

// ── Risk config par bot ───────────────────────────────────────────────────────
export interface BotRiskConfig {
  maxDailyLoss: number;   // % du capital alloué
  stopLoss: number;       // % stop-loss par trade
  takeProfit: number;     // % take-profit par trade
  maxOpenPositions: number;
  autoClose: boolean;     // fermer auto si daily loss atteint
}

// ── Planificateur par bot ─────────────────────────────────────────────────────
export interface BotSchedule {
  always: boolean;        // 24/7
  from: string;           // "09:00"
  to: string;             // "17:00"
  pauseWeekend: boolean;
}

// ── Config stratégie ──────────────────────────────────────────────────────────
export interface StrategyConfig {
  id: string;
  name: string;
  botType: BotType;
  description: string;
  isActive: boolean;
  settings: Record<string, any>;
  risk: BotRiskConfig;
  schedule: BotSchedule;
}

interface StrategyContextType {
  strategies: StrategyConfig[];
  toggleStrategy: (id: string) => void;
  updateStrategySettings: (id: string, settings: Record<string, any>) => void;
  updateStrategyRisk: (id: string, risk: Partial<BotRiskConfig>) => void;
  updateStrategySchedule: (id: string, schedule: Partial<BotSchedule>) => void;
}

// ── Defaults par type ─────────────────────────────────────────────────────────
const defaultRisk: Record<BotType, BotRiskConfig> = {
  Scalper:       { maxDailyLoss: 2,  stopLoss: 0.5, takeProfit: 0.8,  maxOpenPositions: 5,  autoClose: true },
  TrendFollower: { maxDailyLoss: 5,  stopLoss: 3.0, takeProfit: 8.0,  maxOpenPositions: 3,  autoClose: true },
  MeanReversion: { maxDailyLoss: 4,  stopLoss: 2.0, takeProfit: 4.0,  maxOpenPositions: 4,  autoClose: true },
  Grid:          { maxDailyLoss: 8,  stopLoss: 10.0,takeProfit: 15.0, maxOpenPositions: 10, autoClose: false },
  Arbitrage:     { maxDailyLoss: 1,  stopLoss: 0.3, takeProfit: 0.5,  maxOpenPositions: 6,  autoClose: true },
};

const defaultSchedule: Record<BotType, BotSchedule> = {
  Scalper:       { always: true,  from: '00:00', to: '23:59', pauseWeekend: false },
  TrendFollower: { always: true,  from: '00:00', to: '23:59', pauseWeekend: false },
  MeanReversion: { always: false, from: '09:00', to: '22:00', pauseWeekend: true  },
  Grid:          { always: true,  from: '00:00', to: '23:59', pauseWeekend: false },
  Arbitrage:     { always: true,  from: '00:00', to: '23:59', pauseWeekend: false },
};

// ── Stratégies par défaut ─────────────────────────────────────────────────────
function withDefaults(
  base: Omit<StrategyConfig, 'risk' | 'schedule'>
): StrategyConfig {
  return {
    ...base,
    risk: { ...defaultRisk[base.botType] },
    schedule: { ...defaultSchedule[base.botType] },
  };
}

const DEFAULT_STRATEGIES: StrategyConfig[] = [
  withDefaults({ id: 'ma-cross',   name: 'MA Crossover',         botType: 'TrendFollower', isActive: true, description: "Croise deux moyennes mobiles (rapide/lente) pour détecter les retournements de tendance et générer des signaux d'achat/vente.", settings: { fastPeriod: 9, slowPeriod: 21, timeframe: '1m', pair: 'BTC/EUR' } }),
  withDefaults({ id: 'rsi',        name: 'RSI Mean Reversion',   botType: 'MeanReversion', isActive: true, description: "Utilise le RSI pour identifier les zones de surachat et survente, et anticiper un retour vers la moyenne du marché.", settings: { period: 14, oversold: 30, overbought: 70, pair: 'ETH/EUR' } }),
  withDefaults({ id: 'grid',       name: 'Grid Trading',         botType: 'Grid',          isActive: true, description: "Place automatiquement des ordres d'achat et de vente à intervalles réguliers dans une fourchette de prix définie.", settings: { upper: 90000, lower: 80000, levels: 10, investment: 100, pair: 'BTC/EUR' } }),
  withDefaults({ id: 'mom-trend',  name: 'Momentum + Trend',     botType: 'TrendFollower', isActive: true, description: "Combine le MACD et une EMA longue pour confirmer la direction de la tendance avant d'entrer en position.", settings: { fast: 12, slow: 26, ema: 200, timeframe: '1h' } }),
  withDefaults({ id: 'bb-squeeze', name: 'BB Squeeze',           botType: 'Scalper',       isActive: true, description: "Détecte les compressions de volatilité via les Bandes de Bollinger et anticipe les explosions de cours imminentes.", settings: { period: 20, stdDev: 2.0, threshold: 0.05, pair: 'SOL/EUR' } }),
  withDefaults({ id: 'vwap',       name: 'VWAP Reversion',       botType: 'MeanReversion', isActive: true, description: "Trade les déviations significatives par rapport au VWAP journalier, en pariant sur un retour à la moyenne pondérée.", settings: { deviation: 1.5, session: 'Daily', timeframe: '5m', pair: 'BTC/EUR' } }),
  withDefaults({ id: 'breakout',   name: 'Volume Breakout',      botType: 'Scalper',       isActive: true, description: "Identifie les cassures de niveaux clés confirmées par un volume anormalement élevé pour des entrées à fort momentum.", settings: { lookback: 20, volMult: 2.5, breakout: 1.0, pair: 'DOT/EUR' } }),
  withDefaults({ id: 'dca',        name: 'DCA Bot',              botType: 'TrendFollower', isActive: true, description: "Investit une somme fixe à intervalles réguliers ou lors de baisses significatives pour lisser le prix d'entrée moyen.", settings: { amount: 50, frequency: 'Daily', dipTrigger: 5.0, pair: 'BTC/EUR' } }),
  withDefaults({ id: 'scalp',      name: 'Scalping Bot',         botType: 'Scalper',       isActive: true, description: "Effectue de nombreuses petites transactions sur de très courts intervalles pour capitaliser sur les micro-fluctuations de prix.", settings: { fastEma: 5, slowEma: 13, targetProfit: 0.2, timeframe: '1m' } }),
  withDefaults({ id: 'zscore',     name: 'Z-Score Reversion',    botType: 'MeanReversion', isActive: true, description: "Mesure statistiquement l'écart d'un actif à sa moyenne historique via le Z-Score pour anticiper les retours à la norme.", settings: { lookback: 50, entryZ: 2.5, exitZ: 0.5, pair: 'ETH/EUR' } }),
  withDefaults({ id: 'arb',        name: 'Triangular Arbitrage', botType: 'Arbitrage',     isActive: true, description: "Exploite les inefficiences de prix entre trois paires de trading pour réaliser un profit sans risque directionnel.", settings: { base: 'BTC/EUR', p2: 'ETH/BTC', p3: 'ETH/EUR', minProfit: 0.5 } }),
  withDefaults({ id: 'sentiment',  name: 'Sentiment Bot',        botType: 'TrendFollower', isActive: true, description: "Analyse l'indice Fear & Greed du marché crypto pour acheter en période de peur extrême et vendre en euphorie.", settings: { fearBuy: 20, greedSell: 80, holdTime: 48, pair: 'BTC/EUR' } }),
  withDefaults({ id: 'stoch',      name: 'Stochastic Reversal',  botType: 'MeanReversion', isActive: true, description: "Utilise l'oscillateur stochastique pour identifier les retournements dans les zones de surachat et survente extrêmes.", settings: { kPeriod: 14, dPeriod: 3, oversold: 20, overbought: 80 } }),
  withDefaults({ id: 'psar',       name: 'Parabolic SAR',        botType: 'TrendFollower', isActive: true, description: "Suit la tendance à l'aide du SAR parabolique, en ajustant dynamiquement le stop-loss pour sécuriser les gains.", settings: { step: 0.02, max: 0.2, timeframe: '1h', pair: 'SOL/EUR' } }),
  withDefaults({ id: 'supertrend', name: 'SuperTrend',           botType: 'TrendFollower', isActive: true, description: "Indicateur de tendance combinant l'ATR et un multiplicateur pour générer des signaux clairs de retournement de marché.", settings: { period: 10, multiplier: 3.0, timeframe: '4h', pair: 'BTC/EUR' } }),

  // ── 5 SAFE (faible risque, stable) ────────────────────────────────────────
  withDefaults({ id: 'ichimoku',   name: 'Ichimoku Cloud',       botType: 'TrendFollower', isActive: false, description: "Système japonais multi-composants (Tenkan/Kijun/Kumo). Signal BUY quand le prix est au-dessus du nuage ET que Tenkan croise Kijun vers le haut. Fiabilité institutionnelle.", settings: { conversion: 9, base: 26, span: 52, pair: 'BTC/EUR' } }),
  withDefaults({ id: 'obv-trend',  name: 'OBV Trend',            botType: 'TrendFollower', isActive: false, description: "On Balance Volume : suit l'accumulation/distribution du volume. Quand l'OBV fait un nouveau sommet avant le prix, anticipate le mouvement. Stratégie lente et sûre.", settings: { period: 20, pair: 'ETH/EUR' } }),
  withDefaults({ id: 'donchian',   name: 'Donchian Breakout',    botType: 'TrendFollower', isActive: false, description: "Turtle Trading : achat cassure du plus haut sur N bougies, vente cassure du plus bas. Approche systématique classique à faible fréquence.", settings: { period: 20, pair: 'BTC/EUR' } }),
  withDefaults({ id: 'tema',       name: 'Triple EMA',           botType: 'TrendFollower', isActive: false, description: "Triple confirmation par 3 EMA (rapide/medium/lente) alignées dans le même sens avant d'entrer. Filtre les faux signaux, adapté aux tendances fortes.", settings: { fast: 8, mid: 21, slow: 55, pair: 'SOL/EUR' } }),
  withDefaults({ id: 'atr-trail',  name: 'ATR Trailing Stop',    botType: 'TrendFollower', isActive: false, description: "Utilise l'ATR pour un stop-loss dynamique et adaptatif. BUY quand le prix dépasse EMA + 1.5×ATR, avec stop suiveur automatique pour sécuriser les gains.", settings: { period: 14, multiplier: 1.5, pair: 'AVAX/EUR' } }),

  // ── 5 AGRESSIVES (haut risque, haut rendement) ────────────────────────────
  withDefaults({ id: 'rsi-div',    name: 'RSI Divergence',       botType: 'Scalper',       isActive: false, description: "Divergence haussière : prix fait un plus bas mais RSI fait un plus haut = signal de retournement fort. Haute conviction, peu fréquent. Version agressive du RSI.", settings: { period: 14, lookback: 5, pair: 'ETH/EUR' } }),
  withDefaults({ id: 'keltner-bo', name: 'Keltner Breakout',     botType: 'Scalper',       isActive: false, description: "Version agressive des bandes Bollinger : utilise l'ATR au lieu de l'écart-type. Cassure violente au-dessus du Keltner = momentum extrême. Forte fréquence.", settings: { period: 20, multiplier: 2.0, pair: 'DOGE/EUR' } }),
  withDefaults({ id: 'hma-cross',  name: 'Hull MA Cross',        botType: 'Scalper',       isActive: false, description: "Hull Moving Average : la MA la plus réactive. Croisement HMA = entrée rapide avec minimal lag. Parfait pour scalping sur crypto volatile.", settings: { period: 16, pair: 'SOL/EUR' } }),
  withDefaults({ id: 'mom-burst',  name: 'Momentum Burst',       botType: 'Scalper',       isActive: false, description: "Détecte les explosions de prix : mouvement X% en Y bougies confirmé par volume anormal. Signal rare mais à fort potentiel de gain rapide.", settings: { period: 5, threshold: 2.0, volMult: 2.0, pair: 'XRP/EUR' } }),
  withDefaults({ id: 'cci-rev',    name: 'CCI Reversal',         botType: 'MeanReversion', isActive: false, description: "Commodity Channel Index : CCI croise le niveau ±100 pour signaler un momentum extremal. Plus violent que RSI/Stoch, donne des signaux en avance sur les retournements.", settings: { period: 20, pair: 'AVAX/EUR' } }),
];

const STORAGE_KEY = 'krakenbot_strategies_v1';

function loadStrategies(): StrategyConfig[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return DEFAULT_STRATEGIES;
    const parsed: StrategyConfig[] = JSON.parse(saved);
    // Merge saved state with defaults (handles new strategies added in updates)
    return DEFAULT_STRATEGIES.map(def => {
      const found = parsed.find(s => s.id === def.id);
      return found ? { ...def, ...found, settings: { ...def.settings, ...found.settings } } : def;
    });
  } catch {
    return DEFAULT_STRATEGIES;
  }
}

// ── Context ───────────────────────────────────────────────────────────────────
const StrategyContext = createContext<StrategyContextType | undefined>(undefined);

export function StrategyProvider({ children }: { children: ReactNode }) {
  const [strategies, setStrategies] = useState<StrategyConfig[]>(loadStrategies);

  // Persiste à chaque changement
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(strategies));
  }, [strategies]);

  const toggleStrategy = (id: string) =>
    setStrategies(prev => prev.map(s => s.id === id ? { ...s, isActive: !s.isActive } : s));

  const updateStrategySettings = (id: string, settings: Record<string, any>) =>
    setStrategies(prev => prev.map(s => s.id === id ? { ...s, settings: { ...s.settings, ...settings } } : s));

  const updateStrategyRisk = (id: string, risk: Partial<BotRiskConfig>) =>
    setStrategies(prev => prev.map(s => s.id === id ? { ...s, risk: { ...s.risk, ...risk } } : s));

  const updateStrategySchedule = (id: string, schedule: Partial<BotSchedule>) =>
    setStrategies(prev => prev.map(s => s.id === id ? { ...s, schedule: { ...s.schedule, ...schedule } } : s));

  return (
    <StrategyContext.Provider value={{ strategies, toggleStrategy, updateStrategySettings, updateStrategyRisk, updateStrategySchedule }}>
      {children}
    </StrategyContext.Provider>
  );
}

export function useStrategies() {
  const context = useContext(StrategyContext);
  if (context === undefined) throw new Error('useStrategies must be used within a StrategyProvider');
  return context;
}
