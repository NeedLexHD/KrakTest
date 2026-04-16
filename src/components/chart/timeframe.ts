/**
 * timeframe.ts — Agrégation des bougies + plages historiques
 */

// ─── Timeframes utiles (sous-minute = même data que 1m → supprimés) ─────────
export type TF = '1m' | '3m' | '5m' | '15m' | '30m' | '1H' | '2H' | '4H' | '6H' | '12H' | 'D' | 'W' | 'M';

export const TF_LABEL: Record<TF, string> = {
  '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m',
  '1H': '1H', '2H': '2H', '4H': '4H', '6H': '6H', '12H': '12H',
  'D': 'J', 'W': 'S', 'M': 'M',
};

export const TF_SECONDS: Record<TF, number> = {
  '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800,
  '1H': 3600, '2H': 7200, '4H': 14400, '6H': 21600, '12H': 43200,
  'D': 86400, 'W': 604800, 'M': 2592000,
};

export const TF_GROUPS: { label: string; items: TF[] }[] = [
  { label: 'Minutes', items: ['1m', '3m', '5m', '15m', '30m'] },
  { label: 'Heures',  items: ['1H', '2H', '4H', '6H', '12H'] },
  { label: 'Jours+',  items: ['D', 'W', 'M'] },
];

// ─── Plages historiques ──────────────────────────────────────────────────────
export type RangePreset = '24H' | '3J' | '1S' | '1M' | '3M' | '6M' | '1A' | '2A' | '3A';

/** Correspond à l'interval attendu par l'API Kraken OHLC (en minutes) */
export type KrakenInterval = 1 | 5 | 15 | 30 | 60 | 240 | 1440 | 10080;

export const RANGE_PRESETS: {
  key: RangePreset;
  label: string;
  tf: TF;
  krakenInterval: KrakenInterval;
  durationSec: number;
}[] = [
  { key: '24H', label: '24H', tf: '1m',  krakenInterval: 1,     durationSec: 86400 },
  { key: '3J',  label: '3J',  tf: '5m',  krakenInterval: 5,     durationSec: 259200 },
  { key: '1S',  label: '1S',  tf: '15m', krakenInterval: 15,    durationSec: 604800 },
  { key: '1M',  label: '1M',  tf: '1H',  krakenInterval: 60,    durationSec: 2592000 },
  { key: '3M',  label: '3M',  tf: '4H',  krakenInterval: 240,   durationSec: 7776000 },
  { key: '6M',  label: '6M',  tf: '4H',  krakenInterval: 240,   durationSec: 15552000 },
  { key: '1A',  label: '1A',  tf: 'D',   krakenInterval: 1440,  durationSec: 31536000 },
  { key: '2A',  label: '2A',  tf: 'D',   krakenInterval: 1440,  durationSec: 63072000 },
  { key: '3A',  label: '3A',  tf: 'W',   krakenInterval: 10080, durationSec: 94608000 },
];

// ─── Interfaces ──────────────────────────────────────────────────────────────
export interface RawCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// ─── Agrégation des bougies 1m vers un TF supérieur ─────────────────────────
export function aggregate(candles: RawCandle[], tf: TF): RawCandle[] {
  if (!candles || candles.length === 0) return [];
  const resolution = TF_SECONDS[tf];
  
  // Même pour 1m, on s'assure d'avoir un format propre si désiré,
  // mais la fonction retourne directement si resolution == 60, assumant que les sources sont fixées.
  if (resolution <= 60) return candles;

  const map = new Map<number, RawCandle>();
  for (const c of candles) {
    // Snap strict de la bougie à la borne inférieure de la résolution
    const bucket = Math.floor(c.time / resolution) * resolution;
    const existing = map.get(bucket);
    if (!existing) {
      map.set(bucket, { time: bucket, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low  = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume || 0;
    }
  }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}
