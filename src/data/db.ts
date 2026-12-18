import Dexie, { type Table } from 'dexie';
import type {
  Formulario,
  FormularioVersao,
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
  PontoAtencao,
  StatusSemanal,
  Tarefa,
} from '../domain/types';
import { migrarParaV10, migrarParaV2, migrarParaV3, migrarParaV5, migrarParaV7, migrarParaV8 } from './migracoes';
import { middlewareCarimbo } from './carimbo';

/** Foto dos registros de um projeto na última troca de pacote (para saber o que foi excluído depois). */
export interface Sincronia {
  projetoId: string;
  ids: string[];
  excluidos: string[];
}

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
  sincronias!: Table<Sincronia, string>;
  statusSemanais!: Table<StatusSemanal, string>;
  formularios!: Table<Formulario, string>;
  formulariosHist!: Table<FormularioVersao, string>;
  riscos!: Table<PontoAtencao, string>;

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
    // v6 (incremento 7): foto da última troca de pacote por projeto.
    this.version(6).stores({ sincronias: 'projetoId' });
    // v7 (incremento 8): status semanal; riscos, issues e decisões.
    this.version(7).stores({ statusSemanais: 'id, projetoId, data', riscos: 'id, projetoId' }).upgrade((tx) => migrarParaV7(tx));
    this.version(8).stores({}).upgrade((tx) => migrarParaV8(tx));
    // v9 (incremento 10): documentos elaborados na plataforma e o histórico de versões.
    this.version(9).stores({ formularios: 'id, projetoId, entregavelId', formulariosHist: 'id, formularioId, projetoId' });
    // v10 (18/12): documentos mínimos revisados; senha local por pessoa (campos novos, sem índice).
    this.version(10).stores({}).upgrade((tx) => migrarParaV10(tx));
    this.use(middlewareCarimbo);
  }
}

export const db = new VmoDB();
