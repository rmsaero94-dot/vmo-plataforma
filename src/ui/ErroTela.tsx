import { useRouteError } from 'react-router';

/** Tela amigável quando algo quebra; mostra a mensagem para o relato do problema. */
export function ErroTela() {
  const erro = useRouteError() as Error | undefined;
  return (
    <div style={{ maxWidth: 560, margin: '12vh auto', padding: 24 }} className="card">
      <h2 style={{ marginTop: 0 }}>Algo deu errado nesta tela</h2>
      <p className="fraco">Seus dados continuam salvos. Volte ao início e, se o problema se repetir, envie a mensagem abaixo.</p>
      <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, background: 'var(--superficie-2)', padding: 12, borderRadius: 8 }}>{erro?.message ?? String(erro)}</pre>
      <a className="btn prim" href="#/" onClick={() => setTimeout(() => location.reload(), 50)}>
        Voltar ao início
      </a>
    </div>
  );
}
