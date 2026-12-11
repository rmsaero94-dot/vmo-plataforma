import { useState } from 'react';
import { ChevronDown, ChevronRight, Download, FileUp, Plus, Trash2 } from 'lucide-react';
import type { Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { decidirEtapa, decidirGate, enviarEtapa, type TipoDecisaoGate, excluirEntregavel, novaRevisao, regenerarEtapas } from '../../data/acoes';
import { tipoDocumentoSugerido } from '../../data/geradores';
import { baixarArquivo, novoId, salvar, useTabela } from '../../data/store';
import { pode } from '../../domain/permissoes';
import { previsaoEtapa } from '../../domain/indicadores';
import { ROTULO_STATUS_TAREFA, statusTarefa, TAG_STATUS_TAREFA } from '../../domain/tarefas';
import { formatarData, hoje, nomePessoa } from '../../domain/rules';
import type { Entregavel, Etapa, EtapaProjeto, Projeto, Revisao, SituacaoEntregavel, SituacaoEtapa, Tarefa } from '../../domain/types';
import { avisar, Modal } from '../../ui/componentes';
import { BotaoElaborar } from './documento/BotaoElaborar';

const SITUACAO: Record<SituacaoEtapa, string> = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  aguardando_aprovacao: 'Aguardando aprovação',
  aprovada: 'Aprovada',
  devolvida: 'Devolvida',
};
const CLASSE: Partial<Record<SituacaoEtapa, string>> = { aprovada: 'ok', aguardando_aprovacao: 'alerta', devolvida: 'erro' };

export const SIT_ENTREGAVEL: Record<SituacaoEntregavel, string> = {
  pendente: 'Pendente',
  em_elaboracao: 'Em elaboração',
  entregue: 'Entregue',
  aprovado: 'Aprovado',
};
const CLASSE_ENT: Partial<Record<SituacaoEntregavel, string>> = { entregue: 'alerta', aprovado: 'ok' };

type EtapaCompleta = EtapaProjeto & { etapa: Etapa };

