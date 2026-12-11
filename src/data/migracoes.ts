import { gerarId } from '../domain/id';
import type { Transaction } from 'dexie';
import type { Etapa, Lookup, Parametro, Projeto } from '../domain/types';
import { MINIMOS, RECOMENDADOS } from './artefatos';
import { entregaveisMinimos, kpisDoTexto, lookupsNovos } from './geradores';

type ProjetoV1 = Projeto & { equipeIds?: string[] };

export const PARAMETROS_V2: Parametro[] = [
  { chave: 'roi.custoAreaAnual', valor: 1_450_000 },
  { chave: 'roi.meta', valor: 1.5 },
];

/** Converte uma base da versão 1 (incremento 1) para a versão 2 sem perder dados. */
export async function migrarParaV2(tx: Transaction) {
  const lookups = tx.table<Lookup, string>('lookups');
  for (const kind of ['tipoKpi', 'tipoDocumento'] as const) {
    if ((await lookups.where('kind').equals(kind).count()) === 0) await lookups.bulkPut(lookupsNovos(kind));
  }
  const params = tx.table<Parametro, string>('parametros');
  for (const p of PARAMETROS_V2) if (!(await params.get(p.chave))) await params.put(p);

  // Artefatos mínimos e recomendados revisados conforme os manuais Rev.02.
  const tabEtapas = tx.table<Etapa, string>('etapas');
  for (const e of await tabEtapas.toArray()) {
    if (MINIMOS[e.id] || RECOMENDADOS[e.id]) await tabEtapas.put({ ...e, artefatos: MINIMOS[e.id] ?? [], recomendados: RECOMENDADOS[e.id] ?? [] });
  }
  const etapas = await tabEtapas.toArray();
  const projetos = tx.table<ProjetoV1, string>('projetos');
  const todos = await projetos.toArray();
  for (const p of todos) {
    const { equipeIds, ...resto } = p;
    const novo: Projeto = {
      ...resto,
      equipe: p.equipe ?? (equipeIds ?? []).map((pessoaId) => ({ id: gerarId(), pessoaId })),
    };
    await projetos.put(novo);
    await tx.table('kpis').bulkAdd(kpisDoTexto(novo));
    if (novo.programaId) await tx.table('entregaveis').bulkAdd(entregaveisMinimos(novo, etapas));
  }
}
