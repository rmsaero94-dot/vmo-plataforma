import { Link, useNavigate } from 'react-router';
import { useIndicadores } from '../data/useIndicadores';
import { usePendencias } from '../data/usePendencias';
import { linkPendencia } from '../ui/Sino';
import { useBase } from '../data/useBase';
import { useSessao } from '../session/sessao';
import { formatarData, nomePessoa } from '../domain/rules';
import type { Projeto } from '../domain/types';
import { Carregando, Farol, TagPrograma } from '../ui/componentes';

export function MinhaMesa() {
  const base = useBase();
  const { usuario } = useSessao();
  const navigate = useNavigate();
  const ind = useIndicadores(base);
  const pend = usePendencias(base, ind, usuario);
  if (!base || !usuario) return <Carregando />;

  const gestor = usuario.perfil === 'gestor';
  const meus = base.projetos.filter((p) =>
    gestor ? p.aprovacao === 'aprovado' : usuario.perfil === 'sponsor' ? p.sponsorId === usuario.id : p.liderId === usuario.id || p.equipe.some((m) => m.pessoaId === usuario.id),
  );
  const ativos = meus.filter((p) => p.aprovacao === 'aprovado' && base.categoria(p) === 'ativo');
  const criticos = ativos.filter((p) => base.farol(p) === 'vermelho');
  const atencao = ativos.filter((p) => base.farol(p) === 'amarelo');
  const propostas = base.projetos.filter((p) => p.aprovacao !== 'aprovado' && (gestor ? p.aprovacao === 'pendente' : p.criadoPor === usuario.id));
  const gatesAguardando = base.etapasProjeto.filter(
    (ep) => ep.situacao === 'aguardando_aprovacao' && (gestor || meus.some((p) => p.id === ep.projetoId)),
  );

  const tabela = (lista: Projeto[], vazio: string) => (
    <table className="tabela">
      <tbody>
        {lista.map((p) => (
          <tr key={p.id} className="clicavel" onClick={() => navigate(`/projeto/${p.id}`)}>
            <td style={{ width: 90 }}>
              <TagPrograma programa={base.programa(p.programaId)} />
            </td>
            <td className="codigo" style={{ width: 80 }}>
              {p.codigo}
            </td>
            <td className="quebra">{p.nome}</td>
            <td style={{ color: 'var(--grey)' }}>{nomePessoa(base.pessoas, p.liderId)}</td>
            <td className="num" style={{ width: 100 }}>
              {formatarData(p.fimPlanejado)}
            </td>
            <td style={{ width: 40 }}>
              {p.aprovacao === 'aprovado' ? <Farol valor={base.farol(p)} /> : <span className="tag alerta">{p.aprovacao === 'pendente' ? 'Pendente' : 'Devolvido'}</span>}
            </td>
          </tr>
        ))}
        {!lista.length && (
          <tr>
            <td className="vazio">{vazio}</td>
          </tr>
        )}
      </tbody>
    </table>
  );

  const comGate = [...new Set(gatesAguardando.map((g) => g.projetoId))]
    .map((id) => base.projetos.find((p) => p.id === id))
    .filter(Boolean) as Projeto[];

  const decisao = [...propostas, ...(gestor ? comGate : [])];
  const segunda = gestor ? [...criticos, ...atencao] : ativos;

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Minha mesa</h1>
        </div>
      </div>
      {usuario.perfil !== 'sponsor' && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-topo">
            <h2>
              Pendências <Total n={pend.length} />
            </h2>
          </div>
          <div className="sino-lista" style={{ maxHeight: 'none' }}>
            {pend.map((p) => (
              <Link key={p.id} to={linkPendencia(p)} className={`pendencia ${p.gravidade}`}>
                <span className="marca" />
                <span>
                  <b>{p.texto}</b>
                  {p.detalhe && <small>{p.detalhe}</small>}
                </span>
              </Link>
            ))}
            {!pend.length && <div className="vazio">Nada pendente.</div>}
          </div>
        </div>
      )}
      {usuario.perfil === 'sponsor' ? (
        <div className="card">
          <div className="card-topo">
            <h2>
              Projetos que patrocino <Total n={meus.length} />
            </h2>
          </div>
          {tabela(meus, 'Nenhum projeto patrocinado.')}
        </div>
      ) : (
        <div className="grade c2">
          <div className="card">
            <div className="card-topo">
              <h2>
                {gestor ? 'Pedem decisão' : 'Minhas propostas'} <Total n={decisao.length} />
              </h2>
            </div>
            {tabela(decisao, gestor ? 'Nada aguardando aprovação.' : 'Nenhuma proposta em análise.')}
          </div>
          <div className="card">
            <div className="card-topo">
              <h2>
                {gestor ? 'Críticos e em atenção' : 'Meus projetos'} <Total n={segunda.length} />
              </h2>
            </div>
            {tabela(segunda, gestor ? 'Nenhum projeto fora do prazo.' : 'Nenhum projeto em execução.')}
          </div>
        </div>
      )}
    </>
  );
}

/** Total ao lado do título do quadro. */
function Total({ n }: { n: number }) {
  return <span className="total-titulo">{n}</span>;
}
