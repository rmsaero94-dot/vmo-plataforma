import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import App from './App';
import { baseVazia } from './data/store';
import { db } from './data/db';
import { carregarBaseInicial } from './data/seed';

// Aplica o tema antes do primeiro desenho (evita piscar).
const pref = localStorage.getItem('vmo.tema') ?? 'auto';
document.documentElement.dataset.tema =
  pref === 'auto' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro') : pref;

/** Sem isso, uma falha ao abrir a base deixa a tela vazia. Mostra o motivo e o que fazer. */
function falha(titulo: string, detalhe: string) {
  const raiz = document.getElementById('root')!;
  raiz.innerHTML = `<div style="max-width:560px;margin:12vh auto;padding:24px;background:#fff;color:#17241d;border-radius:14px;font-family:system-ui,sans-serif">
    <h2 style="margin-top:0">${titulo}</h2><p>${detalhe}</p></div>`;
}

const aviso = setTimeout(
  () => falha('A base está presa em outra aba', 'Feche todas as outras abas ou janelas da plataforma VMO (versões antigas também) e recarregue esta página com Ctrl+F5.'),
  8000,
);
db.on('blocked', () => falha('A base está presa em outra aba', 'Feche todas as outras abas ou janelas da plataforma VMO (versões antigas também) e recarregue esta página com Ctrl+F5.'));

class Protecao extends Component<{ children: ReactNode }, { erro?: Error }> {
  state: { erro?: Error } = {};
  static getDerivedStateFromError(erro: Error) {
    return { erro };
  }
  render() {
    const e = this.state.erro;
    if (!e) return this.props.children;
    return (
      <div style={{ maxWidth: 560, margin: '12vh auto', padding: 24, background: '#fff', color: '#17241d', borderRadius: 14 }}>
        <h2 style={{ marginTop: 0 }}>Algo deu errado</h2>
        <p>Seus dados continuam salvos. Envie esta mensagem ao coordenador:</p>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{`${e.name}: ${e.message}`}</pre>
      </div>
    );
  }
}

async function iniciar() {
  // Primeiro acesso neste navegador: carrega cadastros padrão e a carteira 2027.
  if (await baseVazia()) await carregarBaseInicial();
  // Pede ao navegador para não apagar a base em limpezas automáticas de espaço.
  await navigator.storage?.persist?.();
  clearTimeout(aviso);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Protecao>
        <App />
      </Protecao>
    </StrictMode>,
  );
}

iniciar().catch((e: Error) => {
  clearTimeout(aviso);
  falha('Não foi possível abrir a base', `Seus dados não foram apagados. Envie esta mensagem ao coordenador: <br><code>${e?.name ?? ''}: ${e?.message ?? e}</code>`);
});
