// Documentos elaborados na própria plataforma: modelos (campos), cálculos e comparação de versões.
// Sem dependência de tela ou banco, para testar com node --test.

export type TipoCampo = 'texto' | 'area' | 'data' | 'numero' | 'pessoa' | 'opcao';

export interface Coluna {
  id: string;
  rotulo: string;
  tipo: TipoCampo | 'calc';
  opcoes?: string[];
  /** Largura relativa na tela e na impressão (padrão 1). */
  peso?: number;
  /** Colunas calculadas: recebem a linha e devolvem o valor exibido. */
  calc?: (l: Linha) => string | number | undefined;
}

export type Linha = Record<string, string>;

export type Item =
  | { tipo: TipoCampo; id: string; rotulo: string; opcoes?: string[]; largura?: 3 | 4 | 6 | 12; ajuda?: string }
  | { tipo: 'tabela'; id: string; rotulo: string; colunas: Coluna[]; ajuda?: string; /** Recuo pela quantidade de pontos no código (EAP). */ recuoPor?: string }
  | { tipo: 'matriz'; id: string; rotulo: string; rotuloLinha: string; rotuloColuna: string; valores: string[]; pesos?: boolean; ajuda?: string }
  | { tipo: 'ishikawa'; id: string; rotulo: string; ajuda?: string };

export interface Secao {
  titulo: string;
  itens: Item[];
}

export interface Modelo {
  id: string;
  nome: string;
  /** Como reconhecer o entregável pelo nome (sem acento, minúsculo). */
  reconhece: RegExp;
  secoes: Secao[];
  /** Assinaturas no rodapé da impressão. */
  assinaturas?: string[];
}

export interface Matriz {
  colunas: { id: string; nome: string; peso?: string }[];
  linhas: { id: string; nome: string; v: Record<string, string> }[];
}

export type DadosDocumento = Record<string, string | Linha[] | Matriz | Record<string, string>>;

// ---------- cálculos ----------

const num = (v?: string) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/** FMEA: RPN = severidade × ocorrência × detecção (cada uma de 1 a 10). */
export const rpn = (l: Linha) => (l.s && l.o && l.d ? num(l.s) * num(l.o) * num(l.d) : undefined);

/** Risco: nível = probabilidade × impacto (1 a 5 cada). ≥ 15 alto, ≥ 6 médio. */
export function nivelRisco(l: Linha) {
  if (!l.p || !l.i) return undefined;
  const n = num(l.p) * num(l.i);
  return `${n} · ${n >= 15 ? 'Alto' : n >= 6 ? 'Médio' : 'Baixo'}`;
}

/** Matriz causa x efeito: total da linha = Σ nota × peso da coluna. */
export function totalMatriz(m: Matriz, linhaId: string) {
  const l = m.linhas.find((x) => x.id === linhaId);
  if (!l) return 0;
  return m.colunas.reduce((a, c) => a + num(l.v[c.id]) * (c.peso === undefined ? 1 : num(c.peso)), 0);
}

const ESCALA_10 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const ESCALA_5 = ['1', '2', '3', '4', '5'];
export const CATEGORIAS_6M = ['Método', 'Máquina', 'Material', 'Mão de obra', 'Medição', 'Meio ambiente'];

// ---------- modelos ----------

const aprovacao: Item = {
  tipo: 'tabela',
  id: 'aprovacao',
  rotulo: 'Aprovação',
  colunas: [
    { id: 'nome', rotulo: 'Nome', tipo: 'texto', peso: 2 },
    { id: 'funcao', rotulo: 'Função', tipo: 'texto', peso: 2 },
    { id: 'data', rotulo: 'Data', tipo: 'data' },
  ],
};

