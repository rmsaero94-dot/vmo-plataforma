import { Fragment, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { excluir, novoId, salvar, useTabela } from '../../data/store';
import { formatarData, hoje, somarDias } from '../../domain/rules';
import type { Projeto, SituacaoTarefa, Tarefa } from '../../domain/types';
import { Gantt } from '../../ui/Gantt';
import type { LinhaGantt } from '../../ui/GanttView';
import { ExcelCronograma } from './ExcelCronograma';

const SITUACOES: [SituacaoTarefa, string][] = [
  ['a_fazer', 'A fazer'],
  ['em_andamento', 'Em andamento'],
  ['concluida', 'Concluída'],
  ['cancelada', 'Cancelada'],
];

export function AbaCronograma({ base, projeto, podeEditar }: { base: Base; projeto: Projeto; podeEditar: boolean }) {
  const { usuario } = useSessao();
  const todas = useTabela<Tarefa>('tarefas');
  const [visao, setVisao] = useState<'tabela' | 'gantt'>('tabela');
  const etapas = base.etapasDe(projeto);
  const ordemEtapa = new Map(etapas.map((e, i) => [e.etapaId, i]));
  const posEtapa = (t: Tarefa) => (t.etapaId && ordemEtapa.has(t.etapaId) ? ordemEtapa.get(t.etapaId)! : 999);
  const tarefas = (todas ?? [])
    .filter((t) => t.projetoId === projeto.id)
    .sort((a, b) => posEtapa(a) - posEtapa(b) || a.inicio.localeCompare(b.inicio) || a.ordem - b.ordem);
  const pessoas = base.pessoas.filter((p) => p.ativo && p.perfil !== 'sponsor');
  const hj = hoje();

  const gravar = (t: Tarefa, mudanca: Partial<Tarefa>) => {
    if (!usuario) return;
    const nova = { ...t, ...mudanca };
    if (mudanca.situacao === 'concluida') nova.progresso = 100;
    if (mudanca.progresso === 100) nova.situacao = 'concluida';
    if (nova.situacao === 'concluida') nova.concluidaEm = t.concluidaEm ?? hj;
    else delete nova.concluidaEm;
    if (nova.fim < nova.inicio) nova.fim = nova.inicio;
    salvar('tarefas', nova, usuario.id);
  };

  const adicionar = () => {
    if (!usuario) return;
    const inicio = projeto.inicioPlanejado && projeto.inicioPlanejado > hj ? projeto.inicioPlanejado : hj;
    const etapaAtual = etapas.find((e) => e.etapaId === projeto.etapaAtualId);
    salvar(
      'tarefas',
      {
        id: novoId(), projetoId: projeto.id, nome: 'Nova tarefa', inicio, fim: somarDias(inicio, 7), progresso: 0,
        responsavelId: projeto.liderId, situacao: 'a_fazer', marco: false, etapaId: etapaAtual?.etapaId,
        ordem: (tarefas.at(-1)?.ordem ?? 0) + 1,
      } satisfies Tarefa,
      usuario.id,
      'criar',
    );
  };

  const linhasGantt: LinhaGantt[] = [
    ...etapas.map((ep) => ({
      id: `e-${ep.etapaId}`,
      texto: `${ep.etapa.codigo} · ${ep.etapa.nome}`,
      inicio: ep.inicioPlanejado,
      fim: ep.fimPlanejado,
      tipo: 'summary' as const,
      progresso: ep.situacao === 'aprovada' ? 100 : 0,
    })),
    ...tarefas
      .filter((t) => t.situacao !== 'cancelada')
      .map((t) => ({
        id: t.id,
        texto: t.nome,
        inicio: t.inicio,
        fim: t.marco ? t.inicio : t.fim,
        paiId: t.etapaId ? `e-${t.etapaId}` : undefined,
        progresso: t.progresso,
        tipo: t.marco ? ('milestone' as const) : ('task' as const),
      })),
  ];

  return (
    <>
      <div className="filtros" style={{ marginBottom: 14 }}>
        <div className="segmentado">
          <button className={visao === 'tabela' ? 'ativa' : ''} onClick={() => setVisao('tabela')}>
            Tarefas
          </button>
          <button className={visao === 'gantt' ? 'ativa' : ''} onClick={() => setVisao('gantt')}>
            Gantt
          </button>
        </div>
        <span style={{ color: 'var(--grey)', fontSize: 13 }}>
          {tarefas.filter((t) => t.situacao === 'concluida').length} de {tarefas.length} concluídas
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ExcelCronograma base={base} projeto={projeto} tarefas={tarefas} podeEditar={podeEditar} />
          {podeEditar && visao === 'tabela' && (
            <button className="btn prim" onClick={adicionar}>
              <Plus size={15} /> Nova tarefa
            </button>
          )}
        </span>
      </div>

      {visao === 'gantt' ? (
        <Gantt linhas={linhasGantt} altura={520} />
      ) : (
        <div className="card tabela-wrap">
          <table className="tabela">
            <thead>
              <tr>
                <th style={{ minWidth: 260 }}>Tarefa</th>
                <th>Etapa</th>
                <th>Responsável</th>
                <th>Início</th>
                <th>Fim</th>
                <th className="direita">%</th>
                <th>Situação</th>
                <th>Marco</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tarefas.map((t, i) => {
                const novoGrupo = i === 0 || posEtapa(tarefas[i - 1]) !== posEtapa(t);
                const ep = etapas.find((e) => e.etapaId === t.etapaId);
                const atrasada = t.situacao !== 'concluida' && t.situacao !== 'cancelada' && t.fim < hj;
                return (
                  <Fragment key={t.id}>
                  {novoGrupo && (
                    <tr className="grupo">
                      <td colSpan={9}>{ep ? `${ep.etapa.codigo} · ${ep.etapa.nome} · gate ${formatarData(ep.fimPlanejado)}` : 'Sem etapa'}</td>
                    </tr>
                  )}
                  <tr>
                    <td>
                      <input defaultValue={t.nome} disabled={!podeEditar} onBlur={(e) => e.target.value.trim() !== t.nome && gravar(t, { nome: e.target.value.trim() || t.nome })} />
                    </td>
                    <td style={{ width: 110 }}>
                      <select value={t.etapaId ?? ''} disabled={!podeEditar} onChange={(e) => gravar(t, { etapaId: e.target.value || undefined })}>
                        <option value="">—</option>
                        {etapas.map((ep) => (
                          <option key={ep.etapaId} value={ep.etapaId}>
                            {ep.etapa.codigo}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ width: 170 }}>
                      <select value={t.responsavelId ?? ''} disabled={!podeEditar} onChange={(e) => gravar(t, { responsavelId: e.target.value || undefined })}>
                        <option value="">—</option>
                        {pessoas.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nome}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ width: 140 }}>
                      <input type="date" value={t.inicio} disabled={!podeEditar} onChange={(e) => e.target.value && gravar(t, { inicio: e.target.value })} />
                    </td>
                    <td style={{ width: 140 }}>
                      <input
                        type="date"
                        value={t.fim}
                        disabled={!podeEditar}
                        onChange={(e) => e.target.value && gravar(t, { fim: e.target.value })}
                        style={atrasada ? { color: 'var(--bad-txt)', fontWeight: 600 } : undefined}
                      />
                    </td>
                    <td style={{ width: 70 }}>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={5}
                        defaultValue={t.progresso}
                        key={t.progresso}
                        disabled={!podeEditar}
                        style={{ textAlign: 'right' }}
                        onBlur={(e) => {
                          const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          if (v !== t.progresso) gravar(t, { progresso: v, situacao: v === 100 ? 'concluida' : v > 0 && t.situacao === 'a_fazer' ? 'em_andamento' : t.situacao });
                        }}
                      />
                    </td>
                    <td style={{ width: 150 }}>
                      <select value={t.situacao} disabled={!podeEditar} onChange={(e) => gravar(t, { situacao: e.target.value as SituacaoTarefa })}>
                        {SITUACOES.map(([v, r]) => (
                          <option key={v} value={v}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ width: 60, textAlign: 'center' }}>
                      <input type="checkbox" checked={t.marco} disabled={!podeEditar} onChange={(e) => gravar(t, { marco: e.target.checked })} style={{ width: 'auto' }} />
                    </td>
                    <td style={{ width: 44 }}>
                      {podeEditar && (
                        <button className="btn so-icone" aria-label="Excluir tarefa" onClick={() => usuario && excluir('tarefas', t.id, usuario.id)}>
                          <Trash2 size={15} strokeWidth={1.6} />
                        </button>
                      )}
                    </td>
                  </tr>
                  </Fragment>
                );
              })}
              {!tarefas.length && (
                <tr>
                  <td colSpan={9} className="vazio">
                    Sem tarefas. {podeEditar && 'Use “Nova tarefa” ou importe o modelo Excel.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
