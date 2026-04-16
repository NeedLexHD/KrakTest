import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  TrendingUp, TrendingDown, Activity, Globe, Newspaper,
  Zap, BarChart2, AlertCircle, Info, Bot, Sparkles,
  ArrowUpRight, ArrowDownRight, Minus, BookOpen, Target, X, RefreshCw
} from 'lucide-react';
import { GlowPill } from '../GlowPill';
import { useDataEngine, Candle, Pair } from '../../lib/dataEngine';
import { formatCurrency, cn } from '../../lib/utils';
import { askCryptoAI } from '../../services/geminiService';
import { Tooltip } from '../tooltips/Tooltip';

// ── Calculs techniques ─────────────────────────────────────────────────────────
function calcRSI(data: Candle[], period = 14): number {
  try {
    if (!data || data.length < period + 2) return 50;
    let gains = 0, losses = 0;
    for (let i = data.length - period - 1; i < data.length - 1; i++) {
      const d = (data[i + 1]?.close ?? 0) - (data[i]?.close ?? 0);
      if (d >= 0) gains += d; else losses -= d;
    }
    const rs = losses === 0 ? 99 : gains / losses;
    return Math.round(100 - 100 / (1 + rs));
  } catch { return 50; }
}

function calcEMA(data: Candle[], period: number): number {
  try {
    if (!data || data.length < period) return data?.[data.length - 1]?.close ?? 0;
    const k = 2 / (period + 1);
    let ema = data[data.length - period].close;
    for (let i = data.length - period + 1; i < data.length; i++) {
      ema = data[i].close * k + ema * (1 - k);
    }
    return ema;
  } catch { return 0; }
}

function calcChangePercent(data: Candle[], periods = 24): number {
  try {
    if (!data || data.length < 2) return 0;
    const now = data[data.length - 1]?.close ?? 0;
    const prev = data[Math.max(0, data.length - periods)]?.close ?? now;
    return prev === 0 ? 0 : ((now - prev) / prev) * 100;
  } catch { return 0; }
}

function calcSupRes(data: Candle[]): { support: number; resistance: number } {
  try {
    if (!data || data.length < 20) return { support: 0, resistance: 0 };
    const recent = data.slice(-48);
    const support = Math.min(...recent.map(c => c.low ?? c.close));
    const resistance = Math.max(...recent.map(c => c.high ?? c.close));
    return { support, resistance };
  } catch { return { support: 0, resistance: 0 }; }
}

// Bandes de Bollinger
function calcBB(data: Candle[], period = 20): { upper: number; lower: number; mid: number; width: number; pct: number } {
  try {
    if (!data || data.length < period) return { upper: 0, lower: 0, mid: 0, width: 0, pct: 50 };
    const slice = data.slice(-period).map(c => c.close);
    const mean = slice.reduce((a, b) => a + b, 0) / period;
    const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / period;
    const sd = Math.sqrt(variance);
    const upper = mean + 2 * sd;
    const lower = mean - 2 * sd;
    const width = mean > 0 ? ((upper - lower) / mean) * 100 : 0;
    const last = data[data.length - 1].close;
    const pct = upper > lower ? ((last - lower) / (upper - lower)) * 100 : 50;
    return { upper, lower, mid: mean, width, pct: Math.max(0, Math.min(100, pct)) };
  } catch { return { upper: 0, lower: 0, mid: 0, width: 0, pct: 50 }; }
}

// Volume relatif (ratio courant / moyenne N bougies)
function calcVolTrend(data: Candle[], period = 20): { ratio: number; avgVol: number; lastVol: number } {
  try {
    if (!data || data.length < period + 1) return { ratio: 1, avgVol: 0, lastVol: 0 };
    const slice = data.slice(-(period + 1));
    const avgVol = slice.slice(0, -1).reduce((s, c) => s + (c.volume || 0), 0) / period;
    const lastVol = slice[slice.length - 1].volume || 0;
    return { ratio: avgVol > 0 ? lastVol / avgVol : 1, avgVol, lastVol };
  } catch { return { ratio: 1, avgVol: 0, lastVol: 0 }; }
}

// Stochastique %K (rapide)
function calcStochK(data: Candle[], kPeriod = 14): { k: number; prevK: number } {
  try {
    if (!data || data.length < kPeriod + 1) return { k: 50, prevK: 50 };
    const calc = (slice: Candle[]) => {
      const h = Math.max(...slice.map(c => c.high));
      const l = Math.min(...slice.map(c => c.low));
      return h === l ? 50 : ((slice[slice.length - 1].close - l) / (h - l)) * 100;
    };
    return {
      k: calc(data.slice(-kPeriod)),
      prevK: calc(data.slice(-(kPeriod + 1), -1)),
    };
  } catch { return { k: 50, prevK: 50 }; }
}

