import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { applyDisplayPreferences, loadDisplayPreferences } from './lib/profile-preferences.ts';
import './index.css';

applyDisplayPreferences(loadDisplayPreferences());

createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator) {
  const isSecureContextForSw =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  if (isSecureContextForSw) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => {
          // Silent failure keeps the app fully functional if SW registration is blocked
        });
    });
  }
}
