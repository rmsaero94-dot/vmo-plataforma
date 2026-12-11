import Dexie, { type Table } from 'dexie';
import type {
  Apontamento,
  Atividade,
  Auditoria,
  CustoArea,
  CustoDireto,
  Registro,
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
import { migrarParaV2, migrarParaV3, migrarParaV5 } from './migracoes';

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
  apontamentos!: Table<Apontamento, string>;
  custos!: Table<CustoDireto, string>;
  custosArea!: Table<CustoArea, string>;
  atividades!: Table<Atividade, string>;
  registros!: Table<Registro, string>;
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
    // v3 (incremento 3): horas apontadas, custos diretos, custo da área e outras atividades.
    this.version(3)
      .stores({
        apontamentos: 'id, projetoId, pessoaId',
        custos: 'id, projetoId',
        custosArea: 'id, mes',
        atividades: 'id, pessoaId',
      })
      .upgrade((tx) => migrarParaV3(tx));
    // v4 (incremento 4): atas e notas do projeto.
    this.version(4).stores({ registros: 'id, projetoId, data' });
    // v5 (incremento 6): setor e diretoria.
    this.version(5).stores({}).upgrade((tx) => migrarParaV5(tx));
  }
}

export const db = new VmoDB();
