import { gerarId } from '../domain/id';
import type { Transaction } from 'dexie';
import type { Atividade, Etapa, Lookup, Parametro, Pessoa, Projeto } from '../domain/types';
import { MINIMOS, RECOMENDADOS } from './artefatos';
import { atividadesIniciais, CATEGORIAS_CUSTO, FATORES, HORAS_CARTEIRA, PARAMETROS_V3 } from './capacidade-inicial';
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

/** Versão 3 (incremento 3): custos, horas e capacidade com as premissas da planilha. */
export async function migrarParaV3(tx: Transaction) {
  const lookups = tx.table<Lookup, string>('lookups');
  if ((await lookups.where('kind').equals('categoriaCusto').count()) === 0) await lookups.bulkPut(CATEGORIAS_CUSTO);
  const params = tx.table<Parametro, string>('parametros');
  for (const p of PARAMETROS_V3) if (!(await params.get(p.chave))) await params.put(p);

  const pessoas = tx.table<Pessoa, string>('pessoas');
  const todas = await pessoas.toArray();
  for (const p of todas) if (FATORES[p.nome] && p.fatorLideranca === undefined) await pessoas.put({ ...p, fatorLideranca: FATORES[p.nome] });

  const projetos = tx.table<Projeto, string>('projetos');
  for (const p of await projetos.toArray()) {
    if (p.horasPrevistas === undefined && HORAS_CARTEIRA[p.codigo] !== undefined) await projetos.put({ ...p, horasPrevistas: HORAS_CARTEIRA[p.codigo] });
  }
  const atividades = tx.table<Atividade, string>('atividades');
  if ((await atividades.count()) === 0) await atividades.bulkAdd(atividadesIniciais(todas));
}
