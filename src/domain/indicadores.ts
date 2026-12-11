// Cálculos de indicadores (puros, testáveis): KPIs de benefício, avanço físico, curva S, previsão das etapas.
import { emAtraso } from './tarefas.ts';
import type { Agregacao, EtapaProjeto, ISODate, Kpi, Medicao, Tarefa } from './types';
import { deISO, diasEntre, hoje, paraISO, somarMeses, type Farol } from './rules.ts';

export function agregar(valores: number[], agregacao: Agregacao): number | undefined {
  if (!valores.length) return undefined;
  if (agregacao === 'soma') return valores.reduce((a, b) => a + b, 0);
  if (agregacao === 'media') return valores.reduce((a, b) => a + b, 0) / valores.length;
  return valores[valores.length - 1];
}

/** Os 12 meses de acompanhamento a partir do início de medição (AAAA-MM). */
export function mesesMedicao(inicio?: ISODate, quantidade = 12): string[] {
  if (!inicio) return [];
  return Array.from({ length: quantidade }, (_, i) => somarMeses(`${inicio.slice(0, 7)}-01`, i).slice(0, 7));
}

export type FaixaKpi = 'superou' | 'meta' | 'minimo' | 'abaixo';
export const ROTULO_FAIXA: Record<FaixaKpi, string> = { superou: 'Superou a meta', meta: 'Na meta', minimo: 'Entre mínimo e meta', abaixo: 'Pior que a meta' };
export const FAROL_FAIXA: Record<FaixaKpi, Farol> = { superou: 'verde', meta: 'verde', minimo: 'amarelo', abaixo: 'vermelho' };

export interface DesempenhoKpi {
  realizado?: number;
  /** 0 a 1+ : quanto da meta foi atingido (no sentido do KPI). */
  atingimento?: number;
  /** Faixa do realizado frente a mínimo, meta e superação. */
  faixa?: FaixaKpi;
  meses: number;
  ultimoMes?: string;
}

/**
 * Faixa de um valor frente aos limites, respeitando o sentido (maior ou menor é melhor).
 * Sem mínimo, tudo que não atinge a meta é "abaixo" (vermelho).
 */
export function faixaKpi(valor: number | undefined, kpi: Pick<Kpi, 'sentido' | 'minimo' | 'meta' | 'superacao'>, fator = 1): FaixaKpi | undefined {
  if (valor === undefined || kpi.meta === undefined) return undefined;
  const atende = (limite?: number) => limite !== undefined && (kpi.sentido === 'maior' ? valor >= limite * fator : valor <= limite * fator);
  if (atende(kpi.superacao)) return 'superou';
  if (atende(kpi.meta)) return 'meta';
  if (atende(kpi.minimo)) return 'minimo';
  return 'abaixo';
}

export function desempenhoKpi(kpi: Kpi, medicoes: Medicao[], ate: string = hoje().slice(0, 7)): DesempenhoKpi {
  const doKpi = medicoes.filter((m) => m.kpiId === kpi.id && m.mes <= ate).sort((a, b) => a.mes.localeCompare(b.mes));
  const realizado = agregar(doKpi.map((m) => m.valor), kpi.agregacao);
  // Na soma o realizado acumula mês a mês: compara com a meta proporcional aos meses medidos.
  const fator = kpi.agregacao === 'soma' ? Math.min(doKpi.length, 12) / 12 : 1;
  let atingimento: number | undefined;
  if (realizado !== undefined && kpi.meta !== undefined) {
    if (kpi.sentido === 'maior') {
      const base = kpi.agregacao === 'soma' ? 0 : (kpi.linhaBase ?? 0);
      if (kpi.meta !== base) atingimento = (realizado - base) / (kpi.meta - base);
    } else if (kpi.linhaBase !== undefined && kpi.agregacao !== 'soma' && kpi.linhaBase !== kpi.meta) {
      atingimento = (kpi.linhaBase - realizado) / (kpi.linhaBase - kpi.meta);
    } else {
      // Menor é melhor sem linha de base: meta ÷ realizado (passar da meta dá menos de 100%).
      atingimento = realizado > 0 ? (kpi.meta * fator) / realizado : 1;
    }
  }
  return { realizado, atingimento, faixa: faixaKpi(realizado, kpi, fator), meses: doKpi.length, ultimoMes: doKpi.at(-1)?.mes };
}

/** Peso de uma tarefa = duração em dias (mínimo 1). Marcos não pesam. */
const peso = (t: Tarefa) => (t.marco ? 0 : Math.max(1, diasEntre(t.inicio, t.fim) + 1));
const validas = (ts: Tarefa[]) => ts.filter((t) => t.situacao !== 'cancelada');

