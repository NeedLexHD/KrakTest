import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bot, Send, Loader2, ShieldCheck, Twitter, Globe, AlertCircle, X, Maximize2, Minimize2, RefreshCw, Settings2 } from 'lucide-react';
import { askCryptoAI, ChatMessage } from '../services/geminiService';
import { cn } from '../lib/utils';
import { useDataEngine } from '../lib/dataEngine';
import { useStrategies } from '../lib/StrategyContext';

export default function GlobalAIChat() {
  const [isOpen, setIsOpen] = useState(() => {
    try { return localStorage.getItem('nico_isOpen') === 'true'; } catch { return false; }
  });
  const [isExpanded, setIsExpanded] = useState(() => {
    try { return localStorage.getItem('nico_isExpanded') === 'true'; } catch { return false; }
  });
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem('nico_chat_history');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error("Impossible de lire l'historique", e);
    }
    return [{ role: 'model', text: "Salut ! Je suis Nico, ton assistant IA Trading Expert. Pose-moi n'importe quelle question sur le marché, une analyse technique ou une crypto !" }];
  });
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { balance, positions, fearAndGreed, isLive } = useDataEngine();
  const { strategies, updateStrategySettings, toggleStrategy } = useStrategies();

  useEffect(() => {
    if (scrollRef.current && isOpen) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  // Sauvegarder l'historique dans le localStorage
  useEffect(() => {
    try {
      localStorage.setItem('nico_chat_history', JSON.stringify(messages));
    } catch (e) {
      console.error("Impossible de sauvegarder l'historique", e);
    }
  }, [messages]);

  // Persiste l'état ouvert/fermé du chat
  useEffect(() => {
    try { localStorage.setItem('nico_isOpen', String(isOpen)); } catch {}
  }, [isOpen]);
  useEffect(() => {
    try { localStorage.setItem('nico_isExpanded', String(isExpanded)); } catch {}
  }, [isExpanded]);

  const handleClearHistory = () => {
    const initMsg: ChatMessage = { role: 'model', text: "Salut ! Je suis Nico. J'ai effacé notre historique, on repart à zéro !" };
    setMessages([initMsg]);
    setError(null);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: ChatMessage = { role: 'user', text: input };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setError(null);

    try {
      const activeBots = strategies.filter(s => s.isActive);
      const appContext = `
        État Global:
        - Mode: ${isLive ? 'Live' : 'Papier (Demo)'}
        - Balance: ${parseFloat(balance?.EUR ?? '0').toFixed(2)} EUR
        - Fear & Greed Index: ${fearAndGreed}
        Positions Actives (${positions.length}):
        ${positions.map(p => `- ${p.pair} | PnL: ${p.pnlPercent.toFixed(2)}% | StopLoss: ${p.stopLoss || 'Aucun'} | TakeProfit: ${p.takeProfit || 'Aucun'}`).join('\n')}
        Stratégies Actives (${activeBots.length}):
        ${activeBots.map(b => `- ${b.name} (${b.botType}) : ${JSON.stringify(b.settings)}`).join('\n')}
      `;

      const response = await askCryptoAI(input, messages, appContext);
      const modelMessage: ChatMessage = {
        role: 'model',
        text: response.text,
        reliability: response.reliability,
        sources: response.sources
      };
      setMessages(prev => [...prev, modelMessage]);
    } catch (err: any) {
      setError(err.message || "Erreur de connexion à Nico.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setIsOpen(true)}
            className="fixed bottom-6 right-6 z-[100] w-14 h-14 bg-apple-blue rounded-full shadow-[0_10px_25px_rgba(0,122,255,0.4)] flex items-center justify-center text-white ring-4 ring-apple-blue/20 transition-all cursor-pointer hover:bg-blue-600"
          >
            <Bot size={28} />
            <div className="absolute top-1 right-1 w-3.5 h-3.5 bg-apple-green border-2 border-white dark:border-gray-900 rounded-full animate-pulse"></div>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", bounce: 0.3, duration: 0.4 }}
            className={cn(
              "fixed z-[100] flex flex-col bg-white/95 dark:bg-[#1C1C1E]/95 shadow-2xl overflow-hidden glass-card border border-gray-200 dark:border-white/10 backdrop-blur-xl",
              isExpanded 
                ? "bottom-4 right-4 left-4 xl:left-auto xl:w-[500px] h-[calc(100vh-2rem)] rounded-3xl" 
                : "bottom-6 right-6 w-[360px] sm:w-[400px] h-[550px] max-h-[85vh] rounded-3xl"
            )}
          >
            <div className="flex items-center justify-between p-4 bg-gray-50/50 dark:bg-white/5 border-b border-gray-100 dark:border-white/10 rounded-t-3xl cursor-move">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-apple-blue to-blue-400 flex items-center justify-center relative shadow-inner">
                  <Bot className="text-white" size={22} />
                  <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-apple-green rounded-full ring-2 ring-white dark:ring-gray-900"></div>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">Nico</h3>
                  <p className="text-[10px] text-apple-green font-semibold">Assistant Trading Pro</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-gray-400">
                <button onClick={handleClearHistory} className="p-2 hover:bg-gray-200 dark:hover:bg-white/10 rounded-full transition-colors hover:text-apple-orange" title="Effacer l'historique">
                  <RefreshCw size={14} />
                </button>
                <button onClick={() => setIsExpanded(!isExpanded)} className="p-2 hover:bg-gray-200 dark:hover:bg-white/10 rounded-full transition-colors">
                  {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
                <button onClick={() => setIsOpen(false)} className="p-2 hover:bg-gray-200 dark:hover:bg-white/10 rounded-full transition-colors hover:text-apple-red">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div 
              ref={scrollRef}
              className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 custom-scrollbar"
            >
              <AnimatePresence initial={false}>
                {messages.map((msg, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      "flex flex-col max-w-[85%]",
                      msg.role === 'user' ? "self-end items-end" : "self-start items-start"
                    )}
                  >
                    <div className={cn(
                      "px-4 py-2.5 rounded-2xl text-[13px] leading-relaxed shadow-sm",
                      msg.role === 'user' 
                        ? "bg-apple-blue text-white rounded-tr-sm" 
                        : "bg-gray-100 dark:bg-[#2C2C2E] text-gray-800 dark:text-gray-100 rounded-tl-sm border border-transparent dark:border-white/5"
                    )}>
                      {msg.text}
                    </div>
                    
                    {msg.role === 'model' && msg.reliability !== undefined && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 items-center">
                        <div className={cn(
                          "flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider",
                          msg.reliability > 80 ? "bg-apple-green/10 text-apple-green" : 
                          msg.reliability > 50 ? "bg-apple-orange/10 text-apple-orange" : "bg-apple-red/10 text-apple-red"
                        )}>
                          <ShieldCheck size={9} />
                          Confiance: {msg.reliability}%
                        </div>
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="flex gap-1">
                            {msg.sources.map((source, sIdx) => (
                              <a key={sIdx} href={source} target="_blank" rel="noopener noreferrer" className="p-1 bg-gray-200 dark:bg-white/10 hover:bg-gray-300 dark:hover:bg-white/20 rounded-full text-gray-500 transition-colors" title={source}>
                                {source.includes('twitter.com') || source.includes('x.com') ? <Twitter size={10} /> : <Globe size={10} />}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    
                    {msg.role === 'model' && msg.actionButton && (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="mt-3 w-full"
                      >
                        <button
                          onClick={() => {
                            if (msg.actionButton) {
                              const strategy = strategies.find(s => s.id === msg.actionButton!.botType);
                              if (strategy) {
                                updateStrategySettings(strategy.id, msg.actionButton.payload);
                                if (!strategy.isActive) {
                                  toggleStrategy(strategy.id);
                                }
                                setMessages(prev => [...prev, { role: 'model', text: `✅ Modifications magiques appliquées avec succès pour ${strategy.name} !` }]);
                              } else {
                                setMessages(prev => [...prev, { role: 'model', text: `❌ Impossible de trouver le bot spécifié (${msg.actionButton!.botType}).` }]);
                              }
                            }
                          }}
                          className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-apple-blue hover:bg-blue-600 text-white rounded-xl shadow-lg shadow-apple-blue/20 transition-all font-bold text-[11px] uppercase tracking-widest active:scale-95"
                        >
                          <Settings2 size={12} />
                          {msg.actionButton.label}
                        </button>
                      </motion.div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
              
              {isLoading && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="self-start flex items-center gap-2 px-4 py-2.5 bg-gray-50 dark:bg-[#2C2C2E] rounded-2xl rounded-tl-sm text-gray-500 text-[12px] font-medium border border-gray-100 dark:border-white/5">
                  <div className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"></span>
                  </div>
                  <span className="ml-1">Nico réfléchit...</span>
                </motion.div>
              )}

              {error && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="self-center flex items-center gap-2 p-3 bg-apple-red/10 text-apple-red border border-apple-red/20 rounded-xl text-xs font-medium w-full justify-center">
                  <AlertCircle size={14} />
                  {error}
                </motion.div>
              )}
            </div>

            <form onSubmit={handleSend} className="p-3 bg-white/50 dark:bg-[#1C1C1E] border-t border-gray-100 dark:border-white/10 rounded-b-3xl">
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Posez une question à Nico..."
                  className="w-full bg-gray-100 dark:bg-[#2C2C2E] border-none rounded-full px-4 py-3 pr-12 text-[13px] focus:outline-none focus:ring-2 focus:ring-apple-blue/50 transition-all text-gray-900 dark:text-white placeholder-gray-400"
                  disabled={isLoading}
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  className="absolute right-1 w-8 h-8 bg-apple-blue text-white rounded-full flex items-center justify-center hover:bg-blue-600 disabled:opacity-50 disabled:bg-gray-300 dark:disabled:bg-gray-700 transition-all"
                >
                  {isLoading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} className="ml-0.5" />}
                </button>
              </div>
              <div className="mt-2 text-center">
                <span className="text-[9px] text-gray-400">Propulsé par KrakenBot & Gemini</span>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
