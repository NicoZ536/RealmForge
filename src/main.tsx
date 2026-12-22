import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './ui/kit/kit.css';
import './ui/shell/shell.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { audio, registerPwa, session } from './store';
import { App } from './ui/App';

audio.install();
registerPwa();
void session.boot();

// Safari ignoriert user-scalable=no; Zoomgesten außerhalb der Karte werden deshalb hier unterbunden.
for (const type of ['gesturestart', 'gesturechange'] as const) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

const root = document.getElementById('root');
if (!root) throw new Error('Wurzelelement fehlt');
createRoot(root).render(<StrictMode><App /></StrictMode>);
