import { useLiveQuery } from 'dexie-react-hooks';
import type { Table } from 'dexie';
import { db } from './db';
import { TABELAS, type Auditoria, type Backup, type Tabela } from '../domain/types';

export const VERSAO_BACKUP = 1;

export function novoId(): string {
  return crypto.randomUUID();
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
  await db.transaction('rw', [tabela(nome), db.auditoria], async () => {
    await tabela(nome).put(registro);
    await auditar({ pessoaId, tabela: nome, registroId: registro.id, acao, detalhe });
  });
}

export async function salvarVarios<T extends { id: string }>(nome: Tabela, registros: T[], pessoaId: string, detalhe?: string) {
  await db.transaction('rw', [tabela(nome), db.auditoria], async () => {
    await tabela(nome).bulkPut(registros);
    await auditar({ pessoaId, tabela: nome, registroId: '*', acao: 'alterar', detalhe: detalhe ?? `${registros.length} registros` });
  });
}

export async function excluir(nome: Tabela, id: string, pessoaId: string) {
  await db.transaction('rw', [tabela(nome), db.auditoria], async () => {
    await tabela(nome).delete(id);
    await auditar({ pessoaId, tabela: nome, registroId: id, acao: 'excluir' });
  });
}

export async function lerParametro<T extends number | string>(chave: string, padrao: T): Promise<T> {
  const p = await db.parametros.get(chave);
  return (p?.valor as T) ?? padrao;
}

export async function exportarTudo(): Promise<Backup> {
  const dados = {} as Backup['dados'];
  for (const nome of TABELAS) dados[nome] = await tabela(nome).toArray();
  return { formato: 'vmo-plataforma', versao: VERSAO_BACKUP, exportadoEm: new Date().toISOString(), dados };
}

export function validarBackup(obj: unknown): obj is Backup {
  const b = obj as Backup;
  return !!b && b.formato === 'vmo-plataforma' && typeof b.dados === 'object' && Array.isArray(b.dados.projetos);
}

/** Substitui toda a base pelo conteúdo do arquivo. */
export async function importarTudo(backup: Backup, pessoaId: string) {
  const tabelas = TABELAS.map(tabela);
  await db.transaction('rw', tabelas, async () => {
    for (const nome of TABELAS) {
      await tabela(nome).clear();
      const linhas = backup.dados[nome];
      if (Array.isArray(linhas) && linhas.length) await tabela(nome).bulkAdd(linhas);
    }
    await auditar({ pessoaId, tabela: '*', registroId: '*', acao: 'importar', detalhe: `Backup de ${backup.exportadoEm}` });
  });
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
