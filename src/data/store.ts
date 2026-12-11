import { gerarId } from '../domain/id';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Table } from 'dexie';
import { semCarimbo } from './carimbo';
import { db } from './db';
import { migrarParaV2, migrarParaV3 } from './migracoes';
import { TABELAS, type Auditoria, type Backup, type Tabela } from '../domain/types';

export const VERSAO_BACKUP = 4;

export function novoId(): string {
  return gerarId();
}

function tabela(nome: Tabela): Table<any, string> {
  return db[nome] as Table<any, string>;
}

/** Lê uma tabela inteira e acompanha alterações. undefined enquanto carrega. */
export function useTabela<T>(nome: Tabela): T[] | undefined {
  return useLiveQuery(() => tabela(nome).toArray() as Promise<T[]>, [nome]);
}

export function useRegistro<T>(nome: Tabela, id: string | undefined): T | undefined | null {
  return useLiveQuery(
    async () => (id ? ((await tabela(nome).get(id)) as T | undefined) ?? null : null),
    [nome, id],
  );
}

async function auditar(a: Omit<Auditoria, 'id' | 'em'>) {
  await db.auditoria.add({ ...a, id: novoId(), em: new Date().toISOString() });
}

export async function salvar<T extends { id: string }>(
  nome: Tabela,
  registro: T,
  pessoaId: string,
  acao: Auditoria['acao'] = 'alterar',
  detalhe?: string,
) {
  await db.transaction('rw', [tabela(nome), db.auditoria, db.projetos], async () => {
    await tabela(nome).put(registro);
    await auditar({ pessoaId, tabela: nome, registroId: registro.id, acao, detalhe });
    await marcarAtualizacao(nome, registro);
  });
}

/** Qualquer mudança em algo do projeto conta como atualização (base das pendências por inatividade). */
async function marcarAtualizacao(nome: Tabela, registro: unknown) {
  const projetoId = (registro as { projetoId?: string } | undefined)?.projetoId;
  if (nome !== 'projetos' && projetoId) await db.projetos.update(projetoId, { atualizadoEm: new Date().toISOString() });
}

export async function salvarVarios<T extends { id: string }>(nome: Tabela, registros: T[], pessoaId: string, detalhe?: string) {
  await db.transaction('rw', [tabela(nome), db.auditoria], async () => {
    await tabela(nome).bulkPut(registros);
    await auditar({ pessoaId, tabela: nome, registroId: '*', acao: 'alterar', detalhe: detalhe ?? `${registros.length} registros` });
  });
}

export async function excluir(nome: Tabela, id: string, pessoaId: string) {
  await db.transaction('rw', [tabela(nome), db.auditoria, db.projetos], async () => {
    await marcarAtualizacao(nome, await tabela(nome).get(id));
    await tabela(nome).delete(id);
    await auditar({ pessoaId, tabela: nome, registroId: id, acao: 'excluir' });
  });
}

export async function lerParametro<T extends number | string>(chave: string, padrao: T): Promise<T> {
  const p = await db.parametros.get(chave);
  return (p?.valor as T) ?? padrao;
}

export function blobParaDataUrl(b: Blob): Promise<string> {
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => erro(r.error);
    r.readAsDataURL(b);
  });
}

export async function dataUrlParaBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

export async function exportarTudo(): Promise<Backup> {
  const dados = {} as Backup['dados'];
  for (const nome of TABELAS) dados[nome] = await tabela(nome).toArray();
  // Arquivos anexados viram texto (data URL) para caber no JSON.
  dados.revisoes = await Promise.all(
    (dados.revisoes as { arquivo?: Blob }[]).map(async (r) => (r.arquivo instanceof Blob ? { ...r, arquivo: await blobParaDataUrl(r.arquivo) } : r)),
  );
  return { formato: 'vmo-plataforma', versao: VERSAO_BACKUP, exportadoEm: new Date().toISOString(), dados };
}

export function validarBackup(obj: unknown): obj is Backup {
  const b = obj as Backup;
  return !!b && b.formato === 'vmo-plataforma' && typeof b.dados === 'object' && Array.isArray(b.dados.projetos);
}

/** Substitui toda a base pelo conteúdo do arquivo. */
export async function importarTudo(backup: Backup, pessoaId: string) {
  const tabelas = TABELAS.map(tabela);
  if (Array.isArray(backup.dados.revisoes)) {
    backup.dados.revisoes = await Promise.all(
      (backup.dados.revisoes as { arquivo?: unknown }[]).map(async (r) =>
        typeof r.arquivo === 'string' && r.arquivo.startsWith('data:') ? { ...r, arquivo: await dataUrlParaBlob(r.arquivo) } : r,
      ),
    );
  }
  // Backup da versão 1 (sem KPIs/entregáveis): importa e completa como na migração.
  const v1 = !backup.dados.kpis;
  const v2 = !backup.dados.atividades;
  await semCarimbo(() => db.transaction('rw', [...tabelas, db.sincronias], async () => {
    // Base trocada inteira: a foto das trocas de pacote deixa de valer.
    await db.sincronias.clear();
    for (const nome of TABELAS) {
      await tabela(nome).clear();
      const linhas = backup.dados[nome];
      if (Array.isArray(linhas) && linhas.length) await tabela(nome).bulkAdd(linhas);
    }
    await auditar({ pessoaId, tabela: '*', registroId: '*', acao: 'importar', detalhe: `Backup de ${backup.exportadoEm}` });
  }));
  if (v1) await db.transaction('rw', db.tables, (tx) => migrarParaV2(tx));
  if (v2) await db.transaction('rw', db.tables, (tx) => migrarParaV3(tx));
}

export async function baseVazia(): Promise<boolean> {
  return (await db.programas.count()) === 0;
}

export function baixarArquivo(nomeArquivo: string, conteudo: BlobPart, tipo = 'application/json') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function salvarParametro(chave: string, valor: number | string, pessoaId: string) {
  await db.transaction('rw', [db.parametros, db.auditoria], async () => {
    await db.parametros.put({ chave, valor });
    await auditar({ pessoaId, tabela: 'parametros', registroId: chave, acao: 'alterar', detalhe: String(valor) });
  });
}