// ── Types de signal ────────────────────────────────────────────────────────────
type SigType = 'BUY' | 'SELL' | 'NEUTRAL';

interface Signal {
  label: string;
  value: string;
  signal: SigType;
  text: string;
  detail?: string;
  source?: string;   // Attribution de la source de données
}

function buildSignals(data: Candle[], price: number, pair: string = ''): Signal[] {
  const sym = pair.split('/')[0] || 'L\'actif';
  const rsi = calcRSI(data);
  const ma20 = calcEMA(data, 20);
  const ma50 = calcEMA(data, 50);
  const change24h = calcChangePercent(data, 24);
  const macd12 = calcEMA(data, 12);
  const macd26 = calcEMA(data, 26);
  const macdVal = macd12 - macd26;
  const { support, resistance } = calcSupRes(data);
  const maGap = ma50 > 0 ? ((ma20 - ma50) / ma50 * 100) : 0;
  const priceVsRes = resistance > 0 ? ((price - resistance) / resistance * 100) : 0;
  const priceVsSup = support > 0 ? ((price - support) / support * 100) : 0;
  const bb = calcBB(data);
  const vol = calcVolTrend(data);
  const stoch = calcStochK(data);

  return [
    {
      label: 'Momentum (RSI)',
      value: `${rsi}`,
      signal: rsi > 70 ? 'SELL' : rsi < 30 ? 'BUY' : 'NEUTRAL',
      text: rsi > 75
        ? `Le RSI de ${sym} est à ${rsi}/100, bien au-dessus de 70 (zone de surachat). Les acheteurs sont épuisés — une correction est statistiquement probable à court terme.`
        : rsi > 70
        ? `Le RSI est à ${rsi}/100, près de la zone de surachat (70). Momentum fort mais attention au retournement — attendre une pullback pour entrer.`
        : rsi < 25
        ? `RSI à ${rsi}/100, très survendu. ${sym} a subi une pression vendeuse intense — les probabilités d'un rebond technique augmentent.`
        : rsi < 30
        ? `RSI à ${rsi}/100, zone de survente. Le marché a peut-être surréagi — opportunité de rebond potentielle à surveiller.`
        : `RSI à ${rsi}/100, dans la zone neutre (30-70). Aucun signal extrême — le marché est en équilibre.`,
      detail: 'Le RSI est comme un compteur de vitesse : au-dessus de 70 la crypto est en surchauffe (trop achetée), en dessous de 30 elle est bradée (trop vendue).',
      source: 'Kraken OHLC',
    },
    {
      label: 'Tendance (MA20/50)',
      value: ma20 > ma50 ? 'Haussière ↑' : ma20 < ma50 ? 'Baissière ↓' : 'Neutre →',
      signal: ma20 > ma50 * 1.005 ? 'BUY' : ma20 < ma50 * 0.995 ? 'SELL' : 'NEUTRAL',
      text: ma20 > ma50 * 1.005
        ? `La MM20 (${formatCurrency(ma20)}) dépasse la MM50 (${formatCurrency(ma50)}) de ${maGap.toFixed(1)}%. La tendance court terme est haussière — les traders suiveurs de tendance sont acheteurs.`
        : ma20 < ma50 * 0.995
        ? `La MM20 (${formatCurrency(ma20)}) est sous la MM50 (${formatCurrency(ma50)}) de ${Math.abs(maGap).toFixed(1)}%. Signal baissier — la tendance de fond pousse à la vente.`
        : `MM20 (${formatCurrency(ma20)}) et MM50 (${formatCurrency(ma50)}) sont proches — pas de tendance claire. Attendre une rupture décisive.`,
      detail: 'Les moyennes lissent le prix pour repérer la tendance. Si la moyenne courte passe sous la grande, le prix plonge. Si elle passe au-dessus, il décolle !',
      source: 'Kraken OHLC',
    },
    {
      label: 'Élan (MACD)',
      value: macdVal > 0 ? `+${macdVal.toFixed(2)}` : macdVal.toFixed(2),
      signal: macdVal > 0 ? 'BUY' : macdVal < 0 ? 'SELL' : 'NEUTRAL',
      text: macdVal > 50
        ? `L'élan est très fort : MACD à +${macdVal.toFixed(0)}. Les acheteurs dominent clairement — signal d'achat robuste aligné avec la MA.`
        : macdVal > 0
        ? `MACD positif (+${macdVal.toFixed(2)}) — les acheteurs ont repris la main sur les vendeurs. Confirme une dynamique haussière naissante.`
        : macdVal < -50
        ? `MACD très négatif (${macdVal.toFixed(0)}). Les vendeurs exercent une forte pression sur ${sym} — éviter les positions longues.`
        : `MACD négatif (${macdVal.toFixed(2)}) — la dynamique vendeur l'emporte. Signal baissier, mais pas encore extrême.`,
      detail: 'Le MACD agit comme un radar d\'énergie. S\'il est positif, les acheteurs ont plus d\'énergie que les vendeurs. S\'il est négatif, la tendance penche vers la baisse.',
      source: 'Kraken OHLC',
    },
    {
      label: 'Performance 24h',
      value: `${change24h >= 0 ? '+' : ''}${change24h.toFixed(2)}%`,
      signal: change24h > 3 ? 'BUY' : change24h < -3 ? 'SELL' : 'NEUTRAL',
      text: change24h > 7
        ? `${sym} a progressé de +${change24h.toFixed(1)}% en 24h — mouvement très fort. Attention au risque de pullback après un tel gain.`
        : change24h > 3
        ? `${sym} est en hausse de +${change24h.toFixed(1)}% sur 24h. Momentum positif solide — les acheteurs gardent le contrôle.`
        : change24h < -7
        ? `${sym} a chuté de ${change24h.toFixed(1)}% en 24h — forte pression vendeuse. Possible sur-réaction émotionnelle du marché.`
        : change24h < -3
        ? `Baisse de ${change24h.toFixed(1)}% sur 24h. Signal négatif, mais pas encore panique — surveiller le support.`
        : `Variation modérée de ${change24h.toFixed(1)}% sur 24h. Le marché consolide — attendre un signal plus clair.`,
      detail: 'La variation de la crypto depuis exactement 24 heures. Très pratique pour voir d\'un seul coup d\'oeil si la journée a été bonne ou mauvaise !',
      source: 'Kraken WebSocket',
    },
    {
      label: 'Support / Résistance',
      value: `${formatCurrency(support)} / ${formatCurrency(resistance)}`,
      signal: resistance > 0 && price >= resistance * 0.99 ? 'SELL'
            : support > 0 && price <= support * 1.01 ? 'BUY'
            : 'NEUTRAL',
      text: resistance > 0 && price >= resistance * 0.99
        ? `${sym} approche de la résistance clé ${formatCurrency(resistance)} (à ${Math.abs(priceVsRes).toFixed(1)}%). Les vendeurs ont historiquement défendu ce niveau.`
        : support > 0 && price <= support * 1.01
        ? `${sym} touche le support ${formatCurrency(support)} (à +${priceVsSup.toFixed(1)}%). Les acheteurs ont tendance à intervenir ici — zone d'intérêt.`
        : `Prix à mi-chemin entre le support (${formatCurrency(support)}) et la résistance (${formatCurrency(resistance)}). Aucun niveau critique proche.`,
      detail: 'Le Support est un \'plancher\' où le prix aime rebondir vers le haut. La Résistance est un \'plafond\' difficile à percer. Le prix joue souvent au ping-pong entre les deux.',
      source: 'Kraken OHLC',
    },
    {
      label: 'Bollinger Bands',
      value: `${bb.pct.toFixed(0)}% de la bande`,
      signal: bb.pct > 85 ? 'SELL' : bb.pct < 15 ? 'BUY' : 'NEUTRAL',
      text: bb.pct > 85
        ? `${sym} frise la bande supérieure de Bollinger (à ${bb.pct.toFixed(0)}% de la bande). Zone de surachat technique — retour au milieu (${formatCurrency(bb.mid)}) probable.`
        : bb.pct < 15
        ? `${sym} touche la bande inférieure (à ${bb.pct.toFixed(0)}% de la bande). Zone de survente technique — rebond vers ${formatCurrency(bb.mid)} envisageable.`
        : `${sym} est à ${bb.pct.toFixed(0)}% dans les bandes Bollinger. Zone neutre — ni surachat ni survente détecté.`,
      detail: 'Imagine des murs élastiques autour du prix de la crypto. Quand le prix tape le haut, il risque d\'être repoussé vers le bas. S\'il tape le bas, il devrait rebondir.',
      source: 'Kraken OHLC',
    },
    {
      label: 'Volume Relatif',
      value: `${vol.ratio.toFixed(2)}x`,
      signal: vol.ratio > 2 ? 'BUY' : vol.ratio < 0.4 ? 'SELL' : 'NEUTRAL',
      text: vol.ratio > 2.5
        ? `Volume ${vol.ratio.toFixed(1)}x supérieur à la moyenne — mouvement fortement validé par les institutionnels. Signal de haute conviction.`
        : vol.ratio > 1.5
        ? `Volume élevé (${vol.ratio.toFixed(1)}x la normale). Le mouvement actuel est confirmé par une participation accrue du marché.`
        : vol.ratio < 0.4
        ? `Volume très faible (${vol.ratio.toFixed(2)}x la normale). Mouvement non confirmé — risque de faux signal élevé.`
        : `Volume proche de la normale (${vol.ratio.toFixed(2)}x). Confirmation modeste du mouvement actuel.`,
      detail: 'Compare la quantité de trades aujourd\'hui par rapport aux jours précédents. Un volume X2 montre qu\'énormément de gens participent : le mouvement de prix est donc très sérieux.',
      source: 'Kraken OHLC',
    },
    {
      label: 'Stochastique %K',
      value: `${stoch.k.toFixed(0)}/100`,
      signal: stoch.k < 20 && stoch.k > stoch.prevK ? 'BUY'
             : stoch.k > 80 && stoch.k < stoch.prevK ? 'SELL'
             : 'NEUTRAL',
      text: stoch.k < 20 && stoch.k > stoch.prevK
        ? `%K remonte depuis ${stoch.k.toFixed(0)} en zone de survente (<20). Croisement haussier détecté — retournement possible à court terme.`
        : stoch.k > 80 && stoch.k < stoch.prevK
        ? `%K redescend depuis ${stoch.k.toFixed(0)} en zone de surachat (>80). Croisement baissier détecté — pression vendeuse probable.`
        : stoch.k < 20
        ? `Stochastique à ${stoch.k.toFixed(0)} en zone de survente. Pas encore de croisement — surveiller le retournement.`
        : stoch.k > 80
        ? `Stochastique à ${stoch.k.toFixed(0)} en surachat. Pas encore de signal de vente confirmé.`
        : `Stochastique neutre à ${stoch.k.toFixed(0)}/100. Aucune zone extrême détectée.`,
      detail: 'Un autre compteur très rapide ! Si la jauge est proche de 100, la crypto est à son prix maximum historique récent. À 0, c\'est un plus-bas (potentiellement les soldes !).',
      source: 'Kraken OHLC',
    },
  ];
}

