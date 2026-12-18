import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useBase, type Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { atualizarProjeto, decidirEntrada, excluirKpi, excluirProjeto, reenviarProposta, type DadosProjeto } from '../../data/acoes';
import { pode } from '../../domain/permissoes';
import { formatarData, nomePessoa } from '../../domain/rules';
import type { Projeto } from '../../domain/types';
import { Abas, avisar, Carregando, Farol, Modal, TagPrograma } from '../../ui/componentes';
import { FormProjeto, validarProjeto } from './FormProjeto';
import { EditorKpis } from './EditorKpis';
import { salvar, useTabela } from '../../data/store';
import { inicioMedicaoPadrao } from '../../domain/indicadores';
import type { Kpi } from '../../domain/types';
import { AbaEtapas } from './AbaEtapas';
import { AbaCronograma } from './AbaCronograma';
import { AbaHistorico } from './AbaHistorico';
import { AbaPainel } from './AbaPainel';
import { AbaBeneficios } from './AbaBeneficios';
import { AbaCustos } from './AbaCustos';
import { AbaRegistros } from './AbaRegistros';
import { AbaStatus } from './AbaStatus';
import { useIndicadores } from '../../data/useIndicadores';
import { camposAlterados, ROTULOS_PROPOSTA, type CampoProposta } from '../../domain/proposta';

/** Proposta reenviada depois de devolvida: campos que o líder mudou desde a devolução. */
function useAlterados(projeto: Projeto): Set<CampoProposta> | undefined {
  const kpis = useTabela<Kpi>('kpis');
  if (projeto.aprovacao !== 'pendente' || !projeto.fotoDevolucao || !kpis) return undefined;
  return new Set(camposAlterados(projeto.fotoDevolucao, projeto, kpis));
}

function StatusComDados({ base, projeto }: { base: Base; projeto: Projeto }) {
  const ind = useIndicadores(base);
  return ind ? <AbaStatus base={base} ind={ind} projeto={projeto} /> : <Carregando />;
}

type Aba = 'painel' | 'geral' | 'status' | 'etapas' | 'cronograma' | 'registros' | 'custos' | 'beneficios' | 'subprojetos' | 'historico';

export function ProjetoPage() {
  const { id } = useParams();
  const base = useBase();
  if (!base) return <Carregando />;
  const projeto = base.projetos.find((p) => p.id === id);
  if (!projeto) return <div className="vazio">Projeto não encontrado.</div>;
  return <Ficha key={projeto.id} base={base} projeto={projeto} />;
}

