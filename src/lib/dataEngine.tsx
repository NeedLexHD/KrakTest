import React, { useState, useEffect, useCallback, useRef, createContext, useContext } from "react";
import { BotType } from "./constants";
import { useStrategies } from "./StrategyContext";
import { runStrategies } from "./strategies";
import { fetchKrakenPairs } from "../services/krakenService";
import { fetchKrakenOHLC } from "./krakenOHLC";

const KRAKEN_WS_PAIRS: Record<string, string> = {
  "BTC/EUR": "BTC/EUR", "ETH/EUR": "ETH/EUR", "SOL/EUR": "SOL/EUR",
  "XRP/EUR": "XRP/EUR", "ADA/EUR": "ADA/EUR", "DOT/EUR": "DOT/EUR",
  "BNB/EUR": "BNB/EUR", "LINK/EUR": "LINK/EUR", "AVAX/EUR": "AVAX/EUR",
  "MATIC/EUR": "MATIC/EUR", "DOGE/EUR": "DOGE/EUR", "LTC/EUR": "LTC/EUR",
  "BCH/EUR": "BCH/EUR", "UNI/EUR": "UNI/EUR", "ATOM/EUR": "ATOM/EUR",
};

const PAIR_TO_KRAKEN_REST: Record<string, string> = {
  "BTC/EUR": "XXBTZEUR", "ETH/EUR": "XETHZEUR", "SOL/EUR": "SOLEUR",
  "XRP/EUR": "XXRPZEUR", "ADA/EUR": "ADAEUR", "DOT/EUR": "DOTEUR",
  "BNB/EUR": "BNBEUR", "LINK/EUR": "LINKEUR", "AVAX/EUR": "AVAXEUR",
  "MATIC/EUR": "MATICEUR", "DOGE/EUR": "XDGEUR", "LTC/EUR": "XLTCZEUR",
};

const toKrakenRest = (pair: string): string => PAIR_TO_KRAKEN_REST[pair] || pair.replace("/", "");
const isCryptoPair = (pair: string) => pair.includes("/");

const SEED_PRICES: Record<string, number> = {
  "BTC/EUR": 63000, "ETH/EUR": 2000, "SOL/EUR": 130, "XRP/EUR": 0.50,
  "ADA/EUR": 0.40, "DOT/EUR": 6.00, "BNB/EUR": 550, "LINK/EUR": 13,
  "AVAX/EUR": 25, "MATIC/EUR": 0.50, "DOGE/EUR": 0.15, "LTC/EUR": 80,
  "BCH/EUR": 350, "UNI/EUR": 6, "ATOM/EUR": 7,
};

export type Pair = string;

export interface Candle {
  time: number; open: number; high: number; low: number; close: number; volume: number;
}

export interface OrderBookLevel { price: number; amount: number; total: number; }
export interface OrderBook { bids: OrderBookLevel[]; asks: OrderBookLevel[]; }

export interface Position {
  id: string; pair: Pair; entryPrice: number; currentPrice: number;
  amount: number; pnl: number; pnlPercent: number;
  stopLoss?: number; takeProfit?: number; botType: BotType;
}

export interface Signal {
  id: string; time: Date; pair: Pair; strategy: string; botType: BotType;
  type: "BUY" | "SELL"; result?: "WIN" | "LOSS" | "PENDING"; price: number;
}

export interface TradeHistory {
  id: string; date: Date; pair: Pair; strategy: string; botType: BotType;
  type: "BUY" | "SELL"; entry: number; exit: number; amount: number;
  pnl: number; pnlPercent: number; duration: string; status: "WIN" | "LOSS";
}

export interface TickerStat {
  high24h: number; low24h: number; change: number; changePct: number;
  volume24h: number; bid: number; ask: number; spread: number;
}

export interface NewsItem {
  id: string; time: Date; title: string; source: string;
  impact: "POSITIVE" | "NEGATIVE" | "NEUTRAL"; content: string; url?: string;
}

const DEFAULT_CRYPTO_PAIRS = [
  "BTC/EUR", "ETH/EUR", "SOL/EUR", "XRP/EUR", "ADA/EUR", "DOT/EUR",
  "BNB/EUR", "LINK/EUR", "AVAX/EUR", "MATIC/EUR", "DOGE/EUR", "LTC/EUR", "BCH/EUR", "UNI/EUR", "ATOM/EUR",
];
const POTENTIAL_STOCKS: string[] = [];

