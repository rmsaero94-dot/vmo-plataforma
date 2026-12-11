import { useMemo } from 'react';
import { useTabela } from './store';
import type { Base } from './useBase';
import { resumoProjeto, type ResumoProjeto } from '../domain/indicadores';
import type { Entregavel, Kpi, Medicao, Parametro, Projeto, Tarefa } from '../domain/types';

export interface Indicadores {
  tarefas: Tarefa[];
  kpis: Kpi[];
  medicoes: Medicao[];
  entregaveis: Entregavel[];
  parametro: (chave: string, padrao: number) => number;
  resumo: (p: Projeto) => ResumoProjeto;
}

/** Tabelas de execução (tarefas, KPIs, medições, entregáveis) e o resumo calculado de cada projeto. */
export function useIndicadores(base: Base | undefined): Indicadores | undefined {
  const tarefas = useTabela<Tarefa>('tarefas');
  const kpis = useTabela<Kpi>('kpis');
  const medicoes = useTabela<Medicao>('medicoes');
  const entregaveis = useTabela<Entregavel>('entregaveis');
  const parametros = useTabela<Parametro>('parametros');

  return useMemo(() => {
    if (!base || !tarefas || !kpis || !medicoes || !entregaveis || !parametros) return undefined;
    const agrupar = <T,>(xs: T[], chave: (x: T) => string) => {
      const m = new Map<string, T[]>();
      xs.forEach((x) => m.set(chave(x), [...(m.get(chave(x)) ?? []), x]));
      return m;
    };
    const tPorProj = agrupar(tarefas, (t) => t.projetoId);
    const kPorProj = agrupar(kpis, (k) => k.projetoId);
    const ePorProj = agrupar(entregaveis, (e) => e.projetoId);
    const epPorProj = agrupar(base.etapasProjeto, (e) => e.projetoId);
    const tiposKpi = base.lista('tipoKpi');
    const cache = new Map<string, ResumoProjeto>();
    return {
      tarefas,
      kpis,
      medicoes,
      entregaveis,
      parametro: (chave, padrao) => Number(parametros.find((p) => p.chave === chave)?.valor ?? padrao),
      resumo: (p) => {
        let r = cache.get(p.id);
        if (!r) {
          const ks = kPorProj.get(p.id) ?? [];
          const ids = new Set(ks.map((k) => k.id));
          r = resumoProjeto({
            etapas: epPorProj.get(p.id) ?? [],
            tarefas: tPorProj.get(p.id) ?? [],
            kpis: ks,
            medicoes: medicoes.filter((m) => ids.has(m.kpiId)),
            entregaveis: ePorProj.get(p.id) ?? [],
            tiposKpi,
          });
          cache.set(p.id, r);
        }
        return r;
      },
    };
  }, [base, tarefas, kpis, medicoes, entregaveis, parametros]);
}
