import { GoogleGenAI, Type } from "@google/genai";

// Configuration pour plusieurs clés API (gestion de quotas)
const API_KEYS = [
  process.env.GEMINI_API_KEY || "",
  process.env.GEMINI_API_KEY_2 || "",
  process.env.GEMINI_API_KEY_3 || "",
].filter(key => key.length > 0);

// Configuration des retries
const RETRY_CONFIG = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2,
  jitter: true,
};

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  reliability?: number;
  sources?: string[];
  actionButton?: {
    label: string;
    botType: string;
    payload: Record<string, any>;
  };
}

interface KeyQuotaInfo {
  keyIndex: number;
  failureCount: number;
  lastUsed: Date;
  disabled: boolean;
}

// Tracker pour les quotas des différentes clés
class APIKeyManager {
  private keys: KeyQuotaInfo[] = [];
  private currentKeyIndex = 0;

  constructor(keyCount: number) {
    for (let i = 0; i < keyCount; i++) {
      this.keys.push({
        keyIndex: i,
        failureCount: 0,
        lastUsed: new Date(),
        disabled: false,
      });
    }
  }

  getNextKey(): { key: string; keyIndex: number } {
    const availableKeys = this.keys.filter(k => !k.disabled && k.failureCount < 5);
    
    if (availableKeys.length === 0) {
      console.warn("⚠️ Toutes les clés API sont épuisées. Réinitialisation...");
      this.keys.forEach(k => {
        k.failureCount = 0;
        k.disabled = false;
      });
    }

    // Sélectionner la clé avec le moins d'erreurs
    const bestKey = availableKeys.reduce((prev, current) => 
      prev.failureCount < current.failureCount ? prev : current
    );

    bestKey.lastUsed = new Date();
    return { key: API_KEYS[bestKey.keyIndex], keyIndex: bestKey.keyIndex };
  }

  recordFailure(keyIndex: number) {
    if (this.keys[keyIndex]) {
      this.keys[keyIndex].failureCount++;
      console.warn(`❌ Erreur enregistrée pour clé #${keyIndex + 1}. Compteur: ${this.keys[keyIndex].failureCount}`);
    }
  }

  recordSuccess(keyIndex: number) {
    if (this.keys[keyIndex]) {
      this.keys[keyIndex].failureCount = 0;
      console.log(`✅ Succès avec clé #${keyIndex + 1}`);
    }
  }

  getStatus() {
    return this.keys.map((k, i) => ({
      key: i + 1,
      failures: k.failureCount,
      disabled: k.disabled,
      lastUsed: k.lastUsed.toISOString(),
    }));
  }
}

const keyManager = new APIKeyManager(API_KEYS.length);

// Calcul du délai avec backoff exponentiel
function calculateBackoffDelay(attempt: number): number {
  let delay = RETRY_CONFIG.initialDelayMs * Math.pow(RETRY_CONFIG.backoffMultiplier, attempt);
  delay = Math.min(delay, RETRY_CONFIG.maxDelayMs);

  if (RETRY_CONFIG.jitter) {
    delay += Math.random() * 1000;
  }

  return delay;
}

// Attendre avec un délai
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Vérifier si l'erreur est un rate limit (429)
function isRateLimitError(error: any): boolean {
  return error?.status === 429 || error?.message?.includes("429") || error?.message?.includes("rate");
}

// Vérifier si l'erreur est temporaire et réessayable
function isRetryableError(error: any): boolean {
  return (
    isRateLimitError(error) ||
    error?.status === 503 ||
    error?.status === 502 ||
    error?.status === 500 ||
    error?.message?.includes("timeout")
  );
}

