import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import type { EChartsOption } from 'echarts';
import { Activity, Archive, CheckCircle2, CircleDollarSign, Gauge, Timer } from 'lucide-react';
import type { Base } from '../../data/useBase';
import type { Indicadores } from '../../data/useIndicadores';
import { beneficioMensal } from '../../domain/indicadores';
import { custoAreaRoi } from '../../domain/custos';
import { formatarData, hoje, nomePessoa, type Farol as TFarol } from '../../domain/rules';
import type { Programa, Projeto } from '../../domain/types';
import { Farol, LOGOS, TagPrograma } from '../../ui/componentes';
import { CORES, eixos, Grafico } from '../../ui/Grafico';
import { KpiCard, moedaCurta, pct } from '../../ui/KpiCard';
import { rotuloMes } from '../projeto/AbaBeneficios';

const COR_FAROL: Record<TFarol, string> = { verde: CORES.ok, amarelo: CORES.warn, vermelho: CORES.bad, cinza: CORES.cinza };
const NOME_FAROL: Record<TFarol, string> = { verde: 'No prazo', amarelo: 'Atenção', vermelho: 'Crítico', cinza: 'Sem farol' };
const FAROIS: TFarol[] = ['verde', 'amarelo', 'vermelho', 'cinza'];

/** Ano com mais gates planejados: a carteira em foco (em dez/2026 já é 2027). */
export function anoCarteira(eps: { fimPlanejado?: string }[]): string {
  const n = new Map<string, number>();
  eps.forEach((e) => e.fimPlanejado && n.set(e.fimPlanejado.slice(0, 4), (n.get(e.fimPlanejado.slice(0, 4)) ?? 0) + 1));
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? hoje().slice(0, 4);
}

/** Totais da carteira filtrada, usados nos cartões e nos gráficos. */
function totais(base: Base, ind: Indicadores, projetos: Projeto[]) {
  const aprovados = projetos.filter((p) => p.aprovacao === 'aprovado');
  const ativos = aprovados.filter((p) => base.categoria(p) === 'ativo');
  const resumos = aprovados.map((p) => ind.resumo(p));
  const soma = (f: (r: (typeof resumos)[number]) => number) => resumos.reduce((a, r) => a + f(r), 0);
  return {
    aprovados,
    ativos,
    backlog: aprovados.filter((p) => base.categoria(p) === 'backlog'),
    finalizados: aprovados.filter((p) => base.categoria(p) === 'finalizado'),
    gatesNoPrazo: soma((r) => r.gatesNoPrazo),
    gatesDevidos: soma((r) => r.gatesDevidos),
    beneficio: soma((r) => r.beneficioRealizado),
    beneficioMeta: soma((r) => r.beneficioMeta),
    hardSaving: soma((r) => r.hardSaving),
  };
}

