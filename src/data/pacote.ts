// Exporta e importa pacotes de projetos (JSON). Importar substitui só os projetos escolhidos; o resto da base fica intocado.
import { db } from './db';
import { blobParaDataUrl, dataUrlParaBlob, novoId, VERSAO_BACKUP } from './store';
import { comSubprojetos } from '../domain/pacote';
import { proximoCodigo } from '../domain/rules';
import type { Lookup, Apontamento, CustoDireto, Entregavel, EtapaProjeto, Kpi, Medicao, Pessoa, Projeto, Registro, Revisao, Tarefa } from '../domain/types';

export interface PacoteProjetos {
  formato: 'vmo-pacote';
  versao: number;
  exportadoEm: string;
  exportadoPor: { id: string; nome: string };
  dados: {
    projetos: Projeto[];
    etapasProjeto: EtapaProjeto[];
    tarefas: Tarefa[];
    kpis: Kpi[];
    medicoes: Medicao[];
    entregaveis: Entregavel[];
    revisoes: (Omit<Revisao, 'arquivo'> & { arquivo?: Blob | string })[];
    apontamentos: Apontamento[];
    custos: CustoDireto[];
    registros: Registro[];
    /** Cadastros de apoio: entram só se não existirem no destino (nunca sobrescrevem). */
    pessoas?: Pessoa[];
    lookups?: Lookup[];
  };
}

/** Tabelas ligadas ao projeto pelo campo projetoId. */
const POR_PROJETO = ['etapasProjeto', 'tarefas', 'kpis', 'entregaveis', 'apontamentos', 'custos', 'registros'] as const;

export function validarPacote(obj: unknown): obj is PacoteProjetos {
  const p = obj as PacoteProjetos;
  return !!p && p.formato === 'vmo-pacote' && Array.isArray(p.dados?.projetos);
}

export async function exportarPacote(ids: string[], autor: Pessoa): Promise<PacoteProjetos> {
  const todos = await db.projetos.toArray();
  const escolhidos = new Set(comSubprojetos(ids, todos));
  const de = async <T,>(nome: (typeof POR_PROJETO)[number]) => (await db.table(nome).where('projetoId').anyOf([...escolhidos]).toArray()) as T[];
  const kpis = await de<Kpi>('kpis');
  const entregaveis = await de<Entregavel>('entregaveis');
  const revisoes = await db.revisoes.where('entregavelId').anyOf(entregaveis.map((e) => e.id)).toArray();
  return {
    formato: 'vmo-pacote',
    versao: VERSAO_BACKUP,
    exportadoEm: new Date().toISOString(),
    exportadoPor: { id: autor.id, nome: autor.nome },
    dados: {
      projetos: todos.filter((p) => escolhidos.has(p.id)),
      etapasProjeto: await de('etapasProjeto'),
      tarefas: await de('tarefas'),
      kpis,
      medicoes: await db.medicoes.where('kpiId').anyOf(kpis.map((k) => k.id)).toArray(),
      entregaveis,
      // Arquivos anexados vão junto, como texto (data URL).
      revisoes: await Promise.all(revisoes.map(async (r) => (r.arquivo instanceof Blob ? { ...r, arquivo: await blobParaDataUrl(r.arquivo) } : r))),
      apontamentos: await de('apontamentos'),
      custos: await de('custos'),
      registros: await de('registros'),
      // Sem valor de HH: dado restrito ao gestor.
      pessoas: (await db.pessoas.toArray()).map(({ valorHora: _v, ...p }) => p),
      lookups: await db.lookups.toArray(),
    },
  };
}

/** Substitui, na base local, os projetos escolhidos (e tudo que é deles) pelo conteúdo do pacote. */
export async function importarPacote(pacote: PacoteProjetos, ids: string[], pessoaId: string) {
  const d = pacote.dados;
  const sel = new Set(comSubprojetos(ids, d.projetos).filter((id) => d.projetos.some((p) => p.id === id)));
  const doSel = <T extends { projetoId: string }>(xs: T[] = []) => xs.filter((x) => sel.has(x.projetoId));
  const kpis = doSel(d.kpis);
  const entregaveis = doSel(d.entregaveis);
  const idsKpi = new Set(kpis.map((k) => k.id));
  const idsEnt = new Set(entregaveis.map((e) => e.id));
  const revisoes = await Promise.all(
    (d.revisoes ?? []).filter((r) => idsEnt.has(r.entregavelId)).map(async (r) => ({ ...r, arquivo: typeof r.arquivo === 'string' && r.arquivo.startsWith('data:') ? await dataUrlParaBlob(r.arquivo) : r.arquivo })),
  );
  await db.transaction('rw', [db.projetos, db.medicoes, db.revisoes, db.auditoria, db.pessoas, db.lookups, ...POR_PROJETO.map((n) => db.table(n))], async () => {
    const locais = await db.projetos.toArray();
    const projetos = d.projetos.filter((p) => sel.has(p.id)).map((p) => {
      // Projeto novo com código já usado aqui: recebe o próximo código livre do mesmo prefixo.
      const emUso = !locais.some((l) => l.id === p.id) && locais.some((l) => l.codigo === p.codigo);
      if (!emUso || p.paiId) return p;
      const codigo = proximoCodigo(p.codigo.split('-')[0], [...locais.map((l) => l.codigo), ...d.projetos.map((x) => x.codigo)]);
      locais.push({ ...p, codigo });
      return { ...p, codigo };
    });
    // Remove o que a base local tem desses projetos (inclusive o que foi apagado no outro computador).
    const kpisLocais = await db.kpis.where('projetoId').anyOf([...sel]).primaryKeys();
    const entLocais = await db.entregaveis.where('projetoId').anyOf([...sel]).primaryKeys();
    await db.medicoes.where('kpiId').anyOf(kpisLocais as string[]).delete();
    await db.revisoes.where('entregavelId').anyOf(entLocais as string[]).delete();
    for (const n of POR_PROJETO) await db.table(n).where('projetoId').anyOf([...sel]).delete();
    // Pessoas e listas que o outro computador tem e este não (ex.: membro novo cadastrado pelo gestor).
    const pessoasAqui = new Set((await db.pessoas.toCollection().primaryKeys()) as string[]);
    const lookupsAqui = new Set((await db.lookups.toCollection().primaryKeys()) as string[]);
    await db.pessoas.bulkAdd((d.pessoas ?? []).filter((x) => !pessoasAqui.has(x.id)));
    await db.lookups.bulkAdd((d.lookups ?? []).filter((x) => !lookupsAqui.has(x.id)));
    await db.projetos.bulkPut(projetos);
    await db.etapasProjeto.bulkPut(doSel(d.etapasProjeto));
    await db.tarefas.bulkPut(doSel(d.tarefas));
    await db.kpis.bulkPut(kpis);
    await db.medicoes.bulkPut((d.medicoes ?? []).filter((m) => idsKpi.has(m.kpiId)));
    await db.entregaveis.bulkPut(entregaveis);
    await db.revisoes.bulkPut(revisoes as Revisao[]);
    await db.apontamentos.bulkPut(doSel(d.apontamentos));
    await db.custos.bulkPut(doSel(d.custos));
    await db.registros.bulkPut(doSel(d.registros));
    await db.auditoria.add({
      id: novoId(), em: new Date().toISOString(), pessoaId, tabela: 'projetos', registroId: '*', acao: 'importar',
      detalhe: `Pacote de ${pacote.exportadoPor.nome} (${new Date(pacote.exportadoEm).toLocaleString('pt-BR')}): ${projetos.map((p) => p.codigo).join(', ')}`,
    });
  });
}
