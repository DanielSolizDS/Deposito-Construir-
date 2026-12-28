import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { setupPdvInstall } from './utils/pdvInstall.ts';

setupPdvInstall();

createRoot(document.getElementById('root')!).render(<App />);