export const MODELOS: Modelo[] = [
  {
    id: 'charter',
    nome: 'Project Charter',
    reconhece: /charter|termo de abertura/,
    secoes: [
      {
        titulo: 'Contexto',
        itens: [
          { tipo: 'area', id: 'justificativa', rotulo: 'Problema e justificativa', largura: 12 },
          { tipo: 'area', id: 'objetivo', rotulo: 'Objetivo (SMART)', largura: 12 },
          { tipo: 'area', id: 'beneficios', rotulo: 'Benefícios esperados e indicadores', largura: 12 },
        ],
      },
      {
        titulo: 'Escopo',
        itens: [
          { tipo: 'area', id: 'escopo', rotulo: 'Dentro do escopo', largura: 6 },
          { tipo: 'area', id: 'foraEscopo', rotulo: 'Fora do escopo', largura: 6 },
          { tipo: 'area', id: 'entregas', rotulo: 'Principais entregas', largura: 12 },
          { tipo: 'area', id: 'premissas', rotulo: 'Premissas', largura: 6 },
          { tipo: 'area', id: 'restricoes', rotulo: 'Restrições', largura: 6 },
          { tipo: 'area', id: 'riscos', rotulo: 'Riscos iniciais', largura: 12 },
        ],
      },
      {
        titulo: 'Prazo, custo e equipe',
        itens: [
          { tipo: 'tabela', id: 'marcos', rotulo: 'Marcos', colunas: [{ id: 'marco', rotulo: 'Marco', tipo: 'texto', peso: 3 }, { id: 'data', rotulo: 'Data prevista', tipo: 'data' }] },
          { tipo: 'numero', id: 'orcamento', rotulo: 'Orçamento estimado (R$)', largura: 4 },
          { tipo: 'texto', id: 'fonte', rotulo: 'Fonte do recurso (CAPEX/OPEX)', largura: 4 },
          { tipo: 'tabela', id: 'equipe', rotulo: 'Equipe', colunas: [{ id: 'nome', rotulo: 'Nome', tipo: 'texto', peso: 2 }, { id: 'papel', rotulo: 'Papel', tipo: 'texto', peso: 2 }, { id: 'dedicacao', rotulo: 'Dedicação', tipo: 'texto' }] },
        ],
      },
      { titulo: 'Aprovação', itens: [aprovacao] },
    ],
    assinaturas: ['Sponsor', 'Líder do projeto', 'VMO'],
  },
  {
    id: 'eap',
    nome: 'EAP (Estrutura Analítica do Projeto)',
    reconhece: /^(eap|wbs)\b|eap \/ wbs|estrutura analitica/,
    secoes: [
      {
        titulo: 'Estrutura',
        itens: [
          {
            tipo: 'tabela',
            id: 'itens',
            rotulo: 'Pacotes e entregas',
            ajuda: 'Código com pontos define o nível: 1, 1.1, 1.1.1.',
            recuoPor: 'codigo',
            colunas: [
              { id: 'codigo', rotulo: 'Código', tipo: 'texto', peso: 0.6 },
              { id: 'nome', rotulo: 'Entrega / pacote de trabalho', tipo: 'texto', peso: 3 },
              { id: 'responsavel', rotulo: 'Responsável', tipo: 'pessoa', peso: 1.4 },
              { id: 'obs', rotulo: 'Observação', tipo: 'texto', peso: 2 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'dicionario',
    nome: 'Dicionário da EAP',
    reconhece: /dicionario da eap|dicionario eap/,
    secoes: [
      {
        titulo: 'Pacotes de trabalho',
        itens: [
          {
            tipo: 'tabela',
            id: 'pacotes',
            rotulo: 'Descrição dos pacotes',
            colunas: [
              { id: 'codigo', rotulo: 'Código', tipo: 'texto', peso: 0.6 },
              { id: 'nome', rotulo: 'Pacote', tipo: 'texto', peso: 1.6 },
              { id: 'descricao', rotulo: 'Descrição do trabalho', tipo: 'area', peso: 2.4 },
              { id: 'criterios', rotulo: 'Critérios de aceitação', tipo: 'area', peso: 2 },
              { id: 'responsavel', rotulo: 'Responsável', tipo: 'pessoa', peso: 1.3 },
              { id: 'prazo', rotulo: 'Prazo', tipo: 'data', peso: 1 },
              { id: 'custo', rotulo: 'Custo (R$)', tipo: 'numero', peso: 0.9 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'raci',
    nome: 'Matriz RACI',
    reconhece: /raci/,
    secoes: [
      {
        titulo: 'Responsabilidades',
        itens: [
          {
            tipo: 'matriz',
            id: 'matriz',
            rotulo: 'Atividades x papéis',
            rotuloLinha: 'Atividade / entrega',
            rotuloColuna: 'Papel ou pessoa',
            valores: ['R', 'A', 'C', 'I', 'A/R'],
            ajuda: 'R executa · A aprova e responde (um por linha) · C é consultado · I é informado.',
          },
        ],
      },
    ],
  },
  {
    id: 'riscos',
    nome: 'Registro de riscos',
    reconhece: /registro de riscos/,
    secoes: [
      {
        titulo: 'Riscos',
        itens: [
          {
            tipo: 'tabela',
            id: 'riscos',
            rotulo: 'Riscos identificados',
            ajuda: 'Probabilidade e impacto de 1 a 5. Nível = P × I (≥ 15 alto, ≥ 6 médio).',
            colunas: [
              { id: 'descricao', rotulo: 'Risco', tipo: 'area', peso: 2.2 },
              { id: 'causa', rotulo: 'Causa', tipo: 'area', peso: 1.6 },
              { id: 'efeito', rotulo: 'Consequência', tipo: 'area', peso: 1.6 },
              { id: 'p', rotulo: 'P', tipo: 'opcao', opcoes: ESCALA_5, peso: 0.55 },
              { id: 'i', rotulo: 'I', tipo: 'opcao', opcoes: ESCALA_5, peso: 0.55 },
              { id: 'nivel', rotulo: 'Nível', tipo: 'calc', calc: nivelRisco, peso: 0.9 },
              { id: 'estrategia', rotulo: 'Estratégia', tipo: 'opcao', opcoes: ['Evitar', 'Mitigar', 'Transferir', 'Aceitar', 'Explorar'], peso: 1 },
              { id: 'resposta', rotulo: 'Plano de resposta', tipo: 'area', peso: 2 },
              { id: 'dono', rotulo: 'Dono', tipo: 'pessoa', peso: 1.2 },
              { id: 'prazo', rotulo: 'Prazo', tipo: 'data', peso: 1 },
              { id: 'situacao', rotulo: 'Situação', tipo: 'opcao', opcoes: ['Aberto', 'Em tratamento', 'Fechado', 'Ocorreu'], peso: 1 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'changelog',
    nome: 'Change log (controle de mudanças)',
    reconhece: /change log|controle de mudancas/,
    secoes: [
      {
        titulo: 'Mudanças',
        itens: [
          {
            tipo: 'tabela',
            id: 'mudancas',
            rotulo: 'Solicitações de mudança',
            colunas: [
              { id: 'n', rotulo: 'Nº', tipo: 'texto', peso: 0.45 },
              { id: 'data', rotulo: 'Data', tipo: 'data', peso: 1 },
              { id: 'solicitante', rotulo: 'Solicitante', tipo: 'texto', peso: 1.1 },
              { id: 'descricao', rotulo: 'Mudança', tipo: 'area', peso: 2.2 },
              { id: 'justificativa', rotulo: 'Justificativa', tipo: 'area', peso: 1.8 },
              { id: 'impacto', rotulo: 'Impacto (escopo, prazo, custo)', tipo: 'area', peso: 2 },
              { id: 'decisao', rotulo: 'Decisão', tipo: 'opcao', opcoes: ['Pendente', 'Aprovada', 'Aprovada com ressalvas', 'Rejeitada'], peso: 1.1 },
              { id: 'aprovador', rotulo: 'Aprovador', tipo: 'texto', peso: 1.1 },
              { id: 'dataDecisao', rotulo: 'Data decisão', tipo: 'data', peso: 1 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'comunicacao',
    nome: 'Plano de comunicação',
    reconhece: /plano de comunicacao/,
    secoes: [
      {
        titulo: 'Comunicações',
        itens: [
          {
            tipo: 'tabela',
            id: 'itens',
            rotulo: 'O que, para quem, como e quando',
            colunas: [
              { id: 'oque', rotulo: 'O que comunicar', tipo: 'area', peso: 2 },
              { id: 'objetivo', rotulo: 'Objetivo', tipo: 'area', peso: 1.6 },
              { id: 'publico', rotulo: 'Público', tipo: 'texto', peso: 1.4 },
              { id: 'canal', rotulo: 'Canal', tipo: 'opcao', opcoes: ['Reunião', 'Teams', 'E-mail', 'Relatório', 'Comitê', 'Mural / gestão visual', 'Plataforma VMO'], peso: 1.2 },
              { id: 'frequencia', rotulo: 'Frequência', tipo: 'opcao', opcoes: ['Diária', 'Semanal', 'Quinzenal', 'Mensal', 'Bimestral', 'Por marco', 'Sob demanda'], peso: 1.1 },
              { id: 'responsavel', rotulo: 'Responsável', tipo: 'pessoa', peso: 1.2 },
              { id: 'evidencia', rotulo: 'Evidência', tipo: 'texto', peso: 1.2 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'sipoc',
    nome: 'SIPOC',
    reconhece: /sipoc/,
    secoes: [
      {
        titulo: 'Processo',
        itens: [
          { tipo: 'texto', id: 'processo', rotulo: 'Processo', largura: 12 },
          { tipo: 'texto', id: 'inicio', rotulo: 'Começa em', largura: 6 },
          { tipo: 'texto', id: 'fim', rotulo: 'Termina em', largura: 6 },
          {
            tipo: 'tabela',
            id: 'linhas',
            rotulo: 'SIPOC',
            ajuda: 'Uma linha por item. As etapas do processo (P) costumam ser de 4 a 7.',
            colunas: [
              { id: 's', rotulo: 'Fornecedores (S)', tipo: 'area' },
              { id: 'i', rotulo: 'Entradas (I)', tipo: 'area' },
              { id: 'p', rotulo: 'Processo (P)', tipo: 'area' },
              { id: 'o', rotulo: 'Saídas (O)', tipo: 'area' },
              { id: 'c', rotulo: 'Clientes (C)', tipo: 'area' },
            ],
          },
          { tipo: 'area', id: 'requisitos', rotulo: 'Requisitos dos clientes (CTQ)', largura: 12 },
        ],
      },
    ],
  },
  {
    id: 'ishikawa',
    nome: 'Ishikawa (causa e efeito)',
    reconhece: /ishikawa|espinha de peixe/,
    secoes: [
      {
        titulo: 'Diagrama',
        itens: [
          { tipo: 'texto', id: 'efeito', rotulo: 'Efeito (problema)', largura: 12 },
          { tipo: 'ishikawa', id: 'causas', rotulo: 'Causas por categoria (6M)', ajuda: 'Uma causa por linha.' },
          { tipo: 'area', id: 'priorizadas', rotulo: 'Causas priorizadas para verificação', largura: 12 },
        ],
      },
    ],
  },
  {
    id: 'ce',
    nome: 'Matriz causa x efeito',
    reconhece: /causa x efeito|causa e efeito|matriz c ?x ?e/,
    secoes: [
      {
        titulo: 'Priorização das entradas (X) pelos efeitos (Y)',
        itens: [
          {
            tipo: 'matriz',
            id: 'matriz',
            rotulo: 'Matriz',
            rotuloLinha: 'Entrada / causa (X)',
            rotuloColuna: 'Saída / efeito (Y)',
            valores: ['0', '1', '3', '9'],
            pesos: true,
            ajuda: 'Peso de cada Y de 1 a 10. Nota da relação: 0 nenhuma, 1 fraca, 3 moderada, 9 forte. Total = Σ nota × peso.',
          },
        ],
      },
    ],
  },
  {
    id: 'fmea',
    nome: 'FMEA',
    reconhece: /fmea/,
    secoes: [
      {
        titulo: 'Análise',
        itens: [
          { tipo: 'texto', id: 'processo', rotulo: 'Processo / produto analisado', largura: 12 },
          {
            tipo: 'tabela',
            id: 'linhas',
            rotulo: 'Modos de falha',
            ajuda: 'S, O e D de 1 a 10. RPN = S × O × D. Trate primeiro os maiores RPN e qualquer S ≥ 9.',
            colunas: [
              { id: 'etapa', rotulo: 'Etapa / função', tipo: 'texto', peso: 1.3 },
              { id: 'modo', rotulo: 'Modo de falha', tipo: 'area', peso: 1.6 },
              { id: 'efeito', rotulo: 'Efeito', tipo: 'area', peso: 1.5 },
              { id: 's', rotulo: 'S', tipo: 'opcao', opcoes: ESCALA_10, peso: 0.55 },
              { id: 'causa', rotulo: 'Causa', tipo: 'area', peso: 1.5 },
              { id: 'o', rotulo: 'O', tipo: 'opcao', opcoes: ESCALA_10, peso: 0.55 },
              { id: 'controle', rotulo: 'Controles atuais', tipo: 'area', peso: 1.4 },
              { id: 'd', rotulo: 'D', tipo: 'opcao', opcoes: ESCALA_10, peso: 0.55 },
              { id: 'rpn', rotulo: 'RPN', tipo: 'calc', calc: rpn, peso: 0.6 },
              { id: 'acao', rotulo: 'Ação recomendada', tipo: 'area', peso: 1.6 },
              { id: 'responsavel', rotulo: 'Resp.', tipo: 'pessoa', peso: 1.1 },
              { id: 'prazo', rotulo: 'Prazo', tipo: 'data', peso: 1 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: '5w2h',
    nome: '5W2H',
    reconhece: /5w2h|plano de acao/,
    secoes: [
      {
        titulo: 'Plano de ação',
        itens: [
          {
            tipo: 'tabela',
            id: 'acoes',
            rotulo: 'Ações',
            colunas: [
              { id: 'what', rotulo: 'O quê (What)', tipo: 'area', peso: 2 },
              { id: 'why', rotulo: 'Por quê (Why)', tipo: 'area', peso: 1.6 },
              { id: 'where', rotulo: 'Onde (Where)', tipo: 'texto', peso: 1.1 },
              { id: 'when', rotulo: 'Quando (When)', tipo: 'data', peso: 1 },
              { id: 'who', rotulo: 'Quem (Who)', tipo: 'pessoa', peso: 1.2 },
              { id: 'how', rotulo: 'Como (How)', tipo: 'area', peso: 1.8 },
              { id: 'howMuch', rotulo: 'Quanto (R$)', tipo: 'numero', peso: 0.9 },
              { id: 'situacao', rotulo: 'Situação', tipo: 'opcao', opcoes: ['A fazer', 'Em andamento', 'Concluída', 'Cancelada'], peso: 1 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'entrega',
    nome: 'Termo de entrega',
    reconhece: /termo de entrega|termo de aceite/,
    secoes: [
      {
        titulo: 'Entrega à operação',
        itens: [
          { tipo: 'texto', id: 'area', rotulo: 'Área que recebe', largura: 6 },
          { tipo: 'texto', id: 'recebedor', rotulo: 'Responsável pelo processo (dono)', largura: 6 },
          { tipo: 'area', id: 'resumo', rotulo: 'Resumo da solução implantada', largura: 12 },
          {
            tipo: 'tabela',
            id: 'resultados',
            rotulo: 'Resultados (antes x depois)',
            colunas: [
              { id: 'indicador', rotulo: 'Indicador', tipo: 'texto', peso: 2 },
              { id: 'unidade', rotulo: 'Unidade', tipo: 'texto', peso: 0.8 },
              { id: 'antes', rotulo: 'Linha de base', tipo: 'texto' },
              { id: 'meta', rotulo: 'Meta', tipo: 'texto' },
              { id: 'depois', rotulo: 'Resultado', tipo: 'texto' },
            ],
          },
          {
            tipo: 'tabela',
            id: 'padroes',
            rotulo: 'Padrões e controles entregues',
            colunas: [
              { id: 'item', rotulo: 'Documento / controle (POP, plano de controle, gestão visual)', tipo: 'texto', peso: 3 },
              { id: 'local', rotulo: 'Onde está', tipo: 'texto', peso: 1.5 },
            ],
          },
          { tipo: 'area', id: 'pendencias', rotulo: 'Pendências transferidas à área', largura: 12 },
          { tipo: 'data', id: 'dataEntrega', rotulo: 'Data da entrega', largura: 4 },
        ],
      },
    ],
    assinaturas: ['Líder do projeto', 'Dono do processo', 'Sponsor'],
  },
  {
    id: 'encerramento',
    nome: 'Termo de encerramento',
    reconhece: /termo de encerramento/,
    secoes: [
      {
        titulo: 'Resultado',
        itens: [
          { tipo: 'area', id: 'objetivos', rotulo: 'Objetivos atingidos', largura: 12 },
          {
            tipo: 'tabela',
            id: 'entregas',
            rotulo: 'Entregas',
            colunas: [
              { id: 'entrega', rotulo: 'Entrega', tipo: 'texto', peso: 3 },
              { id: 'situacao', rotulo: 'Situação', tipo: 'opcao', opcoes: ['Entregue', 'Entregue parcialmente', 'Não entregue', 'Cancelada'], peso: 1.2 },
              { id: 'obs', rotulo: 'Observação', tipo: 'texto', peso: 2 },
            ],
          },
          {
            tipo: 'tabela',
            id: 'beneficios',
            rotulo: 'Benefícios e indicadores',
            colunas: [
              { id: 'indicador', rotulo: 'Indicador', tipo: 'texto', peso: 2 },
              { id: 'meta', rotulo: 'Meta', tipo: 'texto' },
              { id: 'realizado', rotulo: 'Realizado', tipo: 'texto' },
              { id: 'comprovacao', rotulo: 'Como será comprovado', tipo: 'texto', peso: 2 },
            ],
          },
        ],
      },
      {
        titulo: 'Desempenho',
        itens: [
          { tipo: 'area', id: 'prazo', rotulo: 'Prazo: planejado x realizado e motivos', largura: 6 },
          { tipo: 'area', id: 'custo', rotulo: 'Custo: orçado x realizado e motivos', largura: 6 },
          {
            tipo: 'tabela',
            id: 'licoes',
            rotulo: 'Lições aprendidas',
            colunas: [
              { id: 'situacao', rotulo: 'O que aconteceu', tipo: 'area', peso: 2 },
              { id: 'licao', rotulo: 'Lição / recomendação', tipo: 'area', peso: 2 },
              { id: 'tipo', rotulo: 'Tipo', tipo: 'opcao', opcoes: ['Manter', 'Melhorar'], peso: 0.8 },
            ],
          },
          {
            tipo: 'tabela',
            id: 'pendencias',
            rotulo: 'Pendências transferidas',
            colunas: [
              { id: 'item', rotulo: 'Item', tipo: 'texto', peso: 3 },
              { id: 'responsavel', rotulo: 'Responsável', tipo: 'pessoa', peso: 1.3 },
              { id: 'prazo', rotulo: 'Prazo', tipo: 'data' },
            ],
          },
        ],
      },
    ],
    assinaturas: ['Líder do projeto', 'Sponsor', 'VMO'],
  },
];

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Modelo que corresponde ao nome do entregável (ou undefined). O Dicionário vem antes da EAP. */
export function modeloDoEntregavel(nome: string): Modelo | undefined {
  const n = normalizar(nome);
  const dic = MODELOS.find((m) => m.id === 'dicionario')!;
  if (dic.reconhece.test(n)) return dic;
  return MODELOS.find((m) => m.reconhece.test(n));
}

export const modeloPorId = (id: string) => MODELOS.find((m) => m.id === id);

/** Itens do modelo (todas as seções). */
export const itensDo = (m: Modelo) => m.secoes.flatMap((s) => s.itens);

/** Rótulos dos campos que mudaram entre duas versões (para o histórico). */
export function camposAlterados(m: Modelo, antes: DadosDocumento, depois: DadosDocumento): string[] {
  const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');
  const vazio = (v: unknown) => v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
  return itensDo(m)
    .filter((i) => !(vazio(antes[i.id]) && vazio(depois[i.id])) && !igual(antes[i.id], depois[i.id]))
    .map((i) => i.rotulo);
}

/** Linhas com recuo para a EAP: "1.2.3" → nível 2 (base 0). */
export const nivelCodigo = (codigo: string) => Math.max(0, String(codigo ?? '').split('.').filter(Boolean).length - 1);

// ---------- preenchimento inicial ----------

export interface ContextoDocumento {
  objetivo?: string;
  kpisTexto?: string;
  lider?: string;
  sponsor?: string;
  etapas: { codigo: string; nome: string; fim?: string }[];
  equipe: { nome: string; papel?: string }[];
  kpis: { nome: string; unidade?: string; linhaBase?: string; meta?: string }[];
  riscos: { titulo: string; descricao?: string; p?: number; i?: number; resposta?: string; dono?: string; prazo?: string; situacao?: string }[];
  /** Itens da EAP já elaborada no projeto (para o dicionário). */
  eap?: Linha[];
}

// Escala do registro de riscos da plataforma (1 a 3) levada para a do documento (1 a 5).
const ESCALA_3_PARA_5: Record<number, string> = { 1: '1', 2: '3', 3: '5' };

/** Dados iniciais do documento a partir do que o projeto já tem (o usuário revisa e completa). */
export function dadosIniciais(modeloId: string, c: ContextoDocumento): DadosDocumento {
  const vazia = (n = 1) => Array.from({ length: n }, () => ({}) as Linha);
  switch (modeloId) {
    case 'charter':
      return {
        objetivo: c.objetivo ?? '',
        beneficios: c.kpis.length ? c.kpis.map((k) => `${k.nome}${k.meta ? `: meta ${k.meta}${k.unidade ? ` ${k.unidade}` : ''}` : ''}`).join('\n') : (c.kpisTexto ?? ''),
        marcos: c.etapas.map((e) => ({ marco: `Gate ${e.codigo} · ${e.nome}`, data: e.fim ?? '' })),
        equipe: [
          ...(c.sponsor ? [{ nome: c.sponsor, papel: 'Sponsor' }] : []),
          ...(c.lider ? [{ nome: c.lider, papel: 'Líder do projeto' }] : []),
          ...c.equipe.filter((m) => m.nome !== c.lider && m.nome !== c.sponsor).map((m) => ({ nome: m.nome, papel: m.papel ?? 'Time' })),
        ],
        aprovacao: [
          ...(c.sponsor ? [{ nome: c.sponsor, funcao: 'Sponsor' }] : []),
          ...(c.lider ? [{ nome: c.lider, funcao: 'Líder do projeto' }] : []),
        ],
      };
    case 'eap':
      return { itens: c.etapas.map((e, i) => ({ codigo: String(i + 1), nome: `${e.codigo} · ${e.nome}`, responsavel: c.lider ?? '' })) };
    case 'dicionario':
      return { pacotes: (c.eap?.length ? c.eap : vazia()).map((l) => ({ codigo: l.codigo ?? '', nome: l.nome ?? '', responsavel: l.responsavel ?? '' })) };
    case 'raci': {
      const pessoas = [c.sponsor, c.lider, ...c.equipe.map((m) => m.nome)].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
      return {
        matriz: {
          colunas: pessoas.map((n, i) => ({ id: `c${i + 1}`, nome: n })),
          linhas: c.etapas.map((e, i) => ({ id: `l${i + 1}`, nome: `${e.codigo} · ${e.nome}`, v: {} })),
        } satisfies Matriz,
      };
    }
    case 'riscos':
      return {
        riscos: c.riscos.length
          ? c.riscos.map((r) => ({
              descricao: r.titulo + (r.descricao ? `: ${r.descricao}` : ''),
              p: r.p ? ESCALA_3_PARA_5[r.p] : '',
              i: r.i ? ESCALA_3_PARA_5[r.i] : '',
              estrategia: 'Mitigar',
              resposta: r.resposta ?? '',
              dono: r.dono ?? '',
              prazo: r.prazo ?? '',
              situacao: r.situacao === 'fechado' ? 'Fechado' : 'Aberto',
            }))
          : vazia(),
      };
    case 'ce':
      return {
        matriz: {
          colunas: c.kpis.length ? c.kpis.slice(0, 4).map((k, i) => ({ id: `c${i + 1}`, nome: k.nome, peso: '10' })) : [{ id: 'c1', nome: 'Y1', peso: '10' }],
          linhas: [{ id: 'l1', nome: '', v: {} }],
        } satisfies Matriz,
      };
    case 'ishikawa':
      return { causas: Object.fromEntries(CATEGORIAS_6M.map((k) => [k, ''])) };
    case 'entrega':
    case 'encerramento': {
      const kpis = c.kpis.map((k) => ({ indicador: k.nome, unidade: k.unidade ?? '', antes: k.linhaBase ?? '', meta: k.meta ?? '' }));
      return modeloId === 'entrega'
        ? { resultados: kpis.length ? kpis : vazia(), padroes: vazia() }
        : { entregas: vazia(), beneficios: kpis.length ? kpis.map((k) => ({ indicador: k.indicador, meta: k.meta })) : vazia(), licoes: vazia(), pendencias: vazia() };
    }
    default: {
      const m = modeloPorId(modeloId);
      return Object.fromEntries((m ? itensDo(m) : []).filter((i) => i.tipo === 'tabela').map((i) => [i.id, vazia()]));
    }
  }
}
