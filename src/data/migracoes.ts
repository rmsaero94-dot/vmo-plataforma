import { gerarId } from '../domain/id';
import type { Transaction } from 'dexie';
import type { Atividade, Entregavel, Etapa, Lookup, Parametro, Pessoa, Projeto, Tarefa } from '../domain/types';
import { aplicarDatasReais } from '../domain/tarefas';
import { MINIMOS, RECOMENDADOS, REMOVIDOS_DOS_MINIMOS } from './artefatos';
import { atividadesIniciais, CATEGORIAS_CUSTO, FATORES, HORAS_CARTEIRA, PARAMETROS_V3 } from './capacidade-inicial';
import { classificar, entregaveisMinimos, kpisDoTexto, lookupsNovos } from './geradores';
import { SETORES, UNIDADE_LIQUIDOS } from '../domain/classificacao';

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

/** v5 (incremento 6): listas de setor e diretoria; unidade e setor sugeridos para projetos sem esses campos. */
export async function migrarParaV5(tx: Transaction) {
  const lookups = tx.table<Lookup, string>('lookups');
  if ((await lookups.where('kind').equals('setor').count()) === 0)
    await lookups.bulkPut(SETORES.map((nome, i) => ({ id: `setor-${i + 1}`, kind: 'setor' as const, nome, ordem: i + 1, ativo: true })));
  const unidades = await lookups.where('kind').equals('unidade').toArray();
  if (!unidades.some((u) => u.nome === UNIDADE_LIQUIDOS))
    await lookups.put({ id: gerarId(), kind: 'unidade', nome: UNIDADE_LIQUIDOS, ordem: unidades.length + 1, ativo: true });
  const todas = await lookups.toArray();
  const projetos = tx.table<Projeto, string>('projetos');
  // Só projetos da carga inicial (id prj-…); os criados na plataforma ficam como estão.
  for (const p of (await projetos.toArray()).filter((x) => x.id.startsWith('prj-'))) {
    const c = classificar(p.nome, todas);
    if (!p.unidadeId || !p.setorId) await projetos.put({ ...p, unidadeId: p.unidadeId ?? c.unidadeId, setorId: p.setorId ?? c.setorId });
  }
}

/** v7 (incremento 8): parâmetro do status semanal. */
export async function migrarParaV7(tx: Transaction) {
  const params = tx.table<Parametro, string>('parametros');
  if (!(await params.get('status.diasCorte'))) await params.put({ chave: 'status.diasCorte', valor: 7 });
}

/** v8: tarefas com datas reais no lugar do % manual. Concluída ganha fim real; iniciada ganha início real. */
export async function migrarParaV8(tx: Transaction) {
  await tx
    .table<Tarefa, string>('tarefas')
    .toCollection()
    .modify((t) => {
      if (t.situacao === 'concluida' && !t.fimReal) t.fimReal = t.concluidaEm ?? t.fim;
      if ((t.fimReal || t.situacao === 'em_andamento' || t.progresso > 0) && !t.inicioReal) t.inicioReal = t.fimReal && t.fimReal < t.inicio ? t.fimReal : t.inicio;
      Object.assign(t, aplicarDatasReais(t));
      if (!t.fimReal && t.situacao !== 'cancelada') delete t.concluidaEm;
    });
}

/**
 * v10 (18/12/2026): Cronograma, Orçamento, Baseline dos indicadores e Pareto saem dos documentos mínimos.
 * Entregável sem revisão nem documento elaborado é apagado; com conteúdo, fica como opcional.
 */
export async function migrarParaV10(tx: Transaction) {
  const fora = new Set(REMOVIDOS_DOS_MINIMOS);
  await tx
    .table<Etapa, string>('etapas')
    .toCollection()
    .modify((e) => {
      e.artefatos = (e.artefatos ?? []).filter((a) => !fora.has(a));
    });
  const entregaveis = tx.table<Entregavel, string>('entregaveis');
  for (const en of await entregaveis.toArray()) {
    if (!en.obrigatorio || !fora.has(en.nome)) continue;
    const temRevisao = (await tx.table('revisoes').where('entregavelId').equals(en.id).count()) > 0;
    const temDocumento = (await tx.table('formularios').where('entregavelId').equals(en.id).count()) > 0;
    if (temRevisao || temDocumento) await entregaveis.put({ ...en, obrigatorio: false });
    else await entregaveis.delete(en.id);
  }
}
