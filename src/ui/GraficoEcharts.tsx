import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, GaugeChart, LineChart, PieChart, SankeyChart, SunburstChart, TreemapChart } from 'echarts/charts';
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import type { EChartsOption } from 'echarts';
import { useTema } from '../session/tema';

echarts.use([BarChart, GaugeChart, LineChart, PieChart, SankeyChart, SunburstChart, TreemapChart, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, SVGRenderer]);

export default function GraficoEcharts({ opcao, altura }: { opcao: EChartsOption; altura: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const grafico = useRef<echarts.ECharts | null>(null);
  const ultima = useRef('');
  const { tema } = useTema();

  // Uma instância por tema; troca de tema recria (cores vêm das variáveis CSS).
  useEffect(() => {
    if (!ref.current) return;
    const g = echarts.init(ref.current, undefined, { renderer: 'svg' });
    grafico.current = g;
    ultima.current = '';
    const obs = new ResizeObserver(() => g.resize());
    obs.observe(ref.current);
    // Ctrl+P sem o botão Imprimir: redimensiona na hora, já com a largura da folha.
    const antesImprimir = () => g.resize();
    window.addEventListener('beforeprint', antesImprimir);
    return () => {
      window.removeEventListener('beforeprint', antesImprimir);
      obs.disconnect();
      g.dispose();
      grafico.current = null;
    };
  }, [tema]);

  // Só redesenha quando o conteúdo do gráfico muda de fato (evita piscar a cada leitura da base).
  useEffect(() => {
    const g = grafico.current;
    if (!g) return;
    const chave = JSON.stringify(opcao);
    if (chave === ultima.current) return;
    ultima.current = chave;
    const css = getComputedStyle(document.documentElement);
    const cor = (v: string) => css.getPropertyValue(v).trim();
    g.setOption(
      {
        backgroundColor: 'transparent',
        textStyle: { fontFamily: cor('--font'), color: cor('--grey') },
        ...opcao,
        tooltip: { backgroundColor: cor('--superficie'), borderColor: cor('--line'), textStyle: { color: cor('--ink') }, ...(opcao.tooltip as object) },
      },
      true,
    );
  }, [opcao, tema]);

  return <div ref={ref} style={{ width: '100%', height: altura }} />;
}
