import { abertos, criticidade, TAG_CRITICIDADE, TIPO_PONTO, ultimoStatus } from '../../domain/status';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import type { EChartsOption } from 'echarts';
import type { Base } from '../../data/useBase';
import { useIndicadores } from '../../data/useIndicadores';
import { curvaS, desempenhoKpi, ROTULO_FAIXA } from '../../domain/indicadores';
import { formatarData, hoje, nomePessoa, type Farol as TFarol } from '../../domain/rules';
import type { Projeto, SituacaoEntregavel } from '../../domain/types';
import { Carregando, Farol } from '../../ui/componentes';
import { CORES, eixos, Grafico } from '../../ui/Grafico';
import { KpiCard, moedaCurta, pct } from '../../ui/KpiCard';
import { formatarValor } from './EditorKpis';
import { SIT_ENTREGAVEL } from './AbaEtapas';

const ROTULO: Record<TFarol, string> = { verde: 'No prazo', amarelo: 'Atenção', vermelho: 'Crítico', cinza: 'Sem dados' };
const farolDesvio = (d: number): TFarol => (d <= 0.05 ? 'verde' : d <= 0.1 ? 'amarelo' : 'vermelho');

export function AbaPainel({ base, projeto }: { base: Base; projeto: Projeto }) {
  const ind = useIndicadores(base);
  const navigate = useNavigate();
  const hj = hoje();
  const tarefas = useMemo(() => (ind?.tarefas ?? []).filter((t) => t.projetoId === projeto.id), [ind, projeto.id]);
  const etapas = base.etapasDe(projeto);

  const curva = useMemo<EChartsOption>(() => {
    const pts = curvaS(tarefas, hj);
    const { grid, eixo, tinta } = eixos();
    return {
      grid: { ...grid, top: 34 },
      tooltip: { trigger: 'axis', valueFormatter: (v) => (v == null ? '—' : `${Math.round(Number(v) * 100)}%`) },
      legend: { right: 0, top: 0, textStyle: { color: tinta } },
      xAxis: { type: 'category', data: pts.map((p) => formatarData(p.data).slice(0, 5)), boundaryGap: false, ...eixo, splitLine: { show: false } },
      yAxis: { type: 'value', max: 1, axisLabel: { ...eixo.axisLabel, formatter: (v: number) => `${v * 100}%` }, axisLine: eixo.axisLine, splitLine: eixo.splitLine },
      series: [
        { type: 'line', name: 'Previsto', data: pts.map((p) => p.previsto), smooth: true, showSymbol: false, lineStyle: { color: CORES.cinza, width: 2, type: 'dashed' }, itemStyle: { color: CORES.cinza } },
        { type: 'line', name: 'Realizado', data: pts.map((p) => p.realizado ?? null), smooth: true, showSymbol: false, lineStyle: { color: CORES.verde, width: 3 }, itemStyle: { color: CORES.verde }, areaStyle: { color: 'rgba(21,125,60,0.12)' } },
      ],
    };
  }, [tarefas, hj]);

  if (!ind) return <Carregando />;
  const r = ind.resumo(projeto);
  const entregaveis = ind.entregaveis.filter((e) => e.projetoId === projeto.id);
  const kpis = ind.kpis.filter((k) => k.projetoId === projeto.id).sort((a, b) => a.ordem - b.ordem);
  const subprojetos = base.projetos.filter((p) => p.paiId === projeto.id);
  const ultimo = ultimoStatus(ind.statusSemanais.filter((x) => x.projetoId === projeto.id));
  const ordemCrit = { alta: 0, media: 1, baixa: 2 };
  const pontos = abertos(ind.riscos.filter((x) => x.projetoId === projeto.id)).sort((a, b) => ordemCrit[criticidade(a, hj)] - ordemCrit[criticidade(b, hj)]);

  const desvio = r.avancoPrevisto - r.avancoReal;
  const farolPrazo = base.farol(projeto);
  const farolFisico: TFarol = r.tarefasTotal ? farolDesvio(desvio) : 'cinza';
  const farolEntregas: TFarol = r.gatesDevidos ? farolDesvio(1 - r.gatesNoPrazo / r.gatesDevidos) : 'cinza';
  const farolBenef: TFarol = r.farolBeneficio;
  const ordem: TFarol[] = ['vermelho', 'amarelo', 'verde', 'cinza'];
  const c = ind.custo(projeto);
  const geral = ordem.find((f) => [farolPrazo, farolFisico, farolEntregas, farolBenef, c.farol].includes(f)) ?? 'cinza';
  const estado = (f: TFarol) => (f === 'verde' ? 'ok' : f === 'amarelo' ? 'warn' : f === 'vermelho' ? 'bad' : undefined);

  const { grid, eixo, tinta } = eixos();
  const gauge: EChartsOption = {
    series: [
      {
        type: 'gauge', startAngle: 200, endAngle: -20, min: 0, max: 100, radius: '100%', center: ['50%', '62%'],
        progress: { show: true, width: 14, itemStyle: { color: CORES.verde } },
        axisLine: { lineStyle: { width: 14, color: [[1, 'rgba(128,140,134,0.18)']] } },
        axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false }, pointer: { show: false },
        anchor: { show: false }, title: { offsetCenter: [0, '30%'], fontSize: 12, color: tinta },
        detail: { valueAnimation: true, offsetCenter: [0, '-5%'], fontSize: 30, fontWeight: 700, formatter: '{value}%', color: tinta },
        data: [{ value: Math.round(r.avancoReal * 100), name: `previsto ${Math.round(r.avancoPrevisto * 100)}%` }],
      },
    ],
  };

  const sits: SituacaoEntregavel[] = ['pendente', 'em_elaboracao', 'entregue', 'aprovado'];
  const coresSit = [CORES.cinza, CORES.warn, CORES.lima, CORES.verde];
  const porEtapa: EChartsOption = {
    grid: { ...grid, top: 34 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { right: 0, top: 0, textStyle: { color: tinta }, itemWidth: 10, itemHeight: 10 },
    xAxis: { type: 'category', data: etapas.map((e) => e.etapa.codigo), ...eixo, splitLine: { show: false } },
    yAxis: { type: 'value', minInterval: 1, ...eixo },
    series: sits.map((s, i) => ({
      type: 'bar', stack: 't', name: SIT_ENTREGAVEL[s], barMaxWidth: 28, itemStyle: { color: coresSit[i] },
      data: etapas.map((ep) => entregaveis.filter((e) => e.etapaId === ep.etapaId && e.situacao === s).length),
    })),
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card saude">
        <div>
          <span className="rotulo">Saúde do projeto</span>
          <span className="estado">
            <Farol valor={geral} /> {ROTULO[geral]}
          </span>
          <span className="det">Pior farol entre as dimensões</span>
        </div>
        <Dimensao rotulo="Prazo (gates)" farol={farolPrazo} det={`${r.gatesNoPrazo} de ${r.gatesDevidos} gates devidos no prazo`} />
        <Dimensao rotulo="Avanço físico" farol={farolFisico} det={r.tarefasTotal ? `Real ${pct(r.avancoReal)} · previsto ${pct(r.avancoPrevisto)}` : 'Sem tarefas no cronograma'} />
        <Dimensao rotulo="Benefícios" farol={farolBenef} det={r.atingimentoMedio === undefined ? 'Sem medições' : `Atingimento médio ${pct(r.atingimentoMedio)}`} />
        <Dimensao
          rotulo="Custo e horas"
          farol={c.farol}
          det={c.desvio === undefined ? 'Sem horas ou custos lançados' : `Consumo ${c.desvio > 0 ? '+' : ''}${Math.round(c.desvio * 100)} p.p. x prazo`}
        />
      </div>

      <div className="grade c5">
        <KpiCard rotulo="Avanço físico" valor={pct(r.avancoReal)} nota={`Previsto hoje: ${pct(r.avancoPrevisto)}`} estado={estado(farolFisico)} barra={r.avancoReal} />
        <KpiCard rotulo="Gates aprovados" valor={`${r.gatesAprovados}/${r.gatesTotal}`} nota={`Etapa atual: ${base.etapas.find((e) => e.id === projeto.etapaAtualId)?.nome ?? '—'}`} barra={r.gatesTotal ? r.gatesAprovados / r.gatesTotal : 0} />
        <KpiCard rotulo="Entregáveis prontos" valor={`${r.entregaveisProntos}/${r.entregaveisTotal}`} nota="Entregues ou aprovados" barra={r.entregaveisTotal ? r.entregaveisProntos / r.entregaveisTotal : 0} />
        <KpiCard rotulo="Tarefas atrasadas" valor={r.tarefasAtrasadas} nota={`de ${r.tarefasTotal} tarefas`} estado={r.tarefasAtrasadas ? 'bad' : 'ok'} />
        <KpiCard
          rotulo="Benefício financeiro"
          valor={moedaCurta(r.beneficioRealizado)}
          nota={r.beneficioMeta ? `Meta ${moedaCurta(r.beneficioMeta)}` : 'Sem meta financeira'}
          barra={r.beneficioMeta ? r.beneficioRealizado / r.beneficioMeta : undefined}
        />
      </div>

      <div className="grade c2">
        <div className="card clicavel" onClick={() => navigate(`/projeto/${projeto.id}?aba=status`)}>
          <div className="card-topo">
            <h2>Último status</h2>
            {ultimo && (
              <span className="fraco num" style={{ marginLeft: 'auto', fontSize: 13 }}>
                {formatarData(ultimo.data)} · {nomePessoa(base.pessoas, ultimo.autorId)}
              </span>
            )}
          </div>
          <div className="card-corpo">
            {ultimo ? (
              <div style={{ display: 'grid', gap: 8 }}>
                <Farol valor={ultimo.farol} rotulo />
                {ultimo.realizado && <div className="texto-livre corta3"><b>Realizado: </b>{ultimo.realizado}</div>}
                {ultimo.proximos && <div className="texto-livre corta3"><b>Próximos: </b>{ultimo.proximos}</div>}
              </div>
            ) : (
              <div className="vazio">Nenhum status semanal registrado.</div>
            )}
          </div>
        </div>
        <div className="card tabela-wrap clicavel" onClick={() => navigate(`/projeto/${projeto.id}?aba=status`)}>
          <div className="card-topo">
            <h2>Riscos, problemas e decisões abertos</h2>
            <span className="fraco" style={{ marginLeft: 'auto', fontSize: 13 }}>
              {pontos.length} aberto(s){pontos.some((x) => x.escalonar) ? ' · escalonado ao Comitê' : ''}
            </span>
          </div>
          <table className="tabela compacta">
            <tbody>
              {pontos.slice(0, 5).map((x) => {
                const [rot, cls] = TAG_CRITICIDADE[criticidade(x, hj)];
                return (
                  <tr key={x.id}>
                    <td style={{ width: 90 }}>{TIPO_PONTO[x.tipo]}</td>
                    <td className="quebra">{x.titulo}</td>
                    <td style={{ width: 70 }}><span className={`tag ${cls}`}>{rot}</span></td>
                    <td className="num" style={{ width: 90 }}>{formatarData(x.prazo) || '—'}</td>
                  </tr>
                );
              })}
              {!pontos.length && (
                <tr>
                  <td className="vazio">Nenhum ponto em aberto.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grade c3">
        <div className="card s2">
          <div className="card-topo">
            <h2>Curva S do cronograma</h2>
          </div>
          <div className="card-corpo">{tarefas.length ? <Grafico opcao={curva} altura={260} /> : <div className="vazio">Sem tarefas no cronograma.</div>}</div>
        </div>
        <div className="card">
          <div className="card-topo">
            <h2>Avanço físico</h2>
          </div>
          <div className="card-corpo">
            <Grafico opcao={gauge} altura={260} />
          </div>
        </div>
      </div>

      <div className="grade c2">
        <div className="card">
          <div className="card-topo">
            <h2>Entregáveis por etapa</h2>
          </div>
          <div className="card-corpo">{entregaveis.length ? <Grafico opcao={porEtapa} altura={240} /> : <div className="vazio">Sem entregáveis.</div>}</div>
        </div>
        <div className="card tabela-wrap">
          <div className="card-topo">
            <h2>KPIs de benefício</h2>
          </div>
          <table className="tabela">
            <thead>
              <tr>
                <th>KPI</th>
                <th className="direita">Base</th>
                <th className="direita">Meta</th>
                <th className="direita">Realizado</th>
                <th className="direita">Atingimento</th>
              </tr>
            </thead>
            <tbody>
              {kpis.map((k) => {
                const d = desempenhoKpi(k, ind.medicoes);
                return (
                  <tr key={k.id}>
                    <td className="quebra">
                      <span className="codigo fraco">{k.codigo}</span> {k.nome}
                    </td>
                    <td className="num direita">{formatarValor(k.linhaBase, k.unidade)}</td>
                    <td className="num direita">{formatarValor(k.meta, k.unidade)}</td>
                    <td className="num direita">{formatarValor(d.realizado, k.unidade)}</td>
                    <td className="num direita">
                      {d.faixa && <span className={`tag ${{ superou: 'ok', meta: 'ok', minimo: 'alerta', abaixo: 'erro' }[d.faixa]}`} title={ROTULO_FAIXA[d.faixa]}>{pct(d.atingimento)}</span>}
                      {!d.faixa && pct(d.atingimento)}
                    </td>
                  </tr>
                );
              })}
              {!kpis.length && (
                <tr>
                  <td colSpan={5} className="vazio">
                    Sem KPIs cadastrados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {subprojetos.length > 0 && (
        <div className="card tabela-wrap">
          <div className="card-topo">
            <h2>Subprojetos consolidados</h2>
          </div>
          <table className="tabela">
            <thead>
              <tr>
                <th>Código</th>
                <th>Subprojeto</th>
                <th>Líder</th>
                <th>Fim planejado</th>
                <th className="direita">Avanço real</th>
                <th className="direita">Previsto</th>
                <th className="direita">Gates</th>
                <th>Farol</th>
              </tr>
            </thead>
            <tbody>
              {subprojetos.map((s) => {
                const rs = ind.resumo(s);
                return (
                  <tr key={s.id} className="clicavel" onClick={() => navigate(`/projeto/${s.id}`)}>
                    <td className="codigo">{s.codigo}</td>
                    <td className="quebra">{s.nome}</td>
                    <td>{nomePessoa(base.pessoas, s.liderId)}</td>
                    <td className="num">{formatarData(s.fimPlanejado)}</td>
                    <td className="num direita">{pct(rs.avancoReal)}</td>
                    <td className="num direita">{pct(rs.avancoPrevisto)}</td>
                    <td className="num direita">
                      {rs.gatesAprovados}/{rs.gatesTotal}
                    </td>
                    <td>
                      <Farol valor={base.farol(s)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Dimensao({ rotulo, farol, det }: { rotulo: string; farol: TFarol; det: string }) {
  return (
    <div>
      <span className="rotulo">{rotulo}</span>
      <span className="estado">
        <Farol valor={farol} /> {ROTULO[farol]}
      </span>
      <span className="det">{det}</span>
    </div>
  );
}