// ── Composant carte signal ─────────────────────────────────────────────────────
function SignalCard({ sig, i }: { sig: Signal; i: number }) {
  const [showHelp, setShowHelp] = useState(false);
  const colors = {
    BUY:     { bg: 'bg-emerald-500/10 border-emerald-500/20', icon: 'text-emerald-400', val: 'text-emerald-400', badge: 'bg-emerald-500/15 text-emerald-400' },
    SELL:    { bg: 'bg-red-500/10 border-red-500/20',         icon: 'text-red-400',     val: 'text-red-400',     badge: 'bg-red-500/15 text-red-400' },
    NEUTRAL: { bg: 'bg-white/5 border-white/10',              icon: 'text-slate-400',   val: 'text-slate-200',   badge: 'bg-white/10 text-slate-400' },
  }[sig.signal];
  const labels = { BUY: '▲ ACHETER', SELL: '▼ VENDRE', NEUTRAL: '— ATTENDRE' };
  const Icon = sig.signal === 'BUY' ? TrendingUp : sig.signal === 'SELL' ? TrendingDown : Minus;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.07 }}
      className={cn('glass-card p-5 flex flex-col gap-3 border relative hover:z-50 transition-all', colors.bg)}
    >
      {/* Label */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon size={15} className={colors.icon} />
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{sig.label}</span>
        </div>
        <Tooltip text={sig.detail} position="right">
          <button className="text-slate-600 hover:text-slate-400 transition-colors">
            <Info size={13} />
          </button>
        </Tooltip>
      </div>

      {/* Valeur brute */}
      <span className={cn('text-2xl font-black tracking-tight tabular-nums', colors.val)}>{sig.value}</span>

      {/* Signal badge + explication */}
      <div className="flex flex-col gap-2 mt-auto">
        <span className={cn('text-[9px] font-black px-2.5 py-1 rounded-full w-fit', colors.badge)}>
          {labels[sig.signal]}
        </span>
        <p className="text-[11px] text-slate-400 leading-relaxed">{sig.text}</p>
      </div>
    </motion.div>
  );
}

