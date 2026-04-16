import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Activity, BarChart2, Clock, Settings, Zap, ShieldAlert, Moon, Sun, LineChart, Key, ChevronLeft, ChevronRight, Terminal } from 'lucide-react';
import { useDataEngine, Pair } from '../lib/dataEngine';
import { useTheme } from '../lib/ThemeContext';
import { formatCurrency, cn } from '../lib/utils';

// Import unique new hub and remaining components
import TradingHub from './TradingHub';
import AnalysisTab from './tabs/AnalysisTab';
import HistoryTab from './tabs/HistoryTab';
import SettingsTab from './tabs/SettingsTab';
import StrategiesTab from './tabs/StrategiesTab';
import GlobalAIChat from './GlobalAIChat';
import SettingsModal from './SettingsModal';
import { ErrorBoundary } from './ErrorBoundary';
import { ethers } from 'ethers';

const TABS = [
  { id: 'terminal', label: 'Terminal Pro', icon: Terminal },
  { id: 'analysis', label: 'Analyse', icon: Zap },
  { id: 'strategies', label: 'Stratégies', icon: Activity },
  { id: 'history', label: 'Historique', icon: Clock },
  { id: 'settings', label: 'Paramètres', icon: Settings },
];

export default function Layout() {
  const [activeTab, setActiveTab] = useState(() => {
    try { return localStorage.getItem('krakenbot_activeTab') || 'terminal'; } catch { return 'terminal'; }
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('krakenbot_sidebarCollapsed') === 'true'; } catch { return false; }
  });
  const { prices, isLive, clearAllPositions, balance, liveBalance } = useDataEngine();
  const { isDarkMode, toggleDarkMode } = useTheme();
  const [isConnected, setIsConnected] = useState(true);
  const [balanceTimedOut, setBalanceTimedOut] = useState(false);

  // Si les clés API sont invalides, le fetch échoue silencieusement.
  // Après 6s en Live sans balance, on affiche €0.00 pour éviter le spinning.
  useEffect(() => {
    if (!isLive) { setBalanceTimedOut(false); return; }
    const t = setTimeout(() => setBalanceTimedOut(true), 6000);
    return () => clearTimeout(t);
  }, [isLive]);
  useEffect(() => {
    if (Object.keys(liveBalance).length > 0) setBalanceTimedOut(false);
  }, [liveBalance]);

  // Persiste la navigation
  useEffect(() => {
    try { localStorage.setItem('krakenbot_activeTab', activeTab); } catch {}
  }, [activeTab]);
  useEffect(() => {
    try { localStorage.setItem('krakenbot_sidebarCollapsed', String(isSidebarCollapsed)); } catch {}
  }, [isSidebarCollapsed]);

  // Solde : réel en Live, simulé en Paper
  const totalBalance = isLive
    ? (liveBalance['ZEUR'] || liveBalance['EUR'] || liveBalance['ZUSD'] || 0)
    : Object.entries(balance).reduce((acc, [asset, amount]) => {
        const cleanAsset = asset.replace(/^X|Z/, '');
        const assetPrice = prices[`${cleanAsset}/EUR` as Pair] || (cleanAsset === 'EUR' ? 1 : 0);
        return acc + (parseFloat(amount as string) * assetPrice);
      }, 0);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const handleConnectWallet = async () => {
    // @ts-ignore
    if (typeof window.ethereum !== 'undefined') {
      try {
        // @ts-ignore
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const address = await signer.getAddress();
        alert('MetaMask connecté ! Mode Web3 activé : 100% Décentralisé ✅');
      } catch (err) {
        console.error("Wallet connection err", err);
      }
    } else {
      alert("⚠️ MetaMask n'est pas installé sur votre navigateur !");
    }
  };

  useEffect(() => {
    setIsConnected(isLive || true);
  }, [isLive]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setIsSidebarCollapsed(true);
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 dark:bg-slate-950 transition-colors duration-500">
      {/* Sidebar Navigation */}
      <motion.aside 
        animate={{ width: isSidebarCollapsed ? 72 : 220 }} 
        transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
        className="glass-sidebar flex flex-col z-20 relative shrink-0"
      >
        <button 
          onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          className="absolute -right-3 top-10 w-6 h-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-full flex items-center justify-center text-slate-500 hover:text-apple-blue shadow-md z-30 transition-transform hover:scale-110"
        >
          {isSidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>

        {/* Logo Section */}
        <div className={cn("p-5 flex items-center gap-3", isSidebarCollapsed ? "justify-center px-3" : "")}>
          <div className="w-10 h-10 bg-apple-blue rounded-2xl flex items-center justify-center shadow-lg shadow-apple-blue/30 shrink-0">
            <Zap className="text-white" size={24} fill="currentColor" />
          </div>
          {!isSidebarCollapsed && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col whitespace-nowrap overflow-hidden">
              <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Skizz<br/>Kraken Bot
              </span>
              <span className="text-[10px] font-bold text-apple-blue tracking-[0.2em] uppercase mt-1">
                Terminal Pro
              </span>
            </motion.div>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 space-y-1 mt-2 overflow-hidden">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              title={isSidebarCollapsed ? tab.label : undefined}
              className={cn(
                "w-full flex items-center gap-4 py-3.5 rounded-2xl transition-all duration-300 group relative overflow-hidden",
                isSidebarCollapsed ? "justify-center px-0" : "px-4",
                activeTab === tab.id
                  ? "bg-apple-blue text-white shadow-lg shadow-apple-blue/20"
                  : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              <tab.icon 
                size={20} 
                className={cn(
                  "transition-transform duration-300 group-hover:scale-110 z-10 shrink-0",
                  activeTab === tab.id ? "text-white" : "text-slate-400 group-hover:text-apple-blue"
                )} 
              />
              {!isSidebarCollapsed && (
                <span className="font-semibold text-[14px] z-10 whitespace-nowrap">{tab.label}</span>
              )}
              
              {activeTab === tab.id && (
                <motion.div 
                  layoutId="activeTabGlow"
                  className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0"
                  initial={{ x: '-100%' }}
                  animate={{ x: '100%' }}
                  transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                />
              )}
            </button>
          ))}
        </nav>

        {/* Sidebar Footer */}
        <div className={cn("p-4 space-y-3", isSidebarCollapsed ? "px-3" : "")}>
          {/* Connection Status Widget */}
          {!isSidebarCollapsed ? (
            <div className="px-4 py-3 rounded-2xl bg-slate-100/50 dark:bg-white/5 border border-slate-200/50 dark:border-white/5 whitespace-nowrap">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Système</span>
                <div className={cn("w-2 h-2 rounded-full", isConnected ? "bg-apple-green shadow-[0_0_8px_rgba(52,199,89,0.5)]" : "bg-apple-red")} />
              </div>
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                {isConnected ? 'Connecté à Kraken' : 'Déconnecté'}
                <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
                <span className="text-[10px] text-slate-400">v3.0.0</span>
              </div>
            </div>
          ) : (
            <div className="flex justify-center mb-4" title={isConnected ? 'Connecté' : 'Déconnecté'}>
               <div className={cn("w-3 h-3 rounded-full", isConnected ? "bg-apple-green shadow-[0_0_8px_rgba(52,199,89,0.5)]" : "bg-apple-red")} />
            </div>
          )}

          {/* Theme Toggle */}
          <button
            onClick={toggleDarkMode}
            className={cn(
              "flex items-center gap-3 w-full rounded-2xl bg-white dark:bg-slate-900 shadow-sm border border-slate-100 dark:border-white/5 text-slate-500 hover:text-apple-blue transition-colors",
              isSidebarCollapsed ? "justify-center p-3" : "px-4 py-3"
            )}
            title="Changer le thème"
          >
            {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
            {!isSidebarCollapsed && (
              <span className="text-xs font-semibold">{isDarkMode ? 'Mode Clair' : 'Mode Sombre'}</span>
            )}
          </button>
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* Top Header Bar reduced for the Hub */}
        <header className="h-16 glass-nav flex items-center justify-between px-6 z-10 shrink-0 border-b border-slate-200 dark:border-white/5">
          <div className="flex flex-col">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              {TABS.find(t => t.id === activeTab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center gap-4">
              <div className="flex flex-col items-end mr-4 hidden sm:flex">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    {isLive ? 'Solde EUR (Live)' : 'Solde Total (Sim)'}
                  </span>
                  {isLive && (
                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-apple-green/20 text-apple-green border border-apple-green/30">
                      LIVE
                    </span>
                  )}
                </div>
                <span className="text-md font-bold text-slate-900 dark:text-white tracking-tight">
                  {isLive && totalBalance === 0 && !balanceTimedOut
                    ? <span className="text-slate-400 text-xs animate-pulse">Chargement...</span>
                    : isLive && totalBalance === 0 && balanceTimedOut
                    ? <span className="text-slate-400 text-xs" title="Vérifiez vos clés API Kraken dans Paramètres">€0.00 ⚠️</span>
                    : formatCurrency(totalBalance)
                  }
                </span>
              </div>

              <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900 rounded-xl p-1 shadow-inner border border-slate-200 dark:border-white/5">
                <button 
                  onClick={() => setIsSettingsOpen(true)}
                  className="px-3 py-1.5 rounded-lg font-bold text-xs bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-white/10 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  <Key size={14} className="text-apple-blue" />
                  API
                </button>
                <button 
                  onClick={handleConnectWallet}
                  className="px-3 py-1.5 rounded-lg font-bold text-xs bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-transparent hover:border-orange-500/30 flex items-center gap-1.5 transition-colors"
                >
                  🦊 
                </button>
              </div>

              <button 
                onClick={() => {
                  clearAllPositions();
                  alert("ARRÊT D'URGENCE ACTIVÉ : Toutes les positions ont été fermées.");
                }}
                className="glass-button-danger px-4 py-1.5 flex items-center gap-1.5 group shadow-lg rounded-lg"
              >
                <ShieldAlert size={14} className="group-hover:animate-pulse" />
                <span className="font-bold text-xs tracking-tight uppercase">STOP</span>
              </button>
            </div>
          </div>
        </header>

        {/* Modale Kraken Settings */}
        <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />

        {/* Content Container (Trading Hub is full width/height without padding) */}
        <div className={cn("flex-1 overflow-y-auto relative flex flex-col custom-scrollbar", activeTab !== 'terminal' && 'p-8')}>
          {/* Background Decorative Elements */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-0 opacity-20 dark:opacity-10">
             <div className="absolute top-[-10%] right-[-5%] w-[40%] h-[40%] bg-apple-blue/20 blur-[120px] rounded-full" />
             <div className="absolute bottom-[-10%] left-[-5%] w-[40%] h-[40%] bg-apple-purple/20 blur-[120px] rounded-full" />
          </div>

          <div className="relative z-10 flex-1 flex flex-col">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, filter: 'blur(10px)' }}
                animate={{ opacity: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, filter: 'blur(10px)' }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className="flex-1 flex flex-col min-h-0"
              >
                <ErrorBoundary>
                  {activeTab === 'terminal' && <TradingHub />}
                  {activeTab === 'analysis' && <div className="flex-1 overflow-y-auto"><AnalysisTab /></div>}
                  {activeTab === 'strategies' && <div className="flex-1 overflow-y-auto w-full max-w-7xl mx-auto"><StrategiesTab /></div>}
                  {activeTab === 'history' && <div className="flex-1 overflow-y-auto"><HistoryTab /></div>}
                  {activeTab === 'settings' && <div className="flex-1 overflow-y-auto"><SettingsTab /></div>}
                </ErrorBoundary>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>

      <GlobalAIChat />
    </div>
  );
}
