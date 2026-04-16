import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    // Cache Vite dans node_modules/.vite (supprimé par start.bat à chaque lancement)
    cacheDir: 'node_modules/.vite',
    server: {
      // Force le navigateur à ne jamais garder de cache sur les fichiers JS/CSS
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'Pragma': 'no-cache',
      },
      // Proxy local: Contourne les problèmes de CORS de Kraken 100% en local
      proxy: {
        '/api/kraken': {
          target: 'https://api.kraken.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/kraken/, '')
        }
      },
      hmr: process.env.DISABLE_HMR !== 'true',
      // Recharge complète si le HMR échoue (évite les états incohérents)
      watch: {
        usePolling: false,
      },
    },
    // Force la re-découverte des dépendances à chaque démarrage propre
    optimizeDeps: {
      force: false, // mis à true automatiquement par start.bat via --force flag si besoin
    },
  };
});