/** Avanço físico real (0 a 1), ponderado pela duração. */
export function avancoReal(tarefas: Tarefa[]): number {
  const ts = validas(tarefas);
  const total = ts.reduce((a, t) => a + peso(t), 0);
  return total ? ts.reduce((a, t) => a + (peso(t) * t.progresso) / 100, 0) / total : 0;
}

/** Avanço físico previsto numa data (0 a 1): quanto do trabalho já deveria estar feito. */
export function avancoPrevisto(tarefas: Tarefa[], data: ISODate): number {
  const ts = validas(tarefas);
  const total = ts.reduce((a, t) => a + peso(t), 0);
  if (!total) return 0;
  return (
    ts.reduce((a, t) => {
      if (data >= t.fim) return a + peso(t);
      if (data < t.inicio) return a;
      return a + (peso(t) * (diasEntre(t.inicio, data) + 1)) / (diasEntre(t.inicio, t.fim) + 1);
    }, 0) / total
  );
}

export interface PontoCurvaS {
  data: ISODate;
  previsto: number;
  realizado?: number;
}

/**
 * Curva S semanal. O realizado usa a data de conclusão das tarefas e, na data de referência,
 * soma o avanço parcial das que estão em andamento.
 */
export function curvaS(tarefas: Tarefa[], ref: ISODate = hoje()): PontoCurvaS[] {
  const ts = validas(tarefas);
  if (!ts.length) return [];
  const inicio = ts.reduce((m, t) => (t.inicio < m ? t.inicio : m), ts[0].inicio);
  const fim = ts.reduce((m, t) => (t.fim > m ? t.fim : m), ts[0].fim);
  const total = ts.reduce((a, t) => a + peso(t), 0) || 1;
  const pontos: PontoCurvaS[] = [];
  const d = deISO(inicio);
  for (;;) {
    const data = paraISO(d);
    const realizado =
      data <= ref
        ? ts.reduce((a, t) => a + (t.situacao === 'concluida' && t.concluidaEm && t.concluidaEm <= data ? peso(t) : 0), 0) / total
        : undefined;
    pontos.push({ data, previsto: avancoPrevisto(ts, data), realizado });
    if (data >= fim) break;
    d.setDate(d.getDate() + 7);
    if (paraISO(d) > fim) d.setTime(deISO(fim).getTime());
  }
  // Ponto da data de referência com o avanço atual (inclui parciais).
  if (ref >= inicio && ref <= fim) {
    pontos.push({ data: ref, previsto: avancoPrevisto(ts, ref), realizado: avancoReal(ts) });
    pontos.sort((a, b) => a.data.localeCompare(b.data));
  }
  return pontos;
}

export interface PrevisaoEtapa {
  tarefas: number;
  concluidas: number;
  avanco: number;
  /** Maior fim entre as tarefas abertas ou concluídas da etapa. */
  fimPrevisto?: ISODate;
  /** Dias entre o fim previsto pelas tarefas e o gate planejado (positivo = atraso). */
  desvioDias?: number;
}

export function previsaoEtapa(ep: EtapaProjeto, tarefas: Tarefa[]): PrevisaoEtapa {
  const ts = validas(tarefas).filter((t) => t.etapaId === ep.etapaId);
  const fimPrevisto = ts.length ? ts.reduce((m, t) => (t.fim > m ? t.fim : m), ts[0].fim) : undefined;
  return {
    tarefas: ts.length,
    concluidas: ts.filter((t) => t.situacao === 'concluida').length,
    avanco: avancoReal(ts),
    fimPrevisto,
    desvioDias: fimPrevisto && ep.fimPlanejado ? diasEntre(ep.fimPlanejado, fimPrevisto) : undefined,
  };
}

/** Aderência a prazo dos gates: aprovados até a data planejada ÷ gates com data vencida ou aprovados. */
export function aderenciaGates(etapas: EtapaProjeto[], ref: ISODate = hoje()): { noPrazo: number; devidos: number } {
  const devidos = etapas.filter((e) => e.fimPlanejado && (e.situacao === 'aprovada' || e.fimPlanejado <= ref));
  const noPrazo = devidos.filter((e) => e.situacao === 'aprovada' && e.fimReal && e.fimPlanejado && e.fimReal <= e.fimPlanejado);
  return { noPrazo: noPrazo.length, devidos: devidos.length };
}

