# 🚀 KrakenBot Pro - Terminal de Trading IA

Terminal de trading professionnel avec intégration Gemini AI, gestion multi-clés API, et gestion intelligente des rate limits.

## 📋 Table des matières

1. [Installation](#installation)
2. [Configuration](#configuration)
3. [Solution Rate Limiting Gemini](#solution-rate-limiting-gemini)
4. [Lancer le projet](#lancer-le-projet)
5. [Architecture](#architecture)
6. [Dépannage](#dépannage)

---

## Installation

### Prérequis

- Node.js 18+ 
- npm ou yarn

### Étapes

```bash
# 1. Installer les dépendances
npm install

# 2. Configurer les clés API (voir section Configuration)
# Créer/modifier le fichier .env

# 3. Lancer en développement
npm run dev

# 4. Accéder à l'app
# Ouvrir http://localhost:3000 dans le navigateur
```

---

## Configuration

### 1️⃣ Clés API Gemini (Très Important!)

Pour éviter les **erreurs 429 (Rate Limit)**, configurez **plusieurs clés API** dans votre fichier `.env`:

```env
# .env
GEMINI_API_KEY=AIzaSy...clé_1...
GEMINI_API_KEY_2=AIzaSy...clé_2...
GEMINI_API_KEY_3=AIzaSy...clé_3...

# Optionnel: Kraken API
KRAKEN_API_KEY=votre_clé
KRAKEN_API_SECRET=votre_secret
```

**Comment obtenir les clés?**

1. Aller sur [Google AI Studio](https://ai.studio/app/apikey)
2. Créer une nouvelle clé API
3. La copier dans `.env`
4. **Répéter pour avoir 3 clés minimum**

### 2️⃣ Structure du projet

```
krakenbot-pro/
├── src/
│   ├── main.tsx                 # Point d'entrée React
│   ├── App.tsx                  # Composant racine
│   ├── index.css                # Styles globaux (Tailwind)
│   ├── components/
│   │   ├── Layout.tsx           # Layout principal (sidebar + tabs)
│   │   └── tabs/
│   │       ├── DashboardTab.tsx
│   │       ├── LiveTradingTab.tsx
│   │       ├── AITab.tsx        # 👈 Utilise le service Gemini
│   │       ├── StocksTab.tsx
│   │       └── ... autres tabs
│   ├── lib/
│   │   ├── dataEngine.ts        # Hook React pour la gestion des données
│   │   ├── constants.ts         # Constantes (bots, stratégies)
│   │   ├── strategies.ts        # Logique des stratégies de trading
│   │   ├── StrategyContext.tsx  # Context React pour les stratégies
│   │   ├── ThemeContext.tsx     # Context pour le thème sombre/clair
│   │   └── utils.ts             # Utilitaires (format devises, etc)
│   └── services/
│       └── geminiService.ts     # 🔑 Service Gemini avec RETRY + KEY ROTATION
├── server.ts                     # Serveur Express + Vite dev
├── vite.config.ts               # Config Vite
├── tsconfig.json                # Config TypeScript
├── package.json                 # Dépendances
├── .env                         # Variables d'environnement (À configurer!)
├── .env.example                 # Exemple de .env
└── README.md                    # Ce fichier
```

---

## 🔑 Solution Rate Limiting Gemini

### Le Problème

Quand vous utilisez l'API Gemini intensément, vous pouvez atteindre des **rate limits (erreurs 429)**, particulièrement si:

- Vous utilisez une **seule clé API** pour plusieurs requêtes
- Les **quotas mensuels sont partagés** entre les clés du même projet GCP
- Vous faites beaucoup d'**appels simultanés**

### ✅ Notre Solution

Le fichier `src/services/geminiService.ts` implémente:

#### 1️⃣ **Rotation Automatique des Clés API**

```typescript
// geminiService.ts gère automatiquement la rotation entre vos clés
const API_KEYS = [
  process.env.GEMINI_API_KEY,
  process.env.GEMINI_API_KEY_2,
  process.env.GEMINI_API_KEY_3,
];

const keyManager = new APIKeyManager(API_KEYS.length);
```

- ✅ Distribue les requêtes entre les clés
- ✅ Détecte les clés défaillantes
- ✅ Les réactive après un délai

#### 2️⃣ **Retry Automatique avec Backoff Exponentiel**

```typescript
const RETRY_CONFIG = {
  maxRetries: 3,           // 3 tentatives max
  initialDelayMs: 1000,    // Commence à 1 seconde
  maxDelayMs: 30000,       // Max 30 secondes
  backoffMultiplier: 2,    // Double le délai à chaque tentative
  jitter: true,            // Ajoute du hasard pour éviter les "thundering herd"
};
```

**Exemple de flux:**

```
Tentative 1 → Erreur 429
    ↓
Attendre 1s + random
    ↓
Tentative 2 (clé 2) → Erreur 429
    ↓
Attendre 2s + random
    ↓
Tentative 3 (clé 3) → SUCCESS! ✅
```

#### 3️⃣ **Gestion Intelligente des Quotas**

```typescript
class APIKeyManager {
  recordFailure(keyIndex) { /* compte les erreurs */ }
  recordSuccess(keyIndex) { /* réinitialise */ }
  getNextKey()            { /* sélectionne la meilleure */ }
  getStatus()             { /* affiche l'état */ }
}

// Affiche automatiquement:
// 📊 État des clés API:
// [
//   { key: 1, failures: 0, disabled: false, lastUsed: "..." },
//   { key: 2, failures: 2, disabled: false, lastUsed: "..." },
//   { key: 3, failures: 5, disabled: false, lastUsed: "..." }
// ]
```

#### 4️⃣ **Détection des Erreurs Réessayables**

```typescript
// Le service sait quand réessayer et quand abandonner:
isRateLimitError()     // 429 - OUI, réessayer
isRetryableError()     // 503, 502, 500 - OUI, réessayer
                       // Autre erreur - NON, abandonner
```

### 📊 Comment Ça Marche en Détail

```typescript
// Dans AITab.tsx ou votre code:
const response = await askCryptoAI(prompt, history);
// ↓
// geminiService.ts fait automatiquement:
// 1. Sélectionne la meilleure clé API
// 2. Essaie la requête
// 3. Si erreur 429:
//    - Enregistre l'échec pour cette clé
//    - Sélectionne une nouvelle clé
//    - Attend (1s, puis 2s, puis 4s, etc)
//    - Réessaie (max 3 fois)
// 4. Retourne la réponse au composant
```

### 🎯 Résultats Attendus

- ✅ **Moins de 429**: Distribution sur plusieurs clés
- ✅ **Récupération automatique**: Pas besoin d'intervention manuelle
- ✅ **Continuité de service**: Même si une clé est saturée, les autres prennent le relais
- ✅ **Logs détaillés**: Vous voyez exactement ce qui se passe

---

## Lancer le Projet

### Mode Développement

```bash
npm run dev
```

Cela:
1. Lance le serveur Vite en hot-reload
2. Lance le serveur Express sur http://localhost:3000
3. Ouvre automatiquement le navigateur

### Mode Production

```bash
# Build
npm run build

# Preview
npm run preview

# Ou directement avec Node
npm run start
```

### Scripts Disponibles

```bash
npm run dev      # Développement avec hot reload
npm run build    # Build pour production
npm run preview  # Prévisualiser la build
npm run start    # Lancer le serveur en production
npm run lint     # Vérifier les erreurs TypeScript
npm run clean    # Supprimer le dossier dist/
```

---

## Architecture

### Stack Technique

- **Frontend**: React 19 + TypeScript
- **Styling**: Tailwind CSS 4 + Custom CSS
- **Charts**: Lightweight Charts v5 + Recharts
- **UI Animation**: Framer Motion 
- **HTTP**: Fetch API natively
- **Server**: Express.js + Vite dev server
- **AI**: Google Generative AI (Gemini)

### Flux de Données Principal

```
Layout.tsx (main component)
  ├─ useDataEngine() [Hook]
  │  └─ Gère: prix, positions, signaux, historique
  │
  ├─ useStrategies() [Context]
  │  └─ Gère: stratégies actives et paramètres
  │
  ├─ useTheme() [Context]
  │  └─ Gère: mode clair/sombre
  │
  └─ TabsComponent
     ├─ AITab
     │  └─ askCryptoAI() [geminiService]
     │     └─ Retry + Key Rotation 🔑
     ├─ LiveTradingTab
     ├─ DashboardTab
     ├─ HistoryTab
     └─ ... autres tabs
```

---

## 🐛 Dépannage

### Erreur: "Clé API Gemini manquante"

**Solution**: Configurez `.env`

```bash
# 1. Copier le template
cp .env.example .env

# 2. Ajouter vos clés
GEMINI_API_KEY=AIzaSy...
```

### Erreurs 429 Persistantes

**Solutions**:

1. **Ajoutez plus de clés**:
   ```env
   GEMINI_API_KEY_4=...
   GEMINI_API_KEY_5=...
   ```

2. **Vérifiez les quotas Google** sur [Google Cloud Console](https://console.cloud.google.com)

3. **Regardez les logs**:
   ```bash
   npm run dev
   # Recherchez les lignes "❌ Erreur" ou "⏳ Attente"
   ```

4. **Testez la santé des clés**:
   ```typescript
   // Ajouter dans une page de settings/admin:
   import { checkAPIKeyHealth } from '@/services/geminiService';
   
   const health = await checkAPIKeyHealth();
   console.log(health);
   // [
   //   { keyIndex: 1, status: '✅ OK' },
   //   { keyIndex: 2, status: '❌ ERREUR', message: '429' },
   //   { keyIndex: 3, status: '✅ OK' }
   // ]
   ```

### Le serveur ne démarre pas

```bash
# Vérifier les erreurs
npm run dev

# Essayer clean + reinstall
rm -rf node_modules package-lock.json
npm install
npm run dev
```

### Styles Tailwind ne s'appliquent pas

**Solution**: Vérifier que `index.css` est importé dans `main.tsx`

```typescript
// src/main.tsx
import './index.css';  // ← Doit être là
```

---

## 📚 Ressources Utiles

- [Google Generative AI Docs](https://ai.google.dev/)
- [Tailwind CSS](https://tailwindcss.com)
- [Vite Guide](https://vitejs.dev)
- [React 19 Docs](https://react.dev)
- [Kraken API](https://docs.kraken.com/rest/)

---

## 💡 Tips & Astuces

### 1. Debugging les requêtes Gemini

```typescript
// Dans geminiService.ts, les logs affichent déjà beaucoup:
// 🔄 Tentative X avec clé #Y
// ❌ Erreur (tentative X): ...
// ✅ Succès avec clé #Z
// 📊 État des clés API: [...]
```

### 2. Ajouter une nouvelle clé API dynamiquement

```typescript
// Modifier geminiService.ts:
export const addNewAPIKey = (newKey: string) => {
  API_KEYS.push(newKey);
  // Recréer le keyManager si nécessaire
};
```

### 3. Monitoring des quotas

Créer une page dédiée dans SettingsTab pour afficher l'état des clés:

```typescript
import { checkAPIKeyHealth } from '@/services/geminiService';

export default function SettingsTab() {
  const [apiStatus, setApiStatus] = useState(null);

  const checkHealth = async () => {
    const status = await checkAPIKeyHealth();
    setApiStatus(status);
  };

  return (
    <>
      {/* ... autres settings ... */}
      <button onClick={checkHealth}>Vérifier les clés API</button>
      {apiStatus && <pre>{JSON.stringify(apiStatus, null, 2)}</pre>}
    </>
  );
}
```

---

## 📝 License

Apache License 2.0

---

## ✨ Support

Des questions ou problèmes?

1. Vérifier les [logs du terminal](#dépannage)
2. Consulter la [section Dépannage](#dépannage)
3. Vérifier les issues sur GitHub
4. Contacter le support Anthropic

**Bon trading! 🚀**
