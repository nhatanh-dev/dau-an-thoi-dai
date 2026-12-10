import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/playfair-display/900.css';
import './styles.css';
import HostApp from './HostApp';
import PlayerApp from './PlayerApp';

const isHost = location.pathname.startsWith('/host');
document.body.classList.add(isHost ? 'is-host' : 'is-player');

createRoot(document.getElementById('root')!).render(<StrictMode>{isHost ? <HostApp /> : <PlayerApp />}</StrictMode>);
