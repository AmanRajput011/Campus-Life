import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { applyDisplayPreferences, loadDisplayPreferences } from './lib/profile-preferences.ts';
import './index.css';

applyDisplayPreferences(loadDisplayPreferences());

createRoot(document.getElementById('root')!).render(<App />);
