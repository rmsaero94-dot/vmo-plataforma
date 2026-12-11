// Gráficos de estrutura da carteira: rede programa → projeto → líder, unidade/setor e diretoria.
import type { EChartsOption } from 'echarts';
import type { Base } from '../../data/useBase';
import { nomePessoa } from '../../domain/rules';
import type { Projeto } from '../../domain/types';
import { CORES } from '../../ui/Grafico';

/** Texto escuro sobre cores claras (lima), branco sobre as escuras. */
function corTexto(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.6 ? CORES.escuro : '#FFFFFF';
}

const PALETA = [CORES.verde, CORES.lima, CORES.lastro, '#7FA88E', CORES.limaEsc, CORES.cinza, CORES.verde2];
const corPrograma = (base: Base, p: Projeto) => base.programa(p.programaId)?.cor ?? CORES.cinza;
const curto = (s: string, n = 34) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Rede em três colunas (fluxo): programas à esquerda, projetos no meio, líderes à direita.
 * As ligações levam a cor do programa; passar o mouse destaca só as ligações do nó.
 */
export function redeCarteira(base: Base, projetos: Projeto[], tinta: string): { opcao: EChartsOption; altura: number } {
  const programas = base.programas.filter((pg) => projetos.some((p) => p.programaId === pg.id));
  const ordemPrograma = (p: Projeto) => programas.findIndex((pg) => pg.id === p.programaId);
  const prj = [...projetos].sort((a, b) => ordemPrograma(a) - ordemPrograma(b) || a.codigo.localeCompare(b.codigo));
  const yPrj = new Map(prj.map((p, i) => [p.id, i]));
  // Líder na altura média dos seus projetos: menos cruzamentos.
  const lideres = [...new Set(prj.map((p) => p.liderId).filter(Boolean) as string[])]
    .map((id) => {
      const seus = prj.filter((p) => p.liderId === id);
      return { id, n: seus.length, y: seus.reduce((a, p) => a + yPrj.get(p.id)!, 0) / seus.length };
    })
    .sort((a, b) => a.y - b.y);
  const nome = (id?: string) => nomePessoa(base.pessoas, id) || '—';

  const nos = [
    ...programas.map((pg) => ({ name: `pg:${pg.id}`, rotulo: pg.nome, depth: 0, itemStyle: { color: pg.cor }, label: { fontSize: 13, fontWeight: 700, position: 'left' as const } })),
    ...prj.map((p) => ({ name: `pj:${p.id}`, rotulo: p.codigo, dica: `<b>${p.codigo}</b> ${curto(p.nome, 60)}<br/>Líder: ${nome(p.liderId)}`, depth: 1, itemStyle: { color: corPrograma(base, p) }, label: { fontSize: 10 } })),
    ...lideres.map((l) => ({ name: `ld:${l.id}`, rotulo: `${nome(l.id)} · ${l.n}`, depth: 2, itemStyle: { color: CORES.escuro, borderColor: CORES.lima, borderWidth: 1 }, label: { fontWeight: 600 } })),
  ];
  const liga = (de: string, para: string, p: Projeto) => ({ source: de, target: para, value: 1, lineStyle: { color: corPrograma(base, p) } });
  const ligacoes = [
    ...prj.filter((p) => p.programaId).map((p) => liga(`pg:${p.programaId}`, `pj:${p.id}`, p)),
    ...prj.filter((p) => p.liderId).map((p) => liga(`pj:${p.id}`, `ld:${p.liderId}`, p)),
  ];

  return {
    altura: Math.max(320, prj.length * 19 + 40),
    opcao: {
      tooltip: {
        trigger: 'item',
        confine: true,
        formatter: (p) => {
          const d = p as unknown as { dataType: string; data: { rotulo?: string; dica?: string; source?: string; target?: string } };
          if (d.dataType === 'edge') return '';
          return d.data.dica ?? d.data.rotulo ?? '';
        },
      },
      series: [
        {
          type: 'sankey', left: 70, right: 150, top: 8, bottom: 8, nodeWidth: 10, nodeGap: 6, layoutIterations: 0, draggable: false,
          data: nos, links: ligacoes,
          label: { color: tinta, fontSize: 11, formatter: (p) => (p.data as { rotulo: string }).rotulo },
          lineStyle: { opacity: 0.38, curveness: 0.5 },
          itemStyle: { borderRadius: 3 },
          emphasis: { focus: 'adjacency', lineStyle: { opacity: 0.75 } },
        },
      ],
    },
  };
}

