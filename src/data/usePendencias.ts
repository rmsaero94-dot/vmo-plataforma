import { useMemo } from 'react';
import type { Base } from './useBase';
import type { Indicadores } from './useIndicadores';
import { pendencias, type Pendencia } from '../domain/pendencias';
import { inicioMedicaoPadrao } from '../domain/indicadores';
import { hoje } from '../domain/rules';
import type { Pessoa } from '../domain/types';

export function usePendencias(base: Base | undefined, ind: Indicadores | undefined, usuario: Pessoa | undefined): Pendencia[] {
  return useMemo(() => {
    if (!base || !ind || !usuario) return [];
    return pendencias(
      usuario,
      {
        projetos: base.projetos,
        categoria: base.categoria,
        etapas: base.etapas,
        etapasProjeto: base.etapasProjeto,
        tarefas: ind.tarefas,
        entregaveis: ind.entregaveis,
        kpis: ind.kpis,
        medicoes: ind.medicoes,
        inicioMedicao: (p) => inicioMedicaoPadrao(base.etapasDe(p), p.fimPlanejado),
        diasSemAtualizacao: ind.parametro('pendencia.diasSemAtualizacao', 7),
        statusSemanais: ind.statusSemanais,
        riscos: ind.riscos,
        diasStatus: ind.parametro('status.diasCorte', 7),
      },
      hoje(),
    );
  }, [base, ind, usuario]);
}
