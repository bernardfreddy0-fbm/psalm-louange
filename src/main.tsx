import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { initObservabilite } from '@/lib/observabilite'
import { appliquerThemePlateforme, themeInitial } from '@/lib/themesPlateforme'

// Le thème de l'église est posé AVANT le premier rendu, depuis le dernier connu
// en cache. Attendre la requête de configuration ferait apparaître l'écran aux
// couleurs par défaut puis basculer sous les yeux de l'utilisateur.
// `ThemePlateformeSync` corrigera ensuite si l'administrateur en a changé.
appliquerThemePlateforme(themeInitial())

// Lancé sans attendre : le suivi s'active dès que /config.json est lu, sans
// retarder l'affichage d'un seul instant.
void initObservabilite()

// ── Garde-fou anti-page-blanche après déploiement ────────────────────────────
// Si un chunk lazy ne charge plus (build renommé alors que l'onglet était resté
// ouvert), Vite émet `vite:preloadError` → on recharge UNE fois pour récupérer
// l'index.html frais et ses nouveaux chunks.
window.addEventListener('vite:preloadError', () => {
  if (!sessionStorage.getItem('chunkReloaded')) {
    sessionStorage.setItem('chunkReloaded', '1');
    window.location.reload();
  }
});
window.addEventListener('load', () => sessionStorage.removeItem('chunkReloaded'));

// ── Service Worker registration ───────────────────────────────────────────────
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('[SW] Registration failed:', err);
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
