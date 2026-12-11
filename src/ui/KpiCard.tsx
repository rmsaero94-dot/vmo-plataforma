import type { ReactNode } from 'react';

/** Cartão de indicador: rótulo, valor grande, nota e barra opcional (0 a 1). */
export function KpiCard({
  rotulo,
  valor,
  nota,
  icone,
  estado,
  barra,
  compacto,
}: {
  rotulo: string;
  valor: ReactNode;
  nota?: ReactNode;
  icone?: ReactNode;
  estado?: 'ok' | 'warn' | 'bad';
  barra?: number;
  /** Faixa horizontal baixa (topo do dashboard). */
  compacto?: boolean;
}) {
  if (compacto)
    return (
      <div className={`card kpi-card compacto ${estado ?? ''}`} title={typeof nota === 'string' ? nota : undefined}>
        {icone && <span className="icone">{icone}</span>}
        <div className="txt">
          <span className="rotulo">{rotulo}</span>
          <div className="linha">
            <span className="valor num">{valor}</span>
            {nota && <span className="nota">{nota}</span>}
          </div>
        </div>
        {barra !== undefined && (
          <div className="barra">
            <span style={{ width: `${Math.max(0, Math.min(1, barra)) * 100}%`, background: estado === 'bad' ? 'var(--bad)' : estado === 'warn' ? 'var(--warn)' : 'var(--ok)' }} />
          </div>
        )}
      </div>
    );
  return (
    <div className={`card kpi-card ${estado ?? ''}`}>
      <div className="topo-kpi">
        <span className="rotulo">{rotulo}</span>
        {icone && <span className="icone">{icone}</span>}
      </div>
      <div className="valor num">{valor}</div>
      {nota && <div className="nota">{nota}</div>}
      {barra !== undefined && (
        <div className="barra">
          <span style={{ width: `${Math.max(0, Math.min(1, barra)) * 100}%`, background: estado === 'bad' ? 'var(--bad)' : estado === 'warn' ? 'var(--warn)' : 'var(--ok)' }} />
        </div>
      )}
    </div>
  );
}

export const pct = (v: number | undefined, casas = 0) => (v === undefined || Number.isNaN(v) ? '—' : `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: casas })}%`);

export const moedaCurta = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1e6) return `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`;
  if (abs >= 1e3) return `R$ ${(v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
};