function Ficha({ base, projeto }: { base: Base; projeto: Projeto }) {
  const { usuario } = useSessao();
  const navigate = useNavigate();
  const [busca, setBusca] = useSearchParams();
  const abaUrl = busca.get('aba') as Aba | null;
  const aba: Aba = abaUrl ?? (projeto.aprovacao === 'aprovado' ? 'painel' : 'geral');
  const setAba = (a: Aba) => setBusca({ aba: a }, { replace: true });
  const programa = base.programa(projeto.programaId);
  const pai = base.projetos.find((p) => p.id === projeto.paiId);
  const subprojetos = base.projetos.filter((p) => p.paiId === projeto.id);
  const etapaAtual = base.etapas.find((e) => e.id === projeto.etapaAtualId);
  const status = base.lookups.find((l) => l.id === projeto.statusId);
  const aprovado = projeto.aprovacao === 'aprovado';
  const podeEditar = pode.editarProjeto(usuario, projeto);

  const abas: [Aba, string][] = aprovado
    ? [
        ['painel', 'Painel'],
        ['geral', 'Ficha'],
        ['status', 'Status e riscos'],
        ['etapas', 'Etapas e entregáveis'],
        ['cronograma', 'Cronograma'],
        ['registros', 'Atas e documentos'],
        ['custos', 'Custos e horas'],
        ['beneficios', 'Benefícios'],
        ['subprojetos', `Subprojetos${subprojetos.length ? ` (${subprojetos.length})` : ''}`],
        ['historico', 'Histórico'],
      ]
    : [
        ['geral', 'Proposta'],
        ['historico', 'Histórico'],
      ];

  return (
    <>
      <div className="trilha">
        <Link to="/portfolio">Portfólio</Link>
        {programa && (
          <>
            <ChevronRight size={14} />
            <Link to={`/programa/${programa.id}`}>{programa.nome}</Link>
          </>
        )}
        {pai && (
          <>
            <ChevronRight size={14} />
            <Link to={`/projeto/${pai.id}`}>{pai.codigo}</Link>
          </>
        )}
      </div>
      <div className="cabecalho">
        <div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
            <TagPrograma programa={programa} />
            <span className="codigo" style={{ color: 'var(--grey)' }}>
              {projeto.codigo}
            </span>
            {pai && <span className="tag">Subprojeto</span>}
          </div>
          <h1>{projeto.nome}</h1>
          <div className="sub" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>{status?.nome}</span>
            {etapaAtual && aprovado && (
              <span>
                Etapa {etapaAtual.codigo} · {etapaAtual.nome}
              </span>
            )}
            <span className="num">
              {formatarData(projeto.inicioPlanejado)} a {formatarData(projeto.fimPlanejado)}
            </span>
            {aprovado && <Farol valor={base.farol(projeto)} rotulo />}
          </div>
        </div>
      </div>

      <BarraAprovacao base={base} projeto={projeto} />

      <Abas abas={abas} ativa={aba} onChange={setAba} />

      {aba === 'painel' && <AbaPainel base={base} projeto={projeto} />}
      {aba === 'status' && <StatusComDados base={base} projeto={projeto} />}
      {aba === 'registros' && <AbaRegistros base={base} projeto={projeto} />}
      {aba === 'custos' && <AbaCustos base={base} projeto={projeto} />}
      {aba === 'beneficios' && <AbaBeneficios base={base} projeto={projeto} podeEditar={podeEditar} />}
      {aba === 'geral' && <AbaGeral base={base} projeto={projeto} podeEditar={podeEditar || pode.editarProposta(usuario, projeto)} />}
      {aba === 'etapas' && <AbaEtapas base={base} projeto={projeto} />}
      {aba === 'cronograma' && <AbaCronograma base={base} projeto={projeto} podeEditar={podeEditar} />}
      {aba === 'subprojetos' && (
        <div className="card">
          <div className="card-topo">
            <h2>Subprojetos</h2>
            {podeEditar && !pai && (
              <Link className="btn" to={`/novo?pai=${projeto.id}`} style={{ marginLeft: 'auto' }}>
                <Plus size={15} /> Novo subprojeto
              </Link>
            )}
          </div>
          {subprojetos.length ? (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Subprojeto</th>
                  <th>Líder</th>
                  <th>Início</th>
                  <th>Fim</th>
                  <th>Farol</th>
                </tr>
              </thead>
              <tbody>
                {subprojetos.map((s) => (
                  <tr key={s.id} className="clicavel" onClick={() => navigate(`/projeto/${s.id}`)}>
                    <td className="codigo">{s.codigo}</td>
                    <td className="quebra">{s.nome}</td>
                    <td>{nomePessoa(base.pessoas, s.liderId)}</td>
                    <td className="num">{formatarData(s.inicioPlanejado)}</td>
                    <td className="num">{formatarData(s.fimPlanejado)}</td>
                    <td>
                      <Farol valor={base.farol(s)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="vazio">{pai ? 'Subprojetos têm um nível só.' : 'Sem subprojetos.'}</div>
          )}
        </div>
      )}
      {aba === 'historico' && <AbaHistorico base={base} registroId={projeto.id} />}
    </>
  );
}

function BarraAprovacao({ base, projeto }: { base: Base; projeto: Projeto }) {
  const { usuario } = useSessao();
  const [decisao, setDecisao] = useState<'devolver' | 'backlog' | null>(null);
  const [comentario, setComentario] = useState('');
  const alterados = useAlterados(projeto);
  if (projeto.aprovacao === 'aprovado') return null;

  const autor = nomePessoa(base.pessoas, projeto.criadoPor);
  const decidir = async (d: 'aprovar' | 'devolver' | 'backlog') => {
    if (!usuario) return;
    await decidirEntrada(projeto, usuario, d, comentario.trim() || undefined);
    setDecisao(null);
    avisar(d === 'aprovar' ? 'Projeto aprovado' : d === 'devolver' ? 'Proposta devolvida ao líder' : 'Enviado ao backlog');
  };

  return (
    <>
      <div className={`aviso ${projeto.aprovacao === 'devolvido' ? 'erro' : ''}`} style={{ alignItems: 'center' }}>
        <div style={{ flex: 1 }}>
          {projeto.aprovacao === 'pendente' ? (
            <>
              Proposta de {autor} aguardando aprovação do gestor.
              {alterados && (
                <div className="alteracoes-proposta">
                  {alterados.size ? (
                    <>
                      Reenviada após devolução{projeto.fotoDevolucao?.em ? ` de ${formatarData(projeto.fotoDevolucao.em)}` : ''}. Alterado pelo líder:{' '}
                      {[...alterados].map((c) => (
                        <span key={c} className="tag alterado">
                          {ROTULOS_PROPOSTA[c]}
                        </span>
                      ))}
                    </>
                  ) : (
                    <>Reenviada após devolução sem alterações na ficha nem nos KPIs.</>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              Proposta devolvida{projeto.comentarioAprovacao ? `: ${projeto.comentarioAprovacao}` : '.'}
            </>
          )}
        </div>
        {pode.aprovar(usuario) && projeto.aprovacao === 'pendente' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={() => setDecisao('backlog')}>
              Enviar ao backlog
            </button>
            <button className="btn" onClick={() => setDecisao('devolver')}>
              Devolver
            </button>
            <button className="btn prim" onClick={() => decidir('aprovar')}>
              Aprovar
            </button>
          </div>
        )}
        {usuario?.id === projeto.criadoPor && projeto.aprovacao === 'devolvido' && (
          <button className="btn prim" onClick={() => usuario && reenviarProposta(projeto, usuario).then(() => avisar('Proposta reenviada'))}>
            Reenviar para aprovação
          </button>
        )}
      </div>
      {decisao && (
        <Modal
          titulo={decisao === 'devolver' ? 'Devolver proposta' : 'Enviar ao backlog'}
          onFechar={() => setDecisao(null)}
          rodape={
            <>
              <button className="btn" onClick={() => setDecisao(null)}>
                Cancelar
              </button>
              <button className="btn prim" disabled={decisao === 'devolver' && !comentario.trim()} onClick={() => decidir(decisao)}>
                Confirmar
              </button>
            </>
          }
        >
          <label className="campo w12">
            <span>{decisao === 'devolver' ? 'O que o líder precisa ajustar' : 'Comentário (opcional)'}</span>
            <textarea value={comentario} onChange={(e) => setComentario(e.target.value)} autoFocus />
          </label>
        </Modal>
      )}
    </>
  );
}

function paraDados(p: Projeto): DadosProjeto {
  const { id: _i, codigo: _c, aprovacao: _a, criadoPor: _cp, criadoEm: _ce, atualizadoEm: _u, etapaAtualId: _e, ...dados } = p;
  return dados;
}

function AbaGeral({ base, projeto, podeEditar }: { base: Base; projeto: Projeto; podeEditar: boolean }) {
  const { usuario } = useSessao();
  const navigate = useNavigate();
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState<DadosProjeto>(() => paraDados(projeto));
  const [erros, setErros] = useState<ReturnType<typeof validarProjeto>>({});
  const [confirmaExcluir, setConfirmaExcluir] = useState(false);

  const temEtapaAprovada = base.etapasDe(projeto).some((e) => e.situacao === 'aprovada');
  const alterados = useAlterados(projeto);

  const salvar = async () => {
    const e = validarProjeto(valor, base);
    setErros(e);
    if (Object.keys(e).length || !usuario) return;
    const mudouPlano =
      valor.inicioPlanejado !== projeto.inicioPlanejado || valor.fimPlanejado !== projeto.fimPlanejado || valor.porteId !== projeto.porteId;
    // Recalcula as datas das etapas só enquanto nenhuma foi aprovada; depois disso o ajuste é manual.
    await atualizarProjeto({ ...projeto, ...valor }, usuario, mudouPlano && !temEtapaAprovada);
    setEditando(false);
    avisar('Alterações salvas');
  };

  return (
    <div className="card">
      <div className="card-topo">
        <h2>{editando ? 'Editar ficha' : 'Ficha do projeto'}</h2>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          {editando ? (
            <>
              <button className="btn" onClick={() => setEditando(false)}>
                Cancelar
              </button>
              <button className="btn prim" onClick={salvar}>
                Salvar
              </button>
            </>
          ) : (
            podeEditar && (
              <>
                {pode.cancelarOuExcluir(usuario) && (
                  <button className="btn perigo" onClick={() => setConfirmaExcluir(true)}>
                    <Trash2 size={15} strokeWidth={1.6} /> Excluir
                  </button>
                )}
                <button
                  className="btn"
                  onClick={() => {
                    setValor(paraDados(projeto));
                    setEditando(true);
                  }}
                >
                  <Pencil size={15} strokeWidth={1.6} /> Editar
                </button>
              </>
            )
          )}
        </div>
      </div>
      <div className="card-corpo">
        <FormProjeto
          base={base}
          valor={editando ? valor : paraDados(projeto)}
          onChange={setValor}
          somenteLeitura={!editando}
          podeStatus={pode.cancelarOuExcluir(usuario)}
          programaFixo={!!projeto.paiId}
          erros={erros}
          alterados={editando ? undefined : alterados}
        />
        <div className={`secao${!editando && alterados?.has('kpis') ? ' alterado' : ''}`}>
          <div className="rotulo" style={{ marginBottom: 10 }}>
            KPIs do projeto{!editando && alterados?.has('kpis') && <span className="marca-alterado">Alterado</span>}
          </div>
          <KpisDoProjeto base={base} projeto={projeto} podeEditar={podeEditar} />
        </div>
      </div>
      {confirmaExcluir && (
        <Modal
          titulo={`Excluir ${projeto.codigo}?`}
          onFechar={() => setConfirmaExcluir(false)}
          rodape={
            <>
              <button className="btn" onClick={() => setConfirmaExcluir(false)}>
                Cancelar
              </button>
              <button
                className="btn perigo-cheio"
                onClick={async () => {
                  try {
                    if (usuario) await excluirProjeto(projeto, usuario);
                    avisar(`${projeto.codigo} excluído`);
                    navigate('/portfolio');
                  } catch (err) {
                    avisar((err as Error).message);
                    setConfirmaExcluir(false);
                  }
                }}
              >
                Excluir projeto
              </button>
            </>
          }
        >
          Etapas e tarefas do projeto também serão apagadas. Para manter o registro, prefira mudar o status para Cancelado.
        </Modal>
      )}
    </div>
  );
}

function KpisDoProjeto({ base, projeto, podeEditar }: { base: Base; projeto: Projeto; podeEditar: boolean }) {
  const { usuario } = useSessao();
  const kpis = (useTabela<Kpi>('kpis') ?? []).filter((k) => k.projetoId === projeto.id);
  return (
    <EditorKpis
      base={base}
      kpis={kpis}
      codigoProjeto={projeto.codigo}
      inicioPadrao={inicioMedicaoPadrao(base.etapasDe(projeto), projeto.fimPlanejado)}
      somenteLeitura={!podeEditar}
      onSalvar={(k) => usuario && salvar('kpis', { ...k, projetoId: projeto.id }, usuario.id, kpis.some((x) => x.id === k.id) ? 'alterar' : 'criar', k.codigo)}
      onExcluir={(k) => usuario && excluirKpi(k.id, usuario)}
    />
  );
}
