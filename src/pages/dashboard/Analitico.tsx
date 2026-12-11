import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { Base } from '../../data/useBase';
import type { Indicadores } from '../../data/useIndicadores';
import { formatarData, nomePessoa } from '../../domain/rules';
import type { Projeto } from '../../domain/types';
import { Farol, TagPrograma } from '../../ui/componentes';
import { moedaCurta, pct } from '../../ui/KpiCard';

type Coluna = 'codigo' | 'fim' | 'real' | 'desvio' | 'beneficio' | 'horas';

/** Painel analítico: uma linha por projeto com os números de execução, ordenável. */
export function Analitico({ base, ind, projetos }: { base: Base; ind: Indicadores; projetos: Projeto[] }) {
  const navigate = useNavigate();
  const [ordem, setOrdem] = useState<{ col: Coluna; desc: boolean }>({ col: 'codigo', desc: false });
  const linhas = projetos
    .filter((p) => p.aprovacao === 'aprovado' && ['ativo', 'finalizado'].includes(base.categoria(p) ?? ''))
    .map((p) => ({ p, r: ind.resumo(p), c: ind.custo(p) }));
  const valor = ({ p, r, c }: (typeof linhas)[number]): string | number => {
    switch (ordem.col) {
      case 'fim': return p.fimPlanejado ?? '';
      case 'real': return r.avancoReal;
      case 'desvio': return r.avancoPrevisto - r.avancoReal;
      case 'beneficio': return r.beneficioRealizado;
      case 'horas': return c.horasPrevistas ? c.horasApontadas / c.horasPrevistas : 0;
      default: return p.codigo;
    }
  };
  linhas.sort((a, b) => {
    const va = valor(a);
    const vb = valor(b);
    const c = typeof va === 'number' ? va - (vb as number) : String(va).localeCompare(String(vb), 'pt-BR', { numeric: true });
    return ordem.desc ? -c : c;
  });
  const th = (col: Coluna, rotulo: string, direita = false) => (
    <th className={direita ? 'direita' : ''} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={() => setOrdem((o) => ({ col, desc: o.col === col ? !o.desc : col !== 'codigo' }))}>
      {rotulo}
      {ordem.col === col ? (ordem.desc ? ' ↓' : ' ↑') : ''}
    </th>
  );

  return (
    <div className="card tabela-wrap">
      <table className="tabela">
        <thead>
          <tr>
            {th('codigo', 'Código')}
            <th>Projeto</th>
            <th>Líder</th>
            <th>Etapa</th>
            {th('fim', 'Fim planejado')}
            {th('real', 'Avanço real', true)}
            <th className="direita">Previsto</th>
            {th('desvio', 'Desvio', true)}
            <th className="direita">Gates no prazo</th>
            <th className="direita">Entregáveis</th>
            {th('horas', 'Horas', true)}
            <th className="direita">Custo direto</th>
            {th('beneficio', 'Benefício', true)}
            <th>Prazo</th>
            <th>Custo</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(({ p, r, c }) => {
            const desvio = r.avancoPrevisto - r.avancoReal;
            return (
              <tr key={p.id} className="clicavel" onClick={() => navigate(`/projeto/${p.id}`)}>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <TagPrograma programa={base.programa(p.programaId)} /> <span className="codigo">{p.codigo}</span>
                </td>
                <td className="quebra" style={{ minWidth: 220 }}>
                  {p.nome}
                </td>
                <td>{nomePessoa(base.pessoas, p.liderId)}</td>
                <td>{base.etapas.find((e) => e.id === p.etapaAtualId)?.codigo ?? '—'}</td>
                <td className="num">{formatarData(p.fimPlanejado)}</td>
                <td className="num direita">{r.tarefasTotal ? pct(r.avancoReal) : '—'}</td>
                <td className="num direita">{r.tarefasTotal ? pct(r.avancoPrevisto) : '—'}</td>
                <td className="num direita" style={{ color: desvio > 0.1 ? 'var(--bad-txt)' : desvio > 0.05 ? '#b07800' : undefined, fontWeight: desvio > 0.05 ? 600 : undefined }}>
                  {r.tarefasTotal ? `${desvio > 0 ? '-' : '+'}${Math.abs(Math.round(desvio * 100))} p.p.` : '—'}
                </td>
                <td className="num direita">{r.gatesDevidos ? `${r.gatesNoPrazo}/${r.gatesDevidos}` : '—'}</td>
                <td className="num direita">
                  {r.entregaveisProntos}/{r.entregaveisTotal}
                </td>
                <td className="num direita">{c.horasPrevistas ? `${Math.round(c.horasApontadas)}/${Math.round(c.horasPrevistas)} h` : '—'}</td>
                <td className="num direita">{c.diretoOrcado || c.diretoRealizado ? `${moedaCurta(c.diretoRealizado)} / ${moedaCurta(c.diretoOrcado)}` : '—'}</td>
                <td className="num direita">{r.beneficioMeta || r.beneficioRealizado ? `${moedaCurta(r.beneficioRealizado)} / ${moedaCurta(r.beneficioMeta)}` : '—'}</td>
                <td>
                  <Farol valor={base.farol(p)} />
                </td>
                <td>
                  <Farol valor={c.farol} />
                </td>
              </tr>
            );
          })}
          {!linhas.length && (
            <tr>
              <td colSpan={15} className="vazio">
                Nenhum projeto no filtro.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
