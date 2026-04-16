import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, Save, RotateCcw, Settings2, ShieldAlert, Clock, SlidersHorizontal, HelpCircle } from 'lucide-react';
import { StrategyConfig, BotRiskConfig, BotSchedule } from '../../lib/StrategyContext';
import { BOT_NAMES_FR, BOT_COLORS, BotType } from '../../lib/constants';
import { cn } from '../../lib/utils';

// ── Tooltip portalisé (hover) ─────────────────────────────────────────────────
function HelpTooltip({ text }: { text: string }) {
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (!btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    setPos({ top: r.top, left: r.left + r.width / 2 });
    setVisible(true);
  };

  const hide = () => {
    // Délai court pour ignorer les faux mouseleave que le navigateur génère
    // au moment où le tooltip (nouveau DOM) apparaît près du curseur
    hideTimer.current = setTimeout(() => setVisible(false), 120);
  };

  return (
    <>
      <button
        ref={btnRef}
        onMouseEnter={show}
        onMouseLeave={hide}
        className="w-4 h-4 rounded-full bg-white/10 hover:bg-apple-blue/20 text-slate-500 hover:text-apple-blue flex items-center justify-center transition-colors shrink-0"
        tabIndex={-1}
      >
        <HelpCircle size={11} />
      </button>

      {visible && ReactDOM.createPortal(
        <div
          style={{
            position: 'fixed',
            top: pos.top - 12,
            left: pos.left,
            transform: 'translate(-50%, -100%)',
            zIndex: 99999,
            maxWidth: 260,
            pointerEvents: 'none',
          }}
          className="bg-slate-900 border border-white/15 rounded-xl px-3 py-2.5 shadow-2xl text-[11px] text-slate-300 leading-relaxed"
        >
          {text}
          <div style={{
            position: 'absolute', bottom: -5, left: '50%',
            transform: 'translateX(-50%) rotate(45deg)',
            width: 10, height: 10,
            background: 'rgb(15 23 42)',
            borderRight: '1px solid rgba(255,255,255,0.15)',
            borderBottom: '1px solid rgba(255,255,255,0.15)',
          }} />
        </div>,
        document.body
      )}
    </>
  );
}


