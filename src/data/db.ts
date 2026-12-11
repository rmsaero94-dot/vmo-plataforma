import Dexie, { type Table } from 'dexie';
import type {
  Auditoria,
  Entregavel,
  Etapa,
  EtapaProjeto,
  Kpi,
  Lookup,
  Medicao,
  Parametro,
  Pessoa,
  Porte,
  Programa,
  Projeto,
  Revisao,
  Tarefa,
} from '../domain/types';
import { migrarParaV2 } from './migracoes';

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
  kpis!: Table<Kpi, string>;
  medicoes!: Table<Medicao, string>;
  entregaveis!: Table<Entregavel, string>;
  revisoes!: Table<Revisao, string>;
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
    // v2 (incremento 2): KPIs e medições, entregáveis com revisões, equipe com nome livre.
    this.version(2)
      .stores({
        kpis: 'id, projetoId',
        medicoes: 'id, kpiId',
        entregaveis: 'id, projetoId, etapaId',
        revisoes: 'id, entregavelId',
      })
      .upgrade((tx) => migrarParaV2(tx));
  }
}

export const db = new VmoDB();
