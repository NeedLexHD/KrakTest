import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bot, Send, Loader2, ShieldCheck, ExternalLink, Twitter, Globe, AlertCircle } from 'lucide-react';
import { GlowPill } from '../GlowPill';
import { askCryptoAI, ChatMessage } from '../../services/geminiService';
import { cn } from '../../lib/utils';

export default function AITab() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'model', text: "Bonjour ! Je suis votre conseiller crypto PRO. Posez-moi n'importe quelle question sur le marché, les tendances ou les news en temps réel (Twitter, News)." }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: ChatMessage = { role: 'user', text: input };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setError(null);

    try {
      const response = await askCryptoAI(input, messages);
      const modelMessage: ChatMessage = {
        role: 'model',
        text: response.text,
        reliability: response.reliability,
        sources: response.sources
      };
      setMessages(prev => [...prev, modelMessage]);
    } catch (err: any) {
      setError(err.message || "Une erreur est survenue lors de la communication avec l'IA.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-180px)] max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-apple-blue/10 flex items-center justify-center">
            <Bot className="text-apple-blue" size={24} />
          </div>
          <div>
            <h2 className="text-xl font-semibold">Conseiller Crypto IA PRO</h2>
            <p className="text-xs text-gray-500">Analyse en temps réel (Twitter, News, Market)</p>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 py-1 bg-apple-green/10 rounded-full">
          <div className="w-2 h-2 rounded-full bg-apple-green animate-pulse" />
          <span className="text-xs font-medium text-apple-green">Live & Connecté</span>
        </div>
      </div>

      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto glass-card p-4 mb-4 flex flex-col gap-4 custom-scrollbar"
      >
        <AnimatePresence initial={false}>
          {messages.map((msg, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className={cn(
                "flex flex-col max-w-[85%]",
                msg.role === 'user' ? "self-end items-end" : "self-start items-start"
              )}
            >
              <div className={cn(
                "px-4 py-3 rounded-2xl text-sm shadow-sm",
                msg.role === 'user' 
                  ? "bg-apple-blue text-white rounded-tr-none" 
                  : "bg-white dark:bg-white/10 dark:text-gray-100 rounded-tl-none border border-gray-100 dark:border-white/5"
              )}>
                {msg.text}
              </div>
              
              {msg.role === 'model' && msg.reliability !== undefined && (
                <div className="mt-2 flex flex-wrap gap-2 items-center">
                  <div className={cn(
                    "flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider",
                    msg.reliability > 80 ? "bg-apple-green/10 text-apple-green" : 
                    msg.reliability > 50 ? "bg-apple-orange/10 text-apple-orange" : "bg-apple-red/10 text-apple-red"
                  )}>
                    <ShieldCheck size={10} />
                    Fiabilité: {msg.reliability}%
                  </div>
                  
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="flex gap-1">
                      {msg.sources.map((source, sIdx) => (
                        <a 
                          key={sIdx}
                          href={source}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 rounded-md text-gray-500 transition-colors"
                          title={source}
                        >
                          {source.includes('twitter.com') || source.includes('x.com') ? <Twitter size={10} /> : <Globe size={10} />}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        
        {isLoading && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="self-start flex items-center gap-2 text-gray-400 text-xs italic"
          >
            <Loader2 size={14} className="animate-spin" />
            L'IA analyse le marché et les sources...
          </motion.div>
        )}

        {error && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="self-center flex items-center gap-2 p-3 bg-apple-red/10 text-apple-red rounded-xl text-xs font-medium"
          >
            <AlertCircle size={14} />
            {error}
          </motion.div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 mb-4 justify-center">
        {['Analyse BTC', 'Dernières News', 'Sentiment Marché', 'Signaux ETH'].map(query => (
          <GlowPill
            key={query}
            active={false}
            onClick={() => {
              setInput(query);
              // We'll let the user click the send button manually or we could trigger it
            }}
            className="text-[9px] font-black uppercase tracking-widest bg-white/5"
          >
            {query}
          </GlowPill>
        ))}
      </div>

      <form onSubmit={handleSend} className="relative">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Demandez un conseil, une news ou une analyse..."
          className="w-full bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl px-5 py-4 pr-14 text-sm focus:outline-none focus:ring-2 focus:ring-apple-blue/50 shadow-lg"
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-apple-blue text-white rounded-xl flex items-center justify-center hover:bg-blue-600 disabled:opacity-50 disabled:hover:bg-apple-blue transition-all"
        >
          {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
        </button>
      </form>
    </div>
  );
}
