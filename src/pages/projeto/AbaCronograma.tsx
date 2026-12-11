import { Fragment, useState } from 'react';
import { Ban, FilterX, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { excluir, novoId, salvar, useTabela } from '../../data/store';
import { formatarData, hoje, somarDias } from '../../domain/rules';
import type { Projeto, Tarefa } from '../../domain/types';
import { aplicarDatasReais, ROTULO_STATUS_TAREFA, statusTarefa, TAG_STATUS_TAREFA, type StatusTarefa } from '../../domain/tarefas';
import { Gantt } from '../../ui/Gantt';
import type { LinhaGantt } from '../../ui/GanttView';
import { ExcelCronograma } from './ExcelCronograma';

const STATUS_FILTRO: StatusTarefa[] = ['nao_iniciada', 'em_andamento', 'atrasada', 'concluida', 'concluida_atraso', 'cancelada'];

interface Filtros {
  texto: string;
  etapa: string;
  responsavel: string;
  status: string;
  /** Período: data de referência (início ou fim planejado) entre "de" e "até". */
  campoData: 'inicio' | 'fim';
  de: string;
  ate: string;
}
const SEM_FILTRO: Filtros = { texto: '', etapa: '', responsavel: '', status: '', campoData: 'inicio', de: '', ate: '' };

export function AbaCronograma({ base, projeto, podeEditar }: { base: Base; projeto: Projeto; podeEditar: boolean }) {
  const { usuario } = useSessao();
  const todas = useTabela<Tarefa>('tarefas');
  const [visao, setVisao] = useState<'tabela' | 'gantt'>('tabela');
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTRO);
  const filtrar = (m: Partial<Filtros>) => setFiltros((f) => ({ ...f, ...m }));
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
    salvar('tarefas', aplicarDatasReais({ ...t, ...mudanca }), usuario.id);
  };

  // Filtros dos cabeçalhos. O status sai das datas (planejado x real).
  const status = new Map(tarefas.map((t) => [t.id, statusTarefa(t, hj)]));
  const texto = filtros.texto.trim().toLowerCase();
  const visiveis = tarefas.filter(
    (t) =>
      (!texto || t.nome.toLowerCase().includes(texto)) &&
      (!filtros.etapa || (filtros.etapa === '-' ? !t.etapaId : t.etapaId === filtros.etapa)) &&
      (!filtros.responsavel || (filtros.responsavel === '-' ? !t.responsavelId : t.responsavelId === filtros.responsavel)) &&
      (!filtros.status || status.get(t.id) === filtros.status) &&
      (!filtros.de || t[filtros.campoData] >= filtros.de) &&
      (!filtros.ate || t[filtros.campoData] <= filtros.ate),
  );
  const filtrando = !!(filtros.texto || filtros.etapa || filtros.responsavel || filtros.status || filtros.de || filtros.ate);
  const qtd = (st: StatusTarefa[]) => tarefas.filter((t) => st.includes(status.get(t.id)!)).length;
  const responsaveis = [...new Set(tarefas.map((t) => t.responsavelId).filter(Boolean) as string[])]
    .map((id) => ({ id, nome: base.pessoas.find((p) => p.id === id)?.nome ?? id }))
    .sort((a, b) => a.nome.localeCompare(b.nome));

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
        progresso: t.fimReal || t.situacao === 'concluida' ? 100 : 0,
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
          {qtd(['concluida', 'concluida_atraso'])} de {tarefas.length - qtd(['cancelada'])} concluídas
          {qtd(['atrasada']) > 0 && <span className="tag erro" style={{ marginLeft: 8 }}>{qtd(['atrasada'])} atrasada(s)</span>}
          {filtrando && ` · mostrando ${visiveis.length}`}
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
          <table className="tabela cronograma">
            <thead>
              <tr>
                <th className="c-tarefa">Tarefa</th>
                <th className="c-etapa">Etapa</th>
                <th className="c-resp">Responsável</th>
                <th className="c-data">Início planejado</th>
                <th className="c-data">Fim planejado</th>
                <th className="c-data">Início real</th>
                <th className="c-data">Fim real</th>
                <th className="c-status">Status</th>
                <th className="c-marco">Marco</th>
                <th className="c-acoes" />
              </tr>
              <tr className="linha-filtros">
                <th>
                  <input type="search" placeholder="Filtrar tarefa" aria-label="Filtrar por tarefa" value={filtros.texto} onChange={(e) => filtrar({ texto: e.target.value })} />
                </th>
                <th>
                  <select aria-label="Filtrar por etapa" value={filtros.etapa} onChange={(e) => filtrar({ etapa: e.target.value })}>
                    <option value="">Todas</option>
                    {etapas.map((ep) => (
                      <option key={ep.etapaId} value={ep.etapaId}>
                        {ep.etapa.codigo}
                      </option>
                    ))}
                    <option value="-">Sem etapa</option>
                  </select>
                </th>
                <th>
                  <select aria-label="Filtrar por responsável" value={filtros.responsavel} onChange={(e) => filtrar({ responsavel: e.target.value })}>
                    <option value="">Todos</option>
                    {responsaveis.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                    <option value="-">Sem responsável</option>
                  </select>
                </th>
                <th colSpan={4}>
                  <div className="filtro-periodo">
                    <select aria-label="Filtrar período por" value={filtros.campoData} onChange={(e) => filtrar({ campoData: e.target.value as Filtros['campoData'] })}>
                      <option value="inicio">Início planejado</option>
                      <option value="fim">Fim planejado</option>
                    </select>
                    <label>
                      de <input type="date" aria-label="Data inicial do período" value={filtros.de} onChange={(e) => filtrar({ de: e.target.value })} />
                    </label>
                    <label>
                      até <input type="date" aria-label="Data final do período" value={filtros.ate} onChange={(e) => filtrar({ ate: e.target.value })} />
                    </label>
                  </div>
                </th>
                <th>
                  <select aria-label="Filtrar por status" value={filtros.status} onChange={(e) => filtrar({ status: e.target.value })}>
                    <option value="">Todos</option>
                    {STATUS_FILTRO.map((st) => (
                      <option key={st} value={st}>
                        {ROTULO_STATUS_TAREFA[st]}
                      </option>
                    ))}
                  </select>
                </th>
                <th colSpan={2}>
                  {filtrando && (
                    <button className="btn so-icone" title="Limpar filtros" aria-label="Limpar filtros" onClick={() => setFiltros(SEM_FILTRO)}>
                      <FilterX size={15} strokeWidth={1.6} />
                    </button>
                  )}
                </th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((t, i) => {
                const novoGrupo = i === 0 || posEtapa(visiveis[i - 1]) !== posEtapa(t);
                const ep = etapas.find((e) => e.etapaId === t.etapaId);
                const st = status.get(t.id)!;
                const cancelada = st === 'cancelada';
                const fimReal = t.fimReal ?? (t.situacao === 'concluida' ? t.concluidaEm : undefined);
                const tardio = (real?: string, plan?: string) => (real && plan && real > plan ? 'tardio' : undefined);
                return (
                  <Fragment key={t.id}>
                    {novoGrupo && (
                      <tr className="grupo">
                        <td colSpan={10}>{ep ? `${ep.etapa.codigo} · ${ep.etapa.nome} · gate ${formatarData(ep.fimPlanejado)}` : 'Sem etapa'}</td>
                      </tr>
                    )}
                    <tr className={cancelada ? 'apagada' : undefined}>
                      <td>
                        <input defaultValue={t.nome} key={t.nome} disabled={!podeEditar} onBlur={(e) => e.target.value.trim() !== t.nome && gravar(t, { nome: e.target.value.trim() || t.nome })} />
                      </td>
                      <td>
                        <select value={t.etapaId ?? ''} disabled={!podeEditar} onChange={(e) => gravar(t, { etapaId: e.target.value || undefined })}>
                          <option value="">—</option>
                          {etapas.map((ep) => (
                            <option key={ep.etapaId} value={ep.etapaId}>
                              {ep.etapa.codigo}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select value={t.responsavelId ?? ''} disabled={!podeEditar} onChange={(e) => gravar(t, { responsavelId: e.target.value || undefined })}>
                          <option value="">—</option>
                          {pessoas.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nome}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input type="date" value={t.inicio} disabled={!podeEditar} onChange={(e) => e.target.value && gravar(t, { inicio: e.target.value })} />
                      </td>
                      <td>
                        <input type="date" value={t.fim} disabled={!podeEditar} onChange={(e) => e.target.value && gravar(t, { fim: e.target.value })} />
                      </td>
                      <td>
                        <input
                          type="date"
                          className={tardio(t.inicioReal, t.inicio)}
                          value={t.inicioReal ?? ''}
                          disabled={!podeEditar || cancelada}
                          aria-label="Início real"
                          onChange={(e) => gravar(t, { inicioReal: e.target.value || undefined })}
                        />
                      </td>
                      <td>
                        <input
                          type="date"
                          className={tardio(fimReal, t.fim)}
                          value={fimReal ?? ''}
                          disabled={!podeEditar || cancelada}
                          aria-label="Fim real"
                          onChange={(e) => {
                            const v = e.target.value || undefined;
                            // Fim real sem início real: assume que começou no planejado (ou no próprio fim, se antes).
                            const inicioReal = t.inicioReal ?? (v ? (v < t.inicio ? v : t.inicio) : undefined);
                            gravar(t, { fimReal: v, inicioReal });
                          }}
                        />
                      </td>
                      <td>
                        <span className={`tag ${TAG_STATUS_TAREFA[st]}`}>{ROTULO_STATUS_TAREFA[st]}</span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <input type="checkbox" checked={t.marco} disabled={!podeEditar} onChange={(e) => gravar(t, { marco: e.target.checked })} style={{ width: 'auto' }} />
                      </td>
                      <td className="acoes-linha">
                        {podeEditar && (
                          <>
                            <button
                              className="btn so-icone"
                              title={cancelada ? 'Reativar tarefa' : 'Cancelar tarefa'}
                              aria-label={cancelada ? 'Reativar tarefa' : 'Cancelar tarefa'}
                              onClick={() => gravar(t, { situacao: cancelada ? 'a_fazer' : 'cancelada' })}
                            >
                              {cancelada ? <RotateCcw size={15} strokeWidth={1.6} /> : <Ban size={15} strokeWidth={1.6} />}
                            </button>
                            <button className="btn so-icone" title="Excluir tarefa" aria-label="Excluir tarefa" onClick={() => usuario && excluir('tarefas', t.id, usuario.id)}>
                              <Trash2 size={15} strokeWidth={1.6} />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
              {!visiveis.length && (
                <tr>
                  <td colSpan={10} className="vazio">
                    {filtrando ? 'Nenhuma tarefa com esses filtros.' : <>Sem tarefas. {podeEditar && 'Use “Nova tarefa” ou importe o modelo Excel.'}</>}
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
