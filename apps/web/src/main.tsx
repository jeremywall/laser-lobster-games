import { createRoot } from 'react-dom/client';
import '@fontsource/lilita-one';
import '@fontsource-variable/nunito';
import '@fontsource/patrick-hand';
import './style.css';
import { App } from './App.tsx';
import { startPadPages } from './padPages.ts';
import { startUpdateChecks } from './update.ts';

createRoot(document.getElementById('root')!).render(<App />);
startPadPages();
startUpdateChecks();
