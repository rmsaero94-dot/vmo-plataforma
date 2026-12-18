// Exporta e importa pacotes de projetos (JSON). Importar mescla, registro a registro, só os projetos escolhidos;
// o resto da base fica intocado. Regra em domain/mesclar.ts.
import { db } from './db';
import { blobParaDataUrl, dataUrlParaBlob, novoId, VERSAO_BACKUP } from './store';
import { comSubprojetos } from '../domain/pacote';
import { contagemVazia, excluidosDesde, mesclarRegistros, type ComCarimbo, type Contagem } from '../domain/mesclar';
import { semCarimbo } from './carimbo';
import { proximoCodigo } from '../domain/rules';
import type { Formulario, FormularioVersao, PontoAtencao, StatusSemanal, Lookup, Apontamento, CustoDireto, Entregavel, EtapaProjeto, Kpi, Medicao, Pessoa, Projeto, Registro, Revisao, Tarefa } from '../domain/types';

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
    /** Pacotes da versão inc7 ou anterior não trazem. */
    statusSemanais?: StatusSemanal[];
    riscos?: PontoAtencao[];
    /** Pacotes até a inc9 não trazem. */
    formularios?: Formulario[];
    formulariosHist?: FormularioVersao[];
    /** Cadastros de apoio: entram só se não existirem no destino (nunca sobrescrevem). */
    pessoas?: Pessoa[];
    lookups?: Lookup[];
  };
  /** Por projeto: ids de registros excluídos no computador de origem desde a última troca. */
  excluidos?: Record<string, string[]>;
}

/** Tabelas ligadas ao projeto pelo campo projetoId. */
const POR_PROJETO = ['etapasProjeto', 'tarefas', 'kpis', 'entregaveis', 'apontamentos', 'custos', 'registros', 'statusSemanais', 'riscos', 'formularios', 'formulariosHist'] as const;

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
  const excluidos = await atualizarFotos([...escolhidos]);
  return {
    excluidos,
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
      statusSemanais: await de('statusSemanais'),
      riscos: await de('riscos'),
      formularios: await de('formularios'),
      formulariosHist: await de('formulariosHist'),
      // Sem valor de HH: dado restrito ao gestor.
      pessoas: (await db.pessoas.toArray()).map(({ valorHora: _v, login: _l, senhaHash: _h, senhaSal: _s, trocarSenha: _t, ultimoAcesso: _u, ...p }) => p),
      lookups: await db.lookups.toArray(),
    },
  };
}

/** Todos os ids de registros de um projeto (inclui medições e revisões, que se ligam por KPI e entregável). */
async function idsDoProjeto(projetoId: string): Promise<string[]> {
  const ids: string[] = [];
  for (const n of POR_PROJETO) ids.push(...((await db.table(n).where('projetoId').equals(projetoId).primaryKeys()) as string[]));
  const kpis = (await db.kpis.where('projetoId').equals(projetoId).primaryKeys()) as string[];
  const ents = (await db.entregaveis.where('projetoId').equals(projetoId).primaryKeys()) as string[];
  ids.push(...((await db.medicoes.where('kpiId').anyOf(kpis).primaryKeys()) as string[]));
  ids.push(...((await db.revisoes.where('entregavelId').anyOf(ents).primaryKeys()) as string[]));
  return ids;
}

/** Atualiza a foto da troca e devolve, por projeto, o que foi excluído aqui desde a troca anterior. */
async function atualizarFotos(projetoIds: string[], recebidos: Record<string, string[]> = {}): Promise<Record<string, string[]>> {
  const saida: Record<string, string[]> = {};
  await db.transaction('rw', [db.sincronias, db.medicoes, db.revisoes, ...POR_PROJETO.map((n) => db.table(n))], async () => {
    for (const projetoId of projetoIds) {
      const atuais = await idsDoProjeto(projetoId);
      const agora = new Set(atuais);
      const excluidos = [...new Set([...excluidosDesde(await db.sincronias.get(projetoId), atuais), ...(recebidos[projetoId] ?? [])])].filter((id) => !agora.has(id));
      await db.sincronias.put({ projetoId, ids: atuais, excluidos });
      saida[projetoId] = excluidos;
    }
  });
  return saida;
}

export interface ResultadoImportacao extends Contagem {
  projetos: string[];
}

