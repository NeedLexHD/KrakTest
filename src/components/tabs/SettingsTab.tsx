import React, { useState } from 'react';
import { cn } from '../../lib/utils';
import { Key, ShieldAlert, Bell, Monitor, Plus, Trash2, Coins, FlaskConical, CheckCircle2 } from 'lucide-react';
import { useDataEngine } from '../../lib/dataEngine';
import { useStrategies } from '../../lib/StrategyContext';

// ── Toggle réutilisable avec state externe ────────────────────────────────────
function Toggle({ label, description, value, onChange, danger = false }: {
  label: string; description?: string; value: boolean;
  onChange: (v: boolean) => void; danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-3">
      <div>
        <div className="font-medium text-sm">{label}</div>
        {description && <div className="text-xs text-gray-500 mt-0.5">{description}</div>}
      </div>
      <button
        onClick={() => onChange(!value)}
        className={cn("ios-toggle", value ? (danger ? "bg-apple-red" : "bg-apple-green") : "bg-gray-300")}
      >
        <span className={cn("ios-toggle-thumb", value ? "translate-x-6" : "translate-x-1")} />
      </button>
    </div>
  );
}

export default function SettingsTab() {
  const [apiKeyVisible, setApiKeyVisible] = useState(false);
  const { availablePairs, addPair, removePair, isLive, setIsLive, clearAllPositions } = useDataEngine();
  const { strategies, toggleStrategy } = useStrategies();
  const [newPair, setNewPair] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showLiveConfirm, setShowLiveConfirm] = useState(false);

  // Notifications state
  const [notifs, setNotifs] = useState({
    tradeExecuted: true,
    signalTriggered: true,
    connectionLost: true,
    dailySummary: false,
    sound: true,
  });

  const isPaperMode = !isLive;
  const activeStrategiesCount = strategies.filter(s => s.isActive).length;

  const handleAddPair = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPair && !availablePairs.includes(newPair as any)) {
      addPair(newPair as any);
      setNewPair('');
    }
  };

  const handleEmergencyStop = () => {
    clearAllPositions();
    // Désactiver tous les bots actifs
    strategies.filter(s => s.isActive).forEach(s => toggleStrategy(s.id));
    alert("🛑 ARRÊT D'URGENCE ACTIVÉ\nToutes les positions ont été fermées et tous les bots ont été désactivés.");
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-6 pb-12">
      <h2 className="text-2xl font-semibold mb-2">Paramètres</h2>

      {/* ── MODE PAPER TRADING ─────────────────────────────────────────── */}
      <div className={cn(
        "glass-card p-5 border-2 transition-all duration-300",
        isPaperMode ? "border-amber-500/40 bg-amber-500/5" : "border-apple-green/30 bg-apple-green/5"
      )}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn("p-2.5 rounded-xl", isPaperMode ? "bg-amber-500/10 text-amber-400" : "bg-apple-green/10 text-apple-green")}>
              <FlaskConical size={20} />
            </div>
            <div>
              <div className="font-black text-sm text-white">
                {isPaperMode ? '🧪 Mode Paper Trading (Simulation)' : '🟢 Mode Live – Trading Réel'}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">
                {isPaperMode
                  ? 'Les bots tournent en simulation. Aucun fonds réel n\'est utilisé.'
                  : `${activeStrategiesCount} bot${activeStrategiesCount > 1 ? 's' : ''} actif${activeStrategiesCount > 1 ? 's' : ''} – Les ordres sont envoyés à Kraken.`}
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              if (!isLive) {
                // Passage en mode Live → afficher confirmation inline
                setShowLiveConfirm(true);
              } else {
                setIsLive(false);
              }
            }}
            className={cn("ios-toggle", isLive ? "bg-apple-green" : "bg-amber-500")}
          >
            <span className={cn("ios-toggle-thumb", isLive ? "translate-x-6" : "translate-x-1")} />
          </button>
        </div>

        {/* Confirmation inline passage en mode Live */}
        {showLiveConfirm && (
          <div className="mt-4 p-4 rounded-2xl bg-apple-red/10 border border-apple-red/30 flex flex-col gap-3">
            <p className="text-sm font-black text-apple-red">⚠️ Activer le mode Live ?</p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Les bots actifs seront <strong className="text-white">mis en pause</strong> pour votre sécurité.
              Vous devrez les réactiver manuellement dans l'onglet Stratégies.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  strategies.filter(s => s.isActive).forEach(s => toggleStrategy(s.id));
                  setIsLive(true);
                  setShowLiveConfirm(false);
                }}
                className="flex-1 py-2 rounded-xl bg-apple-red text-white text-xs font-black uppercase tracking-widest hover:opacity-90 transition-all"
              >
                Confirmer — Passer en Live
              </button>
              <button
                onClick={() => setShowLiveConfirm(false)}
                className="px-4 py-2 rounded-xl bg-white/10 text-slate-300 text-xs font-black uppercase tracking-widest hover:bg-white/20 transition-all"
              >
                Annuler
              </button>
            </div>
          </div>
        )}

        {/* Impact visible du mode Paper sur les bots */}
        {isPaperMode && (
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="bg-white/5 rounded-xl p-3 text-center">
              <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">Ordres</p>
              <p className="text-xs font-black text-amber-400">Simulés</p>
            </div>
            <div className="bg-white/5 rounded-xl p-3 text-center">
              <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">Fonds réels</p>
              <p className="text-xs font-black text-apple-green">Protégés ✓</p>
            </div>
            <div className="bg-white/5 rounded-xl p-3 text-center">
              <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">Bots actifs</p>
              <p className="text-xs font-black text-white">{activeStrategiesCount}</p>
            </div>
          </div>
        )}

        {isLive && (
          <div className="mt-3 p-3 rounded-xl bg-apple-green/10 border border-apple-green/20 flex items-center gap-2">
            <CheckCircle2 size={14} className="text-apple-green shrink-0" />
            <p className="text-[10px] text-apple-green font-bold">
              Mode Live actif — les stratégies envoient de vrais ordres sur Kraken. Configurez bien vos risques par bot.
            </p>
          </div>
        )}
      </div>

      {/* ── API KRAKEN ─────────────────────────────────────────────────── */}
      <div className="glass-card p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2 text-lg font-semibold border-b border-gray-100 dark:border-white/10 pb-2">
          <Key size={20} className="text-apple-blue" />
          Connexion API Kraken
        </div>

        <div className="flex flex-col gap-4 mt-2">
          <div>
            <label className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-1 block">Clé API</label>
            <input
              type="text"
              defaultValue="KRAKEN_API_KEY_MOCK_12345"
              className="w-full bg-white/50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-apple-blue/50 font-mono"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-1 block">Secret API</label>
            <div className="relative">
              <input
                type={apiKeyVisible ? "text" : "password"}
                defaultValue="KRAKEN_API_SECRET_MOCK_9876543210_VERY_LONG_SECRET"
                className="w-full bg-white/50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-apple-blue/50 font-mono pr-16"
              />
              <button
                onClick={() => setApiKeyVisible(!apiKeyVisible)}
                className="absolute right-3 top-2 text-xs font-medium text-apple-blue"
              >
                {apiKeyVisible ? 'CACHER' : 'VOIR'}
              </button>
            </div>
          </div>
          <div className="flex gap-4 mt-2">
            <button
              onClick={() => { setIsTesting(true); setTimeout(() => setIsTesting(false), 2000); }}
              disabled={isTesting}
              className="glass-button-primary disabled:opacity-50"
            >
              {isTesting ? 'Test en cours...' : 'Tester la Connexion'}
            </button>
            <button
              onClick={() => { setIsSaving(true); setTimeout(() => setIsSaving(false), 1500); }}
              disabled={isSaving}
              className="glass-button bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-white/20 disabled:opacity-50"
            >
              {isSaving ? 'Sauvegarde...' : 'Sauvegarder les Clés'}
            </button>
          </div>
        </div>
      </div>

      {/* ── GESTION DES PAIRES ─────────────────────────────────────────── */}
      <div className="glass-card p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2 text-lg font-semibold border-b border-gray-100 dark:border-white/10 pb-2">
          <Coins size={20} className="text-apple-blue" />
          Gestion des Paires de Trading
        </div>

        <div className="flex flex-col gap-4 mt-2">
          <form onSubmit={handleAddPair} className="flex gap-2">
            <input
              type="text"
              value={newPair}
              onChange={(e) => setNewPair(e.target.value.toUpperCase())}
              placeholder="Ex: DOT/EUR"
              className="flex-1 bg-white/50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-apple-blue/50 font-mono"
            />
            <button type="submit" className="glass-button-primary flex items-center gap-2">
              <Plus size={16} />
              Ajouter
            </button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {availablePairs.map(pair => (
              <div key={pair} className="flex items-center justify-between bg-white/40 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-xl px-3 py-2">
                <span className="font-mono text-sm font-medium">{pair}</span>
                <button onClick={() => removePair(pair)} className="text-gray-400 hover:text-apple-red transition-colors">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── NOTIFICATIONS ─────────────────────────────────────────────── */}
      <div className="glass-card p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2 text-lg font-semibold border-b border-gray-100 dark:border-white/10 pb-2">
          <Bell size={20} className="text-apple-orange" />
          Notifications
        </div>

        <div className="flex flex-col gap-1 mt-2">
          <Toggle label="Trade Exécuté" value={notifs.tradeExecuted} onChange={v => setNotifs(n => ({ ...n, tradeExecuted: v }))} />
          <Toggle label="Signal de Stratégie Déclenché" value={notifs.signalTriggered} onChange={v => setNotifs(n => ({ ...n, signalTriggered: v }))} />
          <Toggle label="Connexion Perdue" value={notifs.connectionLost} onChange={v => setNotifs(n => ({ ...n, connectionLost: v }))} />
          <Toggle label="Rapport de Résumé Quotidien" value={notifs.dailySummary} onChange={v => setNotifs(n => ({ ...n, dailySummary: v }))} />
          <Toggle label="Alertes Sonores" value={notifs.sound} onChange={v => setNotifs(n => ({ ...n, sound: v }))} />
        </div>
      </div>

      {/* ── AFFICHAGE ─────────────────────────────────────────────────── */}
      <div className="glass-card p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2 text-lg font-semibold border-b border-gray-100 dark:border-white/10 pb-2">
          <Monitor size={20} className="text-apple-purple" />
          Affichage
        </div>

        <div className="flex flex-col gap-4 mt-2">
          <div>
            <label className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-1 block">Devise de Base</label>
            <select className="w-full bg-white/50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-apple-blue/50">
              <option className="dark:bg-gray-900">EUR (€)</option>
              <option className="dark:bg-gray-900">USD ($)</option>
              <option className="dark:bg-gray-900">BTC (₿)</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-1 block">Taux de Rafraîchissement</label>
            <select className="w-full bg-white/50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-apple-blue/50">
              <option className="dark:bg-gray-900">Temps Réel (1s)</option>
              <option className="dark:bg-gray-900">Rapide (2s)</option>
              <option className="dark:bg-gray-900">Normal (5s)</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
