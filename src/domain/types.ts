// Modelo de dados da plataforma VMO.
// Datas são strings ISO "AAAA-MM-DD" para serializar sem perda em JSON e, depois, em SQL Server.

export type ID = string;
export type ISODate = string;

export type Perfil = 'gestor' | 'lider' | 'sponsor';

/** Tabelas genéricas editáveis no módulo Cadastros. */
export type LookupKind =
  | 'unidade'
  | 'setor'
  | 'diretoria'
  | 'frente'
  | 'objetivo'
  | 'origem'
  | 'status'
  | 'artefato'
  | 'cargo'
  | 'tipoKpi'
  | 'tipoDocumento'
  | 'categoriaCusto';

export type StatusCategoria = 'backlog' | 'ativo' | 'finalizado' | 'cancelado';

export interface Lookup {
  id: ID;
  kind: LookupKind;
  codigo?: string;
  nome: string;
  ordem: number;
  ativo: boolean;
  /** Só para kind = 'status'. */
  categoria?: StatusCategoria;
  /** Só para kind = 'tipoKpi': valor em R$. */
  financeiro?: boolean;
  /** Só para kind = 'tipoKpi': entra no ROI (hard saving). */
  contaRoi?: boolean;
}

export interface Programa {
  id: ID;
  nome: string;
  prefixo: string; // VET, FLX, LAS
  cor: string;
  descricao: string;
  logo?: 'vetor' | 'fluxo' | 'lastro';
  ordem: number;
  ativo: boolean;
}

export interface Porte {
  id: ID;
  programaId: ID;
  codigo: string; // P, M, G, GG
  horasLider: number;
  beltReferencia?: string;
  prazoRefMeses?: number;
  carenciaMeses?: number;
  /** Divisão da duração entre as etapas de execução (Fluxo: D, M, A, I, C). Chave = etapaId. */
  divisaoPrazo?: Record<ID, number>;
}

export interface Etapa {
  id: ID;
  programaId: ID;
  codigo: string; // G0, D, M...
  nome: string;
  ordem: number;
  decisor: string;
  /** Percentual das horas do líder previsto para a etapa (0 a 1). */
  pctHoras: number;
  /** Entregáveis mínimos obrigatórios da etapa. */
  artefatos: string[];
  /** Sugestões ao adicionar entregáveis (kit recomendado do manual). */
  recomendados?: string[];
}

export interface Pessoa {
  id: ID;
  nome: string;
  cargoId?: ID;
  email?: string;
  perfil: Perfil;
  /** Diretoria da pessoa (sponsor). Os projetos entram no gráfico por diretoria pelo sponsor. */
  diretoriaId?: ID;
  /** Integra a equipe do VMO (entra na capacidade). */
  equipeVmo: boolean;
  /** Vaga ainda sem nome (ex.: Especialista em contratação). */
  placeholder: boolean;
  /** Pessoa que assumiu a vaga; o histórico continua ligado ao placeholder. */
  substitutoId?: ID;
  /** R$/h. Visível só ao perfil Gestor. */
  valorHora?: number;
  /** Multiplica as horas do porte quando a pessoa lidera (maturidade). Padrão 1. */
  fatorLideranca?: number;
  /** Ocupação máxima aceitável (1 = 100%). Padrão: parâmetro de sobrecarga. */
  limiteCarga?: number;
  ativo: boolean;
  /** Acesso (fase local): usuário de login, hash e sal da senha. Fase servidor: conta Microsoft. */
  login?: string;
  senhaHash?: string;
  senhaSal?: string;
  /** Senha provisória definida pelo gestor: troca obrigatória no próximo acesso. */
  trocarSenha?: boolean;
  ultimoAcesso?: string;
}

export interface MembroEquipe {
  id: ID;
  /** Pessoa cadastrada; se vazio, usa nomeLivre. */
  pessoaId?: ID;
  nomeLivre?: string;
  papel?: string;
}

export type Aprovacao = 'pendente' | 'aprovado' | 'devolvido';
export type Trilha = 'cascata' | 'agil';
export type PapelExcelencia = 'executora' | 'mentora';

export interface Projeto {
  id: ID;
  codigo: string;
  /** Vazio só em ideias do backlog ainda sem programa definido. */
  programaId?: ID;
  /** Preenchido quando é subprojeto. */
  paiId?: ID;
  nome: string;
  objetivo: string;
  /** Texto livre herdado da planilha; os KPIs estruturados ficam na tabela kpis. */
  kpisTexto: string;
  liderId?: ID;
  sponsorId?: ID;
  equipe: MembroEquipe[];
  statusId: ID;
  aprovacao: Aprovacao;
  comentarioAprovacao?: string;
  porteId?: ID;
  trilha?: Trilha;
  papelExcelencia?: PapelExcelencia;
  frenteId?: ID;
  origemId?: ID;
  objetivoIds: ID[];
  unidadeId?: ID;
  setorId?: ID;
  etapaAtualId?: ID;
  inicioPlanejado?: ISODate;
  fimPlanejado?: ISODate;
  inicioReal?: ISODate;
  fimReal?: ISODate;
  /** Horas previstas do líder. Vazio = horas do porte × fator de liderança do líder. */
  horasPrevistas?: number;
  /** Orçamento de custos diretos (compras, serviços), em R$. Com orçamento mensal, é a soma dele. */
  orcamentoDireto?: number;
  /** Orçamento mensal CAPEX/OPEX (plano do gestor). */
  orcamentoMensal?: OrcamentoMes[];
  /** Estimativa para terminar (ETC) dos custos diretos, informada pelo líder. Vazio = o que falta do orçamento. */
  etcDireto?: number;
  observacoes?: string;
  /** Quando a baseline do cronograma foi congelada (e quantas vezes). */
  baselineEm?: string;
  baselineVersao?: number;
  /** Foto da proposta no momento da devolução (para destacar o que o líder mudou no reenvio). */
  fotoDevolucao?: import('./proposta.ts').FotoProposta;
  criadoPor: ID;
  criadoEm: string;
  atualizadoEm: string;
}