export function Carteira({ base, ind, projetos, programa }: { base: Base; ind: Indicadores; projetos: Projeto[]; programa?: Programa }) {
  const navigate = useNavigate();
  const t = totais(base, ind, projetos);
  const custoArea = ind.parametro('roi.custoAreaAnual', 1_450_000);
  const metaRoi = ind.parametro('roi.meta', 1.5);
  const ano = anoCarteira(base.etapasProjeto.filter((e) => t.aprovados.some((p) => p.id === e.projetoId)));
  const denominador = custoAreaRoi(ind.custosArea, ano, custoArea);
  const roi = denominador ? t.hardSaving / denominador : 0;
  const aderencia = t.gatesDevidos ? t.gatesNoPrazo / t.gatesDevidos : undefined;
  const ids = new Set(t.aprovados.map((p) => p.id));
  const kpis = ind.kpis.filter((k) => ids.has(k.projetoId));
  const atencao = t.ativos.filter((p) => ['vermelho', 'amarelo'].includes(base.farol(p))).sort((a, b) => (base.farol(a) === 'vermelho' ? -1 : 1) - (base.farol(b) === 'vermelho' ? -1 : 1));

  const graficos = useMemo(() => {
    const { grid, eixo, tinta } = eixos();
    const eps = base.etapasProjeto.filter((e) => ids.has(e.projetoId));
    const meses = Array.from({ length: 12 }, (_, i) => `${anoCarteira(eps)}-${String(i + 1).padStart(2, '0')}`);
    const gates: EChartsOption = {
      grid: { ...grid, top: 34 },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { right: 0, top: 0, textStyle: { color: tinta }, itemWidth: 10, itemHeight: 10 },
      xAxis: { type: 'category', data: meses.map(rotuloMes), ...eixo, splitLine: { show: false } },
      yAxis: { type: 'value', minInterval: 1, ...eixo },
      series: [
        { type: 'bar', name: 'Planejados', barMaxWidth: 16, itemStyle: { color: CORES.cinza, borderRadius: [3, 3, 0, 0] }, data: meses.map((m) => eps.filter((e) => e.fimPlanejado?.startsWith(m)).length) },
        { type: 'bar', name: 'Aprovados', barMaxWidth: 16, itemStyle: { color: CORES.verde, borderRadius: [3, 3, 0, 0] }, data: meses.map((m) => eps.filter((e) => e.situacao === 'aprovada' && e.fimReal?.startsWith(m)).length) },
      ],
    };

    const porMes = beneficioMensal(kpis, ind.medicoes, base.lista('tipoKpi'));
    let acum = 0;
    const acumulado = meses.map((m) => (m <= hoje().slice(0, 7) ? (acum += porMes.get(m) ?? 0) : null));
    const temBeneficio = [...porMes.values()].some((v) => v);
    const beneficio: EChartsOption = {
      grid: { ...grid, top: 34 },
      tooltip: { trigger: 'axis', valueFormatter: (v) => (v == null ? '—' : moedaCurta(Number(v))) },
      legend: { right: 0, top: 0, textStyle: { color: tinta } },
      xAxis: { type: 'category', data: meses.map(rotuloMes), ...eixo, splitLine: { show: false } },
      yAxis: { type: 'value', ...eixo, axisLabel: { ...eixo.axisLabel, formatter: (v: number) => moedaCurta(v).replace('R$ ', '') } },
      series: [
        { type: 'bar', name: 'No mês', barMaxWidth: 16, itemStyle: { color: CORES.lima, borderRadius: [3, 3, 0, 0] }, data: meses.map((m) => porMes.get(m) ?? 0) },
        {
          type: 'line', name: 'Acumulado', data: acumulado, smooth: true, symbolSize: 6, itemStyle: { color: CORES.verde }, lineStyle: { width: 3 },
          markLine: t.beneficioMeta ? { symbol: 'none', data: [{ yAxis: t.beneficioMeta, name: 'Meta' }], label: { formatter: 'Meta', color: tinta }, lineStyle: { color: CORES.ok, type: 'dashed' } } : undefined,
        },
      ],
    };

    const objetivos = base.lista('objetivo').filter((o) => t.aprovados.some((p) => p.objetivoIds.includes(o.id)));
    const porObjetivo: EChartsOption = {
      grid: { ...grid, left: 8 },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      xAxis: { type: 'value', minInterval: 1, ...eixo },
      yAxis: { type: 'category', inverse: true, data: objetivos.map((o) => o.codigo ?? o.nome), ...eixo, splitLine: { show: false } },
      series: [
        { type: 'bar', name: 'Em execução', stack: 't', barMaxWidth: 16, itemStyle: { color: CORES.verde }, data: objetivos.map((o) => t.ativos.filter((p) => p.objetivoIds.includes(o.id)).length) },
        { type: 'bar', name: 'Outros', stack: 't', barMaxWidth: 16, itemStyle: { color: CORES.cinza, borderRadius: [0, 3, 3, 0] }, data: objetivos.map((o) => t.aprovados.filter((p) => !t.ativos.includes(p) && p.objetivoIds.includes(o.id)).length) },
      ],
    };

    const progEtapas = programa ?? base.programas.find((p) => p.logo === 'fluxo') ?? base.programas[0];
    const etapasProg = base.etapas.filter((e) => e.programaId === progEtapas?.id);
    const porEtapa: EChartsOption = {
      grid,
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      xAxis: { type: 'category', data: etapasProg.map((e) => e.codigo), ...eixo, splitLine: { show: false } },
      yAxis: { type: 'value', minInterval: 1, ...eixo },
      series: [
        {
          type: 'bar', name: 'Projetos', barMaxWidth: 28, itemStyle: { color: progEtapas?.cor ?? CORES.verde, borderRadius: [4, 4, 0, 0] },
          data: etapasProg.map((e) => t.ativos.filter((p) => p.etapaAtualId === e.id).length),
        },
      ],
    };

    const unidades = base.lista('unidade');
    const porUnidade: EChartsOption = {
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, textStyle: { color: tinta }, itemWidth: 10, itemHeight: 10 },
      color: [CORES.verde, CORES.lima, CORES.lastro, CORES.verde2, CORES.warn, CORES.cinza],
      series: [
        {
          type: 'pie', radius: ['48%', '72%'], center: ['50%', '44%'], label: { show: false }, itemStyle: { borderColor: 'transparent', borderWidth: 2 },
          data: [...unidades.map((u) => ({ name: u.nome, value: t.aprovados.filter((p) => p.unidadeId === u.id).length })), { name: 'Sem unidade', value: t.aprovados.filter((p) => !p.unidadeId).length }].filter((d) => d.value),
        },
      ],
    };
    return { gates, beneficio, temBeneficio, porObjetivo, porEtapa, porUnidade, progEtapas, ano: meses[0].slice(0, 4) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, ind, projetos, programa]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="grade c6">
        <KpiCard rotulo="Em execução" valor={t.ativos.length} nota={`${t.aprovados.length} na carteira`} icone={<Activity size={16} />} />
        <KpiCard rotulo="Backlog" valor={t.backlog.length} nota="Aguardando início" icone={<Archive size={16} />} />
        <KpiCard rotulo="Finalizados" valor={t.finalizados.length} nota="No período da carteira" icone={<CheckCircle2 size={16} />} />
        <KpiCard
          rotulo="Aderência a prazo"
          valor={pct(aderencia)}
          nota={`${t.gatesNoPrazo} de ${t.gatesDevidos} gates devidos`}
          icone={<Timer size={16} />}
          estado={aderencia === undefined ? undefined : aderencia >= 0.9 ? 'ok' : aderencia >= 0.8 ? 'warn' : 'bad'}
          barra={aderencia}
        />
        <KpiCard
          rotulo="Benefício financeiro"
          valor={moedaCurta(t.beneficio)}
          nota={t.beneficioMeta ? `Meta ${moedaCurta(t.beneficioMeta)}` : 'Sem metas financeiras'}
          icone={<CircleDollarSign size={16} />}
          barra={t.beneficioMeta ? t.beneficio / t.beneficioMeta : undefined}
        />
        <KpiCard
          rotulo="ROI do VMO"
          valor={`${roi.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}x`}
          nota={`Meta ${metaRoi.toLocaleString('pt-BR')}x · hard saving ÷ custo`}
          icone={<Gauge size={16} />}
          estado={!t.hardSaving ? undefined : roi >= metaRoi ? 'ok' : roi >= metaRoi * 0.7 ? 'warn' : 'bad'}
          barra={metaRoi ? roi / metaRoi : undefined}
        />
      </div>

      {!programa && (
        <div className="grade c3">
          {base.programas
            .filter((pg) => pg.ativo)
            .map((pg) => (
              <CartaoPrograma key={pg.id} base={base} ind={ind} programa={pg} projetos={t.aprovados.filter((p) => p.programaId === pg.id)} />
            ))}
        </div>
      )}

      <div className="grade c2">
        <Painel titulo="Gates por mês" sub={`Planejados x aprovados em ${graficos.ano}`}>
          <Grafico opcao={graficos.gates} altura={250} />
        </Painel>
        <Painel titulo="Benefício financeiro" sub="Lançamentos mensais dos KPIs financeiros">
          {graficos.temBeneficio ? <Grafico opcao={graficos.beneficio} altura={250} /> : <div className="vazio" style={{ height: 250, display: 'grid', placeItems: 'center' }}>Ainda sem lançamentos de KPIs financeiros.</div>}
        </Painel>
      </div>

      <div className="grade c3">
        <Painel titulo="Projetos por objetivo estratégico">
          <Grafico opcao={graficos.porObjetivo} altura={250} />
        </Painel>
        <Painel titulo={`Etapa atual · ${graficos.progEtapas?.nome ?? ''}`} sub="Projetos em execução">
          <Grafico opcao={graficos.porEtapa} altura={250} />
        </Painel>
        <Painel titulo="Projetos por unidade">
          <Grafico opcao={graficos.porUnidade} altura={250} />
        </Painel>
      </div>

      <div className="card tabela-wrap">
        <div className="card-topo">
          <h2>Projetos em atenção</h2>
          <span className="fraco" style={{ marginLeft: 'auto' }}>
            {atencao.length} de {t.ativos.length} em execução
          </span>
        </div>
        <table className="tabela">
          <tbody>
            {atencao.map((p) => (
              <tr key={p.id} className="clicavel" onClick={() => navigate(`/projeto/${p.id}`)}>
                <td style={{ width: 40 }}>
                  <Farol valor={base.farol(p)} />
                </td>
                <td style={{ width: 90 }}>
                  <TagPrograma programa={base.programa(p.programaId)} />
                </td>
                <td className="codigo" style={{ width: 80 }}>
                  {p.codigo}
                </td>
                <td className="quebra">{p.nome}</td>
                <td className="fraco">{base.etapas.find((e) => e.id === p.etapaAtualId)?.nome}</td>
                <td className="fraco">{nomePessoa(base.pessoas, p.liderId)}</td>
                <td className="num">{formatarData(p.fimPlanejado)}</td>
              </tr>
            ))}
            {!atencao.length && (
              <tr>
                <td className="vazio">Nenhum projeto em atenção ou crítico.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Painel({ titulo, sub, children }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="card">
      <div className="card-topo">
        <div>
          <h2>{titulo}</h2>
          {sub && <div className="fraco" style={{ fontSize: 12 }}>{sub}</div>}
        </div>
      </div>
      <div className="card-corpo">{children}</div>
    </div>
  );
}

function CartaoPrograma({ base, ind, programa, projetos }: { base: Base; ind: Indicadores; programa: Programa; projetos: Projeto[] }) {
  const navigate = useNavigate();
  const ativos = projetos.filter((p) => base.categoria(p) === 'ativo');
  const contagem = FAROIS.map((f) => ({ f, n: ativos.filter((p) => base.farol(p) === f).length }));
  const resumos = projetos.map((p) => ind.resumo(p));
  const beneficio = resumos.reduce((a, r) => a + r.beneficioRealizado, 0);
  const devidos = resumos.reduce((a, r) => a + r.gatesDevidos, 0);
  const noPrazo = resumos.reduce((a, r) => a + r.gatesNoPrazo, 0);
  const { tinta } = eixos();
  const rosca: EChartsOption = {
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'pie', radius: ['62%', '88%'], label: { show: true, position: 'center', formatter: () => `${ativos.length}`, fontSize: 22, fontWeight: 700, color: tinta },
        itemStyle: { borderColor: 'transparent', borderWidth: 2 }, emphasis: { scale: false },
        data: ativos.length ? contagem.filter((c) => c.n).map((c) => ({ name: NOME_FAROL[c.f], value: c.n, itemStyle: { color: COR_FAROL[c.f] } })) : [{ name: 'Sem projetos', value: 1, itemStyle: { color: CORES.cinza } }],
      },
    ],
  };
  return (
    <div className="card prog-card" style={{ ['--cor' as string]: programa.cor }}>
      <div className="cab" onClick={() => navigate(`/programa/${programa.id}`)}>
        {programa.logo ? <img src={LOGOS[programa.logo]} alt={programa.nome} /> : <b style={{ color: '#fff' }}>{programa.nome}</b>}
        <span>{programa.descricao.split(/[.;]/)[0]}</span>
      </div>
      <div className="meio">
        <Grafico opcao={rosca} altura={130} />
        <div className="lista-farol">
          {contagem.map((c) => (
            <div key={c.f}>
              <Farol valor={c.f} /> {NOME_FAROL[c.f]} <b>{c.n}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="pe">
        <span>
          Carteira <b>{projetos.length}</b>
        </span>
        <span>
          Gates no prazo <b>{devidos ? pct(noPrazo / devidos) : '—'}</b>
        </span>
        <span>
          Benefício <b>{moedaCurta(beneficio)}</b>
        </span>
      </div>
    </div>
  );
}
