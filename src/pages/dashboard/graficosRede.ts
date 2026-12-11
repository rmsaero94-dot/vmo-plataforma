// Gráficos de estrutura da carteira: unidade/setor e diretoria (a rede fica em RedeProgramas.tsx).
import type { EChartsOption } from 'echarts';
import type { Base } from '../../data/useBase';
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
