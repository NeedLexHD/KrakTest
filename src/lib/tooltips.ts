// 📚 Toutes les annotations d'aide du système
// Import: import { TOOLTIPS } from '@/lib/tooltips'
// Usage: <TooltipIcon text={TOOLTIPS.chart.title} />

export const TOOLTIPS = {
  // ===== MODULE GRAPHIQUE =====
  chart: {
    title: 'Affichage temps réel de la courbe de prix. Double-cliquez pour fullscreen. TradingView intégré avec tous les indicateurs techniques.',
    pairSelector: 'Sélectionnez la paire à trader. Crypto et Actions au même endroit. Cliquez ⭐ pour ajouter aux favoris.',
    timeframe: '1m, 5m, 15m, 1h, 4h, 1j, 1M. Données historiques: 500 dernières bougies.',
    candleType: 'Chandeliers japonais (OHLC), Ligne, Renko, etc. Format le plus intuitif pour les patterns.',
    indicators: 'RSI (momentum), MACD (tendance), Bandes de Bollinger (volatilité). Cliquez sur l\'indicateur pour explication détaillée.',
    drawingTools: 'Dessinez sur le chart: lignes de tendance, niveaux de support/résistance, rectangles. Sauvegardé automatiquement.',
    volume: 'Volume d\'échanges à ce prix. Barre haute = beaucoup de trading. Bas = peu d\'intérêt.',
    zoom: 'Zoom in/out avec la molette. Glissez pour naviguer dans l\'historique.',
  },

  // ===== MODULE CARNET D'ORDRES =====
  orderbook: {
    title: 'Carnet d\'ordres en temps réel. Vert = Acheteurs (Bids). Rouge = Vendeurs (Asks). Volume cumulé = Profondeur du marché.',
    price: 'Prix actuel au marché. Écart entre meilleur achat et meilleure vente = Spread (frais implicites).',
    amount: 'Quantité en crypto disponible à ce prix (en BTC, ETH, etc.).',
    total: 'Volume cumulé jusqu\'à ce prix niveau. Haut = bonne liquidité. Bas = attention aux slippages!',
    clickToFill: 'Cliquez sur un prix pour pré-remplir le formulaire d\'ordre à ce prix.',
    spread: 'Écart achat/vente. Petit spread = liquidité élevée, trading facile.',
    liquidityIndicator: 'Vert foncé = liquidité forte (facile de trader). Vert clair = moins de liquide (risque de glissement de prix).',
    depthChart: 'Graphique visuel de la profondeur du marché. Montagnes hautes = gros ordres à attendre.',
  },

  // ===== MODULE FORMULAIRE D'ORDRE =====
  orderForm: {
    title: 'Formulaire pour passer des ordres. Marché = immédiat, Limite = attendre le prix. SL/TP = protection automatique.',
    orderType: {
      market: 'Exécution IMMÉDIATE au meilleur prix actuel. Prix exact imprévisible (slippage possible). Rapide!',
      limit: 'Attendre le prix spécifique que VOUS avez fixé. Peut NE PAS s\'exécuter si le prix ne l\'atteint jamais.',
      stop: 'Ordre de VENTE si le prix baisse à ce niveau. Protection contre les pertes (Stop Loss).',
      takeProfit: 'Ordre de VENTE si le prix monte à ce niveau. Ferme la position avec profit automatiquement.',
      stopLimit: 'Combinaison: Stop à un prix, puis Limite à un autre. Plus de contrôle mais plus complexe.',
    },
    price: 'Prix d\'exécution en euros. Marché: prix actuel (non modifiable). Limite: votre prix cible. Cliquez sur le carnet pour auto-remplir!',
    amount: 'Quantité en crypto (ex: 0.5 BTC) ou actions (ex: 10 NVDA). Montant min affichage: 10€. Max: votre solde.',
    total: 'Montant total = Prix × Quantité. Affiche aussi les FRAIS Kraken (taker 0.26%, maker 0.16%).',
    slippage: 'Différence entre prix annoncé et prix exécuté (en Marché). Haut slippage = mauvaise liquidité.',
    fees: 'Frais de trading Kraken: 0.26% en taker (market), 0.16% en maker (limit). Réduits avec volume.',
    stopLoss: 'Prix de vente AUTOMATIQUE si le prix baisse = Protection! À toujours mettre si possible.',
    takeProfit: 'Prix de vente AUTOMATIQUE si le prix monte = Fixe un objectif! Les deux SL et TP peuvent être actifs.',
    percentageButtons: 'Racourcis: 50%, 100%, 150% de votre solde. Utile pour les traders expérimentés.',
    postOnly: 'Limit order qui refuse d\'être taker (frais maker). Avancé!',
    immediateOrCancel: 'Exécute immédiatement, sinon annule. Ne reste pas en carnet.',
  },

  // ===== MODULE POSITIONS =====
  positions: {
    title: 'Vos positions OUVERTES actuellement. Alerte rouge si P&L < -20%. Cliquez pour modifier ou fermer.',
    pair: 'Paire en trading (ex: BTC/EUR). Haut à gauche = devise (BTC). Bas à droite = devise de cotation (EUR).',
    entry: 'Prix d\'achat initial de cette position. Référence pour calculer le profit/perte.',
    current: 'Prix actuel au marché. En temps réel, mis à jour toutes les secondes.',
    pnl: 'Profit & Loss = (Cours Actuel - Cours Entrée) × Montant. Vert = gain, rouge = perte.',
    pnlPercent: 'P&L en pourcentage. +5% = très bon, -20% = alerte rouge (attention!). Utile pour comparer avec d\'autres positions.',
    amount: 'Quantité détenue. Ex: 0.18 BTC = ~€16.600 si BTC à 92k€.',
    strategy: 'Stratégie/Bot utilisé pour cet ordre. Ex: MA-Cross, RSI, Grid. Important pour tracking par strat.',
    stopLoss: 'Stop Loss associé (s\'il existe). Vente auto à ce prix si ça descend.',
    takeProfit: 'Take Profit associé (s\'il existe). Vente auto à ce prix si ça monte.',
    modifyButton: 'Cliquez pour modifier SL/TP, commenter ou clôturer manuellement.',
    closeButton: 'Ferme la position IMMÉDIATEMENT au prix marché actuel. ATTENTION: Irréversible!',
    alertRedZone: 'P&L < -20%: alerte rouge = à surveiller! Envisagez peut-être de fermer ou d\'ajuster SL.',
  },

  // ===== MODULE STATS =====
  stats: {
    totalBalance: 'Votre capital TOTAL en euros. Cash + valeur réelle de vos positions (positions valorisées au prix actuel).',
    totalBalanceChange: 'Gain/Perte total depuis le début en euros et %.',
    activePositions: 'Nombre de positions OUVERTES actuellement. 0 = pas de risque actif.',
    allocation: 'Répartition en %. Exemple: 40% Crypto, 30% Actions, 30% Cash. Aide à voir l\'exposition réelle.',
    fear_greed: 'Indice 0-100 (CryptoFear Index). 0=Peur majeure (BON ACHAT?). 100=Euphorie (ATTENTION!). Psychologie du marché.',
    pnl_24h: 'Gain/Perte sur les 24 DERNIÈRES HEURES. Utilise prix de 24h ago.',
    pnl_7d: 'Gain/Perte sur les 7 DERNIERS JOURS.',
    roi: 'Return on Investment = P&L total / Capital investi × 100. Si vous avez investi 10k€ et gagné 1k€ = +10% ROI.',
    drawdown: 'Baisse maximale depuis le point haut. -30% = vous aviez 30% de moins à un moment. Important pour la psychologie!',
    winRate: 'Pourcentage de trades gagnants. 60% = mieux que random (50%).',
    profitFactor: 'Gains totaux / Pertes totales. 2.0 = 2x plus de gains que pertes. Au-dessus de 1.5 = bon système!',
  },

  // ===== MODULE ANALYSE TECHNIQUE =====
  analysis: {
    title: 'Analyse technique complète. Indicateurs, signaux, momentum. Cliquez sur chaque pour explication Gemini.',
    rsi: 'RSI (14): Relative Strength Index. 0-100. <30 = Survendu (achat?), >70 = Suracheté (vente?). 50 = neutre.',
    rsiExplanation: 'Mesure la force du mouvement. Divergence RSI/Prix = signal fort (prix monte mais RSI faible = retournement possible).',
    macd: 'MACD: Indicateur de tendance. Ligne signal (bleu). Croisement = changement de tendance. Histogramme = force.',
    macdExplanation: 'MACD > Signal line = haussier (achat possible). MACD < Signal = baissier (vente possible). Zéro crossing important!',
    bollinger: 'Bandes de Bollinger: 3 courbes autour du prix. Vert pâle = volatilité, écarts = tendance. Rebonds aux bandes classiques.',
    bollingerExplanation: 'Prix > bande haute = suracheté, souvent rebond vers la moyenne. Prix < bande basse = survendu, rebond vers la moyenne.',
    movingAverages: 'MA: Moyenne Mobile. 20j = court terme, 50j = moyen, 200j = long terme. Croisements = signaux (MA-Cross).',
    maExplanation: 'Prix > MA200 = tendance haussière de long terme. Croisement MA50/MA200 = signal majeur.',
    volume: 'Volume d\'échanges. Haut volume + prix hausse = confirmation (fort). Bas volume + prix hausse = faible, risque.',
    momentum: 'Vitesse et direction du mouvement. Haut = mouvement fort, Bas = stagnation ou consolidation.',
    signals: 'Signaux générés par vos STRATÉGIES ACTIVES. Vert = BUY, rouge = SELL. Force du signal en % (plus = plus sûr).',
    bullish: 'Signal HAUSSIER = tendance à la hausse. Possibilité d\'achat.',
    bearish: 'Signal BAISSIER = tendance à la baisse. Possibilité de vente ou de prudence.',
  },

  // ===== MODULE HISTORIQUE =====
  history: {
    title: 'Tous vos trades FERMÉS. Stats W/L, filtres, export PDF/CSV.',
    date: 'Date et heure de fermeture du trade.',
    pair: 'Paire tradée (BTC/EUR, TSLA, etc.).',
    type: 'BUY (achat) ou SELL (vente).',
    entry: 'Prix d\'achat initial.',
    exit: 'Prix de vente final.',
    amount: 'Quantité tradée.',
    pnl: 'Profit & Loss en euros ET en %.',
    duration: 'Combien de temps la position a été ouverte (ex: 2h 30m).',
    status: 'WIN (gain) ou LOSS (perte). Vert/rouge.',
    strategy: 'Stratégie utilisée pour ce trade.',
    filter: 'Filtrez par paire, par stratégie, par statut (win/loss), par daterange.',
    sort: 'Triez par date, P&L, durée, etc.',
    export: 'Téléchargez en CSV (Excel) ou PDF (rapport). Utile pour impôts et analyser votre performance.',
    stats: 'Voir au-dessus: Total Trades, W/L Count, Win Rate %, Profit Factor. KPIs clés pour évaluer votre système.',
  },

  // ===== MODULE IA ADVISOR =====
  aiAdvisor: {
    title: 'Conseiller IA Gemini. Analyse le marché, explique les stratégies, propose des actions. Historique sauvegardé.',
    chatInput: 'Posez vos questions! Ex: "C\'est quoi le RSI?", "Que penses-tu de BTC maintenant?", "Explique la stratégie MA-Cross".',
    reliability: 'Score 0-100% de confiance de la réponse. Plus haut = plus fiable. Basé sur les sources et contexte.',
    sources: 'URLs fournies par l\'IA pour vérifier ses sources. Important pour due diligence!',
    actionButton: 'Bouton magique: Appliquer directement une stratégie/config proposée par l\'IA. Ex: "Activer RSI avec période 14".',
    history: 'Tous vos échanges sauvegardés localement. Cliquez sur ancien message pour continuer cette conversation.',
    delete: 'Supprimez une conversation entière.',
    export: 'Exportez le chat en PDF pour référence future.',
    clearAll: 'Supprimez TOUT l\'historique. ATTENTION: Irréversible!',
    aiModel: 'Utilise Gemini Flash (rapide) + multi-key rotation (résilience). Réponses en JSON structuré.',
  },

  // ===== MODULE PARAMÈTRES =====
  settings: {
    title: 'Configuration du système, API, stratégies, notifications.',
    apiKeys: 'Clés publique + privée Kraken. Jamais exposer! Stockée sécurisée en env vars. Cliquez pour tester connexion à Kraken.',
    geminiKeys: 'Clés API Gemini pour l\'IA Advisor. Stockée aussi en env vars. Multi-key pour résilience (429 handling).',
    theme: 'Light/Dark mode. Sync avec OS ou manuel. Important pour les yeux!',
    strategies: 'Activez/désactivez les bots (MA-Cross, RSI, Grid, Scalp, Mom-Trend, BB-Squeeze). Actif = génère des signaux.',
    strategyParams: 'Paramètres de chaque stratégie. Ex: RSI période, MACD fast/slow, Grid step %, etc.',
    tradeAmount: 'Montant en euros par ordre AUTO. Ex: 100€ = chaque order fera 100€. Important pour la taille de position!',
    maxOpenPositions: 'Nombre max de positions ouvertes simultanément. Anti-drawdown. Ex: 5 max = max 5 positions à la fois.',
    notifications: 'Email/Push si ordre exécuté, SL/TP hit, stratégie erreur, API down. Important de rester alert!',
    leverage: 'Pour le FUTURES (si disponible). 1x = spot (pas de leverage), 2-5x = futures (risqué!). TRÈS risqué!',
    slippageTolerance: 'Max slippage toléré en Marché. Ex: 0.5% = refuse les ordres avec >0.5% de slippage.',
  },

  // ===== GLOBAUX =====
  global: {
    modeToggle: 'Mode SIMPLE: interface épurée, débutants. Mode AVANCÉ: tous les outils, traders pro. Bascule facile!',
    refreshRate: 'Fréquence de mise à jour des données: Temps réel (1-2s), ou moins de charge (5-10s). Configurable.',
    darkMode: 'Mode sombre pour réduire la fatigue oculaire. Important si vous tradez longtemps!',
    responsiveDesign: 'Interface adaptée desktop, tablet, mobile. Graphique redimensionne, modules stackent intelligemment.',
    keyboard: 'Raccourcis clavier: CTRL+ENTER = valider ordre, TAB = naviguer, ESC = fermer modal.',
    help: 'Vous lisez ceci! Hover les ? partout pour aide contextuelle. Tooltips en français, pédagogiques.',
  },
};

// Fonction utilitaire pour accéder facilement
export const getTooltip = (path: string): string => {
  const keys = path.split('.');
  let current: any = TOOLTIPS;
  
  for (const key of keys) {
    current = current?.[key];
  }
  
  return typeof current === 'string' ? current : 'Aide non disponible pour ce champ.';
};

// Types TypeScript pour auto-completion
export type TooltipPath = 
  | 'chart.title'
  | 'orderbook.title'
  | 'orderForm.title'
  | 'positions.title'
  | 'stats.totalBalance'
  | 'analysis.title'
  | 'history.title'
  | 'aiAdvisor.title'
  | 'settings.title'
  | string;