export type SituacaoEtapa = 'nao_iniciada' | 'em_andamento' | 'aguardando_aprovacao' | 'aprovada' | 'devolvida';

export interface EtapaProjeto {
  id: ID;
  projetoId: ID;
  etapaId: ID;
  inicioPlanejado?: ISODate;
  fimPlanejado?: ISODate;
  fimReal?: ISODate;
  situacao: SituacaoEtapa;
  comentario?: string;
}

export type SituacaoTarefa = 'a_fazer' | 'em_andamento' | 'concluida' | 'cancelada';

export interface Tarefa {
  id: ID;
  projetoId: ID;
  paiId?: ID;
  nome: string;
  /** Início e fim planejados. */
  inicio: ISODate;
  fim: ISODate;
  inicioReal?: ISODate;
  fimReal?: ISODate;
  /** Derivado das datas reais (0 ou 100); mantido para a curva S e o avanço. */
  progresso: number; // 0 a 100
  responsavelId?: ID;
  situacao: SituacaoTarefa;
  marco: boolean;
  etapaId?: ID;
  ordem: number;
  /** Data em que chegou a 100% (alimenta a curva S realizada). */
  concluidaEm?: ISODate;
  /** Baseline congelada (datas planejadas no momento do congelamento). */
  baseInicio?: ISODate;
  baseFim?: ISODate;
  /** Predecessoras término-início: esta tarefa só começa depois do fim delas. */
  predecessoras?: ID[];
}

export type Sentido = 'maior' | 'menor';
export type Agregacao = 'soma' | 'media' | 'ultimo';

/** Indicador que mede o benefício do projeto. */
export interface Kpi {
  id: ID;
  projetoId: ID;
  codigo: string; // VET-01-K1
  nome: string;
  tipoId?: ID;
  unidade: string;
  sentido: Sentido;
  agregacao: Agregacao;
  linhaBase?: number;
  /** Faixas de desempenho: mínimo aceitável, meta e superação (todas no sentido do KPI). */
  minimo?: number;
  meta?: number;
  superacao?: number;
  formaMedicao?: string;
  responsavelId?: ID;
  /** Início dos 12 meses de acompanhamento. Padrão: gate de entrega (C / G4). */
  inicioMedicao?: ISODate;
  ordem: number;
  /** Ciclo do benefício: projetado → em estabilização → comprovado (comprovação só pelo coordenador). Vazio = projetado. */
  statusBeneficio?: StatusBeneficio;
  validadoPor?: ID;
  validadoEm?: ISODate;
  validacaoObs?: string;
}

export type StatusBeneficio = 'projetado' | 'estabilizacao' | 'comprovado';
export const ROTULO_STATUS_BENEFICIO: Record<StatusBeneficio, string> = { projetado: 'Projetado', estabilizacao: 'Em estabilização', comprovado: 'Comprovado' };

export interface Medicao {
  id: ID;
  kpiId: ID;
  mes: string; // AAAA-MM
  valor: number;
  comentario?: string;
}

export type SituacaoEntregavel = 'pendente' | 'em_elaboracao' | 'entregue' | 'aprovado';

export interface Entregavel {
  id: ID;
  projetoId: ID;
  etapaId: ID;
  nome: string;
  tipoDocumentoId?: ID;
  /** Mínimo exigido pelo manual do programa. */
  obrigatorio: boolean;
  situacao: SituacaoEntregavel;
  responsavelId?: ID;
  prazo?: ISODate;
  ordem: number;
}

export interface Revisao {
  id: ID;
  entregavelId: ID;
  numero: number; // 0, 1, 2...
  data: string;
  autorId: ID;
  descricao?: string;
  arquivoNome?: string;
  arquivoTipo?: string;
  arquivoTamanho?: number;
  /** Conteúdo do arquivo (no backup vira data URL). */
  arquivo?: Blob;
}

/** Horas apontadas pelo líder no projeto. */
export interface Apontamento {
  id: ID;
  projetoId: ID;
  pessoaId: ID;
  data: ISODate;
  horas: number;
  descricao?: string;
}

