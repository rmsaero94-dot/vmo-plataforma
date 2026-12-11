// Gráficos dos relatórios (ECharts). Funções pequenas e reaproveitáveis; os dados vêm prontos de montar.ts.
import type { EChartsOption } from 'echarts';
import { CORES, eixos } from '../../ui/Grafico';
import type { Farol } from '../../domain/rules';

export interface GraficoRelatorio {
  titulo: string;
  opcao: EChartsOption;
  /** Ocupa a largura toda. */
  largo?: boolean;
  /** Sem dados: mostra só a mensagem. */
  vazio?: string;
}

export const COR_FAROL: Record<Farol, string> = { verde: CORES.ok, amarelo: CORES.warn, vermelho: CORES.bad, cinza: CORES.cinza };
const pctFmt = (v: number) => `${Math.round(v * 100)}%`;
const moeda = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : Math.abs(v) >= 1e3 ? `${Math.round(v / 1e3)} mil` : String(Math.round(v)));

/** Rosca com total no centro. */
export function rosca(dados: { nome: string; valor: number; cor: string }[]): EChartsOption {
  const { tinta } = eixos();
  const total = dados.reduce((a, d) => a + d.valor, 0);
  return {
    tooltip: { trigger: 'item' },
    legend: { bottom: 0, textStyle: { color: tinta }, itemWidth: 10, itemHeight: 10 },
    series: [
      {
        type: 'pie', radius: ['50%', '74%'], center: ['50%', '44%'], emphasis: { scale: false },
        label: { show: true, position: 'center', formatter: () => String(total), fontSize: 22, fontWeight: 700, color: tinta },
        itemStyle: { borderColor: 'transparent', borderWidth: 2 },
        data: dados.filter((d) => d.valor).map((d) => ({ name: d.nome, value: d.valor, itemStyle: { color: d.cor } })),
      },
    ],
  };
}

/** Barras agrupadas ou empilhadas por categoria. */
export function barras(categorias: string[], series: { nome: string; valores: (number | null)[]; cor: string | ((i: number) => string) }[], opc: { empilhar?: boolean; formato?: 'pct' | 'moeda' | 'num'; horizontal?: boolean } = {}): EChartsOption {
  const { grid, eixo, tinta } = eixos();
  const fmt = opc.formato === 'pct' ? pctFmt : opc.formato === 'moeda' ? moeda : (v: number) => v.toLocaleString('pt-BR');
  const cat = { type: 'category' as const, data: categorias, ...eixo, splitLine: { show: false }, axisLabel: { ...eixo.axisLabel, interval: 0, hideOverlap: true } };
  const val = { type: 'value' as const, ...eixo, axisLabel: { ...eixo.axisLabel, formatter: fmt } };
  return {
    grid: { ...grid, top: series.length > 1 ? 34 : 16 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v) => (typeof v === 'number' ? fmt(v) : '—') },
    legend: { show: series.length > 1, right: 0, top: 0, textStyle: { color: tinta }, itemWidth: 10, itemHeight: 10 },
    xAxis: opc.horizontal ? val : cat,
    yAxis: opc.horizontal ? { ...cat, inverse: true } : val,
    series: series.map((s) => ({
      type: 'bar', name: s.nome, stack: opc.empilhar ? 'total' : undefined, barMaxWidth: 18,
      // Cor da série (legenda); cores por item sobrepõem quando variam.
      itemStyle: { color: typeof s.cor === 'function' ? (s.valores.length ? s.cor(0) : CORES.cinza) : s.cor },
      data: s.valores.map((v, i) => ({ value: v, itemStyle: { color: typeof s.cor === 'function' ? s.cor(i) : s.cor, borderRadius: opc.horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0] } })),
    })),
  };
}

/** Benefício no mês (barras) e acumulado (linha) contra a meta. */
export function beneficioAcumulado(rotulos: string[], noMes: (number | null)[], acumulado: (number | null)[], meta: number): EChartsOption {
  const { grid, eixo, tinta } = eixos();
  return {
    grid: { ...grid, top: 34 },
    tooltip: { trigger: 'axis', valueFormatter: (v) => (typeof v === 'number' ? `R$ ${moeda(v)}` : '—') },
    legend: { right: 0, top: 0, textStyle: { color: tinta }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: rotulos, ...eixo, splitLine: { show: false } },
    yAxis: { type: 'value', ...eixo, axisLabel: { ...eixo.axisLabel, formatter: moeda } },
    series: [
      { type: 'bar', name: 'No mês', data: noMes, barMaxWidth: 18, itemStyle: { color: CORES.lima, borderRadius: [3, 3, 0, 0] } },
      {
        type: 'line', name: 'Acumulado', data: acumulado, smooth: true, symbolSize: 6, itemStyle: { color: CORES.verde }, connectNulls: true,
        markLine: meta ? { symbol: 'none', label: { formatter: 'Meta', color: tinta }, lineStyle: { color: CORES.ok, type: 'dashed' }, data: [{ yAxis: meta }] } : undefined,
      },
    ],
  };
}

/** Curva S: previsto x realizado. */
export function curva(rotulos: string[], previsto: number[], realizado: (number | null)[]): EChartsOption {
  const { grid, eixo, tinta } = eixos();
  return {
    grid: { ...grid, top: 34 },
    tooltip: { trigger: 'axis', valueFormatter: (v) => (typeof v === 'number' ? pctFmt(v) : '—') },
    legend: { right: 0, top: 0, textStyle: { color: tinta }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: rotulos, boundaryGap: false, ...eixo, splitLine: { show: false } },
    yAxis: { type: 'value', max: 1, ...eixo, axisLabel: { ...eixo.axisLabel, formatter: pctFmt } },
    series: [
      { type: 'line', name: 'Previsto', data: previsto, smooth: true, showSymbol: false, lineStyle: { color: CORES.cinza, width: 2, type: 'dashed' }, itemStyle: { color: CORES.cinza } },
      { type: 'line', name: 'Realizado', data: realizado, smooth: true, showSymbol: false, lineStyle: { color: CORES.verde, width: 3 }, itemStyle: { color: CORES.verde }, areaStyle: { color: 'rgba(21,125,60,0.12)' } },
    ],
  };
}
