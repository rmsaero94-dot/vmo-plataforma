import Dexie, { type Table } from 'dexie';
import type {
  Auditoria,
  Etapa,
  EtapaProjeto,
  Lookup,
  Parametro,
  Pessoa,
  Porte,
  Programa,
  Projeto,
  Tarefa,
} from '../domain/types';

// Fase local: tudo fica no IndexedDB do navegador.
// Fase servidor: a mesma interface de store.ts passa a chamar a API (SQL Server).
export class VmoDB extends Dexie {
  lookups!: Table<Lookup, string>;
  programas!: Table<Programa, string>;
  portes!: Table<Porte, string>;
  etapas!: Table<Etapa, string>;
  pessoas!: Table<Pessoa, string>;
  projetos!: Table<Projeto, string>;
  etapasProjeto!: Table<EtapaProjeto, string>;
  tarefas!: Table<Tarefa, string>;
  parametros!: Table<Parametro, string>;
  auditoria!: Table<Auditoria, string>;

  constructor() {
    super('vmo-plataforma');
    this.version(1).stores({
      lookups: 'id, kind',
      programas: 'id',
      portes: 'id, programaId',
      etapas: 'id, programaId',
      pessoas: 'id, perfil',
      projetos: 'id, programaId, paiId, liderId, codigo',
      etapasProjeto: 'id, projetoId',
      tarefas: 'id, projetoId',
      parametros: 'chave',
      auditoria: 'id, registroId, em',
    });
  }
}

export const db = new VmoDB();
