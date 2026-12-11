import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useBase, type Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { atualizarProjeto, decidirEntrada, excluirProjeto, reenviarProposta, type DadosProjeto } from '../../data/acoes';
import { pode } from '../../domain/permissoes';
import { formatarData, nomePessoa } from '../../domain/rules';
import type { Projeto } from '../../domain/types';
import { Abas, avisar, Carregando, Farol, Modal, TagPrograma } from '../../ui/componentes';
import { FormProjeto, validarProjeto } from './FormProjeto';
import { AbaEtapas } from './AbaEtapas';
import { AbaCronograma } from './AbaCronograma';
import { AbaHistorico } from './AbaHistorico';

type Aba = 'geral' | 'etapas' | 'cronograma' | 'subprojetos' | 'historico';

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
  const [aba, setAba] = useState<Aba>('geral');
  const programa = base.programa(projeto.programaId);
  const pai = base.projetos.find((p) => p.id === projeto.paiId);
  const subprojetos = base.projetos.filter((p) => p.paiId === projeto.id);
  const etapaAtual = base.etapas.find((e) => e.id === projeto.etapaAtualId);
  const status = base.lookups.find((l) => l.id === projeto.statusId);
  const aprovado = projeto.aprovacao === 'aprovado';
  const podeEditar = pode.editarProjeto(usuario, projeto);

  const abas: [Aba, string][] = aprovado
    ? [
        ['geral', 'Visão geral'],
        ['etapas', 'Etapas'],
        ['cronograma', 'Cronograma'],
        ['subprojetos', `Subprojetos${subprojetos.length ? ` (${subprojetos.length})` : ''}`],
        ['historico', 'Histórico'],
      ]
    : [
        ['geral', 'Proposta'],
        ['historico', 'Histórico'],
      ];

  return (
    <>
      <div className="topo-trilha" style={{ display: 'flex', gap: 6, alignItems: 'center', color: 'var(--grey)', fontSize: 13, marginBottom: 10 }}>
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
            <>Proposta de {autor} aguardando aprovação do gestor.</>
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
                {pode.aprovar(usuario) && (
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
          podeStatus={pode.aprovar(usuario)}
          programaFixo={!!projeto.paiId}
          erros={erros}
        />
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
                className="btn prim"
                style={{ background: '#c2412a', borderColor: '#c2412a' }}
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
