import { useNavigate } from 'react-router';
import { useBase } from '../data/useBase';
import { useSessao } from '../session/sessao';
import { pode } from '../domain/permissoes';
import { formatarData, nomePessoa } from '../domain/rules';
import { Carregando, TagPrograma } from '../ui/componentes';
import { useTabela } from '../data/store';
import { camposAlterados } from '../domain/proposta';
import type { Kpi, Projeto } from '../domain/types';

export function Aprovacoes() {
  const base = useBase();
  const { usuario } = useSessao();
  const navigate = useNavigate();
  const kpis = useTabela<Kpi>('kpis');
  if (!base || !kpis) return <Carregando />;
  const situacao = (p: Projeto) => {
    if (!p.fotoDevolucao) return 'Nova';
    const n = camposAlterados(p.fotoDevolucao, p, kpis).length;
    return n ? `Reenviada · ${n} ${n === 1 ? 'campo alterado' : 'campos alterados'}` : 'Reenviada sem alterações';
  };
  if (!pode.aprovar(usuario)) return <div className="vazio">Acesso restrito ao gestor.</div>;

  const propostas = base.projetos.filter((p) => p.aprovacao === 'pendente');
  const gates = base.etapasProjeto
    .filter((ep) => ep.situacao === 'aguardando_aprovacao')
    .map((ep) => ({ ep, projeto: base.projetos.find((p) => p.id === ep.projetoId), etapa: base.etapas.find((e) => e.id === ep.etapaId) }))
    .filter((x) => x.projeto && x.etapa);

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Aprovações</h1>
        </div>
      </div>
      <div className="grade" style={{ gap: 20 }}>
        <div className="card tabela-wrap">
          <div className="card-topo">
            <h2>Projetos propostos</h2>
            <span className="tag">{propostas.length}</span>
          </div>
          <table className="tabela">
            <thead>
              <tr>
                <th>Programa</th>
                <th>Código</th>
                <th>Projeto</th>
                <th>Proposto por</th>
                <th>Em</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {propostas.map((p) => (
                <tr key={p.id} className="clicavel" onClick={() => navigate(`/projeto/${p.id}`)}>
                  <td>
                    <TagPrograma programa={base.programa(p.programaId)} />
                  </td>
                  <td className="codigo">{p.codigo}</td>
                  <td className="quebra">{p.nome}</td>
                  <td>{nomePessoa(base.pessoas, p.criadoPor)}</td>
                  <td className="num">{formatarData(p.criadoEm.slice(0, 10))}</td>
                  <td className={p.fotoDevolucao ? 'destaque-alterado' : ''}>{situacao(p)}</td>
                </tr>
              ))}
              {!propostas.length && (
                <tr>
                  <td colSpan={6} className="vazio">
                    Nenhuma proposta aguardando.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="card tabela-wrap">
          <div className="card-topo">
            <h2>Gates aguardando</h2>
            <span className="tag">{gates.length}</span>
          </div>
          <table className="tabela">
            <thead>
              <tr>
                <th>Código</th>
                <th>Projeto</th>
                <th>Etapa</th>
                <th>Líder</th>
                <th>Comentário do líder</th>
              </tr>
            </thead>
            <tbody>
              {gates.map(({ ep, projeto, etapa }) => (
                <tr key={ep.id} className="clicavel" onClick={() => navigate(`/projeto/${projeto!.id}`)}>
                  <td className="codigo">{projeto!.codigo}</td>
                  <td className="quebra">{projeto!.nome}</td>
                  <td>
                    {etapa!.codigo} · {etapa!.nome}
                  </td>
                  <td>{nomePessoa(base.pessoas, projeto!.liderId)}</td>
                  <td className="quebra" style={{ color: 'var(--grey)' }}>{ep.comentario}</td>
                </tr>
              ))}
              {!gates.length && (
                <tr>
                  <td colSpan={5} className="vazio">
                    Nenhum gate aguardando.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
