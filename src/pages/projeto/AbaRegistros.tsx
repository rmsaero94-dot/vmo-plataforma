import { useState } from 'react';
import { FileDown, FilePlus2, FileText, NotebookPen, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { AtaPdf } from './AtaPdf';
import type { Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { excluirEntregavel, salvarRegistro } from '../../data/acoes';
import { excluir, novoId, salvar, useTabela } from '../../data/store';
import { pode } from '../../domain/permissoes';
import { formatarData, hoje, nomePessoa, somarDias } from '../../domain/rules';
import { ETAPA_GERAL, type Entregavel, type Projeto, type Registro, type Revisao, type TipoRegistro } from '../../domain/types';
import { avisar, Modal } from '../../ui/componentes';
import { Revisoes, SIT_ENTREGAVEL } from './AbaEtapas';
import { BotaoElaborar } from './documento/BotaoElaborar';
import { MODELOS } from '../../domain/documentos';
import { abrirDocumento } from '../../data/documentos';
import { useNavigate, useSearchParams } from 'react-router';

const TIPO: Record<TipoRegistro, string> = { ata: 'Ata de reunião', nota: 'Nota' };

/** Diário do projeto: atas, notas e todos os documentos (entregáveis das etapas e documentos gerais). */
export function AbaRegistros({ base, projeto }: { base: Base; projeto: Projeto }) {
  const [busca] = useSearchParams();
  const [visao, setVisao] = useState<'registros' | 'documentos'>(busca.get('ver') === 'documentos' ? 'documentos' : 'registros');
  return (
    <>
      <div className="filtros" style={{ marginBottom: 14 }}>
        <div className="segmentado">
          <button className={visao === 'registros' ? 'ativa' : ''} onClick={() => setVisao('registros')}>
            Atas e notas
          </button>
          <button className={visao === 'documentos' ? 'ativa' : ''} onClick={() => setVisao('documentos')}>
            Documentos
          </button>
        </div>
      </div>
      {visao === 'registros' ? <Registros base={base} projeto={projeto} /> : <Documentos base={base} projeto={projeto} />}
    </>
  );
}

export function podeRegistrar(u: ReturnType<typeof useSessao>['usuario'], p: Projeto) {
  return pode.editarProjeto(u, p) || (!!u && p.equipe.some((m) => m.pessoaId === u.id));
}

function Registros({ base, projeto }: { base: Base; projeto: Projeto }) {
  const { usuario } = useSessao();
  const registros = (useTabela<Registro>('registros') ?? []).filter((r) => r.projetoId === projeto.id).sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm));
  const [filtro, setFiltro] = useState<'' | TipoRegistro>('');
  const [editando, setEditando] = useState<Registro | null>(null);
  const [pdf, setPdf] = useState<Registro | null>(null);
  const pode = podeRegistrar(usuario, projeto);
  const novo = (tipo: TipoRegistro) =>
    usuario && setEditando({ id: novoId(), projetoId: projeto.id, tipo, data: hoje(), titulo: tipo === 'ata' ? 'Reunião de acompanhamento' : '', conteudo: '', autorId: usuario.id, criadoEm: new Date().toISOString() });
  const lista = registros.filter((r) => !filtro || r.tipo === filtro);

  return (
    <>
      <div className="filtros" style={{ marginBottom: 14 }}>
        <select value={filtro} onChange={(e) => setFiltro(e.target.value as '' | TipoRegistro)} aria-label="Tipo">
          <option value="">Atas e notas</option>
          <option value="ata">Só atas</option>
          <option value="nota">Só notas</option>
        </select>
        <span className="fraco">{lista.length} registro(s)</span>
        {pode && (
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button className="btn" onClick={() => novo('nota')}>
              <NotebookPen size={15} /> Nova nota
            </button>
            <button className="btn prim" onClick={() => novo('ata')}>
              <Users size={15} /> Nova ata
            </button>
          </span>
        )}
      </div>
      <div style={{ display: 'grid', gap: 12 }}>
        {lista.map((r) => (
          <article key={r.id} className="card registro">
            <header className="card-topo">
              <span className={`tag ${r.tipo === 'ata' ? 'escura' : ''}`}>{TIPO[r.tipo]}</span>
              <h2>{r.titulo || 'Sem título'}</h2>
              <span className="fraco num" style={{ marginLeft: 'auto', fontSize: 13 }}>
                {formatarData(r.data)} · {nomePessoa(base.pessoas, r.autorId)}
              </span>
              <button className="btn peq" title="Gerar PDF (no diálogo de impressão, escolha Salvar como PDF)" onClick={() => setPdf(r)}>
                <FileDown size={14} /> PDF
              </button>
              {pode && (usuario?.id === r.autorId || usuario?.perfil === 'gestor') && (
                <>
                  <button className="btn so-icone" aria-label="Editar registro" onClick={() => setEditando(r)}>
                    <Pencil size={15} strokeWidth={1.6} />
                  </button>
                  <button className="btn so-icone" aria-label="Excluir registro" onClick={() => usuario && excluir('registros', r.id, usuario.id).then(() => avisar('Registro excluído'))}>
                    <Trash2 size={15} strokeWidth={1.6} />
                  </button>
                </>
              )}
            </header>
            <div className="card-corpo" style={{ display: 'grid', gap: 10 }}>
              {r.participantes && (
                <div>
                  <span className="rotulo">Participantes</span> <span>{r.participantes}</span>
                </div>
              )}
              {r.conteudo && <div className="texto-livre">{r.conteudo}</div>}
              {r.decisoes && (
                <div>
                  <div className="rotulo">Decisões</div>
                  <div className="texto-livre">{r.decisoes}</div>
                </div>
              )}
              {r.encaminhamentos && (
                <div>
                  <div className="rotulo">Encaminhamentos</div>
                  <div className="texto-livre">{r.encaminhamentos}</div>
                </div>
              )}
            </div>
          </article>
        ))}
        {!lista.length && <div className="card vazio">Nenhum registro ainda. Use atas para reuniões e notas para o diário do projeto.</div>}
      </div>
      {pdf && <AtaPdf base={base} projeto={projeto} registro={pdf} onFim={() => setPdf(null)} />}
      {editando && <FormRegistro registro={editando} onFechar={() => setEditando(null)} novo={!registros.some((r) => r.id === editando.id)} />}
    </>
  );
}