/** Mescla, na base local, os projetos escolhidos com o conteúdo do pacote. */
export async function importarPacote(pacote: PacoteProjetos, ids: string[], pessoaId: string): Promise<ResultadoImportacao> {
  const d = pacote.dados;
  const sel = [...new Set(comSubprojetos(ids, d.projetos).filter((id) => d.projetos.some((p) => p.id === id)))];
  const revisoesRemotas = await Promise.all(
    (d.revisoes ?? []).map(async (r) => ({ ...r, arquivo: typeof r.arquivo === 'string' && r.arquivo.startsWith('data:') ? await dataUrlParaBlob(r.arquivo) : r.arquivo })),
  );
  const conta = contagemVazia();
  const codigos: string[] = [];
  await semCarimbo(() =>
    db.transaction('rw', [db.projetos, db.medicoes, db.revisoes, db.auditoria, db.pessoas, db.lookups, db.sincronias, ...POR_PROJETO.map((n) => db.table(n))], async () => {
      // Pessoas e listas que o outro computador tem e este não (ex.: membro novo cadastrado pelo gestor).
      const pessoasAqui = new Set((await db.pessoas.toCollection().primaryKeys()) as string[]);
      const lookupsAqui = new Set((await db.lookups.toCollection().primaryKeys()) as string[]);
      await db.pessoas.bulkAdd((d.pessoas ?? []).filter((x) => !pessoasAqui.has(x.id)));
      await db.lookups.bulkAdd((d.lookups ?? []).filter((x) => !lookupsAqui.has(x.id)));

      const locais = await db.projetos.toArray();
      for (const projetoId of sel) {
        const remoto = d.projetos.find((p) => p.id === projetoId)!;
        const local = locais.find((p) => p.id === projetoId);
        // Projeto: fica o mais recente (carimbo; sem carimbo, a última atualização).
        const chave = (p: Projeto) => (p as Projeto & ComCarimbo).alteradoEm ?? '';
        if (!local) {
          // Projeto novo com código já usado aqui: recebe o próximo código livre do mesmo prefixo.
          const emUso = locais.some((l) => l.codigo === remoto.codigo) && !remoto.paiId;
          const codigo = emUso ? proximoCodigo(remoto.codigo.split('-')[0], [...locais.map((l) => l.codigo), ...d.projetos.map((x) => x.codigo)]) : remoto.codigo;
          const novo = { ...remoto, codigo };
          locais.push(novo);
          await db.projetos.put(novo);
        } else if (chave(remoto) > chave(local) || (!chave(remoto) && !chave(local) && remoto.atualizadoEm > local.atualizadoEm)) {
          await db.projetos.put({ ...remoto, atualizadoEm: remoto.atualizadoEm > local.atualizadoEm ? remoto.atualizadoEm : local.atualizadoEm });
        } else if (remoto.atualizadoEm > local.atualizadoEm) {
          await db.projetos.put({ ...local, atualizadoEm: remoto.atualizadoEm });
        }
        codigos.push((locais.find((p) => p.id === projetoId) ?? remoto).codigo);

        const foto = await db.sincronias.get(projetoId);
        const exclRemoto = new Set(pacote.excluidos?.[projetoId] ?? []);
        const exclLocal = new Set(excluidosDesde(foto, await idsDoProjeto(projetoId)));
        const mesclar = async <T extends ComCarimbo>(tabela: string, aqui: T[], la: T[]) => {
          const { gravar, remover } = mesclarRegistros(aqui, la, exclRemoto, exclLocal, conta);
          if (remover.length) await db.table(tabela).bulkDelete(remover);
          if (gravar.length) await db.table(tabela).bulkPut(gravar);
        };
        for (const n of POR_PROJETO) {
          const aqui = (await db.table(n).where('projetoId').equals(projetoId).toArray()) as ComCarimbo[];
          const la = ((d[n] ?? []) as (ComCarimbo & { projetoId: string })[]).filter((x) => x.projetoId === projetoId);
          await mesclar(n, aqui, la);
        }
        // Medições e revisões seguem os KPIs e entregáveis que ficaram.
        const kpis = (await db.kpis.where('projetoId').equals(projetoId).primaryKeys()) as string[];
        const ents = (await db.entregaveis.where('projetoId').equals(projetoId).primaryKeys()) as string[];
        const kpisRemotos = new Set((d.kpis ?? []).filter((k) => k.projetoId === projetoId).map((k) => k.id));
        const entsRemotos = new Set((d.entregaveis ?? []).filter((e) => e.projetoId === projetoId).map((e) => e.id));
        await mesclar('medicoes', await db.medicoes.where('kpiId').anyOf(kpis).toArray(), (d.medicoes ?? []).filter((m) => kpisRemotos.has(m.kpiId) && kpis.includes(m.kpiId)));
        await mesclar('revisoes', await db.revisoes.where('entregavelId').anyOf(ents).toArray(), (revisoesRemotas as Revisao[]).filter((r) => entsRemotos.has(r.entregavelId) && ents.includes(r.entregavelId)));
        // Sobras: medições e revisões de KPIs/entregáveis que deixaram de existir.
        const orfasMed = await db.medicoes.filter((m) => !kpis.includes(m.kpiId) && kpisRemotos.has(m.kpiId)).primaryKeys();
        await db.medicoes.bulkDelete(orfasMed as string[]);
      }
      await db.auditoria.add({
        id: novoId(), em: new Date().toISOString(), pessoaId, tabela: 'projetos', registroId: '*', acao: 'importar',
        detalhe: `Pacote de ${pacote.exportadoPor.nome} (${new Date(pacote.exportadoEm).toLocaleString('pt-BR')}), mesclado: ${codigos.join(', ')}. ${conta.novos} novos, ${conta.atualizados} atualizados, ${conta.removidos} excluídos.`,
      });
    }),
  );
  await atualizarFotos(sel, pacote.excluidos);
  return { ...conta, projetos: codigos };
}
