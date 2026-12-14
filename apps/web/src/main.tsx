import { createRoot } from 'react-dom/client';
import '@fontsource/lilita-one';
import '@fontsource-variable/nunito';
import './style.css';
import { App } from './App.tsx';

createRoot(document.getElementById('root')!).render(<App />);
