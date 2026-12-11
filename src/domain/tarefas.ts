// Tarefas com datas planejadas e reais. A situação sai das datas: sem % de avanço manual.
import type { ISODate, Tarefa } from './types.ts';
import { diasEntre, somarDias } from './rules.ts';

export type StatusTarefa = 'nao_iniciada' | 'em_andamento' | 'concluida' | 'atrasada' | 'concluida_atraso' | 'cancelada';

export const ROTULO_STATUS_TAREFA: Record<StatusTarefa, string> = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
  atrasada: 'Atrasada',
  concluida_atraso: 'Atrasada (concluída)',
  cancelada: 'Cancelada',
};

/**
 * Atrasada quando a data real passa da planejada, ou quando a data planejada já passou sem a real.
 * Vale para o início e para o fim. Concluída depois do fim planejado fica "Atrasada (concluída)".
 */
export function statusTarefa(t: Tarefa, ref: ISODate): StatusTarefa {
  if (t.situacao === 'cancelada') return 'cancelada';
  const fimReal = t.fimReal ?? (t.situacao === 'concluida' ? (t.concluidaEm ?? t.fim) : undefined);
  if (fimReal) return fimReal > t.fim ? 'concluida_atraso' : 'concluida';
  const atrasoFim = ref > t.fim;
  const atrasoInicio = t.inicioReal ? t.inicioReal > t.inicio : ref > t.inicio;
  if (atrasoFim || atrasoInicio) return 'atrasada';
  return t.inicioReal ? 'em_andamento' : 'nao_iniciada';
}

export const emAtraso = (t: Tarefa, ref: ISODate) => statusTarefa(t, ref) === 'atrasada';

/** Situação, % (usado na curva S e no avanço) e data de conclusão derivados das datas reais. */
export function aplicarDatasReais(t: Tarefa): Tarefa {
  const n: Tarefa = { ...t };
  if (n.fim < n.inicio) n.fim = n.inicio;
  if (n.fimReal && n.inicioReal && n.fimReal < n.inicioReal) n.fimReal = n.inicioReal;
  if (n.situacao === 'cancelada') return n;
  if (n.fimReal) {
    n.situacao = 'concluida';
    n.progresso = 100;
    n.concluidaEm = n.fimReal;
  } else {
    n.situacao = n.inicioReal ? 'em_andamento' : 'a_fazer';
    n.progresso = 0;
    delete n.concluidaEm;
  }
  return n;
}

/** Classe da tag de cada status (vazio = neutra). */
export const TAG_STATUS_TAREFA: Record<StatusTarefa, string> = {
  nao_iniciada: '',
  em_andamento: 'escura',
  concluida: 'ok',
  atrasada: 'erro',
  concluida_atraso: 'alerta',
  cancelada: '',
};

// ---------- dependências (término-início) e baseline ----------

/** Início mais cedo permitido pelas predecessoras: o dia seguinte ao maior fim (planejado) entre elas. */
export function inicioMinimo(t: Tarefa, todas: Tarefa[]): ISODate | undefined {
  const fins = (t.predecessoras ?? []).map((id) => todas.find((x) => x.id === id)).filter((x): x is Tarefa => !!x && x.situacao !== 'cancelada').map((x) => x.fimReal ?? x.fim);
  if (!fins.length) return undefined;
  return somarDias(fins.sort().at(-1)!, 1);
}

/** A tarefa começa antes de alguma predecessora terminar? */
export const violaDependencia = (t: Tarefa, todas: Tarefa[]) => {
  const min = inicioMinimo(t, todas);
  return !!min && (t.inicioReal ?? t.inicio) < min;
};

/** Ligar "pred → t" criaria um ciclo (pred já depende de t, direta ou indiretamente)? */
export function criaCiclo(tId: string, predId: string, todas: Tarefa[]): boolean {
  if (tId === predId) return true;
  const visitados = new Set<string>();
  const pilha = [predId];
  while (pilha.length) {
    const atual = pilha.pop()!;
    if (atual === tId) return true;
    if (visitados.has(atual)) continue;
    visitados.add(atual);
    pilha.push(...(todas.find((x) => x.id === atual)?.predecessoras ?? []));
  }
  return false;
}

/** Empurra o início para depois das predecessoras, mantendo a duração planejada. */
export function ajustarPorPredecessoras(t: Tarefa, todas: Tarefa[]): Tarefa {
  const min = inicioMinimo(t, todas);
  if (!min || t.inicio >= min) return t;
  const dur = diasEntre(t.inicio, t.fim);
  return { ...t, inicio: min, fim: somarDias(min, dur) };
}

/** Desvio do fim em dias corridos contra a baseline (real, se concluída; senão o planejado atual). Positivo = atraso. */
export function desvioBaseline(t: Tarefa): number | undefined {
  if (!t.baseFim) return undefined;
  return diasEntre(t.baseFim, t.fimReal ?? t.fim);
}
