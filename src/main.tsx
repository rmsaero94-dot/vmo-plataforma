import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import App from './App';
import { baseVazia } from './data/store';
import { carregarBaseInicial } from './data/seed';

async function iniciar() {
  // Primeiro acesso neste navegador: carrega cadastros padrão e a carteira 2027.
  if (await baseVazia()) await carregarBaseInicial();
  // Pede ao navegador para não apagar a base em limpezas automáticas de espaço.
  await navigator.storage?.persist?.();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

iniciar();