export function AbaEtapas({ base, projeto }: { base: Base; projeto: Projeto }) {
  const { usuario } = useSessao();
  const etapas = base.etapasDe(projeto);
  const tarefas = (useTabela<Tarefa>('tarefas') ?? []).filter((t) => t.projetoId === projeto.id);
  const entregaveis = (useTabela<Entregavel>('entregaveis') ?? []).filter((e) => e.projetoId === projeto.id);
  const revisoes = useTabela<Revisao>('revisoes') ?? [];
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set(projeto.etapaAtualId ? [projeto.etapaAtualId] : []));
  const [acao, setAcao] = useState<{ ep: EtapaCompleta; tipo: 'enviar' | 'devolver' } | null>(null);
  const [decidindo, setDecidindo] = useState<EtapaCompleta | null>(null);
  const [comentario, setComentario] = useState('');
  const editor = pode.editarProjeto(usuario, projeto);
  const gestor = pode.aprovar(usuario);
  const ehLider = usuario?.id === projeto.liderId;
  const nenhumaAprovada = !etapas.some((e) => e.situacao === 'aprovada');
  const hj = hoje();

  if (!etapas.length) {
    return (
      <div className="card vazio">
        Sem etapas. Defina programa e datas planejadas na ficha.
        {gestor && projeto.programaId && (
          <div style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => regenerarEtapas(projeto)}>
              Gerar etapas
            </button>
          </div>
        )}
      </div>
    );
  }

  const alternar = (id: string) =>
    setAbertas((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const alterarData = (ep: EtapaCompleta, campo: 'inicioPlanejado' | 'fimPlanejado', v: string) => {
    if (!usuario) return;
    const { etapa: _e, ...registro } = ep;
    salvar('etapasProjeto', { ...registro, [campo]: v || undefined }, usuario.id);
  };

  const confirmar = async () => {
    if (!acao || !usuario) return;
    if (acao.tipo === 'enviar') await enviarEtapa(acao.ep, usuario, comentario.trim() || undefined);
    else await decidirEtapa(acao.ep, usuario, false, comentario.trim());
    avisar(acao.tipo === 'enviar' ? 'Etapa enviada para aprovação' : 'Etapa devolvida ao líder');
    setAcao(null);
    setComentario('');
  };

  const pendentesObrig = acao ? entregaveis.filter((e) => e.etapaId === acao.ep.etapaId && e.obrigatorio && e.situacao !== 'entregue' && e.situacao !== 'aprovado') : [];

  return (
    <>
      <div className="card card-corpo" style={{ marginBottom: 16 }}>
        <div className="trilho-etapas">
          {etapas.map((ep) => {
            const atual = ep.etapaId === projeto.etapaAtualId && ep.situacao !== 'aprovada';
            return (
              <div key={ep.id} className={`passo ${ep.situacao} ${atual ? 'atual' : ''}`}>
                <div className="bola">{ep.etapa.codigo}</div>
                <div className="nome">{ep.etapa.nome}</div>
                <div className="data">{formatarData(ep.fimReal ?? ep.fimPlanejado)}</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="filtros" style={{ marginBottom: 12 }}>
        <span className="fraco">Clique na etapa para ver entregáveis, revisões e tarefas.</span>
        {gestor && nenhumaAprovada && (
          <button className="btn" style={{ marginLeft: 'auto' }} onClick={() => regenerarEtapas(projeto).then(() => avisar('Datas recalculadas pela regra do porte'))}>
            Recalcular datas pela regra do porte
          </button>
        )}
      </div>

      {etapas.map((ep) => {
        const atual = ep.etapaId === projeto.etapaAtualId && ep.situacao !== 'aprovada';
        const vencida = ep.situacao !== 'aprovada' && !!ep.fimPlanejado && ep.fimPlanejado < hj;
        const prev = previsaoEtapa(ep, tarefas);
        const ents = entregaveis.filter((e) => e.etapaId === ep.etapaId).sort((a, b) => a.ordem - b.ordem);
        const prontos = ents.filter((e) => e.situacao === 'entregue' || e.situacao === 'aprovado').length;
        const aberta = abertas.has(ep.etapaId);
        const atrasoPrev = (prev.desvioDias ?? 0) > 0 && ep.situacao !== 'aprovada';
        return (
          <div key={ep.id} className={`card painel-etapa ${ep.situacao} ${atual ? 'atual' : ''}`}>
            <header onClick={() => alternar(ep.etapaId)}>
              <div className="cod">{ep.etapa.codigo}</div>
              <div>
                <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {aberta ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  {ep.etapa.nome}
                </div>
                <div className="mini">Decisor: {ep.etapa.decisor || '—'}</div>
              </div>
              <div className="opc">
                <div className="mini">Gate planejado</div>
                <div className="num">{formatarData(ep.fimPlanejado)}</div>
              </div>
              <div className="opc">
                <div className="mini">{ep.situacao === 'aprovada' ? 'Gate real' : 'Previsto pelas tarefas'}</div>
                <div className="num" style={atrasoPrev ? { color: 'var(--bad-txt)', fontWeight: 600 } : undefined}>
                  {ep.situacao === 'aprovada' ? formatarData(ep.fimReal) : prev.fimPrevisto ? formatarData(prev.fimPrevisto) : '—'}
                  {atrasoPrev && <span className="mini" style={{ color: 'var(--bad-txt)' }}> +{prev.desvioDias}d</span>}
                </div>
              </div>
              <div className="opc">
                <div className="mini">Entregáveis</div>
                <div className="num">
                  {prontos}/{ents.length}
                </div>
              </div>
              <div>
                <div className="mini">
                  Tarefas {prev.concluidas}/{prev.tarefas} · {Math.round(prev.avanco * 100)}%
                </div>
                <div className="progresso">
                  <span style={{ width: `${Math.round(prev.avanco * 100)}%` }} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap', alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
                <span className={`tag ${vencida && ep.situacao !== 'aguardando_aprovacao' ? 'erro' : CLASSE[ep.situacao] ?? ''}`} title={ep.comentario}>
                  {vencida && ep.situacao !== 'aguardando_aprovacao' ? 'Vencida' : SITUACAO[ep.situacao]}
                </span>
                {atual && ehLider && !gestor && ep.situacao !== 'aguardando_aprovacao' && (
                  <button className="btn peq" onClick={() => setAcao({ ep, tipo: 'enviar' })}>
                    Enviar para aprovação
                  </button>
                )}
                {atual && gestor && ep.situacao === 'aguardando_aprovacao' && (
                  <button className="btn peq" onClick={() => setAcao({ ep, tipo: 'devolver' })}>
                    Devolver
                  </button>
                )}
                {atual && gestor && (
                  <button className="btn prim peq" onClick={() => setDecidindo(ep)}>
                    Decidir gate
                  </button>
                )}
              </div>
            </header>

            {aberta && (
              <div className="corpo">
                {ep.comentario && (
                  <div className={`aviso ${ep.situacao === 'devolvida' ? 'erro' : 'info'}`}>
                    <b>Último comentário:</b> {ep.comentario}
                  </div>
                )}
                <div className="form">
                  <label className="campo w3">
                    <span>Início planejado</span>
                    {editor && ep.situacao !== 'aprovada' ? (
                      <input type="date" value={ep.inicioPlanejado ?? ''} onChange={(e) => alterarData(ep, 'inicioPlanejado', e.target.value)} />
                    ) : (
                      <input value={formatarData(ep.inicioPlanejado)} disabled />
                    )}
                  </label>
                  <label className="campo w3">
                    <span>Gate planejado</span>
                    {editor && ep.situacao !== 'aprovada' ? (
                      <input type="date" value={ep.fimPlanejado ?? ''} onChange={(e) => alterarData(ep, 'fimPlanejado', e.target.value)} />
                    ) : (
                      <input value={formatarData(ep.fimPlanejado)} disabled />
                    )}
                  </label>
                  <label className="campo w3">
                    <span>Fim previsto pelas tarefas</span>
                    <input value={prev.fimPrevisto ? formatarData(prev.fimPrevisto) : 'Sem tarefas'} disabled />
                  </label>
                  <label className="campo w3">
                    <span>Gate real</span>
                    <input value={formatarData(ep.fimReal)} disabled />
                  </label>
                </div>
                {atrasoPrev && (
                  <div className="aviso erro">
                    As tarefas desta etapa terminam {prev.desvioDias} dia(s) depois do gate planejado. Ajuste o cronograma ou replaneje o gate.
                  </div>
                )}
                <Entregaveis base={base} projeto={projeto} ep={ep} itens={ents} revisoes={revisoes} podeEditar={editor} />
                <TarefasDaEtapa base={base} tarefas={tarefas.filter((t) => t.etapaId === ep.etapaId)} />
              </div>
            )}
          </div>
        );
      })}

      {acao && (
        <Modal
          titulo={acao.tipo === 'enviar' ? `Enviar ${acao.ep.etapa.codigo} para aprovação` : 'Devolver etapa'}
          onFechar={() => setAcao(null)}
          rodape={
            <>
              <button className="btn" onClick={() => setAcao(null)}>
                Cancelar
              </button>
              <button className="btn prim" disabled={acao.tipo === 'devolver' && !comentario.trim()} onClick={confirmar}>
                Confirmar
              </button>
            </>
          }
        >
          {acao.tipo === 'enviar' && pendentesObrig.length > 0 && (
            <div className="aviso" style={{ marginBottom: 12 }}>
              Entregáveis mínimos ainda sem revisão: {pendentesObrig.map((e) => e.nome).join(', ')}. O gestor pode devolver a etapa.
            </div>
          )}
          <label className="campo w12">
            <span>{acao.tipo === 'enviar' ? 'Resumo da etapa' : 'O que falta para aprovar'}</span>
            <textarea value={comentario} onChange={(e) => setComentario(e.target.value)} autoFocus />
          </label>
        </Modal>
      )}
      {decidindo && (
        <DecisaoGate
          ep={decidindo}
          pendentes={entregaveis.filter((e) => e.etapaId === decidindo.etapaId && e.obrigatorio && e.situacao !== 'entregue' && e.situacao !== 'aprovado').map((e) => e.nome)}
          onFechar={() => setDecidindo(null)}
        />
      )}
    </>
  );
}

function Entregaveis({
  base,
  projeto,
  ep,
  itens,
  revisoes,
  podeEditar,
}: {
  base: Base;
  projeto: Projeto;
  ep: EtapaCompleta;
  itens: Entregavel[];
  revisoes: Revisao[];
  podeEditar: boolean;
}) {
  const { usuario } = useSessao();
  const [revisando, setRevisando] = useState<Entregavel | null>(null);
  const tipos = base.lista('tipoDocumento').filter((t) => t.ativo !== false);
  const pessoas = base.pessoas.filter((p) => p.ativo && p.perfil !== 'sponsor');
  const gravar = (e: Entregavel, m: Partial<Entregavel>) => usuario && salvar('entregaveis', { ...e, ...m }, usuario.id);

  const adicionar = () => {
    if (!usuario) return;
    salvar(
      'entregaveis',
      {
        id: novoId(), projetoId: projeto.id, etapaId: ep.etapaId, nome: 'Novo entregável', obrigatorio: false, situacao: 'pendente',
        responsavelId: projeto.liderId, prazo: ep.fimPlanejado, ordem: (itens.at(-1)?.ordem ?? 0) + 1,
      } satisfies Entregavel,
      usuario.id,
      'criar',
    );
  };

  return (
    <div className="card tabela-wrap">
      <div className="card-topo">
        <h2>Entregáveis</h2>
        {podeEditar && (
          <button className="btn peq" style={{ marginLeft: 'auto' }} onClick={adicionar}>
            <Plus size={14} /> Entregável
          </button>
        )}
      </div>
      <datalist id={`rec-${ep.etapaId}`}>
        {(ep.etapa.recomendados ?? []).filter((n) => !itens.some((i) => i.nome === n)).map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <table className="tabela">
        <thead>
          <tr>
            <th style={{ minWidth: 220 }}>Entregável</th>
            <th>Tipo de documento</th>
            <th>Responsável</th>
            <th>Prazo</th>
            <th>Situação</th>
            <th>Última revisão</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {itens.map((e) => {
            const revs = revisoes.filter((r) => r.entregavelId === e.id).sort((a, b) => b.numero - a.numero);
            const ultima = revs[0];
            return (
              <tr key={e.id}>
                <td>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {e.obrigatorio || !podeEditar ? (
                      <span>{e.nome}</span>
                    ) : (
                      <input defaultValue={e.nome} list={`rec-${ep.etapaId}`} onFocus={(x) => x.target.value === 'Novo entregável' && x.target.select()} onBlur={(x) => x.target.value.trim() && x.target.value.trim() !== e.nome && gravar(e, { nome: x.target.value.trim(), tipoDocumentoId: e.tipoDocumentoId ?? tipoDocumentoSugerido(x.target.value) })} />
                    )}
                    {e.obrigatorio && <span className="tag escura">Mínimo</span>}
                  </div>
                </td>
                <td style={{ width: 170 }}>
                  <select value={e.tipoDocumentoId ?? ''} disabled={!podeEditar} onChange={(x) => gravar(e, { tipoDocumentoId: x.target.value || undefined })}>
                    <option value="">—</option>
                    {tipos.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                      </option>
                    ))}
                  </select>
                </td>
                <td style={{ width: 170 }}>
                  <select value={e.responsavelId ?? ''} disabled={!podeEditar} onChange={(x) => gravar(e, { responsavelId: x.target.value || undefined })}>
                    <option value="">—</option>
                    {pessoas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </td>
                <td style={{ width: 140 }}>
                  <input type="date" value={e.prazo ?? ep.fimPlanejado ?? ''} disabled={!podeEditar} onChange={(x) => gravar(e, { prazo: x.target.value || undefined })} />
                </td>
                <td style={{ width: 150 }}>
                  {e.situacao === 'aprovado' || !podeEditar ? (
                    <span className={`tag ${CLASSE_ENT[e.situacao] ?? ''}`}>{SIT_ENTREGAVEL[e.situacao]}</span>
                  ) : (
                    <select value={e.situacao} onChange={(x) => gravar(e, { situacao: x.target.value as SituacaoEntregavel })}>
                      {(['pendente', 'em_elaboracao', 'entregue'] as SituacaoEntregavel[]).map((s) => (
                        <option key={s} value={s}>
                          {SIT_ENTREGAVEL[s]}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
                <td className="num" style={{ whiteSpace: 'nowrap' }}>
                  {ultima ? `Rev. ${String(ultima.numero).padStart(2, '0')} · ${formatarData(ultima.data)}` : <span className="fraco">—</span>}
                </td>
                <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                  <BotaoElaborar base={base} projeto={projeto} entregavel={e} podeEditar={podeEditar} />{' '}
                  <button className="btn peq" onClick={() => setRevisando(e)}>
                    <FileUp size={14} /> Revisões{revs.length ? ` (${revs.length})` : ''}
                  </button>{' '}
                  {podeEditar && !e.obrigatorio && (
                    <button className="btn so-icone" aria-label="Excluir entregável" onClick={() => usuario && excluirEntregavel(e.id, usuario)}>
                      <Trash2 size={15} strokeWidth={1.6} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
          {!itens.length && (
            <tr>
              <td colSpan={7} className="vazio">
                Sem entregáveis nesta etapa.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {revisando && (
        <Revisoes
          base={base}
          entregavel={revisando}
          revisoes={revisoes.filter((r) => r.entregavelId === revisando.id).sort((a, b) => b.numero - a.numero)}
          podeEditar={podeEditar || usuario?.id === revisando.responsavelId}
          onFechar={() => setRevisando(null)}
        />
      )}
    </div>
  );
}

export function Revisoes({
  base,
  entregavel,
  revisoes,
  podeEditar,
  onFechar,
}: {
  base: Base;
  entregavel: Entregavel;
  revisoes: Revisao[];
  podeEditar: boolean;
  onFechar: () => void;
}) {
  const { usuario } = useSessao();
  const [arquivo, setArquivo] = useState<File | undefined>();
  const [descricao, setDescricao] = useState('');
  const [chaveArquivo, setChaveArquivo] = useState(0);
  const proxima = revisoes.length ? revisoes[0].numero + 1 : 0;

  const registrar = async () => {
    if (!usuario) return;
    await novaRevisao(entregavel.id, usuario, descricao.trim(), arquivo);
    avisar(`Revisão ${String(proxima).padStart(2, '0')} registrada`);
    setArquivo(undefined);
    setDescricao('');
    setChaveArquivo((k) => k + 1);
  };

  return (
    <Modal titulo={`Revisões · ${entregavel.nome}`} onFechar={onFechar}>
      {podeEditar && entregavel.situacao !== 'aprovado' && (
        <div className="card card-corpo form" style={{ marginBottom: 16 }}>
          <label className="campo w12">
            <span>Arquivo (PDF, Excel, Word, PowerPoint, imagem…)</span>
            <input key={chaveArquivo} type="file" onChange={(e) => setArquivo(e.target.files?.[0])} />
          </label>
          <label className="campo w12">
            <span>O que mudou nesta revisão</span>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: incluída análise de causa raiz" />
          </label>
          <div className="campo w12">
            <button className="btn prim" style={{ justifySelf: 'start' }} disabled={!arquivo && !descricao.trim()} onClick={registrar}>
              Registrar revisão {String(proxima).padStart(2, '0')}
            </button>
          </div>
        </div>
      )}
      <div className="tabela-wrap">
      <table className="tabela">
        <thead>
          <tr>
            <th>Rev.</th>
            <th>Data</th>
            <th>Autor</th>
            <th>Descrição</th>
            <th>Arquivo</th>
          </tr>
        </thead>
        <tbody>
          {revisoes.map((r) => (
            <tr key={r.id}>
              <td className="num">{String(r.numero).padStart(2, '0')}</td>
              <td className="num">{formatarData(r.data)}</td>
              <td>{nomePessoa(base.pessoas, r.autorId)}</td>
              <td className="quebra">{r.descricao || '—'}</td>
              <td>
                {r.arquivo ? (
                  <button className="btn-link" onClick={() => baixarArquivo(r.arquivoNome ?? 'arquivo', r.arquivo!, r.arquivoTipo)}>
                    <Download size={13} /> {r.arquivoNome} <span className="fraco">({Math.max(1, Math.round((r.arquivoTamanho ?? 0) / 1024))} KB)</span>
                  </button>
                ) : (
                  <span className="fraco">—</span>
                )}
              </td>
            </tr>
          ))}
          {!revisoes.length && (
            <tr>
              <td colSpan={5} className="vazio">
                Nenhuma revisão registrada.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      </div>
    </Modal>
  );
}

function TarefasDaEtapa({ base, tarefas }: { base: Base; tarefas: Tarefa[] }) {
  const hj = hoje();
  const lista = [...tarefas].sort((a, b) => a.inicio.localeCompare(b.inicio));
  return (
    <div className="card tabela-wrap">
      <div className="card-topo">
        <h2>Tarefas da etapa</h2>
        <span className="fraco" style={{ marginLeft: 'auto' }}>
          Edite na aba Cronograma
        </span>
      </div>
      <table className="tabela">
        <thead>
          <tr>
            <th>Tarefa</th>
            <th>Responsável</th>
            <th>Início planejado</th>
            <th>Fim planejado</th>
            <th>Fim real</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((t) => {
            const st = statusTarefa(t, hj);
            return (
              <tr key={t.id}>
                <td>
                  {t.marco && '◆ '}
                  {t.nome}
                </td>
                <td>{nomePessoa(base.pessoas, t.responsavelId)}</td>
                <td className="num">{formatarData(t.inicio)}</td>
                <td className="num">{formatarData(t.fim)}</td>
                <td className="num">{formatarData(t.fimReal ?? (t.situacao === 'concluida' ? t.concluidaEm : undefined))}</td>
                <td>
                  <span className={`tag ${TAG_STATUS_TAREFA[st]}`}>{ROTULO_STATUS_TAREFA[st]}</span>
                </td>
              </tr>
            );
          })}
          {!lista.length && (
            <tr>
              <td colSpan={6} className="vazio">
                Nenhuma tarefa ligada a esta etapa. No Cronograma, escolha a etapa de cada tarefa.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

const DECISOES: [TipoDecisaoGate, string, string][] = [
  ['aprovar', 'Aprovar', 'Libera a próxima etapa. Entregáveis entregues passam a aprovados.'],
  ['condicionantes', 'Aprovar com condicionantes', 'Libera a próxima etapa; cada condicionante vira uma tarefa do líder (prazo de 14 dias).'],
  ['devolver', 'Devolver', 'A etapa volta ao líder com o comentário.'],
  ['reprogramar', 'Reprogramar o gate', 'Muda a data do gate e mantém a etapa em andamento.'],
  ['cancelar', 'Cancelar o projeto', 'O projeto passa ao status cancelado. Só o coordenador.'],
];

function DecisaoGate({ ep, pendentes, onFechar }: { ep: EtapaCompleta; pendentes: string[]; onFechar: () => void }) {
  const { usuario } = useSessao();
  const [tipo, setTipo] = useState<TipoDecisaoGate>('aprovar');
  const [comentario, setComentario] = useState('');
  const [condicionantes, setCondicionantes] = useState('');
  const [novaData, setNovaData] = useState(ep.fimPlanejado ?? '');
  const confirmar = async () => {
    if (!usuario) return;
    if ((tipo === 'devolver' || tipo === 'cancelar' || tipo === 'reprogramar') && !comentario.trim()) return avisar('Escreva o motivo da decisão.');
    if (tipo === 'condicionantes' && !condicionantes.trim()) return avisar('Liste ao menos uma condicionante.');
    try {
      await decidirGate(ep, usuario, { tipo, comentario, condicionantes: condicionantes.split('\n'), novaData });
      avisar(`${ep.etapa.codigo}: ${DECISOES.find((d) => d[0] === tipo)![1].toLowerCase()}`);
      onFechar();
    } catch (e) {
      avisar((e as Error).message);
    }
  };
  return (
    <Modal
      titulo={`Decisão do gate ${ep.etapa.codigo} · ${ep.etapa.nome}`}
      onFechar={onFechar}
      rodape={
        <>
          <button className="btn" onClick={onFechar}>
            Voltar
          </button>
          <button className={`btn ${tipo === 'cancelar' ? 'perigo-cheio' : 'prim'}`} onClick={confirmar}>
            Registrar decisão
          </button>
        </>
      }
    >
      {pendentes.length > 0 && <div className="aviso erro" style={{ marginBottom: 12 }}>Entregáveis mínimos sem entrega: {pendentes.join(', ')}.</div>}
      <div className="lista-decisao" role="radiogroup" aria-label="Decisão">
        {DECISOES.map(([v, r, d]) => (
          <label key={v} className={tipo === v ? 'ativa' : ''}>
            <input type="radio" name="decisao" checked={tipo === v} onChange={() => setTipo(v)} />
            <span>
              <b>{r}</b>
              <small>{d}</small>
            </span>
          </label>
        ))}
      </div>
      <div className="form" style={{ marginTop: 14 }}>
        {tipo === 'condicionantes' && (
          <label className="campo w12">
            <span>Condicionantes (uma por linha)</span>
            <textarea rows={3} value={condicionantes} onChange={(e) => setCondicionantes(e.target.value)} placeholder="Ex.: validar baseline do indicador com a Controladoria" />
          </label>
        )}
        {tipo === 'reprogramar' && (
          <label className="campo w6">
            <span>Nova data do gate</span>
            <input type="date" value={novaData} onChange={(e) => setNovaData(e.target.value)} />
          </label>
        )}
        <label className="campo w12">
          <span>{tipo === 'aprovar' || tipo === 'condicionantes' ? 'Comentário (opcional)' : 'Motivo'}</span>
          <textarea rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} />
        </label>
      </div>
    </Modal>
  );
}
