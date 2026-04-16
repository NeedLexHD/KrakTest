/**
 * krakenOHLC.ts — Fetch des données OHLCV historiques depuis l'API Kraken
 *
 * Utilise le proxy local /api/kraken configuré dans vite.config.ts
 * pour éviter les CORS (→ https://api.kraken.com/0/public/OHLC)
 *
 * Kraken intervals: 1 | 5 | 15 | 30 | 60 | 240 | 1440 | 10080 (minutes)
 */

import { KrakenInterval, RawCandle } from '../components/chart/timeframe';

// ─── Mapping paires app → identifiants Kraken ────────────────────────────────
const PAIR_MAP: Record<string, string> = {
  'BTC/EUR':   'XBTEUR',
  'ETH/EUR':   'ETHEUR',
  'SOL/EUR':   'SOLEUR',
  'XRP/EUR':   'XRPEUR',
  'ADA/EUR':   'ADAEUR',
  'DOGE/EUR':  'XDGEUR',
  'DOT/EUR':   'DOTEUR',
  'AVAX/EUR':  'AVAXEUR',
  'MATIC/EUR': 'MATICEUR',
  'LINK/EUR':  'LINKEUR',
  'LTC/EUR':   'XLTCZEUR',
  'ATOM/EUR':  'ATOMEUR',
  'UNI/EUR':   'UNIEUR',
  // BTC/USD fallback
  'BTC/USD':   'XBTUSD',
  'ETH/USD':   'ETHUSD',
};

function toKrakenPair(pair: string): string {
  return PAIR_MAP[pair] ?? pair.replace('/', '');
}

// ─── Interface de retour ─────────────────────────────────────────────────────
export interface OHLCResult {
  candles: RawCandle[];
  error?: string;
}

// ─── Fetch principal ─────────────────────────────────────────────────────────
export async function fetchKrakenOHLC(
  pair: string,
  interval: KrakenInterval,
  since?: number,
): Promise<OHLCResult> {
  const krakenPair = toKrakenPair(pair);
  const sinceParam = since ? `&since=${since}` : '';
  const url = `/api/kraken/0/public/OHLC?pair=${krakenPair}&interval=${interval}${sinceParam}`;

  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return { candles: [], error: `HTTP ${res.status}` };

    const json = await res.json();
    if (json.error?.length > 0) return { candles: [], error: json.error[0] };

    const result = json.result;
    // The key is the pair name (e.g. "XBTEUR"), "last" is the pagination cursor
    const key = Object.keys(result).find(k => k !== 'last');
    if (!key) return { candles: [] };

    const raw: number[][] = result[key];
    const candles: RawCandle[] = raw.map(c => ({
      time:   c[0],
      open:   parseFloat(c[1] as any),
      high:   parseFloat(c[2] as any),
      low:    parseFloat(c[3] as any),
      close:  parseFloat(c[4] as any),
      volume: parseFloat(c[6] as any), // index 6 = volume (index 5 = vwap)
    }));

    return { candles };
  } catch (e: any) {
    return { candles: [], error: e?.message ?? 'network error' };
  }
}

// ─── Fetch étendu pour les ranges > 720 candles (ex: 2A, 3A sur D/W) ────────
// Kraken retourne max 720 bougies par requête → on pagine si besoin
export async function fetchKrakenOHLCRange(
  pair: string,
  interval: KrakenInterval,
  durationSec: number,
): Promise<OHLCResult> {
  const now   = Math.floor(Date.now() / 1000);
  const start = now - durationSec;
  const intervalSec = interval * 60;
  const needed = Math.ceil(durationSec / intervalSec);

  if (needed <= 720) {
    // Single request
    return fetchKrakenOHLC(pair, interval, start);
  }

  // Multiple requests (paginate): fetch back-to-back from `start`
  const pages: RawCandle[][] = [];
  let cursor = start;

  for (let i = 0; i < 5; i++) { // max 5 pages = 3600 candles
    const result = await fetchKrakenOHLC(pair, interval, cursor);
    if (result.error) return result;
    if (result.candles.length === 0) break;

    pages.push(result.candles);
    const last = result.candles[result.candles.length - 1];
    cursor = last.time + intervalSec;
    if (cursor >= now) break;

    // Small delay to avoid rate limiting
    await new Promise(r => setTimeout(r, 200));
  }

  if (pages.length === 0) return { candles: [] };

  // Merge + deduplicate by time
  const merged = new Map<number, RawCandle>();
  for (const page of pages) {
    for (const c of page) merged.set(c.time, c);
  }
  const candles = Array.from(merged.values()).sort((a, b) => a.time - b.time);
  return { candles };
}