// ── Explications complètes pour chaque paramètre ──────────────────────────────
const PARAM_HELP: Record<string, string> = {
  // Techniques
  fastPeriod:   "La période rapide de la moyenne mobile. Une valeur basse (ex: 9) réagit vite aux changements de prix mais génère plus de faux signaux. Plus c'est court, plus c'est sensible.",
  slowPeriod:   "La période lente. Elle représente la tendance de fond. Le signal d'achat arrive quand la rapide croise la lente vers le haut, et le signal de vente quand elle la croise vers le bas.",
  period:       "Nombre de bougies utilisées pour calculer l'indicateur. Plus la période est longue, plus le signal est fiable mais lent. Recommandé : 14 pour le RSI.",
  oversold:     "Le RSI tombe sous ce seuil → le marché est survendu → signal d'achat potentiel. En dessous de 30 est la valeur standard.",
  overbought:   "Le RSI monte au-dessus de ce seuil → le marché est suracheté → signal de vente potentiel. Au-dessus de 70 est la valeur standard.",
  upper:        "Prix maximum de la grille. Le bot ne placera pas d'ordre de vente au-dessus de ce prix. Doit être supérieur au prix actuel.",
  lower:        "Prix minimum de la grille. Le bot ne placera pas d'ordre d'achat en dessous de ce prix. Doit être inférieur au prix actuel.",
  levels:       "Nombre de paliers dans la grille. Plus il y en a, plus les ordres sont rapprochés. Recommandé : 5 à 20. Plus de niveaux = plus de trades mais plus petit profit par trade.",
  investment:   "Montant total en euros alloué à cette stratégie pour ouvrir ses positions. Le bot ne peut pas utiliser plus que ce montant.",
  fast:         "Période rapide du MACD. Mesure la vitesse du momentum récent. Valeur standard : 12.",
  slow:         "Période lente du MACD. Représente la tendance de fond. Valeur standard : 26.",
  ema:          "EMA (Exponential Moving Average) long terme. Sert de filtre de tendance : si le prix est au-dessus, on prend seulement des positions longues. Valeur recommandée : 200.",
  stdDev:       "Écart-type des bandes de Bollinger. Détermine la largeur des bandes. À 2.0 = ~95% des prix restent dans les bandes. Plus grand = bandes plus larges = moins de signaux.",
  threshold:    "Seuil de compression des bandes. En dessous de cette valeur, le bot détecte un 'squeeze' (compression) et se prépare à une explosion de prix.",
  deviation:    "Distance par rapport au VWAP pour entrer en position. À 1.5σ = 1.5 écart-type de déviation. Plus grand = signaux plus rares mais plus forts.",
  lookback:     "Nombre de bougies historiques analysées pour calculer la référence. Plus c'est long, plus la référence est stable mais moins réactive.",
  volMult:      "Le volume doit être X fois supérieur à la moyenne pour valider le signal. À 2.5 : le volume actuel doit dépasser 2.5× le volume habituel pour confirmer la cassure.",
  breakout:     "Pourcentage minimum que le prix doit casser au-delà du niveau de résistance/support pour que le bot entre en position.",
  amount:       "Montant en euros investi à chaque cycle DCA. Par exemple : 50€ achetés chaque jour ou semaine selon la fréquence configurée.",
  dipTrigger:   "Le bot achète un supplément si le prix baisse de ce pourcentage par rapport au dernier achat. Ex: 5% = achat supplémentaire si le prix baisse de 5%.",
  fastEma:      "EMA rapide pour le scalping. Très courte (3-8 bougies) pour capter les micro-mouvements en temps réel.",
  slowEma:      "EMA lente pour le scalping. Le croisement des deux EMAs génère le signal. Plus l'écart est grand, plus les signaux sont rares.",
  targetProfit: "Profit cible par trade en pourcentage. Le bot ferme la position dès que ce profit est atteint. En scalping, des valeurs faibles (0.1-0.5%) sont normales.",
  entryZ:       "Score Z minimum pour ouvrir une position. Un Z-Score de 2.5σ signifie que le prix est à 2.5 fois l'écart-type de sa moyenne → situation statistiquement rare = opportunité de retour.",
  exitZ:        "Score Z de sortie. Le bot ferme quand le prix revient proche de sa moyenne (Z-Score faible). À 0.5 = sort quand le prix est presque revenu à la normale.",
  minProfit:    "Profit minimum en % que l'arbitrage triangulaire doit garantir pour exécuter les 3 trades. En dessous de ce seuil, l'opportunité est ignorée (frais > profit).",
  fearBuy:      "Indice Fear & Greed en dessous duquel le bot achète. Valeur faible = marché paniqué = opportunité d'achat selon la théorie. Recommandé : 20.",
  greedSell:    "Indice Fear & Greed au-dessus duquel le bot vend. Valeur haute = euphorie du marché = moment de prendre ses profits. Recommandé : 75-80.",
  holdTime:     "Durée maximale de détention en heures. Après ce délai, le bot vendra la position même si l'objectif de profit n'est pas atteint.",
  kPeriod:      "Période %K du stochastique. Mesure où se trouve le prix par rapport à son range récent. Standard : 14 bougies.",
  dPeriod:      "Période %D : moyenne du %K. Sert de signal. Le croisement de %K et %D dans les zones extrêmes (< 20 ou > 80) génère les signaux d'entrée.",
  step:         "Pas d'accélération du SAR Parabolique. Plus c'est bas (0.01-0.02), plus le stop-loss suit lentement. Plus haut = suit plus vite mais risque de sortie prématurée.",
  max:          "Valeur d'accélération maximum du SAR. Limite la vitesse à laquelle le stop remonte. Valeur standard : 0.2.",
  multiplier:   "Multiplicateur de l'ATR pour le SuperTrend. Plus grand = bandes plus larges = moins de retournements détectés mais signaux plus fiables. Recommandé : 3.0.",
  pair:         "La paire crypto/fiat sur laquelle ce bot va trader. Ex: BTC/EUR = achète/vend du Bitcoin contre des euros.",
  base:         "Paire de départ pour l'arbitrage triangulaire. Le bot fait: paire 1 → paire 2 → paire 3 → retour à la paire 1 pour capturer un écart de prix.",
  p2:           "Deuxième paire de l'arbitrage. Ex: ETH/BTC = échanger des euros en bitcoin via l'ethereum.",
  p3:           "Troisième paire de l'arbitrage qui complète le triangle et revient à la devise de départ.",
  timeframe:    "Unité de temps de chaque bougie. 1m = 1 minute (scalping), 1h = 1 heure (swing), 4h/1d = trading de tendance long terme.",
  frequency:    "À quelle fréquence le bot investit son montant DCA. Daily = chaque jour à la même heure, Weekly = chaque semaine, etc.",
  session:      "Session de trading de référence pour le VWAP. Daily = réinitialise le VWAP chaque jour à minuit. Weekly = réinitialise chaque lundi.",
  // Risques
  maxDailyLoss: "Perte maximum autorisée par jour pour CE bot en pourcentage du capital alloué. Si ce seuil est atteint, le bot s'arrête automatiquement jusqu'au lendemain.",
  stopLoss:     "Distance en % entre le prix d'entrée et le stop-loss de chaque trade individuel. Ex: 2% = si le prix baisse de 2% depuis l'entrée, la position est fermée automatiquement.",
  takeProfit:   "Distance en % entre le prix d'entrée et le take-profit. Ex: 6% = si le prix monte de 6% depuis l'entrée, le bot sécurise le profit et ferme la position.",
  maxOpenPositions: "Nombre maximum de trades ouverts simultanément pour CE bot. Limite son exposition totale au marché.",
  autoClose:    "Si activé, le bot ferme toutes ses positions ouvertes dès que la limite de perte journalière est atteinte, et attend le lendemain pour reprendre.",
};