// ── Composant principal ────────────────────────────────────────────────────────
interface CoinGeckoGlobal {
  btcDominance: number;
  marketCap24hChange: number;
  totalVolumeUsd: number;
  loaded: boolean;
}

export default function AnalysisTab() {
  const { prices, history, news, fearAndGreed, availablePairs, selectedPair, setSelectedPair } = useDataEngine();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [newsLastUpdated, setNewsLastUpdated] = useState<Date | null>(null);
  const [isRefreshingNews, setIsRefreshingNews] = useState(false);
  const [cgGlobal, setCgGlobal] = useState<CoinGeckoGlobal>({
    btcDominance: 0, marketCap24hChange: 0, totalVolumeUsd: 0, loaded: false,
  });

  const refreshNews = async () => {
    if (isRefreshingNews) return;
    setIsRefreshingNews(true);
    try {
      const r = await fetch('/api/crypto-news?force=1');
      const data = await r.json();
      // Le dataEngine re-fetche aussi — ici on force juste l'invalidation du cache
      setNewsLastUpdated(new Date());
    } catch {}
    setIsRefreshingNews(false);
  };

  // ── Fetch CoinGecko global market data (toutes les 5 min) ────────────────────
  useEffect(() => {
    const load = () => {
      fetch('/api/coingecko/global')
        .then(r => r.json())
        .then(d => {
          const data = d?.data;
          if (data) {
            setCgGlobal({
              btcDominance: data.market_cap_percentage?.btc ?? 0,
              marketCap24hChange: data.market_cap_change_percentage_24h_usd ?? 0,
              totalVolumeUsd: data.total_volume?.usd ?? 0,
              loaded: true,
            });
          }
        })
        .catch(() => {}); // silenced — CoinGecko peut nécessiter une clé en prod
    };
    load();
    const iv = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(iv);
  }, []);

  const price = prices[selectedPair as Pair] ?? 0;
  const currentHistory = history[selectedPair as Pair] || [];

  const signals = useMemo(() => buildSignals(currentHistory, price, selectedPair), [currentHistory, price, selectedPair]);

  // Recommandation globale sur 8 indicateurs
  const buyCount  = signals.filter(s => s.signal === 'BUY').length;
  const sellCount = signals.filter(s => s.signal === 'SELL').length;
  // Seuil : 5/8 = signal fort, 3/8 = signal modéré
  const globalSig: SigType = buyCount >= 5 ? 'BUY' : sellCount >= 5 ? 'SELL'
                           : buyCount >= 3  ? 'BUY' : sellCount >= 3  ? 'SELL' : 'NEUTRAL';
  const globalConf = Math.max(buyCount, sellCount, 1);

  const globalColors = {
    BUY:     { bg: 'from-emerald-500/20 to-emerald-500/5 border-emerald-500/30', text: 'text-emerald-400', badge: 'bg-emerald-500 text-white' },
    SELL:    { bg: 'from-red-500/20 to-red-500/5 border-red-500/30',             text: 'text-red-400',     badge: 'bg-red-500 text-white' },
    NEUTRAL: { bg: 'from-slate-500/10 to-slate-500/5 border-slate-500/20',       text: 'text-slate-300',   badge: 'bg-slate-700 text-slate-300' },
  }[globalSig];
  const globalLabels = { BUY: '▲ SIGNAL D\'ACHAT', SELL: '▼ SIGNAL DE VENTE', NEUTRAL: '— SIGNAL NEUTRE' };

  // Heatmap des paires actives
  const heatmapData = useMemo(() => availablePairs.map(pair => {
    try {
      const hist = history[pair] || [];
      const change = calcChangePercent(hist, 24);
      return { pair, name: pair.split('/')[0], change: isFinite(change) ? change : 0, price: prices[pair] || 0 };
    } catch { return { pair, name: pair.split('/')[0], change: 0, price: 0 }; }
  }), [availablePairs, history, prices]);

  // Screener (seuil mis à jour pour 8 signaux)


  const handleAIAnalysis = async () => {
    setIsAnalyzing(true);
    try {
      const prompt = `Fais une analyse rapide du marché pour ${selectedPair}. Prix actuel: ${price}€. RSI: ${calcRSI(currentHistory)}. Fear & Greed: ${fearAndGreed}. Variation 24h: ${calcChangePercent(currentHistory, 24).toFixed(2)}%. Donne une recommandation claire (acheter/vendre/attendre), un taux de confiance en % et une explication simple pour un débutant en 3-4 lignes maximum.`;
      const result = await askCryptoAI(prompt);
      setAiAnalysis(result.text);
    } catch {
      setAiAnalysis("Erreur lors de l'analyse IA. Vérifiez votre clé API Gemini dans les Paramètres.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 h-full">

      {/* ── ROW 1 : Sentiment + Recommandation Globale + Prix ── */}
      <div className="grid grid-cols-12 gap-6">

        {/* Fear & Greed */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
          className="col-span-3 h-full glass-card p-5 flex flex-col items-center justify-center gap-3 relative min-h-[160px] hover:z-50 transition-all"
        >
          <div className="absolute top-4 left-5 right-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity size={14} className="text-slate-400" />
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Sentiment Marché</span>
            </div>
            <Tooltip text="Mesure la part de peur (0) et d'avidité (100) globale sur le marché crypto." position="bottom">
              <button className="text-slate-600 hover:text-slate-400 transition-colors">
                <Info size={11} />
              </button>
            </Tooltip>
          </div>
          <div className="relative w-32 h-32 flex items-center justify-center mt-3">
            <svg className="w-full h-full -rotate-90">
              <circle cx="64" cy="64" r="54" fill="none" stroke="currentColor" strokeWidth="8" className="text-white/5" />
              <circle cx="64" cy="64" r="54" fill="none" stroke="url(#fgGrad)" strokeWidth="8"
                strokeDasharray={339} strokeDashoffset={339 - (339 * fearAndGreed) / 100}
                strokeLinecap="round" className="transition-all duration-1000" />
              <defs>
                <linearGradient id="fgGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FF3B30" />
                  <stop offset="50%" stopColor="#FF9500" />
                  <stop offset="100%" stopColor="#34C759" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-black tracking-tighter">{Math.round(fearAndGreed)}</span>
              <span className={cn("text-[8px] font-black uppercase tracking-widest mt-0.5",
                fearAndGreed > 70 ? "text-apple-green" : fearAndGreed < 30 ? "text-apple-red" : "text-apple-orange"
              )}>
                {fearAndGreed > 75 ? 'Extrême Avidité' : fearAndGreed > 55 ? 'Avidité' : fearAndGreed > 45 ? 'Neutre' : fearAndGreed > 25 ? 'Peur' : 'Extrême Peur'}
              </span>
            </div>
          </div>
          <p className="text-[10px] text-slate-400 text-center leading-tight mt-1 px-2">
            {fearAndGreed > 70 ? "Marché en euphorie, risque de correction élevé." : fearAndGreed < 30 ? "Extrême peur sur le marché. Pression vendeuse globale." : "Sentiment partagé, aucune direction claire."}
          </p>
        </motion.div>

        {/* Recommandation Globale */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}
          className={cn('col-span-5 h-full glass-card p-4 flex flex-col justify-center gap-3 border bg-gradient-to-br min-h-[160px]', globalColors.bg)}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <Target size={14} className={globalColors.text} />
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
              Reco. Globale — <span className="text-white">{selectedPair}</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div>
              <span className={cn('text-2xl font-black tracking-tight', globalColors.text)}>
                {globalLabels[globalSig]}
              </span>
              <div className="flex items-center gap-2 mt-1.5">
                <span className={cn('text-[9px] font-black px-2 py-1 rounded-lg', globalColors.badge)}>
                  {globalConf}/{signals.length} indicateurs confirment
                </span>
                <Tooltip text={`Le signal global est la synthèse des 8 compteurs d'Analyse Technique situés juste en dessous. Actuellement la grille affiche ${buyCount} signaux d'Achat, ${sellCount} de Vente et ${signals.length - buyCount - sellCount} Neutres.`} position="right">
                  <button className="text-slate-500 hover:text-slate-300 transition-colors mt-0.5" title="Détails">
                    <Info size={13} />
                  </button>
                </Tooltip>
              </div>
            </div>
          </div>

          {/* Barre de consensus compacte */}
          <div className="flex gap-0.5 h-1.5 opacity-80 mt-1">
            {signals.map((s, i) => (
              <div key={i} className={cn('flex-1 rounded-sm', s.signal === 'BUY' ? 'bg-emerald-500' : s.signal === 'SELL' ? 'bg-red-500' : 'bg-slate-600')} />
            ))}
          </div>

          <p className="text-[10px] text-slate-400 leading-tight">
            {globalSig === 'BUY'
              ? `Tendance favorable. Surveillez les supports.`
              : globalSig === 'SELL'
              ? `Marché baissier. Prudence sur les achats.`
              : `Marché neutre ou indécis. En attente de confirmation.`}
          </p>
        </motion.div>

        {/* Prix live + Heatmap rapide */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 }}
          className="col-span-4 h-full glass-card p-4 flex flex-col gap-2.5 min-h-[160px]"
        >
          <div className="flex items-center gap-1.5">
            <Zap size={14} className="text-apple-blue" />
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Performance (24h)</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 flex-1">
            {heatmapData.map((item) => (
              <button
                key={item.pair}
                onClick={() => setSelectedPair(item.pair)}
                className={cn(
                  'rounded-lg p-2.5 flex flex-col gap-0.5 border text-left transition-all hover:scale-[1.02] relative overflow-hidden',
                  item.pair === selectedPair ? 'ring-1 ring-apple-blue/50 shadow-lg shadow-apple-blue/10 bg-white/5' : 'bg-white/[0.02]',
                  item.change >= 0 ? 'border-emerald-500/10 hover:bg-emerald-500/5' : 'border-red-500/10 hover:bg-red-500/5'
                )}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-[11px] font-black text-white">{item.name}</span>
                  <div className={cn('text-[9px] font-black', item.change >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                    {item.change >= 0 ? '+' : ''}{item.change.toFixed(1)}%
                  </div>
                </div>
                <span className="text-[9px] text-slate-500 font-mono tracking-tight">{formatCurrency(item.price).replace('€', '').trim()} EUR</span>
              </button>
            ))}
          </div>
        </motion.div>
      </div>

      {/* ── BANNER : Contexte Marché Global (CoinGecko) ── */}
      {cgGlobal.loaded && (
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
          className="glass-card px-5 py-3 flex items-center gap-6 flex-wrap border border-white/5"
        >
          <div className="flex items-center gap-2">
            <Globe size={13} className="text-slate-400" />
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Contexte Marché Global</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-slate-500">Dominance BTC :</span>
            <span className={cn('text-[10px] font-black', cgGlobal.btcDominance > 55 ? 'text-orange-400' : 'text-slate-200')}>
              {cgGlobal.btcDominance.toFixed(1)}%
            </span>
            {cgGlobal.btcDominance > 55 && <span className="text-[8px] text-orange-400/70">↑ BTC domine</span>}
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-slate-500">Marché global 24h :</span>
            <span className={cn('text-[10px] font-black', cgGlobal.marketCap24hChange >= 0 ? 'text-emerald-400' : 'text-red-400')}>
              {cgGlobal.marketCap24hChange >= 0 ? '+' : ''}{cgGlobal.marketCap24hChange.toFixed(2)}%
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-slate-500">Volume total :</span>
            <span className="text-[10px] font-black text-slate-200">
              ${cgGlobal.totalVolumeUsd >= 1e12
                ? (cgGlobal.totalVolumeUsd / 1e12).toFixed(2) + 'T'
                : cgGlobal.totalVolumeUsd >= 1e9
                ? (cgGlobal.totalVolumeUsd / 1e9).toFixed(0) + 'B'
                : '—'}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <div className={cn("flex items-center gap-1.5 px-2.5 py-1 rounded-sm border", 
              cgGlobal.btcDominance > 58 ? "bg-orange-500/10 border-orange-500/20 text-orange-400" :
              cgGlobal.btcDominance < 42 ? "bg-purple-500/10 border-purple-500/20 text-purple-400" :
              cgGlobal.marketCap24hChange > 3 ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
              cgGlobal.marketCap24hChange < -3 ? "bg-red-500/10 border-red-500/20 text-red-400" :
              "bg-slate-500/10 border-slate-500/20 text-slate-400"
            )}>
              {cgGlobal.btcDominance > 58 ? <AlertCircle size={11} /> :
               cgGlobal.btcDominance < 42 ? <Sparkles size={11} /> :
               cgGlobal.marketCap24hChange > 3 ? <TrendingUp size={11} /> :
               cgGlobal.marketCap24hChange < -3 ? <TrendingDown size={11} /> :
               <Minus size={11} />}
              <span className="text-[9px] font-black uppercase tracking-wider">
                {cgGlobal.btcDominance > 58 ? 'Dominance BTC Élevée' :
                 cgGlobal.btcDominance < 42 ? 'Saison Altcoin' :
                 cgGlobal.marketCap24hChange > 3 ? 'Marché Haussier' :
                 cgGlobal.marketCap24hChange < -3 ? 'Correction Globale' :
                 'Marché Neutre'}
              </span>
            </div>
            <Tooltip text={
                cgGlobal.btcDominance > 58 ? 'Le Bitcoin attire toute l\'attention. L\'argent quitte les petites cryptos pour se mettre à l\'abri sur le Bitcoin.' :
                cgGlobal.btcDominance < 42 ? 'C\'est la saison des petites cryptos ! L\'argent quitte le Bitcoin pour chercher des profits explosifs ailleurs.' :
                cgGlobal.marketCap24hChange > 3 ? 'Le portefeuille mondial des cryptomonnaies grossit. De l\'argent frais rentre sur le marché !' :
                cgGlobal.marketCap24hChange < -3 ? 'Le marché entier est en baisse. Beaucoup de vendeurs retirent leur argent.' :
                'Le marché des cryptomonnaies est très calme aujourd\'hui. Pas de gros mouvement d\'argent.'
              } position="left">
              <button className="text-slate-600 hover:text-slate-400 transition-colors mt-0.5">
                <Info size={13} />
              </button>
            </Tooltip>
          </div>
        </motion.div>
      )}

      {/* ── ROW 2 : Sélecteur + Cartes Signal + News ── */}
      <div className="grid grid-cols-12 gap-6">

        {/* Signaux détaillés */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          className="col-span-8 flex flex-col gap-4"
        >
          {/* Sélecteur de paire */}
          <div className="flex items-center gap-3">
            <BarChart2 size={16} className="text-apple-purple" />
            <span className="text-sm font-black tracking-tight">Analyse détaillée</span>
            <div className="flex flex-wrap gap-1.5 ml-2">
              {availablePairs.map(p => {
                const perf = heatmapData.find(item => item.pair === p);
                const isPositive = perf ? perf.change >= 0 : true;
                const isActive = selectedPair === p;
                return (
                  <GlowPill 
                    key={p} 
                    active={isActive} 
                    onClick={() => setSelectedPair(p)} 
                    className={cn(
                      "text-[9px] uppercase font-black",
                      !isActive && (isPositive ? "hover:bg-emerald-500/10 hover:border-emerald-500/30 hover:text-emerald-400" : "hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400")
                    )}
                  >
                    {p.split('/')[0]}
                  </GlowPill>
                );
              })}
            </div>
          </div>

          {/* Grille de cartes signal */}
          <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
            {signals.map((sig, i) => <SignalCard key={sig.label} sig={sig} i={i} />)}
          </div>
        </motion.div>

        {/* News + IA */}
        <motion.div
          initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 }}
          className="col-span-4 glass-card p-6 flex flex-col gap-4 overflow-hidden"
        >
          <div className="flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <Newspaper size={15} className="text-apple-orange" />
                <h3 className="text-sm font-black tracking-tight text-white">Actualités</h3>
              </div>
            </div>
          </div>

          {aiAnalysis && (
            <motion.div
              initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="p-4 rounded-2xl bg-apple-blue/5 border border-apple-blue/20 text-[11px] leading-relaxed relative shrink-0"
            >
              <button onClick={() => setAiAnalysis(null)} className="absolute top-2 right-2 text-slate-400 hover:text-slate-200">
                <X size={12} />
              </button>
              <div className="flex items-center gap-2 mb-2 text-apple-blue font-bold text-xs">
                <Bot size={14} /> Rapport IA PRO
              </div>
              <p className="text-slate-300">{aiAnalysis}</p>
            </motion.div>
          )}

          <div className="flex-1 min-h-0 max-h-[560px] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent flex flex-col gap-3 p-2">
            {[...new Map(news.map(n => [n.title, n])).values()].map((item) => {
              const srcBadge: Record<string, string> = {
                // 🇫🇷 FR
                'Journal du Coin':  'text-blue-400 bg-blue-500/10 border-blue-500/20',
                'Cryptoast':        'text-violet-400 bg-violet-500/10 border-violet-500/20',
                'Cointelegraph FR': 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
                'BeinCrypto FR':    'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
                'CoinAcademy':      'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
                'Cointribune':      'text-orange-400 bg-orange-500/10 border-orange-500/20',
                'Cryptonaute':      'text-pink-400 bg-pink-500/10 border-pink-500/20',
                // 🌐 EN
                'CoinDesk':         'text-sky-400 bg-sky-500/10 border-sky-500/20',
                'The Block':        'text-rose-400 bg-rose-500/10 border-rose-500/20',
                'Decrypt':          'text-fuchsia-400 bg-fuchsia-500/10 border-fuchsia-500/20',
                'Blockworks':       'text-teal-400 bg-teal-500/10 border-teal-500/20',
                'CryptoSlate':      'text-amber-400 bg-amber-500/10 border-amber-500/20',
              };
              const badgeCls = srcBadge[item.source] ?? 'text-slate-400 bg-white/5 border-white/10';
              return (
                <div
                  key={item.id}
                  onClick={() => item.url && window.open(item.url, '_blank', 'noopener,noreferrer')}
                  className={cn(
                    'p-3 rounded-2xl bg-white/3 border border-white/5 flex flex-col gap-1.5 transition-all duration-200 group',
                    item.url
                      ? 'cursor-pointer hover:border-apple-blue/50 hover:bg-apple-blue/5 hover:-translate-y-[1px] hover:shadow-[0_4px_12px_rgba(41,151,255,0.08)]'
                      : 'cursor-default'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('text-[8px] font-black px-1.5 py-0.5 rounded-md border shrink-0', badgeCls)}>
                      {item.source}
                    </span>
                    <div className="flex items-center gap-1 ml-auto shrink-0">
                      <span className="text-[9px] text-slate-600">
                        {new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {item.url && <ArrowUpRight size={10} className="text-slate-600 group-hover:text-apple-blue transition-colors" />}
                    </div>
                  </div>
                  <h4 className="text-[11px] font-bold leading-snug text-slate-200 group-hover:text-white transition-colors">{item.title}</h4>
                  {item.content && item.content !== item.title && (
                    <p className="text-[10px] text-slate-500 leading-relaxed line-clamp-2">
                      {item.content.replace(/<[^>]*>/g, '').substring(0, 120)}{item.content.length > 120 ? '…' : ''}
                    </p>
                  )}
                  <span className={cn(
                    'text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md w-fit pointer-events-none',
                    item.impact === 'POSITIVE' ? 'bg-emerald-500/10 text-emerald-400' :
                    item.impact === 'NEGATIVE' ? 'bg-red-500/10 text-red-400' : 'bg-white/5 text-slate-500'
                  )}>
                    {item.impact === 'POSITIVE' ? '▲ Positif' : item.impact === 'NEGATIVE' ? '▼ Négatif' : '— Neutre'}
                  </span>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>



    </div>
  );
}
