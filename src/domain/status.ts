// Status semanal e riscos/issues/decisões do projeto: regras puras.
import type { ISODate, PontoAtencao, SituacaoPonto, StatusSemanal, TipoPonto } from './types.ts';
import { diasEntre } from './rules.ts';

export type Criticidade = 'alta' | 'media' | 'baixa';

export const TIPO_PONTO: Record<TipoPonto, string> = { risco: 'Risco', issue: 'Problema', decisao: 'Decisão pendente' };
export const SITUACAO_PONTO: Record<SituacaoPonto, string> = { aberto: 'Aberto', tratando: 'Em tratamento', fechado: 'Fechado' };
/** Rótulo e classe da etiqueta na tela. */
export const TAG_CRITICIDADE: Record<Criticidade, [string, string]> = { alta: ['Alta', 'erro'], media: ['Média', 'alerta'], baixa: ['Baixa', ''] };


/**
 * Criticidade: risco = probabilidade × impacto (≥ 6 alta, ≥ 3 média); issue = impacto;
 * decisão pendente vencida = alta, senão média. Escalonado ao Comitê é sempre alta.
 */
export function criticidade(p: PontoAtencao, ref: ISODate): Criticidade {
  if (p.escalonar && p.situacao !== 'fechado') return 'alta';
  if (p.tipo === 'decisao') return p.prazo && p.prazo < ref ? 'alta' : 'media';
  const nota = p.tipo === 'risco' ? (p.probabilidade ?? 2) * (p.impacto ?? 2) : (p.impacto ?? 2) * 2;
  return nota >= 6 ? 'alta' : nota >= 3 ? 'media' : 'baixa';
}

export const abertos = (ps: PontoAtencao[]) => ps.filter((p) => p.situacao !== 'fechado');

/** Pontos em aberto com prazo vencido. */
export function vencidos(ps: PontoAtencao[], ref: ISODate) {
  return abertos(ps).filter((p) => p.prazo && p.prazo < ref);
}

/** Último status do projeto (mais recente por data). */
export function ultimoStatus(st: StatusSemanal[]): StatusSemanal | undefined {
  return [...st].sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id))[0];
}

/** Dias desde o último status; sem status, conta desde o início do projeto (ou 0 se ainda não começou). */
export function diasSemStatus(st: StatusSemanal[], inicio: ISODate | undefined, ref: ISODate): number {
  const u = ultimoStatus(st);
  const desde = u?.data ?? inicio;
  if (!desde || desde > ref) return 0;
  return diasEntre(desde, ref);
}

/** Rascunho do novo status: textos do anterior (RF20), farol e avanço de agora. */
export function rascunhoStatus(anterior: StatusSemanal | undefined, base: Omit<StatusSemanal, 'realizado' | 'proximos' | 'atencao'>): StatusSemanal {
  return {
    ...base,
    // O que era "próximos passos" vira o ponto de partida do "realizado".
    realizado: anterior?.proximos ?? '',
    proximos: '',
    atencao: anterior?.atencao,
  };
}
