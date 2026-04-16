export interface KrakenAssetPair {
    altname: string;
    wsname: string; // e.g. "XBT/EUR" or "BTC/USD"
    base: string;
    quote: string;
  }
  
  export const fetchKrakenPairs = async (): Promise<string[]> => {
    try {
      const response = await fetch('https://api.kraken.com/0/public/AssetPairs');
      if (!response.ok) throw new Error(`HTTP error status: ${response.status}`);
      
      const data = await response.json();
      if (data.error && data.error.length > 0) {
        throw new Error(data.error[0]);
      }
  
      const pairs: string[] = [];
      const result = data.result;
  
      Object.keys(result).forEach(key => {
        const pairInfo = result[key] as KrakenAssetPair;
        // Keep only pairs that have a wsname (useful for sockets/active trading)
        if (pairInfo.wsname) {
          // Normalize Kraken's internal XBT to BTC for User Experience
          const normalizedName = pairInfo.wsname.replace(/XBT/g, 'BTC');
          if (!pairs.includes(normalizedName)) {
            pairs.push(normalizedName);
          }
        }
      });
  
      // Sort alphabetically for clean UI
      return pairs.sort((a, b) => a.localeCompare(b));
    } catch (error) {
      console.error("Erreur lors de la récupération des paires Kraken:", error);
      // Fallback in case of network issue
      return ['BTC/EUR', 'ETH/EUR', 'SOL/EUR', 'XRP/EUR', 'ADA/EUR', 'DOT/EUR'];
    }
  };
  