type DataEngineContextType = ReturnType<typeof useDataEngineCore>;
const DataEngineContext = createContext<DataEngineContextType | undefined>(undefined);

export const DataEngineProvider = ({ children }: { children: React.ReactNode }) => {
  const engine = useDataEngineCore();
  return <DataEngineContext.Provider value={engine}>{children}</DataEngineContext.Provider>;
};

export const useDataEngine = () => {
  const ctx = useContext(DataEngineContext);
  if (!ctx) throw new Error("useDataEngine must be used within DataEngineProvider");
  return ctx;
};

function useDataEngineCore() {
  const { strategies } = useStrategies();

  const [isLive, setIsLive] = useState<boolean>(() => {
    try { return localStorage.getItem("krakenbot_isLive") === "true"; } catch { return false; }
  });
  const [environment, setEnvironment] = useState<"CEX" | "WEB3">("CEX");
  const [web3Account, setWeb3Account] = useState<string | null>(null);
  const [selectedPair, setSelectedPairState] = useState<string>(() => {
    try { return localStorage.getItem("lastAsset") || "BTC/EUR"; } catch { return "BTC/EUR"; }
  });
  const setSelectedPair = (pair: string) => {
    try { localStorage.setItem("lastAsset", pair); } catch {}
    setSelectedPairState(pair);
  };
  const [liveBalance, setLiveBalance] = useState<Record<string, number>>({});

  const [potentialPairs, setPotentialPairs] = useState<string[]>(DEFAULT_CRYPTO_PAIRS);
  const [availablePairs, setAvailablePairs] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("krakenbot_pairs");
      return saved ? JSON.parse(saved) : ["BTC/EUR", "ETH/EUR", "SOL/EUR", "XRP/EUR", "ADA/EUR", "DOT/EUR"];
    } catch { return ["BTC/EUR", "ETH/EUR", "SOL/EUR", "XRP/EUR", "ADA/EUR", "DOT/EUR"]; }
  });
  const [availableStocks] = useState<string[]>([]);

  // ── Market data state ─────────────────────────────────────────────────────
  // prices: seeded with rough values, overwritten by WS ticker within ~1s
  const [prices, setPrices] = useState<Record<string, number>>(SEED_PRICES);
  // tickerStats: 24H stats from WS ticker
  const [tickerStats, setTickerStats] = useState<Record<string, TickerStat>>({});
  // history: OHLC candles from Kraken REST (crypto) — empty until first fetch
  const [history, setHistory] = useState<Record<string, Candle[]>>({});
  // orderBook: real Kraken WS book data
  const [orderBook, setOrderBook] = useState<OrderBook>({ bids: [], asks: [] });
  const [fearAndGreed, setFearAndGreed] = useState(65);
  const [balance] = useState<Record<string, string>>({});
  const [positions, setPositions] = useState<Position[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [tradeHistory, setTradeHistory] = useState<TradeHistory[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);

  useEffect(() => {
    try { localStorage.setItem("krakenbot_isLive", String(isLive)); } catch {}
  }, [isLive]);

  useEffect(() => {
    try { localStorage.setItem("krakenbot_pairs", JSON.stringify(availablePairs)); } catch {}
  }, [availablePairs]);

  useEffect(() => {
    fetchKrakenPairs().then(pairs => { if (pairs && pairs.length > 0) setPotentialPairs(pairs); });
  }, []);

  useEffect(() => {
    if (!isLive) { setLiveBalance({}); return; }
    const load = () => {
      fetch("/api/kraken/balance").then(r => r.json()).then(data => {
        if (data && !data.error) {
          const mapped: Record<string, number> = {};
          Object.entries(data).forEach(([k, v]) => { mapped[k] = parseFloat(v as string) || 0; });
          setLiveBalance(mapped);
        }
      }).catch(() => {});
    };
    load();
    const iv = setInterval(load, 30000);
    return () => clearInterval(iv);
  }, [isLive]);

  useEffect(() => {
    const cryptoPairs = availablePairs.filter(isCryptoPair);
    if (cryptoPairs.length === 0) return;
    const fetchAll = async () => {
      for (const pair of cryptoPairs) {
        try {
          const res = await fetchKrakenOHLC(pair, 1);
          if (res.candles && res.candles.length > 0) {
            const lastClose = res.candles[res.candles.length - 1].close;
            setHistory(prev => ({ ...prev, [pair]: res.candles }));
            setPrices(prev => {
              const current = prev[pair];
              const seed = SEED_PRICES[pair];
              if (!current || current === seed) return { ...prev, [pair]: lastClose };
              return prev;
            });
          }
        } catch (e) {
          console.warn("[DataEngine] OHLC fetch failed:", pair, e);
        }
      }
    };
    fetchAll();
    const iv = setInterval(fetchAll, 60000);
    return () => clearInterval(iv);
  }, [availablePairs.join(",")]);

  useEffect(() => {
    const cryptoPairs = availablePairs.filter(p => KRAKEN_WS_PAIRS[p]);
    if (cryptoPairs.length === 0) return;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout>;
    let isMounted = true;
    const bidMap = new Map<number, number>();
    const askMap = new Map<number, number>();

    const buildBook = () => {
      const sortedBids = [...bidMap.entries()].filter(([, q]) => q > 0).sort((a, b) => b[0] - a[0]).slice(0, 20);
      const sortedAsks = [...askMap.entries()].filter(([, q]) => q > 0).sort((a, b) => a[0] - b[0]).slice(0, 20);
      let bt = 0, at = 0;
      const bids = sortedBids.map(([price, amount]) => { bt += amount; return { price, amount, total: bt }; });
      const asks = sortedAsks.map(([price, amount]) => { at += amount; return { price, amount, total: at }; });
      setOrderBook({ bids, asks });
    };

    const connect = () => {
      try {
        ws = new WebSocket("wss://ws.kraken.com/v2");
        ws.onopen = () => {
          console.log("[KrakenWS] Connected");
          const symbols = cryptoPairs.map(p => KRAKEN_WS_PAIRS[p]).filter(Boolean);
          ws?.send(JSON.stringify({ method: "subscribe", params: { channel: "ticker", symbol: symbols } }));
          if (symbols.length > 0) {
            ws?.send(JSON.stringify({ method: "subscribe", params: { channel: "book", symbol: [symbols[0]], depth: 10 } }));
          }
        };
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (!msg.channel) return;

            if (msg.channel === "ticker" && Array.isArray(msg.data)) {
              msg.data.forEach((tick: any) => {
                const pair = tick.symbol as string;
                const last = Number(tick.last);
                if (!pair || !last || !isFinite(last)) return;
                setPrices(prev => ({ ...prev, [pair]: last }));
                const high24h = Number(tick.high) || last;
                const low24h = Number(tick.low) || last;
                const open24h = Number(tick.price_24h) || last;
                const volume24h = Number(tick.volume_30d) || Number(tick.volume) || 0;
                const bid = Number(tick.bid) || last;
                const ask = Number(tick.ask) || last;
                const chg = last - open24h;
                const chgPct = open24h > 0 ? (chg / open24h) * 100 : 0;
                const spread = isFinite(ask) && isFinite(bid) ? ask - bid : 0;
                setTickerStats(prev => ({
                  ...prev,
                  [pair]: { high24h, low24h, change: chg, changePct: chgPct, volume24h, bid, ask, spread },
                }));
              });
            }

            // ── Book channel (Kraken WS v2 format: {price, qty} objects) ────────
            if (msg.channel === "book" && Array.isArray(msg.data)) {
              if (msg.type === "snapshot") { bidMap.clear(); askMap.clear(); }
              msg.data.forEach((update: any) => {
                const apply = (entries: any[], map: Map<number, number>) => {
                  (entries || []).forEach((e: any) => {
                    const price = Number(e.price ?? e[0]);
                    const qty = Number(e.qty ?? e[1]);
                    if (!isFinite(price) || price <= 0 || !isFinite(qty)) return;
                    if (qty === 0) map.delete(price); else map.set(price, qty);
                  });
                };
                apply(update.bids || [], bidMap);
                apply(update.asks || [], askMap);
              });
              buildBook();
            }
          } catch {}
        };
        ws.onerror = () => {};
        ws.onclose = () => {
          if (!isMounted) return;
          reconnectTimer = setTimeout(connect, 5000);
        };
      } catch {
        reconnectTimer = setTimeout(connect, 5000);
      }
    };

    connect();
    return () => { isMounted = false; clearTimeout(reconnectTimer); ws?.close(); };
  }, [availablePairs]);

  useEffect(() => {
    const load = () => {
      fetch("/api/fear-greed").then(r => r.json()).then(data => {
        const val = parseInt(data?.data?.[0]?.value);
        if (!isNaN(val) && val >= 0 && val <= 100) setFearAndGreed(val);
      }).catch(() => {});
    };
    load();
    const iv = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const score = (text: string): "POSITIVE" | "NEGATIVE" | "NEUTRAL" => {
      const t = text.toLowerCase();
      const pos = ["surge","rally","bull","bullish","record","ath","adoption","gains","soar","breakout","approved","rises","growth","recover","partnership","launch","upgrade"];
      const neg = ["crash","drop","bear","bearish","hack","exploit","ban","falls","plunge","warning","risk","concern","decline","loss","fraud","scam","sec","lawsuit"];
      const ph = pos.filter(w => t.includes(w)).length;
      const nh = neg.filter(w => t.includes(w)).length;
      return ph > nh ? "POSITIVE" : nh > ph ? "NEGATIVE" : "NEUTRAL";
    };
    const load = () => {
      fetch("/api/crypto-news").then(r => r.json()).then(data => {
        if (data?.Data && Array.isArray(data.Data) && data.Data.length > 0) {
          const items: NewsItem[] = data.Data.slice(0, 25).map((item: any, i: number) => ({
            id: String(item.id || i),
            time: new Date((item.published_on || Date.now() / 1000) * 1000),
            title: item.title || "Sans titre",
            source: item.source_info?.name || item.source || "Crypto",
            impact: score(`${item.title || ""} ${item.body || ""}`),
            content: (item.body || "").substring(0, 250),
            url: item.url || item.link || undefined,
          }));
          if (items.length > 0) setNews(items);
        }
      }).catch(() => {});
    };
    load();
    const iv = setInterval(load, 10 * 60 * 1000);
    return () => clearInterval(iv);
  }, []);

  const lastOrderTimes = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!isLive) return;
    const iv = setInterval(() => {
      try {
        const activeStrats = strategies.filter(s => s.isActive);
        if (activeStrats.length === 0) return;
        availablePairs.forEach(pair => {
          const ph = history[pair];
          const cp = prices[pair];
          if (!ph || ph.length < 30 || !cp) return;
          const sigs = runStrategies(pair, ph as any, activeStrats, { fearAndGreed, prices });
          sigs.forEach(sig => {
            const newSig: Signal = {
              id: `sig-${Date.now()}-${Math.random()}`, pair,
              type: sig.type, price: sig.price, time: new Date(),
              botType: sig.botType, strategy: sig.strategyName, result: "PENDING",
            };
            setSignals(prev => [newSig, ...prev].slice(0, 50));
            const key = `${pair}-${sig.botType}`;
            const now = Date.now();
            if (now - (lastOrderTimes.current[key] || 0) < 60000) return;
            lastOrderTimes.current[key] = now;
            const amount = pair === "BTC/EUR" ? 0.01 : 0.5;
            fetch("/api/kraken/order", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ pair: toKrakenRest(pair), type: sig.type.toLowerCase(), ordertype: "market", volume: String(amount) }),
            }).then(r => r.json()).then(data => {
              if (data.error) console.warn("[Bot] Order rejected:", data.error);
              else console.log("[Bot] Order placed:", sig.type, pair);
            }).catch(() => {});
            if (sig.type === "BUY") {
              setPositions(prev => {
                if (prev.some(p => p.pair === pair && p.botType === sig.botType)) return prev;
                return [...prev, { id: `pos-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, pair, entryPrice: sig.price, currentPrice: sig.price, amount, pnl: 0, pnlPercent: 0, botType: sig.botType }];
              });
            } else {
              setPositions(prev => {
                const idx = prev.findIndex(p => p.pair === pair && p.botType === sig.botType);
                if (idx === -1) return prev;
                const pos = prev[idx];
                const pnl = (sig.price - pos.entryPrice) * pos.amount;
                const pnlPct = ((sig.price - pos.entryPrice) / pos.entryPrice) * 100;
                setTradeHistory(ph2 => [{ id: `tr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, date: new Date(), pair, strategy: sig.strategyName, botType: sig.botType, type: "SELL", entry: pos.entryPrice, exit: sig.price, amount: pos.amount, pnl, pnlPercent: pnlPct, duration: "Bot", status: pnl >= 0 ? "WIN" : "LOSS" }, ...ph2].slice(0, 100));
                return prev.filter((_, i) => i !== idx);
              });
            }
          });
        });
        setPositions(prev => prev.map(pos => {
          const cp = prices[pos.pair];
          if (!cp) return pos;
          const pnl = (cp - pos.entryPrice) * pos.amount;
          const pnlPct = (cp - pos.entryPrice) / pos.entryPrice * 100;
          if ((pos.stopLoss && cp <= pos.stopLoss) || (pos.takeProfit && cp >= pos.takeProfit)) {
            setTradeHistory(ph2 => [{ id: `tr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, date: new Date(), pair: pos.pair, strategy: "SL/TP", botType: pos.botType, type: "SELL", entry: pos.entryPrice, exit: cp, amount: pos.amount, pnl, pnlPercent: pnlPct, duration: "Auto", status: pnl >= 0 ? "WIN" : "LOSS" }, ...ph2].slice(0, 100));
            return null as any;
          }
          return { ...pos, currentPrice: cp, pnl, pnlPercent: pnlPct };
        }).filter(Boolean));
      } catch {}
    }, 3000);
    return () => clearInterval(iv);
  }, [isLive, availablePairs, strategies, prices, history, fearAndGreed]);

  const addPair = (pair: string) => {
    if (!availablePairs.includes(pair)) setAvailablePairs(prev => [...prev, pair]);
  };
  const addStock = (stock: string) => { console.log("Stocks not supported without data source:", stock); };
  const removePair = (pair: string) => {
    setAvailablePairs(prev => prev.filter(p => p !== pair));
    setPrices(prev => { const n = { ...prev }; delete n[pair]; return n; });
    setHistory(prev => { const n = { ...prev }; delete n[pair]; return n; });
  };

  const updatePosition = (id: string, updates: Partial<Position>) =>
    setPositions(prev => prev.map(pos => pos.id === id ? { ...pos, ...updates } : pos));

  const closePosition = (id: string) => {
    setPositions(prev => {
      const pos = prev.find(p => p.id === id);
      if (pos) {
        setTradeHistory(ph => [{ id: `tr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, date: new Date(), pair: pos.pair, strategy: "Manuel", botType: pos.botType, type: "SELL", entry: pos.entryPrice, exit: pos.currentPrice, amount: pos.amount, pnl: pos.pnl, pnlPercent: pos.pnlPercent, duration: "Manuel", status: pos.pnl >= 0 ? "WIN" : "LOSS" }, ...ph].slice(0, 100));
      }
      return prev.filter(p => p.id !== id);
    });
  };
  const clearAllPositions = () => setPositions([]);

  const placeOrder = (order: { pair: Pair; type: "BUY" | "SELL"; amount: number; price: number }) => {
    if (order.type === "BUY") {
      setPositions(prev => {
        if (prev.some(p => p.pair === order.pair && p.amount === order.amount && p.entryPrice === order.price)) return prev;
        return [...prev, { id: `pos-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, pair: order.pair, entryPrice: order.price, currentPrice: order.price, amount: order.amount, pnl: 0, pnlPercent: 0, botType: "Scalper" }];
      });
    }
  };

  const getOrderBook = useCallback((pair: string, currentPrice: number): OrderBook => {
    if (orderBook.bids.length > 0 || orderBook.asks.length > 0) return orderBook;
    const bids: OrderBookLevel[] = [], asks: OrderBookLevel[] = [];
    let bt = 0, at = 0;
    const spread = currentPrice * 0.0005;
    const safe = Math.max(currentPrice, 0.0001);
    for (let i = 0; i < 15; i++) {
      const ba = Math.random() * 2 * (10000 / safe);
      const aa = Math.random() * 2 * (10000 / safe);
      bt += ba; at += aa;
      bids.push({ price: currentPrice - spread - i * currentPrice * 0.0002, amount: ba, total: bt });
      asks.push({ price: currentPrice + spread + i * currentPrice * 0.0002, amount: aa, total: at });
    }
    return { bids, asks };
  }, [orderBook]);

  return {
    isLive, setIsLive,
    selectedPair, setSelectedPair,
    liveBalance, environment, setEnvironment, web3Account, setWeb3Account,
    availablePairs, availableStocks,
    POTENTIAL_PAIRS: potentialPairs, POTENTIAL_STOCKS,
    addPair, addStock, removePair,
    prices, tickerStats, history, orderBook,
    fearAndGreed, balance,
    positions, updatePosition, closePosition, clearAllPositions, placeOrder,
    signals, tradeHistory, news,
    getOrderBook,
  };
}