import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { aplicarTamanoLetra } from './components/SelectorTamanoLetra';
import { aplicarModoNocturno } from './components/ModoNocturno';
import './index.css';

aplicarTamanoLetra(); // antes del primer render: evita un salto de tamaño al abrir
aplicarModoNocturno();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
