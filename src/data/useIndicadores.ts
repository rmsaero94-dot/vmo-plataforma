import { useMemo } from 'react';
import { useTabela } from './store';
import type { Base } from './useBase';
import { resumoProjeto, type ResumoProjeto } from '../domain/indicadores';
import { horasPrevistas, resumoCusto, type ResumoCusto } from '../domain/custos';
import { hoje } from '../domain/rules';
import { ETAPA_GERAL } from '../domain/types';
import type { PontoAtencao, StatusSemanal, Apontamento, CustoArea, CustoDireto, Entregavel, Kpi, Medicao, Parametro, Projeto, Tarefa } from '../domain/types';

export interface Indicadores {
  tarefas: Tarefa[];
  kpis: Kpi[];
  medicoes: Medicao[];
  entregaveis: Entregavel[];
  apontamentos: Apontamento[];
  custos: CustoDireto[];
  custosArea: CustoArea[];
  statusSemanais: StatusSemanal[];
  riscos: PontoAtencao[];
  parametro: (chave: string, padrao: number) => number;
  resumo: (p: Projeto) => ResumoProjeto;
  custo: (p: Projeto) => ResumoCusto;
  valorHora: (pessoaId?: string) => number;
}

/** Tabelas de execução (tarefas, KPIs, medições, entregáveis) e o resumo calculado de cada projeto. */
export function useIndicadores(base: Base | undefined): Indicadores | undefined {
  const tarefas = useTabela<Tarefa>('tarefas');
  const kpis = useTabela<Kpi>('kpis');
  const medicoes = useTabela<Medicao>('medicoes');
  const entregaveis = useTabela<Entregavel>('entregaveis');
  const parametros = useTabela<Parametro>('parametros');
  const apontamentos = useTabela<Apontamento>('apontamentos');
  const custos = useTabela<CustoDireto>('custos');
  const custosArea = useTabela<CustoArea>('custosArea');
  const statusSemanais = useTabela<StatusSemanal>('statusSemanais');
  const riscos = useTabela<PontoAtencao>('riscos');

  return useMemo(() => {
    if (!base || !tarefas || !kpis || !medicoes || !entregaveis || !parametros || !apontamentos || !custos || !custosArea || !statusSemanais || !riscos) return undefined;
    const agrupar = <T,>(xs: T[], chave: (x: T) => string) => {
      const m = new Map<string, T[]>();
      xs.forEach((x) => m.set(chave(x), [...(m.get(chave(x)) ?? []), x]));
      return m;
    };
    const tPorProj = agrupar(tarefas, (t) => t.projetoId);
    const kPorProj = agrupar(kpis, (k) => k.projetoId);
    const ePorProj = agrupar(entregaveis.filter((e) => e.etapaId !== ETAPA_GERAL), (e) => e.projetoId);
    const epPorProj = agrupar(base.etapasProjeto, (e) => e.projetoId);
    const tiposKpi = base.lista('tipoKpi');
    const cache = new Map<string, ResumoProjeto>();
    const cacheCusto = new Map<string, ResumoCusto>();
    const parametro = (chave: string, padrao: number) => Number(parametros.find((p) => p.chave === chave)?.valor ?? padrao);
    const hhPadrao = parametro('hh.valorPadrao', 75);
    const valorHora = (pessoaId?: string) => base.pessoa(pessoaId)?.valorHora ?? hhPadrao;
    const aPorProj = agrupar(apontamentos, (a) => a.projetoId);
    const cPorProj = agrupar(custos, (c) => c.projetoId);
    const ref = hoje();
    return {
      tarefas,
      kpis,
      medicoes,
      entregaveis,
      apontamentos,
      custos,
      custosArea,
      statusSemanais,
      riscos,
      parametro,
      valorHora,
      custo: (p) => {
        let r = cacheCusto.get(p.id);
        if (!r) {
          r = resumoCusto({
            projeto: p,
            horasPrevistas: horasPrevistas(p, base.portes.find((x) => x.id === p.porteId), base.pessoa(p.liderId)),
            apontamentos: aPorProj.get(p.id) ?? [],
            custos: cPorProj.get(p.id) ?? [],
            valorHora,
            valorHoraLider: valorHora(p.liderId),
            ref,
          });
          cacheCusto.set(p.id, r);
        }
        return r;
      },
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
  }, [base, tarefas, kpis, medicoes, entregaveis, parametros, apontamentos, custos, custosArea, statusSemanais, riscos]);
}
