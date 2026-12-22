import '@fontsource-variable/overpass';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Session } from './sim/session.ts';
import { App } from './ui/App.tsx';
import { SessionContext } from './ui/useSession.ts';

const session = new Session();
createRoot(document.getElementById('root')!).render(<StrictMode><SessionContext value={session}><App /></SessionContext></StrictMode>);
