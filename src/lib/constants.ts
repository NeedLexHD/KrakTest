import { Pair } from './dataEngine';

export type BotType = 'Scalper' | 'TrendFollower' | 'Arbitrage' | 'Grid' | 'MeanReversion';

export const BOT_COLORS: Record<BotType, string> = {
  Scalper: '#007AFF', // Bleu
  TrendFollower: '#34C759', // Vert
  Arbitrage: '#BF5AF2', // Violet
  Grid: '#FF9500', // Orange
  MeanReversion: '#FF2D55', // Rose
};

export const BOT_NAMES_FR: Record<BotType, string> = {
  Scalper: 'Scalper',
  TrendFollower: 'Suiveur de Tendance',
  Arbitrage: 'Arbitrage',
  Grid: 'Grille de Trading',
  MeanReversion: 'Retour à la Moyenne',
};

export const BOT_DESCRIPTIONS_FR: Record<BotType, string> = {
  Scalper: 'Exécute un grand nombre de transactions sur de très courtes périodes pour capturer de petits mouvements de prix. Idéal pour les marchés volatils à haute fréquence.',
  TrendFollower: 'Identifie et suit la direction dominante du marché. Achète lors des hausses et vend lors des baisses confirmées par des indicateurs comme les moyennes mobiles.',
  Arbitrage: 'Exploite les différences de prix d\'un même actif sur différentes paires ou plateformes. Stratégie à faible risque visant des profits quasi-garantis.',
  Grid: 'Place des ordres d\'achat et de vente à intervalles réguliers autour d\'un prix fixe, créant une "grille". Très efficace dans les marchés latéraux (range).',
  MeanReversion: 'Repose sur l\'idée que les prix reviennent toujours vers leur moyenne historique après un mouvement extrême. Vend quand c\'est suracheté, achète quand c\'est survendu.',
};

export const STRATEGY_DESCRIPTIONS_FR: Record<string, string> = {
  'ma-cross': 'Croisement de moyennes mobiles (Fast/Slow). Signal d\'achat quand la rapide passe au-dessus de la lente.',
  'rsi': 'Indice de Force Relative. Achète quand le RSI est < 30 (survendu) et vend quand > 70 (suracheté).',
  'grid': 'Grille de trading automatique. Place des ordres d\'achat en bas et de vente en haut de manière répétitive.',
  'mom-trend': 'Combine Momentum (MACD) et Tendance (EMA 200) pour des entrées haute probabilité.',
  'bb-squeeze': 'Bandes de Bollinger. Détecte les phases de faible volatilité suivies d\'explosions de prix.',
  'vwap': 'Prix moyen pondéré par le volume. Cherche les retours vers la valeur intrinsèque de la session.',
  'breakout': 'Détecte les cassures de niveaux clés avec une augmentation significative du volume.',
  'dca': 'Dollar Cost Averaging. Achète régulièrement pour lisser le prix d\'entrée moyen.',
  'scalp': 'Scalping ultra-rapide basé sur de petites variations de prix et des indicateurs de momentum.',
  'zscore': 'Analyse statistique de l\'écart-type. Parie sur le retour à la normale des prix.',
  'arb': 'Arbitrage triangulaire entre trois paires de devises pour capturer des micro-profits sans risque.',
  'sentiment': 'Analyse le sentiment du marché (Fear & Greed Index) pour acheter la peur et vendre l\'euphorie.',
  'stoch': 'Oscillateur Stochastique. Identifie les points de retournement potentiels dans les zones extrêmes.',
  'psar': 'Parabolic SAR. Fournit des points d\'arrêt et d\'inversion pour suivre les tendances fortes.',
  'supertrend': 'Indicateur de suivi de tendance robuste utilisant l\'ATR pour définir les niveaux de stop.',
};

export const BOT_CONFIGS = [
  { id: 'b1', name: 'Alpha Scalper', type: 'Scalper' as BotType, pair: 'BTC/EUR' as Pair, status: 'Actif', profit: 1240.50, winRate: 68.4 },
  { id: 'b2', name: 'Trend Master', type: 'TrendFollower' as BotType, pair: 'ETH/EUR' as Pair, status: 'Actif', profit: 850.20, winRate: 62.1 },
  { id: 'b3', name: 'Arbi-Bot', type: 'Arbitrage' as BotType, pair: 'SOL/EUR' as Pair, status: 'En pause', profit: 420.15, winRate: 92.5 },
  { id: 'b4', name: 'Grid Runner', type: 'Grid' as BotType, pair: 'XRP/EUR' as Pair, status: 'Actif', profit: -120.40, winRate: 45.2 },
  { id: 'b5', name: 'Mean Machine', type: 'MeanReversion' as BotType, pair: 'ADA/EUR' as Pair, status: 'Actif', profit: 310.80, winRate: 58.9 },
];