function FormRegistro({ registro, novo, onFechar }: { registro: Registro; novo: boolean; onFechar: () => void }) {
  const { usuario } = useSessao();
  const [r, setR] = useState(registro);
  const [criarTarefas, setCriarTarefas] = useState(false);
  const [prazo, setPrazo] = useState(somarDias(registro.data, 7));
  const set = (m: Partial<Registro>) => setR({ ...r, ...m });
  const ata = r.tipo === 'ata';
  const gravar = async () => {
    if (!usuario) return;
    await salvarRegistro({ ...r, titulo: r.titulo.trim() || (ata ? 'Reunião' : 'Nota') }, usuario, ata && criarTarefas, prazo);
    avisar(criarTarefas ? 'Ata salva e tarefas criadas no cronograma' : 'Registro salvo');
    onFechar();
  };
  return (
    <Modal
      titulo={`${novo ? 'Nova' : 'Editar'} ${ata ? 'ata' : 'nota'}`}
      onFechar={onFechar}
      rodape={
        <>
          <button className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn prim" disabled={!r.conteudo.trim() && !r.decisoes?.trim() && !r.encaminhamentos?.trim()} onClick={gravar}>
            Salvar
          </button>
        </>
      }
    >
      <div className="form">
        <label className="campo w3">
          <span>Data</span>
          <input type="date" value={r.data} onChange={(e) => e.target.value && set({ data: e.target.value })} />
        </label>
        <label className="campo w8" style={{ gridColumn: 'span 9' }}>
          <span>Título</span>
          <input value={r.titulo} onChange={(e) => set({ titulo: e.target.value })} autoFocus placeholder={ata ? 'Ex.: Reunião de gate D' : 'Ex.: Visita ao berço 2'} />
        </label>
        {ata && (
          <label className="campo w12">
            <span>Participantes</span>
            <input value={r.participantes ?? ''} onChange={(e) => set({ participantes: e.target.value || undefined })} placeholder="Nomes separados por vírgula" />
          </label>
        )}
        <label className="campo w12">
          <span>{ata ? 'Pauta e discussão' : 'Nota'}</span>
          <textarea value={r.conteudo} onChange={(e) => set({ conteudo: e.target.value })} style={{ minHeight: 120 }} />
        </label>
        {ata && (
          <>
            <label className="campo w12">
              <span>Decisões</span>
              <textarea value={r.decisoes ?? ''} onChange={(e) => set({ decisoes: e.target.value || undefined })} />
            </label>
            <label className="campo w12">
              <span>Encaminhamentos (um por linha)</span>
              <textarea value={r.encaminhamentos ?? ''} onChange={(e) => set({ encaminhamentos: e.target.value || undefined })} />
            </label>
            {novo && (
              <div className="campo w12" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="checkbox" checked={criarTarefas} onChange={(e) => setCriarTarefas(e.target.checked)} style={{ width: 'auto' }} />
                  Criar uma tarefa no cronograma para cada encaminhamento, com prazo
                </label>
                <input type="date" value={prazo} disabled={!criarTarefas} onChange={(e) => e.target.value && setPrazo(e.target.value)} style={{ width: 170 }} aria-label="Prazo das tarefas" />
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function Documentos({ base, projeto }: { base: Base; projeto: Projeto }) {
  const { usuario } = useSessao();
  const navigate = useNavigate();
  const entregaveis = (useTabela<Entregavel>('entregaveis') ?? []).filter((e) => e.projetoId === projeto.id);
  const revisoes = useTabela<Revisao>('revisoes') ?? [];
  const [revisando, setRevisando] = useState<Entregavel | null>(null);
  const editor = podeRegistrar(usuario, projeto);
  const tipos = base.lista('tipoDocumento').filter((t) => t.ativo);
  const etapas = base.etapasDe(projeto);
  const ordemEtapa = (id: string) => (id === ETAPA_GERAL ? -1 : etapas.findIndex((e) => e.etapaId === id));
  const lista = [...entregaveis].sort((a, b) => ordemEtapa(a.etapaId) - ordemEtapa(b.etapaId) || a.ordem - b.ordem);
  const gerais = entregaveis.filter((e) => e.etapaId === ETAPA_GERAL);
  const revsDe = (id: string) => revisoes.filter((r) => r.entregavelId === id).sort((a, b) => b.numero - a.numero);

  const novo = () =>
    usuario &&
    salvar(
      'entregaveis',
      { id: novoId(), projetoId: projeto.id, etapaId: ETAPA_GERAL, nome: 'Novo documento', obrigatorio: false, situacao: 'em_elaboracao', responsavelId: usuario.id, ordem: gerais.length + 1 } satisfies Entregavel,
      usuario.id,
      'criar',
    );
  const gravar = (e: Entregavel, m: Partial<Entregavel>) => usuario && salvar('entregaveis', { ...e, ...m }, usuario.id);
  // Documento da plataforma fora dos mínimos da etapa: vira documento geral com o nome do modelo.
  const elaborar = async (modeloId: string) => {
    if (!usuario) return;
    const m = MODELOS.find((x) => x.id === modeloId)!;
    const e: Entregavel = { id: novoId(), projetoId: projeto.id, etapaId: ETAPA_GERAL, nome: m.nome, obrigatorio: false, situacao: 'em_elaboracao', responsavelId: usuario.id, ordem: gerais.length + 1 };
    await salvar('entregaveis', e, usuario.id, 'criar');
    const id = await abrirDocumento(base, projeto, m.id, usuario, e);
    navigate(`/projeto/${projeto.id}/documento/${id}`);
  };

  return (
    <div className="card tabela-wrap">
      <div className="card-topo">
        <h2>Documentos do projeto</h2>
        <span className="fraco" style={{ fontSize: 12 }}>Entregáveis das etapas e documentos gerais, com revisões</span>
        {editor && (
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <select aria-label="Elaborar documento na plataforma" value="" onChange={(x) => x.target.value && elaborar(x.target.value)} style={{ width: 'auto' }}>
              <option value="">Elaborar documento…</option>
              {MODELOS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
            <button className="btn prim peq" onClick={novo}>
              <FilePlus2 size={14} /> Documento geral
            </button>
          </span>
        )}
      </div>
      <table className="tabela">
        <thead>
          <tr>
            <th>Documento</th>
            <th>Etapa</th>
            <th>Tipo</th>
            <th>Situação</th>
            <th>Última revisão</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {lista.map((e) => {
            const revs = revsDe(e.id);
            const ultima = revs[0];
            const geral = e.etapaId === ETAPA_GERAL;
            const ep = etapas.find((x) => x.etapaId === e.etapaId);
            return (
              <tr key={e.id}>
                <td>
                  {geral && editor ? (
                    <input defaultValue={e.nome} onFocus={(x) => x.target.value === 'Novo documento' && x.target.select()} onBlur={(x) => x.target.value.trim() && x.target.value !== e.nome && gravar(e, { nome: x.target.value.trim() })} />
                  ) : (
                    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      <FileText size={14} className="fraco" /> {e.nome}
                    </span>
                  )}
                </td>
                <td>{geral ? <span className="tag">Geral</span> : <span className="tag">{ep?.etapa.codigo ?? '—'}</span>}</td>
                <td style={{ width: 170 }}>
                  {geral && editor ? (
                    <select value={e.tipoDocumentoId ?? ''} onChange={(x) => gravar(e, { tipoDocumentoId: x.target.value || undefined })}>
                      <option value="">—</option>
                      {tipos.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nome}
                        </option>
                      ))}
                    </select>
                  ) : (
                    base.lookups.find((l) => l.id === e.tipoDocumentoId)?.nome ?? '—'
                  )}
                </td>
                <td>{geral ? <span className="fraco">—</span> : <span className={`tag ${e.situacao === 'aprovado' ? 'ok' : e.situacao === 'entregue' ? 'alerta' : ''}`}>{SIT_ENTREGAVEL[e.situacao]}</span>}</td>
                <td className="num" style={{ whiteSpace: 'nowrap' }}>
                  {ultima ? `Rev. ${String(ultima.numero).padStart(2, '0')} · ${formatarData(ultima.data)}` : <span className="fraco">—</span>}
                </td>
                <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                  <BotaoElaborar base={base} projeto={projeto} entregavel={e} podeEditar={editor} />{' '}
                  <button className="btn peq" onClick={() => setRevisando(e)}>
                    <Plus size={14} /> Revisões{revs.length ? ` (${revs.length})` : ''}
                  </button>{' '}
                  {geral && editor && (
                    <button className="btn so-icone" aria-label="Excluir documento" onClick={() => usuario && excluirEntregavel(e.id, usuario)}>
                      <Trash2 size={15} strokeWidth={1.6} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
          {!lista.length && (
            <tr>
              <td colSpan={6} className="vazio">
                Nenhum documento.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {revisando && <Revisoes base={base} entregavel={revisando} revisoes={revsDe(revisando.id)} podeEditar={editor} onFechar={() => setRevisando(null)} />}
    </div>
  );
}
