import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import dotenv from "dotenv";
import KrakenClient from "kraken-api";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 5173;

  app.use(express.json());

  // Initialize Kraken Client if keys are present
  let kraken: KrakenClient | null = null;
  const apiKey = process.env.KRAKEN_API_KEY;
  const apiSecret = process.env.KRAKEN_API_SECRET;

  if (apiKey && apiSecret && apiKey.trim() !== "" && apiSecret.trim() !== "") {
    try {
      const testKraken = new KrakenClient(apiKey, apiSecret);
      // Test the keys with a simple call
      await testKraken.api("Balance");
      kraken = testKraken;
      console.log("Kraken API initialized and verified with provided keys.");
    } catch (error: any) {
      console.error("Kraken API Key Verification Failed:", error.message);
      console.warn("Falling back to simulation mode due to invalid keys.");
      kraken = null;
    }
  } else {
    console.warn("Kraken API keys missing or empty. Running in simulation mode.");
  }

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", krakenConnected: !!kraken });
  });

  // Example route to get account balance
  app.get("/api/kraken/balance", async (req, res) => {
    if (!kraken) {
      return res.status(401).json({ error: "Kraken API keys not configured in .env" });
    }
    try {
      const balance = await kraken.api("Balance");
      res.json(balance.result);
    } catch (error: any) {
      console.error("Kraken API Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Route to get ticker info (prices)
  app.get("/api/kraken/ticker", async (req, res) => {
    const pairs = req.query.pairs as string || "XXBTZEUR,XETHZEUR,SOLEUR,XXRPZEUR,ADAEUR,DOTEUR";
    try {
      const response = await fetch(`https://api.kraken.com/0/public/Ticker?pair=${pairs}`);
      if (!response.ok) throw new Error(`Kraken API responded with status: ${response.status}`);
      const data: any = await response.json();
      if (data.error && data.error.length > 0) return res.status(400).json({ error: data.error });
      if (!data.result) return res.status(500).json({ error: "No result from Kraken API" });
      res.json(data.result);
    } catch (error: any) {
      console.error("Kraken Ticker Error:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  // Route to get OHLC candle data from Kraken
  app.get("/api/kraken/ohlc", async (req, res) => {
    const pair = req.query.pair as string || "XXBTZEUR";
    const interval = req.query.interval as string || "1";
    try {
      const response = await fetch(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${interval}`);
      if (!response.ok) throw new Error(`Kraken API responded with status: ${response.status}`);
      const data: any = await response.json();
      if (data.error && data.error.length > 0) return res.status(400).json({ error: data.error });
      res.json(data.result);
    } catch (error: any) {
      console.error("Kraken OHLC Error:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  // Route to place a real order on Kraken (requires valid API keys)
  app.post("/api/kraken/order", async (req, res) => {
    if (!kraken) {
      return res.status(401).json({ error: "Kraken API keys not configured. Order not placed." });
    }
    const { pair, type, ordertype, volume } = req.body;
    if (!pair || !type || !ordertype || !volume) {
      return res.status(400).json({ error: "Missing required fields: pair, type, ordertype, volume" });
    }
    try {
      console.log(`[Order] Placing ${type.toUpperCase()} ${volume} ${pair} (${ordertype})`);
      const result = await kraken.api("AddOrder", {
        pair,
        type,
        ordertype,
        volume: String(volume),
      });
      console.log("[Order] Success:", result.result);
      res.json({ success: true, txid: result.result?.txid, descr: result.result?.descr });
    } catch (error: any) {
      console.error("[Order] Kraken API Error:", error);
      res.status(500).json({ error: error.message || "Order placement failed" });
    }
  });

  // Route to get open orders from Kraken
  app.get("/api/kraken/open-orders", async (req, res) => {
    if (!kraken) return res.status(401).json({ error: "Kraken API not connected" });
    try {
      const result = await kraken.api("OpenOrders");
      res.json(result.result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });


  // ── Proxy CoinGecko (no CORS from browser) ───────────────────────────────────
  // Cache simple pour respecter les rate limits (30 req/min free tier)
  let cgGlobalCache: { data: any; ts: number } | null = null;
  const CG_CACHE_MS = 5 * 60 * 1000; // 5 min

  app.get('/api/coingecko/global', async (_req, res) => {
    try {
      if (cgGlobalCache && Date.now() - cgGlobalCache.ts < CG_CACHE_MS) {
        return res.json(cgGlobalCache.data);
      }
      const r = await fetch('https://api.coingecko.com/api/v3/global', {
        headers: { 'Accept': 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      const data: any = await r.json();
      cgGlobalCache = { data, ts: Date.now() };
      res.json(data);
    } catch (e: any) {
      // Renvoie le cache expiré si disponible plutôt qu'une erreur
      if (cgGlobalCache) return res.json(cgGlobalCache.data);
      res.status(500).json({ error: e.message });
    }
  });

  // ── Proxy Fear & Greed Index (alternative.me a des CORS issues) ───────────────
  app.get('/api/fear-greed', async (_req, res) => {
    try {
      const r = await fetch('https://api.alternative.me/fng/?limit=7');
      const data: any = await r.json();
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── Agrégateur RSS multi-sources (100% gratuit, zéro clé API) ────────────────
  const RSS_SOURCES = [
    // 🇫🇷 Sources françaises
    { name: 'Journal du Coin',  url: 'https://journalducoin.com/feed/',         lang: 'fr' },
    { name: 'Cryptoast',        url: 'https://cryptoast.fr/feed/',               lang: 'fr' },
    { name: 'Cointelegraph FR', url: 'https://fr.cointelegraph.com/rss',         lang: 'fr' },
    { name: 'BeinCrypto FR',    url: 'https://fr.beincrypto.com/feed/',          lang: 'fr' },
    { name: 'CoinAcademy',      url: 'https://coinacademy.fr/feed/',             lang: 'fr' },
    { name: 'Cointribune',      url: 'https://www.cointribune.com/feed/',        lang: 'fr' },
    { name: 'Cryptonaute',      url: 'https://cryptonaute.fr/feed/',             lang: 'fr' },

    // 🌐 Sources EN — traduits automatiquement
    { name: 'CoinDesk',         url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', lang: 'en' },
    { name: 'The Block',        url: 'https://www.theblock.co/rss.xml',          lang: 'en' },
    { name: 'Decrypt',          url: 'https://decrypt.co/feed',                  lang: 'en' },
    { name: 'Blockworks',       url: 'https://blockworks.co/feed',               lang: 'en' },
    { name: 'CryptoSlate',      url: 'https://cryptoslate.com/feed/',            lang: 'en' },
    { name: 'NewsBTC',          url: 'https://www.newsbtc.com/feed/',            lang: 'en' },
    { name: 'Bitcoinist',       url: 'https://bitcoinist.com/feed/',             lang: 'en' },
    { name: 'BeInCrypto',       url: 'https://beincrypto.com/feed/',             lang: 'en' },
  ];

  // Cache 5 minutes
  let rssCache: { data: any[]; ts: number } | null = null;
  const RSS_CACHE_MS = 5 * 60 * 1000;


  // Décode les entités HTML communes dans les flux RSS
  function decodeEntities(str: string): string {
    return str
      .replace(/&#8217;/g, "'").replace(/&#8216;/g, "'")
      .replace(/&#8220;/g, '"').replace(/&#8221;/g, '"')
      .replace(/&#8211;/g, '–').replace(/&#8212;/g, '—')
      .replace(/&#8230;/g, '…').replace(/&#038;/g, '&')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ')
      .replace(/&#\d+;/g, '');
  }

  // Parser XML minimaliste
  function parseRSS(xml: string, sourceName: string, lang: string): any[] {
    const items: any[] = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match;
    while ((match = itemRegex.exec(xml)) !== null) {
      const block = match[1];
      const get = (tag: string) => {
        const m = block.match(new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>|<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
        return m ? (m[1] || m[2] || '').trim() : '';
      };
      const title       = decodeEntities(get('title'));
      const link        = get('link') || block.match(/<link[^>]*href="([^"]+)"/i)?.[1] || '';
      const pubDate     = get('pubDate') || get('published');
      const description = decodeEntities(get('description').replace(/<[^>]*>/g, '')).substring(0, 250);
      if (title && link) items.push({ title, url: link, pubDate, description, source: sourceName, lang });
    }
    return items;
  }

  // Traduit un texte EN→FR via MyMemory (gratuit, sans clé)
  async function translateFR(text: string): Promise<string> {
    if (!text.trim()) return text;
    try {
      const r = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.substring(0, 400))}&langpair=en|fr`,
        { signal: AbortSignal.timeout(4000) }
      );
      const d: any = await r.json();
      if (d?.responseStatus !== 200) return text;
      const translated = d?.responseData?.translatedText || text;
      if (translated.includes('MYMEMORY WARNING')) return text;
      return translated;
    } catch { return text; } // fallback = texte original si API indispo
  }

  app.get('/api/crypto-news', async (req, res) => {
    try {
      const force = req.query.force === '1';
      if (!force && rssCache && Date.now() - rssCache.ts < RSS_CACHE_MS) {
        return res.json({ Data: rssCache.data, cached: true, age: Math.round((Date.now() - rssCache.ts) / 1000) });
      }

      // Fetch tous les flux en parallèle
      const results = await Promise.allSettled(
        RSS_SOURCES.map(src =>
          fetch(src.url, {
            headers: { 'User-Agent': 'KrakenPro/1.0 RSS Reader', 'Accept': 'application/rss+xml, application/xml, text/xml' },
            signal: AbortSignal.timeout(6000),
          })
          .then(r => r.text())
          .then(xml => parseRSS(xml, src.name, src.lang))
        )
      );

      // Fusionner et trier
      const all: any[] = [];
      results.forEach(r => { if (r.status === 'fulfilled') all.push(...r.value); });
      all.sort((a, b) => new Date(b.pubDate || 0).getTime() - new Date(a.pubDate || 0).getTime());
      const top = all.slice(0, 25);

      // Traduire titre + description des articles EN (en parallèle, max 10 EN)
      const enItems = top.filter(i => i.lang === 'en').slice(0, 10);
      await Promise.allSettled(
        enItems.map(async item => {
          const [tTitle, tDesc] = await Promise.all([
            translateFR(item.title),
            item.description ? translateFR(item.description) : Promise.resolve(''),
          ]);
          item.title       = tTitle;
          item.description = tDesc;
          // Lien → Google Translate pour lire l'article en français
          item.url = `https://translate.google.com/translate?sl=en&tl=fr&u=${encodeURIComponent(item.url)}`;
        })
      );

      const formatted = top.map((item, i) => ({
        id:           String(i),
        title:        item.title,
        url:          item.url,
        body:         item.description,
        source:       item.source,
        lang:         item.lang,
        published_on: Math.floor(new Date(item.pubDate || Date.now()).getTime() / 1000),
        tags: '', categories: '',
      }));

      rssCache = { data: formatted, ts: Date.now() };
      res.json({ Data: formatted });
    } catch (e: any) {
      if (rssCache) return res.json({ Data: rssCache.data });
      res.status(500).json({ error: e.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
