# ⚡ Quick Start - KrakenBot Pro

## 30 secondes pour démarrer

### 1️⃣ Installer (1 min)
```bash
npm install
```

### 2️⃣ Configurer les clés Gemini (2 min)

Ouvrir `.env` et ajouter **au minimum 1 clé**, mieux 3:

```env
GEMINI_API_KEY=AIzaSy...votre_clé_1...
GEMINI_API_KEY_2=AIzaSy...votre_clé_2...
GEMINI_API_KEY_3=AIzaSy...votre_clé_3...
```

### 3️⃣ Lancer (30 sec)
```bash
npm run dev
```

Boom! 🚀 L'app est sur http://localhost:3000

---

## C'est Tout!

### Prochaines étapes:

1. **Onglet "Conseiller IA"**: Testez le service Gemini
2. **Onglet "Paramètres"**: Configurez vos clés Kraken (optionnel)
3. **Onglet "Dashboard"**: Vérifiez les positions et signaux

### Rate Limiting?

✅ **C'est déjà géré!** 

Le `geminiService.ts` implémente automatiquement:
- Rotation des clés API
- Retry avec backoff exponentiel  
- Détection des erreurs

Lisez `GEMINI_RATE_LIMITING.md` pour les détails.

---

## Troubleshooting Rapide

| Erreur | Solution |
|--------|----------|
| "Clé API manquante" | Ajouter GEMINI_API_KEY dans `.env` |
| Le serveur crash | `npm install` puis `npm run dev` |
| Pas de connexion à Gemini | Vérifier la clé, relancer |

---

**Besoin d'aide?** → Lire `GEMINI_RATE_LIMITING.md`

**Bon trading!** 💎
