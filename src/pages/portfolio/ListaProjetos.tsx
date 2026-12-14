import { useSessao } from '../../session/sessao';
import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search } from 'lucide-react';
import type { Base } from '../../data/useBase';
import { useIndicadores } from '../../data/useIndicadores';
import { BarraAvanco } from '../../ui/componentes';
import type { Projeto, StatusCategoria } from '../../domain/types';
import { formatarData, nomePessoa } from '../../domain/rules';
import { Farol, TagPrograma } from '../../ui/componentes';
import { Gantt } from '../../ui/Gantt';
import type { LinhaGantt } from '../../ui/GanttView';

type Filtro = 'todos' | StatusCategoria;
const FILTROS: [Filtro, string][] = [
  ['ativo', 'Em execução'],
  ['backlog', 'Backlog'],
  ['finalizado', 'Finalizados'],
  ['todos', 'Todos'],
];

interface Props {
  base: Base;
  programaId?: string;
  /** Na visão por programa não faz sentido agrupar. */
  agrupar?: boolean;
}

const MEUS = '__meus';

export function ListaProjetos({ base, programaId, agrupar = true }: Props) {
  const navigate = useNavigate();
  const ind = useIndicadores(base);
  const [filtro, setFiltro] = useState<Filtro>('ativo');
  const [busca, setBusca] = useState('');
  const { usuario } = useSessao();
  // Abre nos projetos da própria pessoa (líder, time ou sponsor); "Todos os líderes" mostra a carteira inteira.
  const [liderId, setLiderId] = useState(MEUS);
  const [visao, setVisao] = useState<'lista' | 'gantt'>('lista');

  const { raizes, filhos } = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const passa = (p: Projeto) =>
      (!programaId || p.programaId === programaId) &&
      (filtro === 'todos' || base.categoria(p) === filtro) &&
      (!liderId ||
        (liderId === MEUS ? !!usuario && (p.liderId === usuario.id || p.sponsorId === usuario.id || p.equipe.some((m) => m.pessoaId === usuario.id)) : p.liderId === liderId)) &&
      (!termo || `${p.codigo} ${p.nome}`.toLowerCase().includes(termo));
    const visiveis = base.projetos.filter((p) => p.aprovacao === 'aprovado' && passa(p));
    const ids = new Set(visiveis.map((p) => p.id));
    const filhos = new Map<string, Projeto[]>();
    visiveis.filter((p) => p.paiId && ids.has(p.paiId)).forEach((p) => filhos.set(p.paiId!, [...(filhos.get(p.paiId!) ?? []), p]));
    return { raizes: visiveis.filter((p) => !p.paiId || !ids.has(p.paiId)), filhos };
  }, [base, programaId, filtro, busca, liderId, usuario]);

  const grupos = agrupar
    ? [...base.programas.map((g) => ({ id: g.id, nome: g.nome, itens: raizes.filter((p) => p.programaId === g.id) })), { id: '', nome: 'Sem programa', itens: raizes.filter((p) => !p.programaId) }]
    : [{ id: programaId ?? '', nome: '', itens: raizes }];

  const lideres = base.pessoas.filter((p) => p.perfil !== 'sponsor' && p.ativo);

  const linha = (p: Projeto, sub = false) => {
    const etapaAtual = base.etapas.find((e) => e.id === p.etapaAtualId);
    const porte = base.portes.find((x) => x.id === p.porteId);
    const status = base.lookups.find((l) => l.id === p.statusId);
    return (
      <tr key={p.id} className={`clicavel ${sub ? 'sub' : ''}`} onClick={() => navigate(`/projeto/${p.id}`)}>
        <td className="codigo">{p.codigo}</td>
        <td className="quebra">{p.nome}</td>
        <td>{nomePessoa(base.pessoas, p.liderId)}</td>
        <td>{nomePessoa(base.pessoas, p.sponsorId)}</td>
        <td>{porte?.codigo}</td>
        <td title={etapaAtual?.nome}>{etapaAtual?.codigo ?? ''}</td>
        <td className="num">{formatarData(p.inicioPlanejado)}</td>
        <td className="num">{formatarData(p.fimPlanejado)}</td>
        <td>{status?.nome}</td>
        <td style={{ minWidth: 110 }}>{ind && ind.resumo(p).tarefasTotal ? <BarraAvanco valor={ind.resumo(p).avancoReal} /> : <span className="fraco">—</span>}</td>
        <td>
          <Farol valor={base.farol(p)} />
        </td>
      </tr>
    );
  };

  const linhasGantt: LinhaGantt[] = grupos.flatMap((g) => {
    if (!g.itens.length) return [];
    const todos = g.itens.flatMap((p) => [p, ...(filhos.get(p.id) ?? [])]);
    const classe = (p: Projeto) => {
      const cat = base.categoria(p);
      if (cat === 'backlog') return 'p-backlog';
      if (cat === 'finalizado') return 'p-fim';
      return `p-${base.programa(p.programaId)?.logo ?? ''}`;
    };
    const barras: LinhaGantt[] = todos.map((p) => ({
      id: p.id,
      texto: `${p.codigo} ${p.nome}`,
      inicio: p.inicioPlanejado,
      fim: p.fimPlanejado,
      paiId: p.paiId,
      classe: classe(p),
    }));
    // Sem linha de resumo do programa: a cor da barra já identifica o programa.
    return barras;
  });

  const total = raizes.length + [...filhos.values()].reduce((a, l) => a + l.length, 0);

  return (
    <>
      <div className="filtros" style={{ marginBottom: 14 }}>
        <div className="segmentado">
          {FILTROS.map(([id, r]) => (
            <button key={id} className={filtro === id ? 'ativa' : ''} onClick={() => setFiltro(id)}>
              {r}
            </button>
          ))}
        </div>
        <label style={{ position: 'relative' }}>
          <Search size={15} strokeWidth={1.6} style={{ position: 'absolute', left: 9, top: 10, color: 'var(--grey)' }} />
          <input placeholder="Buscar código ou nome" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ paddingLeft: 30, width: 240 }} />
        </label>
        <select value={liderId} onChange={(e) => setLiderId(e.target.value)} aria-label="Líder">
          <option value={MEUS}>Meus projetos</option>
          <option value="">Todos os líderes</option>
          {lideres.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
        <span style={{ color: 'var(--grey)', fontSize: 13 }}>{total} projetos</span>
        <div className="segmentado" style={{ marginLeft: 'auto' }}>
          <button className={visao === 'lista' ? 'ativa' : ''} onClick={() => setVisao('lista')}>
            Lista
          </button>
          <button className={visao === 'gantt' ? 'ativa' : ''} onClick={() => setVisao('gantt')}>
            Gantt
          </button>
        </div>
      </div>

      {visao === 'gantt' ? (
        <Gantt linhas={linhasGantt} onAbrir={(id) => !id.startsWith('g-') && navigate(`/projeto/${id}`)} />
      ) : (
        <div className="card tabela-wrap">
          <table className="tabela compacta">
            <thead>
              <tr>
                <th>Código</th>
                <th>Projeto</th>
                <th>Líder</th>
                <th>Sponsor</th>
                <th>Porte</th>
                <th>Etapa</th>
                <th>Início</th>
                <th>Fim</th>
                <th>Status</th>
                <th>% concluído</th>
                <th>Farol</th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) =>
                g.itens.length ? (
                  <Fragment key={g.id || 'sem'}>
                    {agrupar && (
                      <tr className="grupo">
                        <td colSpan={11}>
                          <TagPrograma programa={base.programa(g.id)} /> <span style={{ marginLeft: 6, color: 'var(--grey)', fontWeight: 400 }}>{g.itens.length}</span>
                        </td>
                      </tr>
                    )}
                    {g.itens.map((p) => (
                      <Fragment key={p.id}>
                        {linha(p)}
                        {(filhos.get(p.id) ?? []).map((s) => linha(s, true))}
                      </Fragment>
                    ))}
                  </Fragment>
                ) : null,
              )}
              {total === 0 && (
                <tr>
                  <td colSpan={11} className="vazio">
                    Nenhum projeto neste filtro.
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
