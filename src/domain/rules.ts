// Regras de negócio puras (sem acesso a dados), para testar e reutilizar na API.
import type { Etapa, EtapaProjeto, ISODate, Lookup, Pessoa, Porte, Projeto, StatusCategoria } from './types';

const DIA = 86_400_000;

export function hoje(): ISODate {
  return paraISO(new Date());
}

export function paraISO(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export function deISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function somarDias(s: ISODate, dias: number): ISODate {
  const d = deISO(s);
  d.setDate(d.getDate() + dias);
  return paraISO(d);
}

export function somarMeses(s: ISODate, meses: number): ISODate {
  const d = deISO(s);
  const dia = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + meses);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dia, ultimo));
  return paraISO(d);
}

export function diasEntre(a: ISODate, b: ISODate): number {
  return Math.round((deISO(b).getTime() - deISO(a).getTime()) / DIA);
}

export function formatarData(s?: ISODate): string {
  if (!s) return '';
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function formatarMoeda(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

/** Próximo código livre do programa: VET-07, FLX-14... */
export function proximoCodigo(prefixo: string, existentes: string[]): string {
  const re = new RegExp(`^${prefixo}-(\\d+)$`);
  const max = existentes.reduce((m, c) => {
    const r = re.exec(c);
    return r ? Math.max(m, Number(r[1])) : m;
  }, 0);
  return `${prefixo}-${String(max + 1).padStart(2, '0')}`;
}

/** Subprojeto herda o código do pai: VET-01.1, VET-01.2... */
export function proximoCodigoSub(codigoPai: string, existentes: string[]): string {
  const prefixo = `${codigoPai}.`;
  const max = existentes
    .filter((c) => c.startsWith(prefixo))
    .reduce((m, c) => Math.max(m, Number(c.slice(prefixo.length)) || 0), 0);
  return `${prefixo}${max + 1}`;
}

/** Porte cujas horas de referência ficam mais próximas das horas informadas. */
export function porteMaisProximo(portes: Porte[], horas: number): Porte | undefined {
  return [...portes].sort((a, b) => Math.abs(a.horasLider - horas) - Math.abs(b.horasLider - horas))[0];
}

/**
 * Datas planejadas das etapas.
 * - Etapas com percentual em porte.divisaoPrazo dividem a duração (regra do Fluxo por porte).
 * - Etapas antes delas acontecem no início; a primeira depois delas recebe a carência do porte.
 * - Sem divisão no porte, a duração é repartida pelo percentual de horas de cada etapa.
 */
export function gerarDatasEtapas(
  inicio: ISODate,
  fim: ISODate,
  etapas: Etapa[],
  porte?: Porte,
): Record<string, { inicio: ISODate; fim: ISODate }> {
  const ordenadas = [...etapas].sort((a, b) => a.ordem - b.ordem);
  const duracao = Math.max(diasEntre(inicio, fim), 1);
  const divisao = porte?.divisaoPrazo && Object.keys(porte.divisaoPrazo).length ? porte.divisaoPrazo : undefined;
  const pesos = ordenadas.map((e) => (divisao ? divisao[e.id] ?? 0 : e.pctHoras));
  const totalPeso = pesos.reduce((a, b) => a + b, 0) || 1;
  const primeiraComPeso = pesos.findIndex((p) => p > 0);
  const ultimaComPeso = pesos.length - 1 - [...pesos].reverse().findIndex((p) => p > 0);

  const out: Record<string, { inicio: ISODate; fim: ISODate }> = {};
  // Como na planilha: cada etapa arredonda a própria duração; a última fecha no fim.
  let diasUsados = 0;
  let cursor = inicio;
  ordenadas.forEach((e, i) => {
    if (i < primeiraComPeso) {
      out[e.id] = { inicio, fim: inicio };
      return;
    }
    if (i <= ultimaComPeso) {
      diasUsados += Math.round((duracao * pesos[i]) / totalPeso);
      const fimEtapa = i === ultimaComPeso ? fim : somarDias(inicio, diasUsados);
      out[e.id] = { inicio: cursor, fim: fimEtapa };
      cursor = fimEtapa;
      return;
    }
    // Depois da entrega: carência (estabilização) e marcos seguintes na mesma data.
    const carencia = porte?.carenciaMeses ?? 0;
    const fimPos = carencia ? somarMeses(fim, carencia) : fim;
    out[e.id] = { inicio: fim, fim: fimPos };
  });
  return out;
}

export type Farol = 'verde' | 'amarelo' | 'vermelho' | 'cinza';

/** Regra dos manuais: até 5% verde, 5 a 10% amarelo, acima de 10% ou marco perdido vermelho. */
export function farolPorDesvio(desvioPct: number, marcoPerdido = false): Farol {
  if (marcoPerdido || desvioPct > 0.1) return 'vermelho';
  if (desvioPct > 0.05) return 'amarelo';
  return 'verde';
}

/**
 * Farol de prazo: maior atraso entre as etapas vencidas e não aprovadas, sobre a duração do projeto.
 * Marco perdido = etapa vencida há mais de 10% da duração.
 */
export function farolPrazo(projeto: Projeto, etapas: EtapaProjeto[], categoria: StatusCategoria | undefined, ref = hoje()): Farol {
  if (categoria !== 'ativo' || !projeto.inicioPlanejado || !projeto.fimPlanejado) return 'cinza';
  if (ref < projeto.inicioPlanejado) return 'verde';
  const duracao = Math.max(diasEntre(projeto.inicioPlanejado, projeto.fimPlanejado), 1);
  const atraso = etapas.reduce((m, e) => {
    if (!e.fimPlanejado || e.situacao === 'aprovada') return m;
    return Math.max(m, diasEntre(e.fimPlanejado, ref));
  }, 0);
  return farolPorDesvio(atraso / duracao);
}

export function categoriaStatus(statusId: string | undefined, status: Lookup[]): StatusCategoria | undefined {
  return status.find((s) => s.id === statusId)?.categoria;
}

/** Percentual do prazo decorrido (0 a 1). */
export function prazoDecorrido(inicio?: ISODate, fim?: ISODate, ref = hoje()): number {
  if (!inicio || !fim) return 0;
  const total = diasEntre(inicio, fim);
  if (total <= 0) return ref >= fim ? 1 : 0;
  return Math.min(1, Math.max(0, diasEntre(inicio, ref) / total));
}

export function nomePessoa(pessoas: Pessoa[], id?: string): string {
  if (!id) return '';
  const p = pessoas.find((x) => x.id === id);
  if (!p) return '';
  const sub = p.substitutoId ? pessoas.find((x) => x.id === p.substitutoId) : undefined;
  return sub ? sub.nome : p.nome;
}
