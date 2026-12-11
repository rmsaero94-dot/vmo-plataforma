import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Plus } from 'lucide-react';
import { useBase } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { pode } from '../../domain/permissoes';
import { Carregando, LOGOS } from '../../ui/componentes';
import { ListaProjetos } from './ListaProjetos';
import { useIndicadores } from '../../data/useIndicadores';
import { Carteira } from '../dashboard/Carteira';
import { Analitico } from '../dashboard/Analitico';

export function Programa() {
  const { id } = useParams();
  const base = useBase();
  const { usuario } = useSessao();
  const ind = useIndicadores(base);
  const [visao, setVisao] = useState<'painel' | 'analitico' | 'projetos'>('painel');
  if (!base || !ind) return <Carregando />;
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
        <div className="segmentado">
          {(
            [
              ['painel', 'Painel'],
              ['analitico', 'Analítico'],
              ['projetos', 'Projetos'],
            ] as const
          ).map(([v, r]) => (
            <button key={v} className={visao === v ? 'ativa' : ''} onClick={() => setVisao(v)}>
              {r}
            </button>
          ))}
        </div>
        <div className="acoes">
          {pode.criarProjeto(usuario) && (
            <Link className="btn prim" to={`/novo?programa=${programa.id}`}>
              <Plus size={16} strokeWidth={1.8} /> Novo projeto
            </Link>
          )}
        </div>
      </div>
      {visao === 'painel' && <Carteira base={base} ind={ind} projetos={doPrograma} programa={programa} />}
      {visao === 'analitico' && <Analitico base={base} ind={ind} projetos={doPrograma} />}
      {visao === 'projetos' && <ListaProjetos base={base} programaId={programa.id} agrupar={false} />}
    </>
  );
}