// ── Labels settings techniques ────────────────────────────────────────────────
const SETTING_LABELS: Record<string, { label: string; unit?: string; min?: number; max?: number; step?: number; type?: 'select'; options?: string[] }> = {
  fastPeriod:  { label: 'Période rapide (MA)', unit: 'bougies', min: 1, max: 50 },
  slowPeriod:  { label: 'Période lente (MA)', unit: 'bougies', min: 2, max: 200 },
  period:      { label: 'Période', unit: 'bougies', min: 2, max: 100 },
  oversold:    { label: 'Seuil survente', unit: '', min: 10, max: 40 },
  overbought:  { label: 'Seuil surachat', unit: '', min: 60, max: 95 },
  upper:       { label: 'Prix plafond', unit: '€', min: 0, max: 200000, step: 100 },
  lower:       { label: 'Prix plancher', unit: '€', min: 0, max: 200000, step: 100 },
  levels:      { label: 'Niveaux de grille', unit: '', min: 2, max: 50 },
  investment:  { label: 'Capital alloué', unit: '€', min: 10, max: 10000, step: 10 },
  fast:        { label: 'MACD rapide', unit: 'bougies', min: 2, max: 50 },
  slow:        { label: 'MACD lent', unit: 'bougies', min: 5, max: 200 },
  ema:         { label: 'EMA long terme', unit: 'bougies', min: 50, max: 500 },
  stdDev:      { label: 'Écart-type BB', unit: 'σ', min: 0.5, max: 4, step: 0.1 },
  threshold:   { label: 'Seuil squeeze', unit: '', min: 0.01, max: 0.3, step: 0.01 },
  deviation:   { label: 'Déviation VWAP', unit: 'σ', min: 0.5, max: 5, step: 0.1 },
  lookback:    { label: 'Lookback', unit: 'bougies', min: 5, max: 200 },
  volMult:     { label: 'Multiplicateur volume', unit: 'x', min: 1, max: 10, step: 0.1 },
  breakout:    { label: 'Seuil cassure', unit: '%', min: 0.1, max: 5, step: 0.1 },
  amount:      { label: 'Montant DCA', unit: '€', min: 5, max: 5000, step: 5 },
  dipTrigger:  { label: 'Trigger baisse', unit: '%', min: 1, max: 30, step: 0.5 },
  fastEma:     { label: 'EMA rapide', unit: 'bougies', min: 2, max: 50 },
  slowEma:     { label: 'EMA lente', unit: 'bougies', min: 5, max: 100 },
  targetProfit:{ label: 'Profit cible', unit: '%', min: 0.05, max: 5, step: 0.05 },
  entryZ:      { label: "Z-Score d'entrée", unit: 'σ', min: 0.5, max: 5, step: 0.1 },
  exitZ:       { label: 'Z-Score de sortie', unit: 'σ', min: 0, max: 3, step: 0.1 },
  minProfit:   { label: 'Min profit arb', unit: '%', min: 0.01, max: 5, step: 0.01 },
  fearBuy:     { label: 'Seuil Fear (achat)', unit: '/100', min: 5, max: 40 },
  greedSell:   { label: 'Seuil Greed (vente)', unit: '/100', min: 60, max: 99 },
  holdTime:    { label: 'Temps de hold', unit: 'h', min: 1, max: 168 },
  kPeriod:     { label: 'Période %K', unit: 'bougies', min: 1, max: 30 },
  dPeriod:     { label: 'Période %D', unit: 'bougies', min: 1, max: 10 },
  step:        { label: 'Pas SAR', unit: '', min: 0.001, max: 0.1, step: 0.001 },
  max:         { label: 'SAR maximum', unit: '', min: 0.1, max: 0.5, step: 0.01 },
  multiplier:  { label: 'Multiplicateur ATR', unit: 'x', min: 0.5, max: 10, step: 0.1 },
  pair:        { label: 'Paire principale', type: 'select', options: ['BTC/EUR', 'ETH/EUR', 'SOL/EUR', 'XRP/EUR', 'ADA/EUR', 'DOT/EUR', 'MATIC/EUR'] },
  base:        { label: 'Paire base (Arb)', type: 'select', options: ['BTC/EUR', 'ETH/EUR'] },
  p2:          { label: 'Paire 2 (Arb)', type: 'select', options: ['ETH/BTC', 'SOL/BTC'] },
  p3:          { label: 'Paire 3 (Arb)', type: 'select', options: ['ETH/EUR', 'SOL/EUR'] },
  timeframe:   { label: 'Timeframe', type: 'select', options: ['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1d'] },
  frequency:   { label: 'Fréquence DCA', type: 'select', options: ['Hourly', 'Daily', 'Weekly', 'Monthly'] },
  session:     { label: 'Session VWAP', type: 'select', options: ['Daily', 'Weekly'] },
};