/** Início padrão da medição dos benefícios: gate de entrega (C no Fluxo, G4 no Vetor/Lastro) ou fim do projeto. */
export function inicioMedicaoPadrao(etapas: { etapa: { codigo: string }; fimPlanejado?: ISODate; fimReal?: ISODate }[], fimProjeto?: ISODate): ISODate | undefined {
  const entrega = etapas.find((e) => e.etapa.codigo === 'C') ?? etapas.find((e) => e.etapa.codigo === 'G4');
  return entrega?.fimReal ?? entrega?.fimPlanejado ?? fimProjeto;
}

export interface ResumoProjeto {
  avancoReal: number;
  avancoPrevisto: number;
  gatesAprovados: number;
  gatesTotal: number;
  gatesNoPrazo: number;
  gatesDevidos: number;
  entregaveisProntos: number;
  entregaveisTotal: number;
  tarefasTotal: number;
  tarefasAtrasadas: number;
  /** Benefício financeiro realizado (KPIs de tipo financeiro), em R$. */
  beneficioRealizado: number;
  beneficioMeta: number;
  /** Parte do realizado que entra no ROI (hard saving). */
  hardSaving: number;
  /** Média do atingimento dos KPIs com medição (0 a 1+). */
  atingimentoMedio?: number;
  /** Pior faixa entre os KPIs medidos (cinza sem medição). */
  farolBeneficio: Farol;
}

export interface DadosIndicadores {
  etapas: EtapaProjeto[];
  tarefas: Tarefa[];
  kpis: Kpi[];
  medicoes: Medicao[];
  entregaveis: { etapaId: string; situacao: string }[];
  tiposKpi: { id: string; financeiro?: boolean; contaRoi?: boolean }[];
}

export function resumoProjeto(d: DadosIndicadores, ref: ISODate = hoje()): ResumoProjeto {
  const ader = aderenciaGates(d.etapas, ref);
  const tipo = new Map(d.tiposKpi.map((t) => [t.id, t]));
  let beneficioRealizado = 0;
  let beneficioMeta = 0;
  let hardSaving = 0;
  const atingimentos: number[] = [];
  const farois: Farol[] = [];
  for (const k of d.kpis) {
    const desemp = desempenhoKpi(k, d.medicoes, ref.slice(0, 7));
    if (desemp.atingimento !== undefined) atingimentos.push(desemp.atingimento);
    if (desemp.faixa) farois.push(FAROL_FAIXA[desemp.faixa]);
    const t = k.tipoId ? tipo.get(k.tipoId) : undefined;
    if (t?.financeiro) {
      beneficioRealizado += desemp.realizado ?? 0;
      beneficioMeta += k.meta ?? 0;
      if (t.contaRoi) hardSaving += desemp.realizado ?? 0;
    }
  }
  const validasT = validas(d.tarefas);
  return {
    avancoReal: avancoReal(d.tarefas),
    avancoPrevisto: avancoPrevisto(d.tarefas, ref),
    gatesAprovados: d.etapas.filter((e) => e.situacao === 'aprovada').length,
    gatesTotal: d.etapas.length,
    gatesNoPrazo: ader.noPrazo,
    gatesDevidos: ader.devidos,
    entregaveisProntos: d.entregaveis.filter((e) => e.situacao === 'entregue' || e.situacao === 'aprovado').length,
    entregaveisTotal: d.entregaveis.length,
    tarefasTotal: validasT.length,
    tarefasAtrasadas: validasT.filter((t) => emAtraso(t, ref)).length,
    beneficioRealizado,
    beneficioMeta,
    hardSaving,
    atingimentoMedio: atingimentos.length ? atingimentos.reduce((a, b) => a + b, 0) / atingimentos.length : undefined,
    farolBeneficio: (['vermelho', 'amarelo', 'verde'] as Farol[]).find((f) => farois.includes(f)) ?? 'cinza',
  };
}

/** Benefício financeiro por mês (só KPIs financeiros consolidados por soma). */
export function beneficioMensal(kpis: Kpi[], medicoes: Medicao[], tiposKpi: { id: string; financeiro?: boolean }[]): Map<string, number> {
  const fin = new Set(kpis.filter((k) => k.agregacao === 'soma' && tiposKpi.find((t) => t.id === k.tipoId)?.financeiro).map((k) => k.id));
  const porMes = new Map<string, number>();
  for (const m of medicoes) if (fin.has(m.kpiId)) porMes.set(m.mes, (porMes.get(m.mes) ?? 0) + m.valor);
  return porMes;
}
