import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import App from './App';
import { baseVazia } from './data/store';
import { carregarBaseInicial } from './data/seed';

// Aplica o tema antes do primeiro desenho (evita piscar).
const pref = localStorage.getItem('vmo.tema') ?? 'auto';
document.documentElement.dataset.tema =
  pref === 'auto' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro') : pref;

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
