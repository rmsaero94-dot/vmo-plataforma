import { lazy, Suspense } from 'react';
import type { EChartsOption } from 'echarts';

// ECharts carrega só nas telas com gráfico.
const GraficoEcharts = lazy(() => import('./GraficoEcharts'));

export function Grafico({ opcao, altura = 260 }: { opcao: EChartsOption; altura?: number }) {
  return (
    <Suspense fallback={<div style={{ height: altura }} />}>
      <GraficoEcharts opcao={opcao} altura={altura} />
    </Suspense>
  );
}

/** Cores dos gráficos (paleta VMO). */
export const CORES = {
  verde: '#157D3C',
  verde2: '#2E9A55',
  lima: '#C6E83C',
  limaEsc: '#A9C92B',
  lastro: '#5A6B62',
  ok: '#2E9A55',
  warn: '#F2B33D',
  bad: '#FF6B4A',
  cinza: '#B8C6BF',
  escuro: '#0B1712',
};

/** Eixos e grade com as cores do tema atual. */
export function eixos() {
  const css = getComputedStyle(document.documentElement);
  const linha = css.getPropertyValue('--line').trim();
  const texto = css.getPropertyValue('--grey').trim();
  return {
    tinta: css.getPropertyValue('--ink').trim(),
    grid: { left: 8, right: 12, top: 24, bottom: 8, containLabel: true },
    eixo: { axisLine: { lineStyle: { color: linha } }, axisTick: { show: false }, axisLabel: { color: texto, formatter: (v: string | number) => (typeof v === 'number' ? v.toLocaleString('pt-BR') : v) }, splitLine: { lineStyle: { color: linha, type: 'dashed' as const } } },
  };
}
