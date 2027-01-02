import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (import.meta.env.DEV && typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const msg =
      event.reason instanceof Error
        ? event.reason.message
        : typeof event.reason === 'string'
        ? event.reason
        : '';
    if (msg.includes('WebSocket closed without opened')) {
      event.preventDefault();
    }
  });

  // Clean up any stale service worker left over from prior dev/preview runs so
  // reloads always hit the live Vite dev server instead of cached JS/HTML.
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    void navigator.serviceWorker
      .getRegistrations()
      .then(async (regs) => {
        if (regs.length === 0) return;
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
        if ('caches' in window) {
          const keys = await caches.keys().catch(() => [] as string[]);
          await Promise.all(
            keys
              .filter((k) => k.includes('workbox') || k === 'app-scripts-cache')
              .map((k) => caches.delete(k).catch(() => false))
          );
        }
        const reloadFlag = 'maker.devSwCleaned.v1';
        if (hadController && !sessionStorage.getItem(reloadFlag)) {
          sessionStorage.setItem(reloadFlag, '1');
          window.location.reload();
        }
      })
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(<App />);
