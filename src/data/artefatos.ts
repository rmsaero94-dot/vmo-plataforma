// Artefatos por etapa, conforme os Manuais Operacionais Vetor, Fluxo e Lastro (Rev.02, dez/2026).
// Mínimos: viram entregáveis obrigatórios do projeto. Recomendados: sugestões ao adicionar um entregável.
// Ficam gravados na etapa e podem ser alterados em Cadastros.

export const MINIMOS: Record<string, string[]> = {
  'et-vet-g1': ['Project Charter (Termo de Abertura)'],
  'et-vet-g2': ['EAP / WBS', 'Matriz RACI', 'Registro de riscos'],
  'et-vet-g3': ['Change log (controle de mudanças)'],
  'et-vet-g4': ['Termo de encerramento'],

  'et-flx-d': ['Project Charter', 'SIPOC'],
  'et-flx-m': ['Fluxograma'],
  'et-flx-a': ['Ishikawa'],
  'et-flx-i': ['5W2H', 'Matriz de priorização', 'VSM futuro (plano de solução)'],
  'et-flx-c': ['Plano de controle e padronização', 'Termo de entrega e one-pager'],

  'et-las-g0': ['Termo de abertura da onda'],
  'et-las-g1': ['Arquitetura de processos (cadeia de valor e SIPOC)', 'BPMN AS-IS validado'],
  'et-las-g2': ['BPMN TO-BE aprovado', 'Matriz RACI e alçadas', 'Fichas de indicadores de processo'],
  'et-las-g3': ['POPs publicados'],
  'et-las-g4': ['Termo de encerramento da onda'],
};

/** Saíram dos mínimos em 18/12/2026: cronograma, orçamento e KPIs já vivem nas abas da plataforma. */
export const REMOVIDOS_DOS_MINIMOS = ['Cronograma', 'Orçamento / Baseline de custos', 'Baseline dos indicadores', 'Pareto'];

export const RECOMENDADOS: Record<string, string[]> = {
  'et-vet-g1': ['Business case (estudo de viabilidade)', 'Registro de partes interessadas', 'Objetivos, benefícios esperados e justificativa', 'Premissas, restrições e riscos iniciais'],
  'et-vet-g2': ['Plano de gerenciamento do projeto', 'Declaração do escopo', 'Dicionário da EAP', 'Plano de comunicação', 'Plano de aquisições e contratações', 'Plano de qualidade', 'Plano de recursos'],
  'et-vet-g3': [
    'Plano de ação', 'Registro de atividades e entregas', 'Registro de decisões', 'Registro de impedimentos e pendências', 'Relatório de status',
    'Documentação técnica e evidências das entregas', 'Relatório de desempenho físico-financeiro', 'Registro de riscos e problemas', 'Análise de valor agregado (EVM)',
  ],
  'et-vet-g4': ['Termo de aceite das entregas', 'Relatório final do projeto', 'Apuração dos resultados e benefícios', 'Lições aprendidas', 'Documentação final e transferência para operação'],
  'et-vet-g5': ['Validação do benefício pela Controladoria'],

  'et-flx-d': ['A3', 'Problema e justificativa', 'Objetivos e metas (SMART)', 'Escopo e não escopo'],
  'et-flx-m': ['VSM do estado atual', 'Gemba walk', 'Plano de coleta de dados', 'Desperdícios identificados e classificados'],
  'et-flx-a': ['5 Porquês', 'Matriz causa x efeito', 'Coleta e análise de dados'],
  'et-flx-i': ['Brainstorming estruturado', 'FMEA', 'Plano de contramedidas', 'Cronograma de implementação', 'Kaizen', 'Registro de testes e validações', 'Gestão de pendências e riscos'],
  'et-flx-c': ['Procedimento operacional (POP)', 'Instrução de trabalho', 'Gestão visual', 'Treinamento dos envolvidos', 'Lições aprendidas e encerramento'],
  'et-flx-com': ['Comparativo antes x depois', 'Análise estatística dos resultados', 'Apuração de ganhos financeiros e operacionais', 'Validação pelo responsável da área'],
  'et-flx-sus': ['Auditoria de sustentação'],

  'et-las-g0': ['Mapa de partes interessadas do setor', 'Cadeia de valor do setor (N0)', 'Inventário e priorização dos processos', 'Agenda de entrevistas e workshops', 'Plano de comunicação da onda', 'Avaliação inicial de maturidade'],
  'et-las-g1': ['VSM dos processos críticos', 'Matriz de interfaces com outras áreas', 'Inventário de sistemas, planilhas e controles', 'Registro de dores, desperdícios e causas', 'Linha base dos indicadores', 'Organograma e atribuições atuais'],
  'et-las-g2': ['VSM futuro dos processos críticos', 'Análise de lacunas AS-IS x TO-BE', 'Papéis e descrição de funções', 'Ritos de gestão do setor', 'Requisitos de sistema e formulários', 'Plano de implantação por processo'],
  'et-las-g3': ['Formulários, checklists e modelos', 'Plano e registros de treinamento', 'Piloto e ajustes por processo', 'Comunicado de mudança por processo', 'Registro de riscos e pendências', 'Ajustes de sistema implantados'],
  'et-las-g4': ['Painel de indicadores de processo', 'Lições aprendidas da onda'],
  'et-las-g5': ['Auditoria de aderência aos POPs', 'Registro de desvios e tratativas', 'Backlog de melhorias enviado ao Fluxo', 'Revisão periódica dos POPs'],
};
