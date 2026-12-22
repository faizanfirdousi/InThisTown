import '@fontsource-variable/newsreader';
import '@fontsource-variable/overpass';
import './styles.css';
import './town/town.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { TownApp } from './town/TownApp.tsx';

createRoot(document.getElementById('root')!).render(<StrictMode><TownApp /></StrictMode>);