type TabId = 'settings' | 'risk' | 'schedule';

interface Props {
  strategy: StrategyConfig | null;
  onClose: () => void;
  onSave: (id: string, settings: Record<string, any>, risk: BotRiskConfig, schedule: BotSchedule) => void;
}

export default React.memo(function StrategyConfigModal({ strategy, onClose, onSave }: Props) {
  const [activeTab, setActiveTab] = useState<TabId>('settings');
  const [localSettings, setLocalSettings] = useState<Record<string, any>>({});
  const [localRisk, setLocalRisk] = useState<BotRiskConfig>({ maxDailyLoss: 5, stopLoss: 2, takeProfit: 6, maxOpenPositions: 3, autoClose: true });
  const [localSchedule, setLocalSchedule] = useState<BotSchedule>({ always: true, from: '00:00', to: '23:59', pauseWeekend: false });

  useEffect(() => {
    if (strategy) {
      setLocalSettings({ ...strategy.settings });
      setLocalRisk({ ...strategy.risk });
      setLocalSchedule({ ...strategy.schedule });
      setActiveTab('settings');
    }
  }, [strategy?.id]);

  if (!strategy) return null;

  const colorHex = BOT_COLORS[strategy.botType as BotType] || '#007AFF';
  const typeName = BOT_NAMES_FR[strategy.botType as BotType] || strategy.botType;

  const handleSave = () => { onSave(strategy.id, localSettings, localRisk, localSchedule); onClose(); };
  const handleReset = () => { setLocalSettings({ ...strategy.settings }); setLocalRisk({ ...strategy.risk }); setLocalSchedule({ ...strategy.schedule }); };

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'settings', label: 'Paramètres', icon: <SlidersHorizontal size={13} /> },
    { id: 'risk',     label: 'Risques',    icon: <ShieldAlert size={13} /> },
    { id: 'schedule', label: 'Planning',   icon: <Clock size={13} /> },
  ];

  // ── Reusable labelled number input with tooltip ───────────────────────────
  const NumberField = ({ fieldKey, value, onChange, unit = '', min, max, step = 1 }: {
    fieldKey: string; value: number; onChange: (v: number) => void;
    unit?: string; min?: number; max?: number; step?: number;
  }) => {
    const meta = SETTING_LABELS[fieldKey];
    const label = meta?.label || fieldKey;
    const help = PARAM_HELP[fieldKey];
    return (
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{label}</label>
            {help && <HelpTooltip text={help} />}
          </div>
          <span className="text-[10px] font-mono text-slate-500">{value} {unit}</span>
        </div>
        <input
          type="number" value={value} min={min} max={max} step={step}
          onChange={e => onChange(parseFloat(e.target.value) || 0)}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white font-medium focus:outline-none focus:border-apple-blue/50 transition-colors"
        />
      </div>
    );
  };

  const Toggle = ({ fieldKey, label, description, value, onChange }: {
    fieldKey?: string; label: string; description?: string; value: boolean; onChange: (v: boolean) => void;
  }) => {
    const help = fieldKey ? PARAM_HELP[fieldKey] : undefined;
    return (
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-bold text-white">{label}</p>
            {help && <HelpTooltip text={help} />}
          </div>
          {description && <p className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">{description}</p>}
        </div>
        <button
          onClick={() => onChange(!value)}
          className={cn("relative shrink-0 w-11 h-6 rounded-full transition-colors duration-200", value ? "bg-apple-green" : "bg-white/10")}
        >
          <span className={cn("absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200", value ? "translate-x-5" : "translate-x-0")} />
        </button>
      </div>
    );
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-start justify-center pt-16 p-4"
        style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(12px)' }}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.93, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.93, y: 20 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className="glass-card border border-white/10 rounded-3xl w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center gap-4 p-6 border-b border-white/5 shrink-0">
            <div className="p-3 rounded-2xl" style={{ background: colorHex + '20', color: colorHex }}>
              <Settings2 size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="font-black text-white text-lg leading-tight">{strategy.name}</h2>
              <p className="text-[10px] uppercase font-black tracking-widest mt-0.5" style={{ color: colorHex }}>{typeName}</p>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-colors">
              <X size={18} />
            </button>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 p-3 border-b border-white/5 shrink-0">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                  activeTab === tab.id ? "text-white shadow-lg" : "text-slate-500 hover:text-slate-300 hover:bg-white/5"
                )}
                style={activeTab === tab.id ? { background: colorHex + '20', color: colorHex } : {}}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.15 }}
                className="space-y-4"
              >

                {/* ── PARAMÈTRES TECHNIQUES ── */}
                {activeTab === 'settings' && (
                  <>
                    <div className="p-3 rounded-xl bg-apple-blue/10 border border-apple-blue/20 text-[10px] text-apple-blue/80 font-medium flex items-start gap-2 mb-4">
                      <HelpCircle size={12} className="shrink-0 mt-0.5" />
                      Survolez le <span className="inline-flex items-center mx-0.5 w-3.5 h-3.5 rounded-full bg-white/10 justify-center"><HelpCircle size={9} /></span> à côté de chaque paramètre pour une explication détaillée.
                    </div>
                    {Object.entries(localSettings).map(([key, val]) => {
                      const meta = SETTING_LABELS[key];
                      const label = meta?.label || key;
                      const help = PARAM_HELP[key];
                      if (meta?.type === 'select') {
                        return (
                          <div key={key}>
                            <div className="flex items-center gap-1.5 mb-1.5">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{label}</label>
                              {help && <HelpTooltip text={help} />}
                            </div>
                            <select
                              value={String(val)}
                              onChange={e => setLocalSettings(p => ({ ...p, [key]: e.target.value }))}
                              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white font-medium focus:outline-none focus:border-apple-blue/50 transition-colors"
                            >
                              {meta.options?.map(opt => <option key={opt} value={opt} className="bg-slate-900">{opt}</option>)}
                            </select>
                          </div>
                        );
                      }
                      return (
                        <NumberField
                          key={key} fieldKey={key}
                          value={typeof val === 'number' ? val : parseFloat(val) || 0}
                          unit={meta?.unit} min={meta?.min} max={meta?.max} step={meta?.step || 1}
                          onChange={v => setLocalSettings(p => ({ ...p, [key]: v }))}
                        />
                      );
                    })}
                  </>
                )}

                {/* ── GESTION DES RISQUES ── */}
                {activeTab === 'risk' && (
                  <>
                    <div className="p-3 rounded-xl bg-apple-red/10 border border-apple-red/20 text-[10px] text-apple-red font-bold mb-2 flex items-start gap-2">
                      <ShieldAlert size={12} className="shrink-0 mt-0.5" />
                      Ces paramètres s'appliquent uniquement à ce bot. Chaque stratégie a son propre profil de risque indépendant.
                    </div>
                    <NumberField fieldKey="maxDailyLoss" value={localRisk.maxDailyLoss} unit="%" min={0.5} max={50} step={0.5} onChange={v => setLocalRisk(r => ({ ...r, maxDailyLoss: v }))} />
                    <NumberField fieldKey="stopLoss" value={localRisk.stopLoss} unit="%" min={0.1} max={20} step={0.1} onChange={v => setLocalRisk(r => ({ ...r, stopLoss: v }))} />
                    <NumberField fieldKey="takeProfit" value={localRisk.takeProfit} unit="%" min={0.1} max={50} step={0.1} onChange={v => setLocalRisk(r => ({ ...r, takeProfit: v }))} />
                    <NumberField fieldKey="maxOpenPositions" value={localRisk.maxOpenPositions} unit="" min={1} max={20} step={1} onChange={v => setLocalRisk(r => ({ ...r, maxOpenPositions: Math.round(v) }))} />
                    <div className="pt-2 border-t border-white/5">
                      <Toggle fieldKey="autoClose" label="Fermeture automatique" description="Ferme toutes les positions si la perte journalière max est atteinte." value={localRisk.autoClose} onChange={v => setLocalRisk(r => ({ ...r, autoClose: v }))} />
                    </div>
                  </>
                )}

                {/* ── PLANIFICATEUR ── */}
                {activeTab === 'schedule' && (
                  <>
                    <Toggle
                      label="Trading 24/7"
                      description="Le bot tourne en permanence, sans restriction horaire. Les cryptos ne dorment jamais."
                      value={localSchedule.always}
                      onChange={v => setLocalSchedule(s => ({ ...s, always: v }))}
                    />
                    {!localSchedule.always && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">De</label>
                            <input type="time" value={localSchedule.from}
                              onChange={e => setLocalSchedule(s => ({ ...s, from: e.target.value }))}
                              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white font-medium focus:outline-none focus:border-apple-blue/50 transition-colors"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">À</label>
                            <input type="time" value={localSchedule.to}
                              onChange={e => setLocalSchedule(s => ({ ...s, to: e.target.value }))}
                              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white font-medium focus:outline-none focus:border-apple-blue/50 transition-colors"
                            />
                          </div>
                        </div>
                        <Toggle
                          label="Pause le Week-end"
                          description="Désactive le bot le samedi et le dimanche. Utile si vous tradez des marchés moins liquides le week-end."
                          value={localSchedule.pauseWeekend}
                          onChange={v => setLocalSchedule(s => ({ ...s, pauseWeekend: v }))}
                        />
                      </motion.div>
                    )}
                  </>
                )}

              </motion.div>
            </AnimatePresence>
          </div>

          {/* Footer */}
          <div className="p-6 border-t border-white/5 flex gap-3 shrink-0">
            <button onClick={handleReset} className="px-4 py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2">
              <RotateCcw size={13} />
              Reset
            </button>
            <button
              onClick={handleSave}
              className="flex-1 py-2.5 rounded-xl text-white text-xs font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-lg"
              style={{ background: colorHex, boxShadow: `0 4px 20px ${colorHex}40` }}
            >
              <Save size={13} />
              Sauvegarder
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
});
