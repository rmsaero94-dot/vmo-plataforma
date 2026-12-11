import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Bell } from 'lucide-react';
import type { Pendencia } from '../domain/pendencias';

export const linkPendencia = (p: Pendencia) => (p.projetoId ? `/projeto/${p.projetoId}?aba=${p.aba ?? 'painel'}` : '/');

/** Sino de avisos: pendências da pessoa, sem e-mail. */
export function Sino({ itens }: { itens: Pendencia[] }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);
  const altas = itens.filter((i) => i.gravidade === 'alta').length;
  return (
    <div className="sino" ref={ref}>
      <button className="btn so-icone" aria-label={`Pendências (${itens.length})`} aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <Bell size={17} strokeWidth={1.7} />
        {itens.length > 0 && <span className={`contador ${altas ? 'alta' : ''}`}>{itens.length > 99 ? '99+' : itens.length}</span>}
      </button>
      {aberto && (
        <div className="sino-painel card" role="dialog" aria-label="Pendências">
          <div className="card-topo">
            <h2>Pendências</h2>
            <span className="fraco" style={{ marginLeft: 'auto', fontSize: 12 }}>{itens.length ? `${itens.length} item(ns)` : ''}</span>
          </div>
          <div className="sino-lista">
            {itens.slice(0, 12).map((p) => (
              <Link key={p.id} to={linkPendencia(p)} className={`pendencia ${p.gravidade}`} onClick={() => setAberto(false)}>
                <span className="marca" />
                <span>
                  <b>{p.texto}</b>
                  {p.detalhe && <small>{p.detalhe}</small>}
                </span>
              </Link>
            ))}
            {!itens.length && <div className="vazio">Nada pendente. Bom trabalho.</div>}
          </div>
          {itens.length > 12 && (
            <Link to="/" className="btn-link" style={{ display: 'block', padding: '10px 16px' }} onClick={() => setAberto(false)}>
              Ver todas na Minha mesa
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