/** Custo direto realizado do projeto (compra, serviço etc.). */
export interface CustoDireto {
  id: ID;
  projetoId: ID;
  data: ISODate;
  categoriaId?: ID;
  descricao: string;
  fornecedor?: string;
  valor: number;
  /** CAPEX ou OPEX (vazio = OPEX). */
  natureza?: 'capex' | 'opex';
  /** Comprometido = pedido ou contrato emitido, ainda não pago. Vazio = realizado. */
  situacao?: 'comprometido' | 'realizado';
  /** Momento do lançamento; define a ordem da lista (novo vai para o fim). */
  criadoEm?: string;
}

/** Orçamento de custos diretos de um mês. */
export interface OrcamentoMes {
  mes: string; // AAAA-MM
  capex: number;
  opex: number;
}

/** Custo mensal da área (VMO). Visível só ao gestor; é o denominador do ROI. */
export interface CustoArea {
  id: ID;
  mes: string; // AAAA-MM
  descricao: string;
  valor: number;
}

/** Atividade fora de projetos que consome capacidade (gestão, ritos, owners, capacitação). */
export interface Atividade {
  id: ID;
  pessoaId: ID;
  nome: string;
  frente?: string;
  horasMes: number;
  inicio: string; // AAAA-MM
  fim: string; // AAAA-MM
}

/** Entregáveis com esta etapa são documentos gerais do projeto (fora dos gates). */
export const ETAPA_GERAL = 'geral';

export type TipoRegistro = 'ata' | 'nota';

/** Ata de reunião ou nota do projeto (diário de bordo). */
export interface Registro {
  id: ID;
  projetoId: ID;
  tipo: TipoRegistro;
  data: ISODate;
  titulo: string;
  participantes?: string;
  conteudo: string;
  decisoes?: string;
  encaminhamentos?: string;
  autorId: ID;
  criadoEm: string;
}

/** Status semanal do líder (RF19/RF20). O farol é o calculado pela régua no momento do registro. */
export interface StatusSemanal {
  id: ID;
  projetoId: ID;
  data: ISODate;
  farol: 'verde' | 'amarelo' | 'vermelho' | 'cinza';
  /** Avanço real no registro (0 a 1). */
  avanco: number;
  realizado: string;
  proximos: string;
  atencao?: string;
  autorId: ID;
}

export type TipoPonto = 'risco' | 'issue' | 'decisao';
export type SituacaoPonto = 'aberto' | 'tratando' | 'fechado';

/** Risco, issue (problema já ocorrido) ou decisão pendente do projeto (RF21). */
export interface PontoAtencao {
  id: ID;
  projetoId: ID;
  tipo: TipoPonto;
  titulo: string;
  descricao?: string;
  donoId?: ID;
  prazo?: ISODate;
  /** Só risco: 1 baixa, 2 média, 3 alta. */
  probabilidade?: 1 | 2 | 3;
  /** Risco e issue: 1 baixo, 2 médio, 3 alto. */
  impacto?: 1 | 2 | 3;
  /** Plano de resposta, ação corretiva ou decisão tomada. */
  resposta?: string;
  situacao: SituacaoPonto;
  /** Levar ao Comitê. */
  escalonar: boolean;
  criadoEm: string;
  fechadoEm?: ISODate;
}

export interface Parametro {
  chave: string;
  valor: number | string;
}

export interface Auditoria {
  id: ID;
  em: string;
  pessoaId: ID;
  tabela: string;
  registroId: ID;
  acao: 'criar' | 'alterar' | 'excluir' | 'aprovar' | 'devolver' | 'importar';
  detalhe?: string;
}

/** Documento elaborado na plataforma a partir de um modelo (Charter, EAP, FMEA...). Ligado a um entregável. */
export interface Formulario {
  id: ID;
  projetoId: ID;
  entregavelId?: ID;
  modeloId: string;
  /** Conteúdo atual (campos do modelo). */
  dados: Record<string, unknown>;
  /** Número da última versão salva (0 = ainda não salvo). */
  versao: number;
  atualizadoPor?: ID;
  atualizadoEm?: string;
}

/** Cada gravação do documento: quem, quando, o que mudou e a foto completa dos dados. */
export interface FormularioVersao {
  id: ID;
  formularioId: ID;
  projetoId: ID;
  versao: number;
  em: string;
  autorId: ID;
  alterados: string[];
  comentario?: string;
  dados: Record<string, unknown>;
  /** Número da revisão oficial emitida a partir desta versão (aparece nas revisões do entregável). */
  revisao?: number;
}

export const TABELAS = [
  'lookups',
  'programas',
  'portes',
  'etapas',
  'pessoas',
  'projetos',
  'etapasProjeto',
  'tarefas',
  'kpis',
  'medicoes',
  'entregaveis',
  'revisoes',
  'apontamentos',
  'custos',
  'custosArea',
  'atividades',
  'registros',
  'statusSemanais',
  'riscos',
  'formularios',
  'formulariosHist',
  'parametros',
  'auditoria',
] as const;
export type Tabela = (typeof TABELAS)[number];

export interface Backup {
  formato: 'vmo-plataforma';
  versao: number;
  exportadoEm: string;
  dados: Record<Tabela, unknown[]>;
}
