import { ehHora, formatarHoras, lerValorKpi, textoValorKpi } from '../../domain/horas';
import { useMemo } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { EChartsOption } from 'echarts';
import type { Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { excluir, salvar, useTabela } from '../../data/store';
import { desempenhoKpi, faixaKpi, inicioMedicaoPadrao, mesesMedicao, ROTULO_FAIXA } from '../../domain/indicadores';
import { formatarData } from '../../domain/rules';
import { ROTULO_STATUS_BENEFICIO, type Kpi, type Medicao, type Projeto, type StatusBeneficio } from '../../domain/types';
import { pode } from '../../domain/permissoes';
import { hoje, nomePessoa } from '../../domain/rules';
import { CORES, eixos, Grafico } from '../../ui/Grafico';
import { pct } from '../../ui/KpiCard';
import { AGREGACAO, formatarValor } from './EditorKpis';

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const rotuloMes = (m: string) => `${MES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;

export function AbaBeneficios({ base, projeto, podeEditar }: { base: Base; projeto: Projeto; podeEditar: boolean }) {
  const kpis = (useTabela<Kpi>('kpis') ?? []).filter((k) => k.projetoId === projeto.id).sort((a, b) => a.ordem - b.ordem);
  const medicoes = useTabela<Medicao>('medicoes') ?? [];
  const inicioPadrao = inicioMedicaoPadrao(base.etapasDe(projeto), projeto.fimPlanejado);

  if (!kpis.length) {
    return <div className="card vazio">Sem KPIs. Cadastre os KPIs na aba Ficha para acompanhar os benefícios.</div>;
  }
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="aviso info">
        Lançamento mensal por 12 meses a partir do início de medição de cada KPI (padrão: gate de entrega, {formatarData(inicioPadrao)}). Deixe em branco o mês sem
        medição.
      </div>
      {kpis.map((k) => (
        <CartaoKpi key={k.id} base={base} kpi={k} medicoes={medicoes.filter((m) => m.kpiId === k.id)} inicio={k.inicioMedicao ?? inicioPadrao} podeEditar={podeEditar} />
      ))}
    </div>
  );
}

function CartaoKpi({ base, kpi, medicoes, inicio, podeEditar }: { base: Base; kpi: Kpi; medicoes: Medicao[]; inicio?: string; podeEditar: boolean }) {
  const { usuario } = useSessao();
  const meses = mesesMedicao(inicio);
  const tipo = base.lookups.find((l) => l.id === kpi.tipoId);
  const desemp = desempenhoKpi(kpi, medicoes, '9999-12');
  const valorDe = (mes: string) => medicoes.find((m) => m.mes === mes)?.valor;

  const gravar = (mes: string, texto: string) => {
    if (!usuario) return;
    const id = `${kpi.id}-${mes}`;
    const v = lerValorKpi(texto, kpi.unidade);
    if (v === undefined) {
      if (valorDe(mes) !== undefined) excluir('medicoes', id, usuario.id);
      return;
    }
    if (Number.isNaN(v) || v === valorDe(mes)) return;
    salvar('medicoes', { id, kpiId: kpi.id, mes, valor: v } satisfies Medicao, usuario.id, 'alterar', kpi.codigo);
  };

  const opcao = useMemo<EChartsOption>(() => {
    const { grid, eixo, tinta } = eixos();
    let acum = 0;
    const valores = meses.map((m) => medicoes.find((x) => x.mes === m)?.valor ?? null);
    const acumulado = valores.map((v) => (v === null ? null : (acum += v)));
    // Cada mês colorido pela faixa: na soma compara com 1/12 dos limites; nos demais, com os próprios limites.
    const corFaixa = { superou: CORES.verde, meta: CORES.ok, minimo: CORES.warn, abaixo: CORES.bad };
    const dados = valores.map((v) => {
      const f = v === null ? undefined : faixaKpi(v, kpi, kpi.agregacao === 'soma' ? 1 / 12 : 1);
      return { value: v, itemStyle: { color: f ? corFaixa[f] : CORES.verde, borderRadius: [4, 4, 0, 0] } };
    });
    const series: EChartsOption['series'] = [{ type: 'bar', name: 'Mensal', data: dados, barMaxWidth: 26 }];
    if (kpi.agregacao === 'soma') series.push({ type: 'line', name: 'Acumulado', data: acumulado, smooth: true, symbolSize: 6, itemStyle: { color: CORES.limaEsc }, connectNulls: true });
    const marcas = [
      kpi.agregacao !== 'soma' && kpi.minimo !== undefined && { yAxis: kpi.minimo, name: 'Mínimo', lineStyle: { color: CORES.warn } },
      kpi.meta !== undefined && { yAxis: kpi.meta, name: 'Meta', lineStyle: { color: CORES.ok } },
      kpi.agregacao !== 'soma' && kpi.superacao !== undefined && { yAxis: kpi.superacao, name: 'Superação', lineStyle: { color: CORES.verde } },
      kpi.linhaBase !== undefined && kpi.agregacao !== 'soma' && { yAxis: kpi.linhaBase, name: 'Linha de base', lineStyle: { color: CORES.cinza } },
    ].filter(Boolean) as object[];
    if (marcas.length) (series[0] as { markLine?: object }).markLine = { symbol: 'none', label: { formatter: '{b}', color: tinta }, data: marcas, lineStyle: { type: 'dashed' } };
    return {
      grid,
      tooltip: { trigger: 'axis', valueFormatter: (v) => (v == null ? '—' : formatarValor(Number(v), kpi.unidade)) },
      legend: { show: kpi.agregacao === 'soma', right: 0, top: 0, textStyle: { color: tinta } },
      xAxis: { type: 'category', data: meses.map(rotuloMes), ...eixo, splitLine: { show: false } },
      yAxis: { type: 'value', ...eixo, axisLabel: { ...eixo.axisLabel, formatter: (v: number) => (ehHora(kpi.unidade) ? formatarHoras(v) : v.toLocaleString('pt-BR')) } },
      series,
    };
  }, [meses.join(), medicoes, kpi]);

  const estado = !desemp.faixa ? '' : { superou: 'ok', meta: 'ok', minimo: 'alerta', abaixo: 'erro' }[desemp.faixa];

  return (
    <div className="card">
      <div className="card-topo" style={{ flexWrap: 'wrap', gap: 10 }}>
        <span className="codigo fraco">{kpi.codigo}</span>
        <h2>{kpi.nome}</h2>
        <span className="tag">{tipo?.nome ?? 'Sem tipo'}</span>
        <span className="tag" title={kpi.sentido === 'maior' ? 'Maior é melhor' : 'Menor é melhor'}>
          {kpi.sentido === 'maior' ? <ArrowUp size={12} /> : <ArrowDown size={12} />} {kpi.sentido === 'maior' ? 'Maior melhor' : 'Menor melhor'}
        </span>
        <StatusDoBeneficio base={base} kpi={kpi} podeEditar={podeEditar} />
        <span className={`tag ${estado}`} style={{ marginLeft: 'auto' }}>
          {desemp.faixa ? `${ROTULO_FAIXA[desemp.faixa]} · ` : ''}Atingimento {pct(desemp.atingimento)}
        </span>
      </div>
      <div className="card-corpo" style={{ display: 'grid', gap: 16 }}>
        <div className="grade c5">
          <Dado rotulo="Linha de base" valor={formatarValor(kpi.linhaBase, kpi.unidade)} />
          <Dado rotulo="Mínimo · meta · superação" valor={[kpi.minimo, kpi.meta, kpi.superacao].map((v) => formatarValor(v, kpi.unidade)).join(' · ')} />
          <Dado rotulo={`Realizado (${AGREGACAO[kpi.agregacao].toLowerCase()})`} valor={formatarValor(desemp.realizado, kpi.unidade)} />
          <Dado rotulo="Meses medidos" valor={`${desemp.meses} de 12`} />
          <Dado rotulo="Como é medido" valor={kpi.formaMedicao || '—'} />
        </div>
        {meses.length ? (
          <>
            <div className="tabela-wrap">
              <table className="tabela medicoes">
                <thead>
                  <tr>
                    {meses.map((m) => (
                      <th key={m} className="direita">
                        {rotuloMes(m)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {meses.map((m) => (
                      <td key={m} style={{ minWidth: 86 }}>
                        <input
                          key={`${m}-${valorDe(m) ?? ''}`}
                          defaultValue={textoValorKpi(valorDe(m), kpi.unidade)}
                          placeholder={ehHora(kpi.unidade) ? '00:00' : undefined}
                          disabled={!podeEditar}
                          inputMode="decimal"
                          aria-label={`${kpi.codigo} ${rotuloMes(m)}`}
                          style={{ textAlign: 'right' }}
                          onBlur={(e) => gravar(m, e.target.value)}
                        />
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <Grafico opcao={opcao} altura={220} />
          </>
        ) : (
          <div className="vazio">Defina o início de medição (ou as datas das etapas) para abrir os 12 meses.</div>
        )}
      </div>
    </div>
  );
}

/** Status do benefício: líder move entre projetado e em estabilização; só o coordenador marca comprovado (validação). */
function StatusDoBeneficio({ base, kpi, podeEditar }: { base: Base; kpi: Kpi; podeEditar: boolean }) {
  const { usuario } = useSessao();
  const st = kpi.statusBeneficio ?? 'projetado';
  const gestor = pode.aprovar(usuario);
  const mudar = (novo: StatusBeneficio) => {
    if (!usuario) return;
    const comprovado = novo === 'comprovado';
    salvar(
      'kpis',
      { ...kpi, statusBeneficio: novo, validadoPor: comprovado ? usuario.id : undefined, validadoEm: comprovado ? hoje() : undefined },
      usuario.id,
      'alterar',
      `${kpi.codigo}: benefício ${ROTULO_STATUS_BENEFICIO[novo].toLowerCase()}`,
    );
  };
  const classe = st === 'comprovado' ? 'ok' : st === 'estabilizacao' ? 'alerta' : '';
  const titulo = st === 'comprovado' && kpi.validadoPor ? `Validado por ${nomePessoa(base.pessoas, kpi.validadoPor)} em ${formatarData(kpi.validadoEm)}` : 'Status do benefício';
  // Comprovado só o coordenador muda; o líder não volta um benefício comprovado.
  if (!podeEditar || (st === 'comprovado' && !gestor)) return <span className={`tag ${classe}`} title={titulo}>{ROTULO_STATUS_BENEFICIO[st]}</span>;
  return (
    <select className={`tag-select ${classe}`} aria-label="Status do benefício" title={titulo} value={st} onChange={(e) => mudar(e.target.value as StatusBeneficio)}>
      <option value="projetado">Projetado</option>
      <option value="estabilizacao">Em estabilização</option>
      <option value="comprovado" disabled={!gestor}>
        Comprovado{gestor ? '' : ' (coordenador valida)'}
      </option>
    </select>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div className="rotulo">{rotulo}</div>
      <div style={{ fontWeight: 600, marginTop: 2 }}>{valor}</div>
    </div>
  );
}