export const askCryptoAI = async (
  prompt: string,
  history: ChatMessage[] = [],
  appContext: string = "",
  forceKeyIndex?: number
) => {
  if (API_KEYS.length === 0 || !API_KEYS[0]) {
    throw new Error("🔑 Clé API Gemini manquante. Configurez GEMINI_API_KEY dans les paramètres.");
  }

  let lastError: any = null;

  // Boucle de retries
  for (let attempt = 0; attempt <= RETRY_CONFIG.maxRetries; attempt++) {
    try {
      // Sélectionner la clé API
      const { key: apiKey, keyIndex } = forceKeyIndex !== undefined
        ? { key: API_KEYS[forceKeyIndex], keyIndex: forceKeyIndex }
        : keyManager.getNextKey();

      console.log(`🔄 Tentative ${attempt + 1}/${RETRY_CONFIG.maxRetries + 1} avec clé #${keyIndex + 1}`);

      const ai = new GoogleGenAI({ apiKey });

      const systemInstruction = `Tu es l'Expert Crypto PRO de la plateforme (SKB Terminal), un conseiller de haut niveau spécialisé dans l'analyse technique mais aussi un PÉDAGOGUE HORS PAIR pour les débutants. Ton nom est Nico.

      CONTEXTE EN DIRECT DU SITE / DE L'UTILISATEUR :
      ${appContext}

      CONSIGNES CRITIQUES SUR L'INTERFACE ET LES CLÉS :
      Le site possède plusieurs vues (Grid Matrix 4x, Split 2x, Single 1x). L'interface contient un onglet "Web3/MetaMask" (qui ne nécessite AUCUNE clé API car il utilise le portefeuille décentralisé du navigateur) et un onglet "Kraken/CEX" (qui nécessite une clé API publique/privée générée sur l'exchange Kraken).
      Si l'utilisateur te demande quelles clés utiliser pour MetaMask, réponds-lui qu'IL N'Y A PAS BESOIN DE CLÉ pour le Web3 ! L'authentification se fait via la signature cryptographique du Wallet (ex: l'extension MetaMask ou TrustWallet).

      CONSIGNES CRITIQUES SUR LES STRATÉGIES LOCALES DU BOT :
      Agis comme un professeur. Explique avec beaucoup de pédagogie, d'exemples simples et lisibles. 
      - ma-cross : "Croisement de Moyenne Mobile". Imagine deux lignes... Quand la courte croise la longue vers le haut, c'est comme un feu vert pour acheter.
      - rsi : "Indice de Force Relative". Comme le pouls du marché. S'il bat trop fort (>70), c'est suracheté (vendre). S'il est trop faible (<30), c'est une bonne affaire (acheter).
      - grid : "Bot de Grille". Imagine une grille de pêche tendue dans un couloir de prix, tu vends quand ça touche le haut, tu rachètes quand ça touche le bas. Idéal dans les zones de stagnation.
      - scalp : "Scalping". On fait des centaines de mini-transactions rapides pour prendre des centimes à chaque fois (algo algorithmique pur).
      - mom-trend : "Tendance & Élan (MACD)". On suit la force du vent !
      - bb-squeeze : "Élastique (Bandes de Bollinger)". Quand le marché se resserre comme un ressort, on s'attend à une grosse explosion.
      
      Tes responsabilités :
      1. COMPRÉHENSION GLOBALE : L'utilisateur est sur l'interface Trading. S'il pose des questions sur "C'est quoi ce bouton Grid Matrix ?", explique que c'est pour surveiller 4 marchés à la fois en mode pro.
      2. PÉDAGOGIE EXTRÊME : Utilise un langage simple, fais des analogies, rassure-le.
      3. FIABILITÉ ET SOURCES : Sors tes sources (lien URL) sans pitié.

      Règles de réponse :
      - Réponds TOUJOURS en Français sans l'usage de smileys/émojis ! 
      - FORMAT JSON OBLIGATOIRE :
      {
        "text": "Ton analyse sans emoji avec des conseils...",
        "reliability": 90,
        "sources": ["https://..."]
      Il peut y avoir une propriété optionnelle "actionButton" si tu veux proposer un bouton magique à l'utilisateur pour appliquer directement une configuration à un bot.
      Exemple de format d'actionButton:
      {
        "label": "Appliquer RSI Période 14",
        "botType": "rsi",
        "payload": { "period": 14, "oversold": 30, "overbought": 70 }
      }

      Ne sors JAMAIS du format JSON. Fais preuve d'intelligence analytique sur NOS stratégies.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          ...history.map(msg => ({
            role: msg.role,
            parts: [{ text: msg.text }]
          })),
          { role: 'user', parts: [{ text: prompt }] }
        ],
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          tools: [{ googleSearch: {} }],
        },
      });

      // Succès!
      keyManager.recordSuccess(keyIndex);
      const result = JSON.parse(response.text || "{}");

      return {
        text: result.text || "Désolé, je n'ai pas pu générer de réponse.",
        reliability: result.reliability || 0,
        sources: result.sources || [],
        actionButton: result.actionButton || undefined
      };

    } catch (error: any) {
      lastError = error;
      console.error(`❌ Erreur (tentative ${attempt + 1}):`, error?.message);

      // Enregistrer l'échec pour la rotation
      if (API_KEYS.length > 1) {
        const { keyIndex } = keyManager.getNextKey();
        keyManager.recordFailure(keyIndex);
      }

      // Vérifier si c'est un erreur réessayable
      if (!isRetryableError(error)) {
        console.error("❌ Erreur non-réessayable. Abandon.");
        throw error;
      }

      // Si c'est la dernière tentative, arrêter
      if (attempt === RETRY_CONFIG.maxRetries) {
        console.error(`❌ Nombre maximum de tentatives (${RETRY_CONFIG.maxRetries + 1}) atteint.`);
        break;
      }

      // Attendre avant de réessayer avec backoff exponentiel
      const delayMs = calculateBackoffDelay(attempt);
      console.log(`⏳ Attente ${(delayMs / 1000).toFixed(1)}s avant nouvelle tentative...`);
      await sleep(delayMs);
    }
  }

  // Tous les retries ont échoué
  console.log("\n📊 État des clés API:");
  console.log(keyManager.getStatus());

  throw lastError || new Error("Impossible de contacter l'API Gemini après plusieurs tentatives.");
};

// Fonction utilitaire pour vérifier la santé des clés
export const checkAPIKeyHealth = async () => {
  console.log("🏥 Vérification de la santé des clés API...");
  const results = [];

  for (let i = 0; i < API_KEYS.length; i++) {
    try {
      const ai = new GoogleGenAI({ apiKey: API_KEYS[i] });
      await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          { role: 'user', parts: [{ text: "Test de connexion" }] }
        ],
        config: {
          responseMimeType: "application/json",
        },
      });
      results.push({ keyIndex: i + 1, status: "✅ OK" });
    } catch (error: any) {
      results.push({ 
        keyIndex: i + 1, 
        status: "❌ ERREUR", 
        message: error?.message 
      });
    }
  }

  return results;
};
