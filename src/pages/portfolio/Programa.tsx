import { Link, useParams } from 'react-router';
import { Plus } from 'lucide-react';
import { useBase } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { pode } from '../../domain/permissoes';
import { Carregando, LOGOS } from '../../ui/componentes';
import { ListaProjetos } from './ListaProjetos';

export function Programa() {
  const { id } = useParams();
  const base = useBase();
  const { usuario } = useSessao();
  if (!base) return <Carregando />;
  const programa = base.programa(id);
  if (!programa) return <div className="vazio">Programa não encontrado.</div>;

  const doPrograma = base.projetos.filter((p) => p.programaId === programa.id && p.aprovacao === 'aprovado');
  const ativos = doPrograma.filter((p) => base.categoria(p) === 'ativo');
  const kpis: [string, number][] = [
    ['Em execução', ativos.length],
    ['Em atenção ou críticos', ativos.filter((p) => ['amarelo', 'vermelho'].includes(base.farol(p))).length],
    ['Finalizados', doPrograma.filter((p) => base.categoria(p) === 'finalizado').length],
    ['Backlog', doPrograma.filter((p) => base.categoria(p) === 'backlog').length],
  ];

  return (
    <>
      <section className="faixa">
        {programa.logo ? <img src={LOGOS[programa.logo]} alt={programa.nome} /> : <h1>{programa.nome}</h1>}
        <div style={{ color: 'var(--muted)' }}>{programa.descricao}</div>
        <div className="kpis">
          {kpis.map(([r, v]) => (
            <div key={r} className="kpi">
              <b className="num">{v}</b>
              <span>{r}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="cabecalho">
        <h2>Projetos</h2>
        <div className="acoes">
          {pode.criarProjeto(usuario) && (
            <Link className="btn prim" to={`/novo?programa=${programa.id}`}>
              <Plus size={16} strokeWidth={1.8} /> Novo projeto
            </Link>
          )}
        </div>
      </div>
      <ListaProjetos base={base} programaId={programa.id} agrupar={false} />
    </>
  );
}