/** Anel duplo: unidade no centro, setores por fora (cada setor dentro da sua unidade). */
export function unidadeSetor(base: Base, projetos: Projeto[]): EChartsOption {
  const unidades = [...base.lista('unidade'), { id: '', nome: 'Sem unidade' }];
  const setores = [...base.lista('setor'), { id: '', nome: 'Sem setor' }];
  const presentes = unidades.filter((u) => projetos.some((p) => (p.unidadeId ?? '') === u.id));
  const data = presentes.map((u, i) => {
    const daUnidade = projetos.filter((p) => (p.unidadeId ?? '') === u.id);
    const cor = u.id ? PALETA[i % PALETA.length] : CORES.cinza;
    const texto = corTexto(cor);
    return {
      name: u.nome,
      itemStyle: { color: cor },
      label: { color: texto },
      children: setores
        .map((s) => ({ name: s.nome, value: daUnidade.filter((p) => (p.setorId ?? '') === s.id).length }))
        .filter((s) => s.value)
        .map((s) => ({ ...s, itemStyle: { color: cor, opacity: 0.7 }, label: { color: texto } })),
    };
  });
  return {
    tooltip: { trigger: 'item', formatter: (p) => {
      const d = p as unknown as { treePathInfo: { name: string }[]; value: number };
      return `${d.treePathInfo.slice(1).map((t) => t.name).join(' › ')}: <b>${d.value}</b>`;
    } },
    series: [
      {
        type: 'sunburst', radius: ['14%', '94%'], sort: undefined, nodeClick: false,
        itemStyle: { borderColor: 'transparent', borderWidth: 2, borderRadius: 4 },
        emphasis: { focus: 'ancestor' },
        levels: [
          {},
          { r0: '14%', r: '48%', label: { rotate: 'tangential', fontSize: 11, fontWeight: 600, minAngle: 30, formatter: (p) => curto(p.name, 14) } },
          { r0: '48%', r: '94%', label: { rotate: 'radial', fontSize: 10, minAngle: 9, formatter: (p) => curto(p.name, 15) } },
        ],
        data,
      },
    ],
  };
}

/**
 * Mapa de blocos: um bloco por diretoria (pela diretoria do sponsor), com os projetos dentro,
 * na cor do programa. Sponsor sem diretoria cadastrada aparece pelo próprio nome.
 */
export function porDiretoria(base: Base, projetos: Projeto[]): EChartsOption {
  const grupo = (p: Projeto) => {
    const sp = base.pessoa(p.sponsorId);
    if (!sp) return 'Sem sponsor';
    return base.lista('diretoria').find((d) => d.id === sp.diretoriaId)?.nome ?? sp.nome;
  };
  const grupos = new Map<string, Projeto[]>();
  projetos.forEach((p) => grupos.set(grupo(p), [...(grupos.get(grupo(p)) ?? []), p]));
  const data = [...grupos.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([nome, ps]) => ({
      name: `${nome} · ${ps.length}`,
      value: ps.length,
      children: ps.map((p) => {
        const cor = p.programaId ? corPrograma(base, p) : CORES.cinza;
        return { name: p.codigo, value: 1, itemStyle: { color: cor }, label: { color: corTexto(cor) }, nome: p.nome };
      }),
    }));
  return {
    tooltip: {
      formatter: (p) => {
        const d = (p as unknown as { data: { nome?: string; name: string; value: number } }).data;
        return d.nome ? `<b>${d.name}</b> ${curto(d.nome, 60)}` : `${d.name.split(' · ')[0]}: <b>${d.value}</b> projeto(s)`;
      },
    },
    series: [
      {
        type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, left: 0, right: 0, top: 0, bottom: 0,
        label: { fontSize: 10 },
        upperLabel: { show: true, height: 22, color: '#FFFFFF', fontWeight: 600, fontSize: 11 },
        levels: [
          { itemStyle: { gapWidth: 4, borderColor: 'transparent' } },
          { itemStyle: { borderColor: CORES.escuro, borderWidth: 2, gapWidth: 2, borderRadius: 4 }, upperLabel: { show: true } },
          { itemStyle: { borderWidth: 0, gapWidth: 2, borderRadius: 3 } },
        ],
        data,
      },
    ],
  };
}
