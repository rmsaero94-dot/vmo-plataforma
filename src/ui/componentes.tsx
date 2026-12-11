import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Programa } from '../domain/types';
import type { Farol as TFarol } from '../domain/rules';
import vetor from '../assets/brand/vetor_c.png';
import fluxo from '../assets/brand/fluxo_c.png';
import lastro from '../assets/brand/lastro_c.png';

export const LOGOS: Record<string, string> = { vetor, fluxo, lastro };

export function TagPrograma({ programa }: { programa?: Programa }) {
  if (!programa) return <span className="tag">Sem programa</span>;
  return (
    <span className={`tag prog ${programa.logo ?? ''}`} style={{ background: programa.cor }}>
      {programa.nome}
    </span>
  );
}

const ROTULO_FAROL: Record<TFarol, string> = { verde: 'No prazo', amarelo: 'Atenção', vermelho: 'Crítico', cinza: 'Sem farol' };

export function Farol({ valor, rotulo }: { valor: TFarol; rotulo?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} title={ROTULO_FAROL[valor]}>
      <span className={`farol ${valor}`} />
      {rotulo && ROTULO_FAROL[valor]}
    </span>
  );
}

export function Abas<T extends string>({ abas, ativa, onChange }: { abas: [T, string][]; ativa: T; onChange: (a: T) => void }) {
  return (
    <div className="abas" role="tablist">
      {abas.map(([id, rotulo]) => (
        <button key={id} role="tab" aria-selected={ativa === id} className={ativa === id ? 'ativa' : ''} onClick={() => onChange(id)}>
          {rotulo}
        </button>
      ))}
    </div>
  );
}

export function Modal({ titulo, onFechar, children, rodape }: { titulo: string; onFechar: () => void; children: ReactNode; rodape?: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onFechar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onFechar]);
  return (
    <div className="modal-fundo" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo}>
        <header>
          <h2>{titulo}</h2>
          <button className="btn so-icone" onClick={onFechar} aria-label="Fechar">
            <X size={16} strokeWidth={1.75} />
          </button>
        </header>
        <div className="corpo">{children}</div>
        {rodape && <footer>{rodape}</footer>}
      </div>
    </div>
  );
}

let mostrarToast: (msg: string) => void = () => {};
export const avisar = (msg: string) => mostrarToast(msg);

export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: number | undefined;
    mostrarToast = (m) => {
      setMsg(m);
      window.clearTimeout(t);
      t = window.setTimeout(() => setMsg(null), 3200);
    };
  }, []);
  return msg ? (
    <div className="toast" role="status">
      {msg}
    </div>
  ) : null;
}

export function Carregando() {
  return <div className="vazio">Carregando…</div>;
}

export function iniciais(nome?: string) {
  if (!nome) return '?';
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

/** Percentual com barrinha (avanço físico). */
export function BarraAvanco({ valor }: { valor: number }) {
  const v = Math.max(0, Math.min(1, valor));
  return (
    <span className="barra-avanco" title={`${Math.round(v * 100)}% concluído`}>
      <span className="progresso">
        <span style={{ width: `${v * 100}%` }} />
      </span>
      <span className="num">{Math.round(v * 100)}%</span>
    </span>
  );
}
