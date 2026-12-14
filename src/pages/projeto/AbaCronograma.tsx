import { Fragment, useState } from 'react';
import { AlertTriangle, Ban, FilterX, Lock, MoreHorizontal, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { excluir, novoId, salvar, useTabela } from '../../data/store';
import { formatarData, hoje, somarDias } from '../../domain/rules';
import type { Projeto, Tarefa } from '../../domain/types';
import { ajustarPorPredecessoras, aplicarDatasReais, criaCiclo, desvioBaseline, inicioMinimo, ROTULO_STATUS_TAREFA, statusTarefa, TAG_STATUS_TAREFA, violaDependencia, type StatusTarefa } from '../../domain/tarefas';
import { congelarBaseline } from '../../data/acoes';
import { pode } from '../../domain/permissoes';
import { avisar, Modal } from '../../ui/componentes';
import { Gantt } from '../../ui/Gantt';
import type { LigacaoGantt, LinhaGantt } from '../../ui/GanttView';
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

/**
 * Cronograma do projeto. Na aba Cronograma é só consulta (lista com filtros, Gantt, baseline e Excel);
 * com `etapaId`, vira o quadro de lançamento das tarefas daquela etapa (aba Etapas e entregáveis).
 */
export function AbaCronograma({ base, projeto, podeEditar, etapaId }: { base: Base; projeto: Projeto; podeEditar: boolean; etapaId?: string }) {
  const { usuario } = useSessao();
  const embutido = !!etapaId;
  // Tarefas só são lançadas e editadas dentro da etapa.
  const editaTarefas = embutido && podeEditar;
  const todas = useTabela<Tarefa>('tarefas');
  const [visao, setVisao] = useState<'tabela' | 'gantt'>('tabela');
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTRO);
  const [detalhe, setDetalhe] = useState<string>();
  const [baselineModal, setBaselineModal] = useState(false);
  const [justificativa, setJustificativa] = useState('');
  const [verBaseline, setVerBaseline] = useState(false);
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
      (!etapaId || t.etapaId === etapaId) &&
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
    const etapaAlvo = etapas.find((e) => e.etapaId === (etapaId ?? projeto.etapaAtualId));
    const ref = etapaAlvo?.inicioPlanejado ?? projeto.inicioPlanejado;
    const inicio = ref && ref > hj ? ref : hj;
    salvar(
      'tarefas',
      {
        id: novoId(), projetoId: projeto.id, nome: 'Nova tarefa', inicio, fim: somarDias(inicio, 7), progresso: 0,
        responsavelId: projeto.liderId, situacao: 'a_fazer', marco: false, etapaId: etapaAlvo?.etapaId,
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
        baseInicio: t.baseInicio,
        baseFim: t.marco ? t.baseInicio : t.baseFim,
      })),
  ];
  const ligacoes: LigacaoGantt[] = tarefas.flatMap((t) => (t.predecessoras ?? []).map((de) => ({ de, para: t.id })));
  // Número da tarefa na ordem do cronograma (usado nas predecessoras).
  const numero = new Map(tarefas.map((t, i) => [t.id, i + 1]));
  const temBaseline = !!projeto.baselineEm;
  const podeBaseline = podeEditar && (!temBaseline || pode.aprovar(usuario));
  const tarefaDetalhe = tarefas.find((t) => t.id === detalhe);
  const congelar = async () => {
    if (!usuario) return;
    if (temBaseline && !justificativa.trim()) return avisar('Informe o motivo da nova baseline.');
    await congelarBaseline(projeto, usuario, justificativa.trim() || undefined);
    setBaselineModal(false);
    setJustificativa('');
    avisar('Baseline congelada');
  };

  return (
    <>
      {embutido ? (
        <div className="card-topo">
          <h2>
            Tarefas da etapa <span className="total-titulo">{visiveis.length}</span>
          </h2>
          {editaTarefas && (
            <button className="btn prim peq" style={{ marginLeft: 'auto' }} onClick={adicionar}>
              <Plus size={14} /> Nova tarefa
            </button>
          )}
        </div>
      ) : (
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
        <select aria-label="Filtrar por etapa" value={filtros.etapa} onChange={(e) => filtrar({ etapa: e.target.value })} style={{ width: 'auto' }}>
          <option value="">Todas as etapas</option>
          {etapas.map((ep) => (
            <option key={ep.etapaId} value={ep.etapaId}>
              {ep.etapa.codigo} · {ep.etapa.nome}
            </option>
          ))}
          <option value="-">Sem etapa</option>
        </select>
        {temBaseline && (
          <span className="tag" title={`Baseline ${projeto.baselineVersao ?? 1}`}>
            <Lock size={12} /> Baseline {projeto.baselineVersao ?? 1} · {formatarData(projeto.baselineEm!.slice(0, 10))}
          </span>
        )}
        {visao === 'gantt' && temBaseline && (
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
            <input type="checkbox" checked={verBaseline} onChange={(e) => setVerBaseline(e.target.checked)} style={{ width: 'auto' }} /> Baseline x atual
          </label>
        )}
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {podeBaseline && tarefas.length > 0 && (
            <button className="btn" onClick={() => setBaselineModal(true)} title={temBaseline ? 'Nova baseline (só o coordenador)' : 'Congelar as datas planejadas atuais como baseline'}>
              <Lock size={15} /> {temBaseline ? 'Nova baseline' : 'Congelar baseline'}
            </button>
          )}
          <ExcelCronograma base={base} projeto={projeto} tarefas={tarefas} podeEditar={false} />
        </span>
      </div>
      )}

      {!embutido && !visiveis.length && !filtrando && (
        <div className="aviso info" style={{ marginBottom: 12 }}>As tarefas são lançadas na aba Etapas e entregáveis, dentro de cada etapa.</div>
      )}
      {visao === 'gantt' && !embutido ? (
        <Gantt linhas={linhasGantt} altura={520} ligacoes={ligacoes} baseline={temBaseline && verBaseline} />
      ) : (
        <div className={embutido ? 'tabela-wrap' : 'card tabela-wrap'}>
          <table className="tabela cronograma">
            <thead>
              <tr>
                <th className="c-num">#</th>
                <th className="c-tarefa">Tarefa</th>
                <th className="c-resp">Responsável</th>
                <th className="c-data">Início planejado</th>
                <th className="c-data">Fim planejado</th>
                <th className="c-data">Início real</th>
                <th className="c-data">Fim real</th>
                <th className="c-status">Status</th>
                <th className="c-desvio" title="Desvio do fim contra a baseline, em dias">Desvio</th>
                <th className="c-acoes" />
              </tr>
              {!embutido && (
              <tr className="linha-filtros">
                <th />
                <th>
                  <input type="search" placeholder="Filtrar tarefa" aria-label="Filtrar por tarefa" value={filtros.texto} onChange={(e) => filtrar({ texto: e.target.value })} />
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
              )}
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
                    {novoGrupo && !embutido && (
                      <tr className="grupo">
                        <td colSpan={10}>{ep ? `${ep.etapa.codigo} · ${ep.etapa.nome} · gate ${formatarData(ep.fimPlanejado)}` : 'Sem etapa'}</td>
                      </tr>
                    )}
                    <tr className={cancelada ? 'apagada' : undefined}>
                      <td className="num fraco">
                        {numero.get(t.id)}
                        {violaDependencia(t, tarefas) && (
                          <span title={`Começa antes do fim das predecessoras (mínimo ${formatarData(inicioMinimo(t, tarefas))})`} style={{ color: 'var(--warn-txt)', marginLeft: 3 }}>
                            <AlertTriangle size={12} />
                          </span>
                        )}
                      </td>
                      <td>
                        <input defaultValue={t.nome} key={t.nome} disabled={!editaTarefas} onBlur={(e) => e.target.value.trim() !== t.nome && gravar(t, { nome: e.target.value.trim() || t.nome })} />
                      </td>
                      <td>
                        <select value={t.responsavelId ?? ''} disabled={!editaTarefas} onChange={(e) => gravar(t, { responsavelId: e.target.value || undefined })}>
                          <option value="">—</option>
                          {pessoas.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nome}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input type="date" value={t.inicio} disabled={!editaTarefas} onChange={(e) => e.target.value && gravar(t, { inicio: e.target.value })} />
                      </td>
                      <td>
                        <input type="date" value={t.fim} disabled={!editaTarefas} onChange={(e) => e.target.value && gravar(t, { fim: e.target.value })} />
                      </td>
                      <td>
                        <input
                          type="date"
                          className={tardio(t.inicioReal, t.inicio)}
                          value={t.inicioReal ?? ''}
                          disabled={!editaTarefas || cancelada}
                          aria-label="Início real"
                          onChange={(e) => gravar(t, { inicioReal: e.target.value || undefined })}
                        />
                      </td>
                      <td>
                        <input
                          type="date"
                          className={tardio(fimReal, t.fim)}
                          value={fimReal ?? ''}
                          disabled={!editaTarefas || cancelada}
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
                      <td className="num">
                        {(() => {
                          const d = desvioBaseline(t);
                          return d === undefined ? <span className="fraco">—</span> : <span className={d > 0 ? 'texto-ruim' : d < 0 ? 'texto-bom' : ''}>{d > 0 ? `+${d}` : d} d</span>;
                        })()}
                      </td>
                      <td className="acoes-linha">
                        <button className="btn so-icone" title="Detalhes: etapa, marco, predecessoras, baseline" aria-label="Detalhes da tarefa" onClick={() => setDetalhe(t.id)}>
                          <MoreHorizontal size={15} strokeWidth={1.6} />
                        </button>
                        {editaTarefas && (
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
                    {filtrando ? 'Nenhuma tarefa com esses filtros.' : embutido ? <>Nenhuma tarefa nesta etapa.{editaTarefas && ' Use “Nova tarefa”.'}</> : 'Sem tarefas.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tarefaDetalhe && (
        <DetalheTarefa
          t={tarefaDetalhe}
          tarefas={tarefas}
          etapas={etapas.map((e) => ({ id: e.etapaId, rotulo: `${e.etapa.codigo} · ${e.etapa.nome}` }))}
          numero={numero}
          podeEditar={editaTarefas}
          onGravar={(m) => gravar(tarefaDetalhe, m)}
          onFechar={() => setDetalhe(undefined)}
        />
      )}

      {baselineModal && (
        <Modal
          titulo={temBaseline ? 'Nova baseline' : 'Congelar baseline'}
          onFechar={() => setBaselineModal(false)}
          rodape={
            <>
              <button className="btn" onClick={() => setBaselineModal(false)}>
                Cancelar
              </button>
              <button className="btn prim" onClick={congelar}>
                <Lock size={14} /> Congelar
              </button>
            </>
          }
        >
          <p>
            As datas planejadas atuais das {tarefas.length} tarefas passam a ser a baseline. O desvio de cada tarefa e o Gantt baseline x atual passam a comparar com elas.
            {temBaseline && ' A baseline anterior será substituída; o motivo fica no histórico do projeto.'}
          </p>
          {temBaseline && (
            <label className="campo w12">
              <span>Motivo da nova baseline</span>
              <input value={justificativa} onChange={(e) => setJustificativa(e.target.value)} placeholder="Ex.: mudança de escopo aprovada no Comitê" />
            </label>
          )}
        </Modal>
      )}
    </>
  );
}

function DetalheTarefa({
  t, tarefas, etapas, numero, podeEditar, onGravar, onFechar,
}: {
  t: Tarefa;
  tarefas: Tarefa[];
  etapas: { id: string; rotulo: string }[];
  numero: Map<string, number>;
  podeEditar: boolean;
  onGravar: (m: Partial<Tarefa>) => void;
  onFechar: () => void;
}) {
  const preds = t.predecessoras ?? [];
  const candidatas = tarefas.filter((x) => x.id !== t.id && x.situacao !== 'cancelada');
  const alternar = (id: string) => {
    if (preds.includes(id)) return onGravar({ predecessoras: preds.filter((p) => p !== id) });
    if (criaCiclo(t.id, id, tarefas)) return avisar('Essa ligação criaria um ciclo entre as tarefas.');
    onGravar({ predecessoras: [...preds, id] });
  };
  const min = inicioMinimo(t, tarefas);
  return (
    <Modal titulo={`#${numero.get(t.id)} · ${t.nome}`} onFechar={onFechar} rodape={<button className="btn prim" onClick={onFechar}>Fechar</button>}>
      <div className="form">
        <label className="campo w6">
          <span>Etapa</span>
          <select value={t.etapaId ?? ''} disabled={!podeEditar} onChange={(e) => onGravar({ etapaId: e.target.value || undefined })}>
            <option value="">Sem etapa</option>
            {etapas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.rotulo}
              </option>
            ))}
          </select>
        </label>
        <label className="campo w6" style={{ flexDirection: "row", gap: 8, alignItems: "center", alignSelf: "end" }}>
          <input type="checkbox" checked={t.marco} disabled={!podeEditar} onChange={(e) => onGravar({ marco: e.target.checked })} style={{ width: 'auto' }} /> Marco (entrega pontual)
        </label>
      </div>
      <div style={{ marginTop: 14 }}>
        <div className="rotulo">Predecessoras (término-início)</div>
        <p className="fraco" style={{ fontSize: 12, margin: '4px 0 8px' }}>
          A tarefa só pode começar depois do fim das marcadas.
          {min && ` Início mais cedo: ${formatarData(min)}.`}
        </p>
        <div className="lista-marcar">
          {candidatas.map((x) => (
            <label key={x.id}>
              <input type="checkbox" checked={preds.includes(x.id)} disabled={!podeEditar} onChange={() => alternar(x.id)} />
              <span className="codigo">#{numero.get(x.id)}</span> {x.nome} <span className="fraco">· fim {formatarData(x.fim)}</span>
            </label>
          ))}
          {!candidatas.length && <span className="fraco">Nenhuma outra tarefa.</span>}
        </div>
        {podeEditar && violaDependencia(t, tarefas) && (
          <button className="btn peq" style={{ marginTop: 10 }} onClick={() => onGravar(ajustarPorPredecessoras(t, tarefas))}>
            Ajustar datas planejadas pelas predecessoras
          </button>
        )}
      </div>
      {t.baseFim && (
        <p style={{ marginTop: 14, fontSize: 13 }}>
          Baseline: {formatarData(t.baseInicio)} a {formatarData(t.baseFim)}. Desvio do fim: {desvioBaseline(t)} dia(s).
        </p>
      )}
    </Modal>
  );
}
