// Base de DEMONSTRAÇÃO (fictícia): parte da carteira 2027, desloca as datas 8 meses para trás e
// preenche tudo o que um ano de uso geraria (gates, tarefas, baseline, horas, custos, KPIs, status,
// riscos, atas, documentos). Serve só para conhecer as telas; depois, "Recarregar carteira 2027".
import { db } from './db';
import { semCarimbo } from './carimbo';
import { carregarBaseInicial, ETAPAS } from './seed';
import { atividadesIniciais } from './capacidade-inicial';
import { gerarId } from '../domain/id';
import { diasEntre, gerarDatasEtapas, hoje, somarDias, somarMeses } from '../domain/rules';
import { CATEGORIAS_6M, modeloDoEntregavel, modeloPorId, type DadosDocumento, type Linha, type Matriz } from '../domain/documentos';
import { inicioMedicaoPadrao } from '../domain/indicadores';
import {
  ETAPA_GERAL,
  type Apontamento, type Auditoria, type CustoArea, type CustoDireto, type Entregavel, type Etapa, type EtapaProjeto, type Formulario, type FormularioVersao,
  type Kpi, type Lookup, type Medicao, type MembroEquipe, type OrcamentoMes, type Pessoa, type PontoAtencao, type Projeto, type Registro, type Revisao,
  type StatusSemanal, type Tarefa,
} from '../domain/types';

export const PARAM_DEMO = 'demo.ativa';
const DESLOCAMENTO_MESES = -8;

// ---------- utilitários ----------
function rngDe(semente: string) {
  let h = 1779033703 ^ semente.length;
  for (let i = 0; i < semente.length; i++) h = Math.imul(h ^ semente.charCodeAt(i), 3432918353), (h = (h << 13) | (h >>> 19));
  let a = h >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    r,
    int: (min: number, max: number) => min + Math.floor(r() * (max - min + 1)),
    pick: <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)],
    chance: (p: number) => r() < p,
  };
}
type Rng = ReturnType<typeof rngDe>;
const mes = (d: string) => d.slice(0, 7);
const minData = (a: string, b: string) => (a < b ? a : b);
/** Próxima sexta-feira (ou a própria data). */
const sexta = (d: string) => {
  const dia = new Date(`${d}T12:00:00`).getDay();
  return somarDias(d, (5 - dia + 7) % 7);
};
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
const mil = (v: number) => Math.round(v / 100) * 100;

// ---------- textos fictícios ----------
const TAREFAS: Record<string, string[]> = {
  'G0': ['Levantar contexto e dados iniciais', 'Alinhar escopo preliminar com o sponsor', 'Preparar apresentação para o Comitê'],
  'G1': ['Elaborar o Project Charter', 'Mapear partes interessadas', 'Validar business case com a Controladoria'],
  'G2': ['Detalhar EAP e cronograma', 'Montar orçamento e plano de compras', 'Registrar riscos e respostas'],
  'G3': ['Contratar fornecedor e mobilizar', 'Executar a fase 1 (piloto)', 'Executar a fase 2 (expansão)', 'Treinar as equipes de operação'],
  'G4': ['Apurar resultados e benefícios', 'Registrar lições aprendidas', 'Formalizar o encerramento'],
  'G5': ['Acompanhar indicadores pós-implantação', 'Auditoria de sustentação'],
  'D': ['Definir problema e meta SMART', 'Elaborar Charter e SIPOC', 'Validar escopo com o sponsor'],
  'M': ['Mapear o processo atual (fluxograma)', 'Coletar dados da linha de base', 'Validar sistema de medição'],
  'A': ['Estratificar dados (Pareto)', 'Workshop de Ishikawa com a operação', 'Priorizar causas na matriz C&E'],
  'I': ['Gerar e priorizar soluções', 'Plano de ação 5W2H', 'Piloto das soluções', 'Ajustar e expandir'],
  'C': ['Padronizar (POP e checklist)', 'Plano de controle e gestão visual', 'Termo de entrega ao dono do processo'],
  'EST': ['Acompanhar estabilização dos indicadores'],
  'COM': ['Apurar ganhos com a Controladoria'],
  'SUS': ['Auditoria de sustentação'],
};
const TAREFAS_LASTRO: Record<string, string[]> = {
  'G0': ['Selecionar processos da onda', 'Agendar entrevistas e workshops'],
  'G1': ['Entrevistas com os donos dos processos', 'Modelar BPMN AS-IS', 'Validar AS-IS com o setor'],
  'G2': ['Workshops de desenho TO-BE', 'Definir RACI e alçadas', 'Fichas de indicadores'],
  'G3': ['Redigir POPs', 'Treinar as equipes', 'Piloto e ajustes'],
  'G4': ['Painel de indicadores de processo', 'Encerramento da onda'],
  'G5': ['Auditoria de aderência aos POPs'],
};
const APOIO_LIVRE = ['Marcos Tavares', 'Ana Ribeiro', 'Paulo Lima', 'Juliana Costa', 'Rafael Nunes', 'Bruna Alves', 'Diego Moura', 'Fernanda Rocha', 'Thiago Prado', 'Larissa Melo'];
const AREAS = ['Manutenção', 'Operações', 'Planejamento', 'Controladoria', 'TI', 'Comercial', 'Segurança', 'Suprimentos', 'Qualidade', 'Meio ambiente'];
const FORNECEDORES = ['Portus Engenharia', 'Tecnoval Serviços', 'Delta Automação', 'Minitab (licenças)', 'Santos Calibrações', 'Atlas Consultoria', 'Norte Equipamentos', 'Bureau de Inspeção Naval'];
const RISCOS: [string, string, string][] = [
  ['Atraso na entrega do fornecedor', 'Prazo de fabricação de peças importadas acima do previsto.', 'Antecipar pedido e qualificar segundo fornecedor.'],
  ['Baixa adesão da operação', 'Turnos podem não seguir o novo padrão sem acompanhamento.', 'Treinamento por turno e auditoria de rotina nas 4 primeiras semanas.'],
  ['Dados históricos incompletos', 'Registros do sistema com lacunas antes de 2026.', 'Coleta manual por 30 dias para completar a linha de base.'],
  ['Janela de parada do berço', 'Atividade depende de janela sem navio atracado.', 'Programar com o planejamento de atracação e ter plano B noturno.'],
  ['Mudança de prioridade da diretoria', 'Equipe-chave pode ser realocada para demandas urgentes.', 'Levar ao Comitê e registrar a decisão.'],
  ['Licença ambiental para obra', 'Intervenção pode exigir anuência do órgão ambiental.', 'Consulta prévia ao Meio Ambiente e protocolo antecipado.'],
];
const ISSUES: [string, string, string][] = [
  ['Equipamento de medição descalibrado', 'Medidor de vazão do duto 12 fora de calibração.', 'Calibração emergencial contratada; dados da semana descartados.'],
  ['Saída de membro do time', 'Analista de operações transferido para Novo Remanso.', 'Substituto indicado pelo gerente de operações.'],
];
const DECISOES: [string, string][] = [
  ['Escolher entre reforma e substituição da bomba', 'Comparativo técnico e de custo pronto para o Comitê.'],
  ['Ampliar o piloto para Ageo Norte', 'Depende do resultado do piloto em Ageo Leste.'],
];

// ---------- documentos ----------
interface CtxDoc {
  p: Projeto;
  lider: string;
  sponsor: string;
  time: string[];
  etapas: { codigo: string; nome: string; fim?: string }[];
  kpis: Kpi[];
  riscos: PontoAtencao[];
  pessoa: (id?: string) => string;
  r: Rng;
}

function dadosDemo(modeloId: string, c: CtxDoc): DadosDocumento {
  const { p, lider, sponsor, time, r } = c;
  const todos = [lider, ...time].filter(Boolean);
  const alguem = () => r.pick(todos);
  const prazoDe = (i: number) => somarDias(p.inicioPlanejado ?? hoje(), 20 + i * 18);
  switch (modeloId) {
    case 'charter':
      return {
        justificativa: `${p.objetivo}\n\nHoje o processo depende de controles manuais e apresenta variação alta entre turnos, o que gera retrabalho e custo acima do orçado.`,
        objetivo: p.objetivo,
        beneficios: c.kpis.map((k) => `${k.nome}: de ${k.linhaBase ?? '—'} para ${k.meta ?? '—'} ${k.unidade}`.trim()).join('\n'),
        escopo: '• Processos e equipamentos da unidade piloto\n• Padronização e treinamento das equipes envolvidas\n• Indicadores de acompanhamento no painel do VMO',
        foraEscopo: '• Obras civis de grande porte\n• Integração com o Protheus\n• Demais unidades (segunda onda)',
        entregas: c.etapas.map((e) => `Gate ${e.codigo} · ${e.nome}`).join('\n'),
        premissas: 'Disponibilidade de 20% do tempo do time de operação; dados de 2026 acessíveis no sistema; apoio da Controladoria na apuração.',
        restricoes: 'Intervenções só em janelas sem navio atracado; orçamento aprovado no ciclo anual.',
        riscos: c.riscos.filter((x) => x.tipo === 'risco').map((x) => x.titulo).join('\n'),
        marcos: c.etapas.map((e) => ({ marco: `Gate ${e.codigo} · ${e.nome}`, data: e.fim ?? '' })),
        orcamento: String(p.orcamentoDireto ?? ''),
        fonte: p.programaId === 'prog-vetor' ? 'CAPEX 2027 (aprovado no orçamento anual)' : 'OPEX da área',
        equipe: [
          { nome: sponsor, papel: 'Sponsor', dedicacao: '5%' },
          { nome: lider, papel: 'Líder do projeto', dedicacao: '40%' },
          ...time.map((n, i) => ({ nome: n, papel: i === 0 ? 'Apoio VMO' : 'Time', dedicacao: `${r.pick([10, 15, 20])}%` })),
        ],
        aprovacao: [
          { nome: sponsor, funcao: 'Sponsor', data: p.inicioReal ?? '' },
          { nome: lider, funcao: 'Líder do projeto', data: p.inicioReal ?? '' },
          { nome: 'Richelmy Sanches', funcao: 'Coordenador VMO', data: p.inicioReal ?? '' },
        ],
      };
    case 'eap': {
      const itens: Linha[] = [{ codigo: '1', nome: p.nome, responsavel: lider, obs: '' }];
      c.etapas.forEach((e, i) => {
        itens.push({ codigo: `1.${i + 1}`, nome: `${e.codigo} · ${e.nome}`, responsavel: lider, obs: '' });
        (TAREFAS[e.codigo] ?? []).slice(0, 3).forEach((t, j) => itens.push({ codigo: `1.${i + 1}.${j + 1}`, nome: t, responsavel: alguem(), obs: '' }));
      });
      return { itens };
    }
    case 'dicionario':
      return {
        pacotes: c.etapas.slice(0, 4).map((e, i) => ({
          codigo: `1.${i + 1}`, nome: `${e.codigo} · ${e.nome}`,
          descricao: `Conjunto de atividades da etapa ${e.nome.toLowerCase()}, com entregáveis previstos no manual do programa.`,
          criterios: 'Entregáveis mínimos aprovados pelo decisor do gate; pendências registradas.',
          responsavel: lider, prazo: e.fim ?? '', custo: String(mil((p.orcamentoDireto ?? 0) / 4)),
        })),
      };
    case 'raci': {
      const pessoas = [sponsor, lider, ...time].filter((x, i, a) => x && a.indexOf(x) === i);
      return {
        matriz: {
          colunas: pessoas.map((n, i) => ({ id: `c${i + 1}`, nome: n })),
          linhas: c.etapas.map((e, i) => ({
            id: `l${i + 1}`, nome: `${e.codigo} · ${e.nome}`,
            v: Object.fromEntries(pessoas.map((_, j) => [`c${j + 1}`, j === 0 ? 'A' : j === 1 ? 'R' : r.pick(['C', 'I', 'R', 'C'])])),
          })),
        } satisfies Matriz,
      };
    }
    case 'riscos':
      return {
        riscos: c.riscos.filter((x) => x.tipo === 'risco').map((x) => ({
          descricao: x.titulo, causa: x.descricao ?? '', efeito: 'Atraso no cronograma e no benefício',
          p: String({ 1: 1, 2: 3, 3: 5 }[x.probabilidade ?? 2]), i: String({ 1: 1, 2: 3, 3: 5 }[x.impacto ?? 2]),
          estrategia: 'Mitigar', resposta: x.resposta ?? '', dono: c.pessoa(x.donoId), prazo: x.prazo ?? '', situacao: x.situacao === 'fechado' ? 'Fechado' : x.situacao === 'tratando' ? 'Em tratamento' : 'Aberto',
        })),
      };
    case 'changelog':
      return {
        mudancas: [
          { n: 'CM-01', data: somarDias(p.inicioPlanejado!, 75), solicitante: sponsor, descricao: 'Incluir Ageo Norte no escopo da fase 2.', justificativa: 'Mesmo problema identificado no terminal vizinho.', impacto: 'Prazo +15 dias; custo +R$ 18 mil.', decisao: 'Aprovada', aprovador: 'Comitê Executivo', dataDecisao: somarDias(p.inicioPlanejado!, 82) },
          { n: 'CM-02', data: somarDias(p.inicioPlanejado!, 120), solicitante: lider, descricao: 'Trocar fornecedor da automação.', justificativa: 'Fornecedor original sem prazo de entrega.', impacto: 'Sem impacto de prazo; custo -R$ 4 mil.', decisao: 'Aprovada com ressalvas', aprovador: sponsor, dataDecisao: somarDias(p.inicioPlanejado!, 124) },
        ],
      };
    case 'comunicacao':
      return {
        itens: [
          { oque: 'Status do projeto', objetivo: 'Acompanhar avanço e riscos', publico: 'Sponsor e VMO', canal: 'Plataforma VMO', frequencia: 'Semanal', responsavel: lider, evidencia: 'Status semanal' },
          { oque: 'Reunião de gate', objetivo: 'Decidir passagem de etapa', publico: 'Decisor do gate', canal: 'Reunião', frequencia: 'Por marco', responsavel: lider, evidencia: 'Ata' },
          { oque: 'Resultados para o Comitê', objetivo: 'Prestar contas do portfólio', publico: 'Comitê Executivo', canal: 'Comitê', frequencia: 'Bimestral', responsavel: 'Richelmy Sanches', evidencia: 'Apresentação' },
          { oque: 'Comunicado às equipes', objetivo: 'Informar mudanças no processo', publico: 'Operação e manutenção', canal: 'Mural / gestão visual', frequencia: 'Sob demanda', responsavel: alguem(), evidencia: 'Foto do mural' },
        ],
      };
    case 'sipoc':
      return {
        processo: p.nome.replace(/^(Redução|Otimização|Melhoria) (d[aoe]s? )?/i, ''),
        inicio: 'Recebimento da solicitação',
        fim: 'Serviço concluído e registrado',
        linhas: [
          { s: 'Planejamento', i: 'Programação semanal', p: 'Planejar', o: 'Ordem de serviço', c: 'Operação' },
          { s: 'Almoxarifado', i: 'Peças e materiais', p: 'Preparar', o: 'Kit separado', c: 'Manutenção' },
          { s: 'Operação', i: 'Liberação da área (PT)', p: 'Executar', o: 'Equipamento disponível', c: 'Cliente interno' },
          { s: 'Qualidade', i: 'Checklist', p: 'Verificar', o: 'Registro no sistema', c: 'Controladoria' },
        ],
        requisitos: 'Prazo de atendimento até 24 h; zero retrabalho; registro completo no sistema.',
      };
    case 'ishikawa':
      return {
        efeito: c.kpis[0] ? `${c.kpis[0].nome} acima da meta` : 'Resultado abaixo da meta',
        causas: Object.fromEntries(
          CATEGORIAS_6M.map((k) => [k, {
            'Método': 'Procedimento desatualizado\nSem padrão entre turnos',
            'Máquina': 'Bombas com vibração alta\nFalhas na válvula de bloqueio',
            'Material': 'Peças fora de especificação',
            'Mão de obra': 'Rotatividade no turno C\nTreinamento incompleto',
            'Medição': 'Medidor sem calibração\nApontamento manual',
            'Meio ambiente': 'Chuva interrompe atividades no píer',
          }[k] ?? '']),
        ),
        priorizadas: '1. Procedimento desatualizado (Método)\n2. Medidor sem calibração (Medição)\n3. Falhas na válvula de bloqueio (Máquina)',
      };
    case 'ce': {
      const ys = c.kpis.slice(0, 3);
      const causas = ['Procedimento desatualizado', 'Medidor sem calibração', 'Treinamento incompleto', 'Falhas na válvula de bloqueio', 'Apontamento manual'];
      return {
        matriz: {
          colunas: (ys.length ? ys.map((k) => k.nome) : ['Y1']).map((n, i) => ({ id: `c${i + 1}`, nome: n, peso: String([10, 7, 5][i]) })),
          linhas: causas.map((n, i) => ({ id: `l${i + 1}`, nome: n, v: Object.fromEntries((ys.length ? ys : [0]).map((_, j) => [`c${j + 1}`, r.pick(['9', '3', '1', '9', '3'])])) })),
        } satisfies Matriz,
      };
    }
    case 'fmea':
      return {
        processo: 'Transferência de produto do navio para tancagem',
        linhas: [
          { etapa: 'Conexão do mangote', modo: 'Vazamento na flange', efeito: 'Parada da operação e risco ambiental', s: '9', causa: 'Junta ressecada', o: '4', controle: 'Inspeção visual', d: '5', acao: 'Troca preventiva de juntas a cada 6 meses', responsavel: alguem(), prazo: prazoDe(1) },
          { etapa: 'Alinhamento de válvulas', modo: 'Válvula na posição errada', efeito: 'Contaminação de produto', s: '8', causa: 'Checklist não seguido', o: '3', controle: 'Dupla checagem', d: '4', acao: 'Checklist digital com bloqueio', responsavel: alguem(), prazo: prazoDe(2) },
          { etapa: 'Bombeamento', modo: 'Cavitação da bomba', efeito: 'Vazão reduzida', s: '6', causa: 'Filtro obstruído', o: '5', controle: 'Manômetro local', d: '6', acao: 'Sensor de pressão diferencial com alarme', responsavel: alguem(), prazo: prazoDe(3) },
          { etapa: 'Medição', modo: 'Leitura incorreta', efeito: 'Diferença de estoque', s: '7', causa: 'Medidor descalibrado', o: '3', controle: 'Calibração anual', d: '3', acao: 'Calibração semestral', responsavel: alguem(), prazo: prazoDe(4) },
        ],
      };
    case '5w2h':
      return {
        acoes: [
          ['Revisar o procedimento operacional', 'Eliminar variação entre turnos', 'Ageo Leste', 2, 'Em andamento', 0],
          ['Instalar sensor de pressão nas bombas', 'Detectar cavitação antes da falha', 'Berço 2', 3, 'A fazer', 18500],
          ['Treinar os 4 turnos no novo padrão', 'Garantir adesão', 'Sala de treinamento', 4, 'A fazer', 2400],
          ['Calibrar medidores de vazão', 'Confiabilidade dos dados', 'Dutos 10 a 14', 1, 'Concluída', 6200],
        ].map(([what, why, where, i, situacao, howMuch]) => ({
          what: String(what), why: String(why), where: String(where), when: prazoDe(Number(i)), who: alguem(), how: 'Conforme plano detalhado na pasta do projeto', howMuch: howMuch ? String(howMuch) : '', situacao: String(situacao),
        })),
      };
    case 'entrega':
      return {
        area: AREAS[r.int(0, 2)], recebedor: sponsor,
        resumo: 'Novo padrão implantado, equipes treinadas e plano de controle em operação. Indicadores acompanhados mensalmente no painel do VMO.',
        resultados: c.kpis.map((k) => ({ indicador: k.nome, unidade: k.unidade, antes: String(k.linhaBase ?? ''), meta: String(k.meta ?? ''), depois: String(k.meta ?? '') })),
        padroes: [{ item: 'POP revisado', local: 'SharePoint da Qualidade' }, { item: 'Checklist de turno', local: 'Plataforma VMO e mural' }],
        pendencias: 'Treinar o turno C remanescente até o fim do mês.',
        dataEntrega: c.etapas.find((e) => e.codigo === 'C')?.fim ?? '',
      };
    case 'encerramento':
      return {
        objetivos: 'Objetivos atingidos, com um desvio de prazo de 2 semanas na fase de execução.',
        entregas: c.etapas.map((e) => ({ entrega: `Gate ${e.codigo} · ${e.nome}`, situacao: 'Entregue', obs: '' })),
        beneficios: c.kpis.map((k) => ({ indicador: k.nome, meta: String(k.meta ?? ''), realizado: String(k.meta ?? ''), comprovacao: 'Em apuração com a Controladoria' })),
        prazo: 'Encerrado 12 dias após o planejado.', custo: 'Dentro do orçamento (98%).',
        licoes: [{ situacao: 'Fornecedor atrasou peças importadas.', licao: 'Qualificar dois fornecedores no planejamento.', tipo: 'Melhorar' }, { situacao: 'Rito semanal curto com a operação.', licao: 'Manter o rito de 15 min nos próximos projetos.', tipo: 'Manter' }],
        pendencias: [{ item: 'Auditoria de sustentação em 90 dias', responsavel: lider, prazo: somarDias(hoje(), 60) }],
      };
    default:
      return {};
  }
}

/** Documentos que a demonstração elabora, por programa, e a etapa em que nascem. */
const DOCS_POR_PROGRAMA: Record<string, [string, string][]> = {
  'prog-fluxo': [['charter', 'D'], ['sipoc', 'D'], ['ishikawa', 'A'], ['ce', 'A'], ['fmea', 'I'], ['5w2h', 'I'], ['riscos', 'M'], ['entrega', 'C']],
  'prog-vetor': [['charter', 'G1'], ['eap', 'G2'], ['dicionario', 'G2'], ['raci', 'G2'], ['riscos', 'G2'], ['comunicacao', 'G2'], ['changelog', 'G3'], ['encerramento', 'G4']],
  'prog-lastro': [['charter', 'G1'], ['sipoc', 'G1'], ['raci', 'G2'], ['5w2h', 'G3']],
};

// ---------- carga ----------
export async function carregarDemonstracao() {
  await carregarBaseInicial();
  await semCarimbo(montar);
}

async function montar() {
  const HOJE = hoje();
  const [pessoas, projetosBase, epsBase, kpisBase, entsBase, lookups] = await Promise.all([
    db.pessoas.toArray(), db.projetos.toArray(), db.etapasProjeto.toArray(), db.kpis.toArray(), db.entregaveis.toArray(), db.lookups.toArray(),
  ]);
  const gestor = pessoas.find((p) => p.perfil === 'gestor')!;
  const lideres = pessoas.filter((p) => p.perfil === 'lider' || p.perfil === 'gestor');
  const nome = (id?: string) => pessoas.find((p) => p.id === id)?.nome ?? '';
  const status = (n: string) => lookups.find((l) => l.kind === 'status' && l.nome === n)!.id;
  const ids = (kind: Lookup['kind']) => lookups.filter((l) => l.kind === kind).map((l) => l.id);
  const etapaDe = new Map(ETAPAS.map((e) => [e.id, e]));
  const tipoKpi = (n: string) => lookups.find((l) => l.kind === 'tipoKpi' && l.nome === n)?.id;

  // Pessoas: valor-hora (só gestor vê) e diretorias dos sponsors.
  const VALOR: Record<string, number> = { gestor: 98, 'Especialista': 92, 'Flávio Augusto': 78, 'Camila Braga': 72, 'Melannie Sena': 58, 'Isabella Gonzaga': 52 };
  const diretorias: Lookup[] = ['Operações', 'Comercial', 'Administrativa e Financeira', 'RH e Inovação'].map((n, i) => ({ id: `diretoria-demo-${i + 1}`, kind: 'diretoria', nome: n, ordem: i + 1, ativo: true }));
  const sponsors = pessoas.filter((p) => p.perfil === 'sponsor');
  const pessoasNovas: Pessoa[] = pessoas.map((p) =>
    p.perfil === 'sponsor'
      ? { ...p, diretoriaId: diretorias[sponsors.indexOf(p) % diretorias.length].id }
      : { ...p, valorHora: p.perfil === 'gestor' ? VALOR.gestor : VALOR[p.nome] ?? 70 },
  );

  const projetos: Projeto[] = [];
  const eps: EtapaProjeto[] = [];
  const tarefas: Tarefa[] = [];
  const kpis: Kpi[] = [];
  const medicoes: Medicao[] = [];
  const entregaveis: Entregavel[] = [];
  const revisoes: Revisao[] = [];
  const apontamentos: Apontamento[] = [];
  const custos: CustoDireto[] = [];
  const registros: Registro[] = [];
  const statusSemanais: StatusSemanal[] = [];
  const riscos: PontoAtencao[] = [];
  const formularios: Formulario[] = [];
  const formulariosHist: FormularioVersao[] = [];
  const auditoria: Auditoria[] = [];
  const aud = (em: string, pessoaId: string, tabela: string, registroId: string, acao: Auditoria['acao'], detalhe: string) =>
    auditoria.push({ id: gerarId(), em: `${em}T${String(8 + (auditoria.length % 9)).padStart(2, '0')}:${String((auditoria.length * 7) % 60).padStart(2, '0')}:00.000Z`, pessoaId, tabela, registroId, acao, detalhe });

  // Subprojeto e projeto aguardando aprovação (para as telas de aprovação e de subprojetos).
  const extras: Projeto[] = [
    {
      id: 'prj-VET-01.1', codigo: 'VET-01.1', programaId: 'prog-vetor', paiId: 'prj-VET-01', nome: 'Piloto do novo processo em Ageo Leste',
      objetivo: 'Testar o novo processo em uma unidade antes da expansão.', kpisTexto: 'Aderência ao novo processo (%)', liderId: 'pes-isabella-gonzaga',
      sponsorId: projetosBase.find((p) => p.id === 'prj-VET-01')?.sponsorId, equipe: [], statusId: status('Em andamento'), aprovacao: 'aprovado',
      porteId: 'porte-vet-P', trilha: 'cascata', objetivoIds: [], etapaAtualId: 'et-vet-g0', inicioPlanejado: '2027-02-01', fimPlanejado: '2027-05-31', horasPrevistas: 100,
      criadoPor: gestor.id, criadoEm: '2026-12-01T00:00:00.000Z', atualizadoEm: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'prj-FLX-14', codigo: 'FLX-14', programaId: 'prog-fluxo', nome: 'Padronização do checklist de inspeção de mangotes',
      objetivo: 'Reduzir falhas de inspeção de mangotes no píer com checklist único e digital.', kpisTexto: 'Falhas de inspeção por mês\nTempo de inspeção (min)',
      liderId: 'pes-melannie-sena', sponsorId: sponsors[0]?.id, equipe: [], statusId: status('Não iniciado'), aprovacao: 'pendente', porteId: 'porte-flx-P',
      papelExcelencia: 'executora', objetivoIds: [], etapaAtualId: 'et-flx-g0', inicioPlanejado: '2027-09-01', fimPlanejado: '2027-11-30', horasPrevistas: 80,
      criadoPor: 'pes-melannie-sena', criadoEm: '2026-12-01T00:00:00.000Z', atualizadoEm: '2026-12-01T00:00:00.000Z',
    },
  ];
  for (const x of extras) {
    const etapas = ETAPAS.filter((e) => e.programaId === x.programaId);
    const datas = gerarDatasEtapas(x.inicioPlanejado!, x.fimPlanejado!, etapas, undefined);
    epsBase.push(...etapas.map((e): EtapaProjeto => ({ id: `ep-${x.codigo}-${e.id}`, projetoId: x.id, etapaId: e.id, situacao: 'nao_iniciada', inicioPlanejado: datas[e.id]?.inicio, fimPlanejado: datas[e.id]?.fim })));
    x.kpisTexto.split('\n').forEach((n, i) => kpisBase.push({ id: `kpi-${x.id}-${i + 1}`, projetoId: x.id, codigo: `${x.codigo}-K${i + 1}`, nome: n.replace(/\s*\(.*\)$/, ''), unidade: /%/.test(n) ? '%' : /min/.test(n) ? 'min' : '', sentido: /Aderência/.test(n) ? 'maior' : 'menor', agregacao: 'media', ordem: i + 1, tipoId: tipoKpi('Y operacional') }));
    for (const e of etapas)
      e.artefatos.forEach((n, i) => entsBase.push({ id: `en-${x.id}-${e.id}-${i + 1}`, projetoId: x.id, etapaId: e.id, nome: n, obrigatorio: true, situacao: 'pendente', responsavelId: x.liderId, ordem: i + 1 }));
    projetosBase.push(x);
  }

  for (const p0 of projetosBase) {
    const r = rngDe(p0.codigo);
    // Backlog fica como está (ideias), só com frente e origem.
    if (!p0.programaId || !p0.inicioPlanejado || !p0.fimPlanejado) {
      projetos.push({ ...p0, frenteId: r.pick(ids('frente')), origemId: r.pick(ids('origem')) });
      kpis.push(...kpisBase.filter((k) => k.projetoId === p0.id));
      continue;
    }
    const pendenteAprovacao = p0.aprovacao === 'pendente';
    const inicio = somarMeses(p0.inicioPlanejado, DESLOCAMENTO_MESES);
    const fim = somarMeses(p0.fimPlanejado, DESLOCAMENTO_MESES);
    const p: Projeto = {
      ...p0, inicioPlanejado: inicio, fimPlanejado: fim,
      frenteId: r.pick(ids('frente')), origemId: r.pick(ids('origem')),
      objetivoIds: [r.pick(ids('objetivo')), r.pick(ids('objetivo'))].filter((x, i, a) => a.indexOf(x) === i),
    };
    // Perfil do projeto: em dia, atenção ou atrasado.
    const perfil = r.r() < 0.6 ? 'ok' : r.r() < 0.6 ? 'atencao' : 'atrasado';
    const iniciou = !pendenteAprovacao && inicio <= HOJE;
    const lider = p.liderId ?? gestor.id;

    // Equipe: um líder de apoio (cadastrado) e um ou dois nomes livres das áreas.
    const apoio = r.pick(lideres.filter((l) => l.id !== lider && !l.placeholder));
    const equipe: MembroEquipe[] = [
      { id: gerarId(), pessoaId: apoio.id, papel: 'Apoio VMO' },
      ...Array.from({ length: r.int(1, 2) }, (_, i) => ({ id: gerarId(), nomeLivre: `${r.pick(APOIO_LIVRE)} (${r.pick(AREAS)})`, papel: i === 0 ? 'Dono do processo' : 'Time' })),
    ];
    p.equipe = equipe;
    const time = equipe.map((m) => m.nomeLivre ?? nome(m.pessoaId));

    // Orçamento mensal (CAPEX/OPEX) do início ao fim planejado.
    const total = p.programaId === 'prog-vetor' ? r.int(18, 45) * 10000 : p.programaId === 'prog-lastro' ? r.int(3, 6) * 10000 : r.int(2, 8) * 5000;
    const capexPct = p.programaId === 'prog-vetor' ? 0.7 : p.programaId === 'prog-fluxo' ? 0.3 : 0;
    const meses: string[] = [];
    for (let m = mes(inicio); m <= mes(fim); m = somarMeses(`${m}-01`, 1).slice(0, 7)) meses.push(m);
    const orc: OrcamentoMes[] = meses.map((m, i) => {
      const peso = meses.length === 1 ? 1 : (i + 1 === meses.length ? 0.5 : 1) / (meses.length - 0.5);
      return { mes: m, capex: mil(total * capexPct * peso * (i > 0 ? 1 : 0.4)), opex: mil(total * (1 - capexPct) * peso) };
    });
    p.orcamentoMensal = orc;
    p.orcamentoDireto = orc.reduce((s, o) => s + o.capex + o.opex, 0);

    // Etapas: aprovadas até hoje, uma em andamento (ou aguardando gate), demais à frente.
    const etapasP = epsBase.filter((e) => e.projetoId === p.id).map((e): EtapaProjeto => ({
      ...e, inicioPlanejado: e.inicioPlanejado && somarMeses(e.inicioPlanejado, DESLOCAMENTO_MESES),
      fimPlanejado: e.fimPlanejado && somarMeses(e.fimPlanejado, DESLOCAMENTO_MESES),
    })).sort((a, b) => etapaDe.get(a.etapaId)!.ordem - etapaDe.get(b.etapaId)!.ordem);
    const atraso = perfil === 'atrasado' ? r.int(20, 35) : perfil === 'atencao' ? r.int(6, 14) : 0;
    let atual: EtapaProjeto | undefined;
    for (const ep of etapasP) {
      const fimEp = ep.fimPlanejado ?? fim;
      if (!iniciou) break;
      if (!atual && somarDias(fimEp, atraso > 0 ? atraso : r.int(0, 4)) < HOJE) {
        ep.situacao = 'aprovada';
        ep.fimReal = minData(somarDias(fimEp, perfil === 'ok' ? r.int(-3, 1) : perfil === 'atencao' ? r.int(0, 5) : r.int(3, 8) + Math.round(atraso / 3)), HOJE);
        ep.comentario = r.pick(['Entregáveis conferidos.', 'Aprovado sem ressalvas.', 'Aprovado; acompanhar riscos de fornecedor.', '']) || undefined;
        aud(ep.fimReal, gestor.id, 'etapasProjeto', ep.id, 'aprovar', `Gate ${etapaDe.get(ep.etapaId)!.codigo} aprovado`);
      } else if (!atual) {
        atual = ep;
        ep.situacao = diasEntre(HOJE, fimEp) < 10 && r.chance(0.45) ? 'aguardando_aprovacao' : 'em_andamento';
      }
    }
    if (iniciou && !atual) {
      // Todas as etapas aprovadas: projeto concluído.
      p.statusId = status('Concluído');
      p.fimReal = etapasP.at(-1)?.fimReal;
    } else if (iniciou) p.statusId = status('Em andamento');
    else p.statusId = status('Não iniciado');
    if (iniciou) p.inicioReal = somarDias(inicio, r.int(0, 4));
    p.etapaAtualId = (atual ?? etapasP.at(-1))?.etapaId ?? p.etapaAtualId;
    eps.push(...etapasP);

    // Tarefas por etapa (com marco do gate), baseline e dependências término-início.
    let anterior: string | undefined;
    let ordem = 0;
    const tarefasP: Tarefa[] = [];
    const prog = p.programaId === 'prog-lastro' ? TAREFAS_LASTRO : TAREFAS;
    for (const ep of etapasP) {
      const et = etapaDe.get(ep.etapaId)!;
      const ini = ep.inicioPlanejado ?? inicio;
      const fimEp = ep.fimPlanejado ?? fim;
      // Depois da entrega (estabilizar, comprovar, sustentar) fica só o marco: não pesa no avanço físico.
      const posEntrega = ['EST', 'COM', 'SUS', 'G5'].includes(et.codigo);
      const nomes = posEntrega ? [] : prog[et.codigo] ?? [];
      const dur = Math.max(diasEntre(ini, fimEp), nomes.length);
      const passo = dur / Math.max(nomes.length, 1);
      const atrasada = ep === atual;
      nomes.forEach((n, i) => {
        const ti = somarDias(ini, Math.round(passo * i));
        const tf = somarDias(ini, Math.max(Math.round(passo * (i + 1)) - 1, Math.round(passo * i)));
        const t: Tarefa = {
          id: gerarId(), projetoId: p.id, nome: n, inicio: ti, fim: tf, progresso: 0, situacao: 'a_fazer', marco: false, etapaId: ep.etapaId, ordem: ++ordem,
          responsavelId: i % 3 === 2 && apoio ? apoio.id : lider, predecessoras: anterior ? [anterior] : [], baseInicio: ti, baseFim: tf,
        };
        // Etapa atual e futuras: planejado escorrega pelo atraso do projeto (desvio contra a baseline).
        if (atraso && (atrasada || (atual && etapaDe.get(atual.etapaId)!.ordem < et.ordem))) {
          t.inicio = somarDias(ti, Math.round(atraso / 2));
          t.fim = somarDias(tf, atraso);
        }
        if (iniciou) {
          if (ep.situacao === 'aprovada' || (atrasada && t.fim < HOJE && r.chance(perfil === 'ok' ? 0.9 : 0.5))) {
            t.inicioReal = somarDias(t.inicio, r.int(0, 2));
            t.fimReal = minData(somarDias(t.fim, r.int(-2, perfil === 'ok' ? 2 : 6)), ep.fimReal ?? HOJE);
            if (t.fimReal < t.inicioReal) t.fimReal = t.inicioReal;
            t.situacao = 'concluida';
            t.progresso = 100;
            t.concluidaEm = t.fimReal;
          } else if (atrasada && t.inicio <= HOJE) {
            t.inicioReal = minData(somarDias(t.inicio, r.int(0, 3)), HOJE);
            t.situacao = 'em_andamento';
          }
        }
        tarefasP.push(t);
        anterior = t.id;
      });
      {
        const marco: Tarefa = {
          id: gerarId(), projetoId: p.id, nome: `Gate ${et.codigo} · ${et.nome}`, inicio: fimEp, fim: fimEp, progresso: 0, situacao: 'a_fazer', marco: true, etapaId: ep.etapaId,
          ordem: ++ordem, responsavelId: lider, predecessoras: anterior ? [anterior] : [], baseInicio: fimEp, baseFim: fimEp,
        };
        if (ep.fimReal) Object.assign(marco, { inicioReal: ep.fimReal, fimReal: ep.fimReal, situacao: 'concluida', progresso: 100, concluidaEm: ep.fimReal });
        else if (atraso) marco.inicio = marco.fim = somarDias(fimEp, atraso);
        tarefasP.push(marco);
        anterior = marco.id;
      }
    }
    // Uma tarefa de ata no Fluxo/Vetor (encaminhamento) para o quadro.
    tarefas.push(...tarefasP);
    if (iniciou) {
      p.baselineEm = `${somarDias(inicio, 10)}T14:00:00.000Z`;
      p.baselineVersao = atraso > 20 ? 2 : 1;
      aud(somarDias(inicio, 10), lider, 'projetos', p.id, 'alterar', `Baseline ${p.baselineVersao} congelada`);
    }

    // KPIs com faixas, linha de base e medições depois da entrega.
    const kpisP = kpisBase.filter((k) => k.projetoId === p.id);
    if (!kpisP.some((k) => k.unidade === 'R$') && p.programaId !== 'prog-lastro')
      kpisP.push({ id: `kpi-${p.id}-hs`, projetoId: p.id, codigo: `${p.codigo}-K${kpisP.length + 1}`, nome: 'Redução de custo (hard saving)', unidade: 'R$', sentido: 'maior', agregacao: 'soma', tipoId: tipoKpi('Hard saving'), ordem: kpisP.length + 1 });
    const inicioMed = inicioMedicaoPadrao(etapasP.map((e) => ({ etapa: etapaDe.get(e.etapaId)!, fimPlanejado: e.fimPlanejado, fimReal: e.fimReal })), fim);
    const entregue = etapasP.some((e) => ['C', 'G4'].includes(etapaDe.get(e.etapaId)!.codigo) && e.situacao === 'aprovada');
    for (const k0 of kpisP) {
      const k: Kpi = { ...k0, responsavelId: lider, inicioMedicao: inicioMed, formaMedicao: 'Relatório mensal do sistema, conferido pelo dono do processo' };
      const desempenho = perfil === 'atrasado' ? 0.75 : perfil === 'atencao' ? 0.92 : 1.08;
      if (k.unidade === 'R$') {
        const anual = r.int(8, 40) * 10000;
        Object.assign(k, { tipoId: k.tipoId ?? tipoKpi('Hard saving'), agregacao: 'soma', sentido: 'maior', linhaBase: 0, meta: anual, minimo: mil(anual * 0.8), superacao: mil(anual * 1.2) });
      } else if (k.unidade === '%') {
        if (k.sentido === 'maior') Object.assign(k, { linhaBase: r.int(60, 75), meta: r.int(85, 92), minimo: 80, superacao: 95 });
        else Object.assign(k, { linhaBase: r.int(12, 20), meta: r.int(5, 8), minimo: 9, superacao: 4 });
      } else if (k.unidade === 'h') {
        Object.assign(k, { linhaBase: 0, meta: r.int(40, 120), sentido: 'maior', agregacao: 'soma' });
        k.minimo = Math.round(k.meta! * 0.8);
        k.superacao = Math.round(k.meta! * 1.2);
      } else if (k.sentido === 'menor') {
        const base = r.int(20, 60);
        Object.assign(k, { linhaBase: base, meta: Math.round(base * 0.7), minimo: Math.round(base * 0.8), superacao: Math.round(base * 0.6) });
      } else {
        const base = r.int(40, 70);
        Object.assign(k, { linhaBase: base, meta: Math.round(base * 1.25), minimo: Math.round(base * 1.15), superacao: Math.round(base * 1.35) });
      }
      // Medições mensais depois da entrega, até o mês passado.
      if (entregue && inicioMed) {
        const ultimo = mes(somarMeses(`${mes(HOJE)}-01`, -1));
        let n = 0;
        for (let m = mes(inicioMed); m <= ultimo && n < 12; m = somarMeses(`${m}-01`, 1).slice(0, 7), n++) {
          const rampa = Math.min(1, 0.8 + 0.06 * n) * desempenho * (0.93 + r.r() * 0.14);
          const base = k.linhaBase ?? 0;
          const valor = k.agregacao === 'soma' ? ((k.meta ?? 0) / 12) * rampa : base + ((k.meta ?? base) - base) * rampa;
          medicoes.push({ id: gerarId(), kpiId: k.id, mes: m, valor: k.unidade === 'R$' ? mil(valor) : Math.round(valor * 10) / 10 });
        }
        if (n >= 3) {
          k.statusBeneficio = perfil === 'ok' && n >= 4 ? 'comprovado' : 'estabilizacao';
          if (k.statusBeneficio === 'comprovado') Object.assign(k, { validadoPor: gestor.id, validadoEm: somarDias(HOJE, -r.int(3, 20)), validacaoObs: 'Conferido com a Controladoria (relatório mensal de custos).' });
        } else if (n > 0) k.statusBeneficio = 'estabilizacao';
      }
      kpis.push(k);
    }

    // Riscos, issues e decisões.
    if (iniciou) {
      const rs = [...RISCOS].sort(() => r.r() - 0.5).slice(0, r.int(2, 3));
      rs.forEach(([titulo, descricao, resposta], i) => {
        const fechado = i === 0 && r.chance(0.4);
        riscos.push({
          id: gerarId(), projetoId: p.id, tipo: 'risco', titulo, descricao, resposta, donoId: i === 1 ? apoio.id : lider, prazo: somarDias(HOJE, r.int(-12, 30)),
          probabilidade: r.pick([1, 2, 3] as const), impacto: r.pick([2, 3, 3] as const), situacao: fechado ? 'fechado' : r.pick(['aberto', 'tratando'] as const),
          escalonar: perfil === 'atrasado' && i === 0, criadoEm: `${somarDias(inicio, 12 + i * 9)}T10:00:00.000Z`, fechadoEm: fechado ? somarDias(HOJE, -r.int(5, 30)) : undefined,
        });
      });
      if (r.chance(0.5)) {
        const [titulo, descricao, resposta] = r.pick(ISSUES);
        riscos.push({ id: gerarId(), projetoId: p.id, tipo: 'issue', titulo, descricao, resposta, donoId: lider, prazo: somarDias(HOJE, r.int(-5, 15)), impacto: 2, situacao: 'tratando', escalonar: false, criadoEm: `${somarDias(HOJE, -20)}T10:00:00.000Z` });
      }
      if (perfil !== 'ok' && !p.fimReal) {
        const [titulo, descricao] = r.pick(DECISOES);
        riscos.push({ id: gerarId(), projetoId: p.id, tipo: 'decisao', titulo, descricao, donoId: p.sponsorId, prazo: somarDias(HOJE, r.int(-3, 14)), situacao: 'aberto', escalonar: true, criadoEm: `${somarDias(HOJE, -10)}T10:00:00.000Z` });
      }
    }

    // Status semanal (últimas 6 semanas) dos projetos em andamento.
    if (iniciou && !p.fimReal) {
      const sem = perfil === 'atrasado' && r.chance(0.5) ? 2 : 0; // alguns sem status recente → pendência
      for (let s = 5; s >= sem; s--) {
        const data = somarDias(sexta(somarDias(HOJE, -7 * s - 6)), 0);
        if (data < (p.inicioReal ?? inicio) || data > HOJE) continue;
        const farol = s <= 1 ? (perfil === 'ok' ? 'verde' : perfil === 'atencao' ? 'amarelo' : 'vermelho') : perfil === 'atrasado' && s <= 3 ? 'amarelo' : 'verde';
        const emCurso = tarefasP.filter((t) => t.situacao === 'em_andamento').map((t) => t.nome);
        statusSemanais.push({
          id: gerarId(), projetoId: p.id, data, farol, avanco: Math.min(1, 0.1 + 0.08 * (6 - s) + r.r() * 0.2),
          realizado: `• ${r.pick(tarefasP.filter((t) => t.situacao === 'concluida').map((t) => t.nome).concat(['Reunião com o dono do processo']))}\n• Atualização dos indicadores`,
          proximos: `• ${emCurso[0] ?? 'Preparar o próximo gate'}\n• Alinhamento com o sponsor`,
          atencao: farol === 'verde' ? undefined : farol === 'amarelo' ? 'Prazo da etapa apertado; dependência do fornecedor.' : 'Etapa atrasada; precisa de decisão do sponsor sobre o escopo.',
          autorId: lider,
        });
      }
    }

    // Horas: líder (semanal) e apoio (algumas semanas), do início real até hoje ou até o fim real.
    if (iniciou) {
      const ate = minData(somarDias(fim, atraso), p.fimReal ? minData(p.fimReal, HOJE) : HOJE);
      const semanasPlan = Math.max(1, diasEntre(inicio, fim) / 7);
      const ritmo = ((p.horasPrevistas ?? 150) / semanasPlan) * (perfil === 'atrasado' ? 1.05 : perfil === 'atencao' ? 0.95 : 0.85);
      for (let d = sexta(p.inicioReal ?? inicio); d <= ate; d = somarDias(d, 7)) {
        apontamentos.push({ id: gerarId(), projetoId: p.id, pessoaId: lider, data: d, horas: Math.max(1, Math.round(ritmo * (0.7 + r.r() * 0.6) * 2) / 2), descricao: r.pick(['Reunião com o time', 'Análise de dados', 'Gemba', 'Documentação', 'Workshop', 'Acompanhamento de campo']) });
        if (r.chance(0.35)) apontamentos.push({ id: gerarId(), projetoId: p.id, pessoaId: apoio.id, data: somarDias(d, -1), horas: r.int(2, 6), descricao: 'Apoio na análise e facilitação' });
      }
      // Custos diretos: realizados nos meses passados e um comprometido.
      const nCustos = p.programaId === 'prog-vetor' ? r.int(4, 6) : r.int(2, 3);
      const passados = orc.filter((o) => o.mes < mes(HOJE));
      for (let i = 0; i < nCustos && passados.length; i++) {
        const o = passados[Math.min(passados.length - 1, Math.floor((i / nCustos) * passados.length))];
        const capex = o.capex > 0 && r.chance(0.6);
        const valor = mil((capex ? o.capex : o.opex) * (0.6 + r.r() * 0.6)) || 1500;
        custos.push({ id: gerarId(), projetoId: p.id, data: `${o.mes}-${String(r.int(5, 26)).padStart(2, '0')}`, categoriaId: r.pick(ids('categoriaCusto').slice(0, 3)), descricao: capex ? r.pick(['Sensores e instrumentação', 'Válvulas automatizadas', 'Painel elétrico', 'Software de gestão']) : r.pick(['Consultoria especializada', 'Calibração de medidores', 'Treinamento das equipes', 'Licenças anuais']), fornecedor: r.pick(FORNECEDORES), valor, natureza: capex ? 'capex' : 'opex', situacao: 'realizado' });
      }
      if (!p.fimReal && r.chance(0.7)) custos.push({ id: gerarId(), projetoId: p.id, data: somarDias(HOJE, -r.int(2, 15)), categoriaId: ids('categoriaCusto')[1], descricao: 'Pedido de serviço da próxima fase', fornecedor: r.pick(FORNECEDORES), valor: mil(total * 0.12), natureza: capexPct > 0.5 ? 'capex' : 'opex', situacao: 'comprometido' });
      if (perfil !== 'ok' && !p.fimReal) p.etcDireto = mil(total * (perfil === 'atrasado' ? 0.55 : 0.4));
    }

    // Atas e notas: kick-off, cada gate aprovado e uma nota recente.
    if (iniciou) {
      const participantes = [nome(lider), nome(p.sponsorId), ...time, 'Richelmy Sanches'].filter(Boolean).join(', ');
      registros.push({
        id: gerarId(), projetoId: p.id, tipo: 'ata', data: p.inicioReal ?? inicio, titulo: 'Kick-off do projeto', participantes,
        conteudo: `Apresentação do objetivo, escopo e cronograma.\n${p.objetivo}`, decisoes: 'Rito semanal às terças, 30 min.\nStatus na plataforma toda sexta-feira.',
        encaminhamentos: 'Enviar o Charter para validação do sponsor\nLevantar dados de 2026 com a TI\nAgendar Gemba com a operação', autorId: lider, criadoEm: `${p.inicioReal ?? inicio}T18:00:00.000Z`,
      });
      for (const ep of etapasP.filter((e) => e.situacao === 'aprovada').slice(0, 4)) {
        const et = etapaDe.get(ep.etapaId)!;
        registros.push({
          id: gerarId(), projetoId: p.id, tipo: 'ata', data: ep.fimReal!, titulo: `Reunião de gate ${et.codigo} · ${et.nome}`, participantes,
          conteudo: `Revisão dos entregáveis da etapa ${et.nome} e dos indicadores.`, decisoes: `Gate ${et.codigo} aprovado${ep.comentario ? `: ${ep.comentario.toLowerCase()}` : '.'}`,
          encaminhamentos: `Iniciar a próxima etapa conforme cronograma\nAtualizar o registro de riscos`, autorId: lider, criadoEm: `${ep.fimReal}T17:00:00.000Z`,
        });
      }
      if (!p.fimReal) registros.push({ id: gerarId(), projetoId: p.id, tipo: 'nota', data: somarDias(HOJE, -r.int(1, 9)), titulo: 'Visita ao píer', conteudo: 'Operação já usa o novo checklist no turno A. Turno C ainda resiste; combinar treinamento com o supervisor.', autorId: lider, criadoEm: `${somarDias(HOJE, -3)}T12:00:00.000Z` });
    }

    // Entregáveis: situação pela etapa, com revisões registradas.
    const entsP = entsBase.filter((e) => e.projetoId === p.id).map((e0): Entregavel => {
      const ep = etapasP.find((x) => x.etapaId === e0.etapaId);
      const e = { ...e0, prazo: ep?.fimPlanejado };
      if (ep?.situacao === 'aprovada') e.situacao = 'aprovado';
      else if (ep && ep === atual) e.situacao = ep.situacao === 'aguardando_aprovacao' ? 'entregue' : r.pick(['em_elaboracao', 'entregue', 'pendente'] as const);
      return e;
    });
    entregaveis.push(...entsP);
    for (const e of entsP.filter((x) => x.situacao === 'aprovado' || x.situacao === 'entregue')) {
      const ep = etapasP.find((x) => x.etapaId === e.etapaId);
      const data = ep?.fimReal ?? somarDias(HOJE, -r.int(1, 10));
      const nRevs = r.chance(0.3) ? 2 : 1;
      for (let n = 0; n < nRevs; n++)
        revisoes.push({ id: gerarId(), entregavelId: e.id, numero: n, data: `${somarDias(data, -7 * (nRevs - 1 - n))}T15:00:00.000Z`, autorId: lider, descricao: n ? 'Ajustes pedidos no gate' : 'Emissão inicial', arquivoNome: `${p.codigo}_${slug(e.nome)}_Rev${String(n).padStart(2, '0')}.pdf`, arquivoTipo: 'application/pdf', arquivoTamanho: r.int(180, 2400) * 1024 });
    }

    // Documentos elaborados na plataforma, com histórico de versões.
    const ctx: CtxDoc = {
      p, lider: nome(lider), sponsor: nome(p.sponsorId), time, r, pessoa: nome,
      etapas: etapasP.map((e) => ({ codigo: etapaDe.get(e.etapaId)!.codigo, nome: etapaDe.get(e.etapaId)!.nome, fim: e.fimPlanejado })),
      kpis: kpis.filter((k) => k.projetoId === p.id), riscos: riscos.filter((x) => x.projetoId === p.id),
    };
    for (const [modeloId, codigo] of DOCS_POR_PROGRAMA[p.programaId!] ?? []) {
      const ep = etapasP.find((x) => etapaDe.get(x.etapaId)!.codigo === codigo);
      if (!iniciou || !ep || (ep.situacao !== 'aprovada' && ep !== atual)) continue;
      const modelo = modeloPorId(modeloId)!;
      let ent = entregaveis.find((e) => e.projetoId === p.id && modeloDoEntregavel(e.nome)?.id === modeloId);
      if (!ent) {
        ent = { id: gerarId(), projetoId: p.id, etapaId: ETAPA_GERAL, nome: modelo.nome, obrigatorio: false, situacao: ep.situacao === 'aprovada' ? 'aprovado' : 'em_elaboracao', responsavelId: lider, ordem: 50 + formularios.length };
        entregaveis.push(ent);
      }
      const dados = dadosDemo(modeloId, ctx);
      const base = `${ep.inicioPlanejado ?? inicio}T15:00:00.000Z`;
      const fimDoc = ep.fimReal ?? HOJE;
      const versoes = r.int(2, 3);
      const f: Formulario = { id: gerarId(), projetoId: p.id, entregavelId: ent.id, modeloId, dados, versao: versoes, atualizadoPor: lider, atualizadoEm: `${fimDoc}T16:00:00.000Z` };
      const campos = modelo.secoes.flatMap((s) => s.itens.map((i) => i.rotulo));
      for (let v = 1; v <= versoes; v++) {
        const em = v === versoes ? f.atualizadoEm! : new Date(new Date(base).getTime() + ((new Date(`${fimDoc}T16:00:00Z`).getTime() - new Date(base).getTime()) * v) / (versoes + 1)).toISOString();
        const revisao = v === versoes && (ent.situacao === 'aprovado' || ent.situacao === 'entregue') ? 0 : undefined;
        formulariosHist.push({ id: gerarId(), formularioId: f.id, projetoId: p.id, versao: v, em, autorId: v === 2 ? apoio.id : lider, alterados: v === 1 ? campos : campos.slice(0, 2), comentario: v === 1 ? 'Primeira versão' : v === 2 ? 'Ajustes após reunião com o sponsor' : 'Versão para o gate', dados, revisao });
        if (revisao === 0 && !revisoes.some((x) => x.entregavelId === ent!.id))
          revisoes.push({ id: gerarId(), entregavelId: ent.id, numero: 0, data: em, autorId: lider, descricao: `Elaborado na plataforma, versão ${v}` });
      }
      formularios.push(f);
    }

    aud(p.criadoEm.slice(0, 10), gestor.id, 'projetos', p.id, 'criar', 'Projeto criado na carga da carteira');
    if (iniciou) aud(p.inicioReal!, lider, 'projetos', p.id, 'alterar', 'Projeto iniciado');
    projetos.push(p);
  }

  // Custo da área (só gestor) de janeiro até o mês passado.
  const custosArea: CustoArea[] = [];
  for (let m = `${HOJE.slice(0, 4)}-01`; m < mes(HOJE); m = somarMeses(`${m}-01`, 1).slice(0, 7)) {
    custosArea.push({ id: gerarId(), mes: m, descricao: 'Folha da equipe VMO (com encargos)', valor: 98000 + (m >= `${HOJE.slice(0, 4)}-07` ? 6500 : 0) });
    if (['03', '06', '09', '11'].includes(m.slice(5))) custosArea.push({ id: gerarId(), mes: m, descricao: 'Treinamentos e certificações', valor: 7800 });
    custosArea.push({ id: gerarId(), mes: m, descricao: 'Licenças (Minitab, Bizagi)', valor: 1450 });
  }

  // Grava tudo (base da carteira já carregada; aqui só substitui o que mudou).
  await db.transaction('rw', db.tables, async () => {
    await db.lookups.bulkPut(diretorias);
    await db.pessoas.bulkPut(pessoasNovas);
    await db.projetos.bulkPut(projetos);
    await db.etapasProjeto.clear();
    await db.etapasProjeto.bulkPut(eps);
    await db.tarefas.bulkPut(tarefas);
    await db.kpis.clear();
    await db.kpis.bulkPut(kpis);
    await db.medicoes.bulkPut(medicoes);
    await db.entregaveis.clear();
    await db.entregaveis.bulkPut(entregaveis);
    await db.revisoes.bulkPut(revisoes);
    await db.apontamentos.bulkPut(apontamentos);
    await db.custos.bulkPut(custos);
    await db.custosArea.bulkPut(custosArea);
    await db.registros.bulkPut(registros);
    await db.statusSemanais.bulkPut(statusSemanais);
    await db.riscos.bulkPut(riscos);
    await db.formularios.bulkPut(formularios);
    await db.formulariosHist.bulkPut(formulariosHist);
    await db.atividades.bulkAdd(atividadesIniciais(pessoasNovas, HOJE.slice(0, 4)));
    await db.parametros.bulkPut([
      { chave: 'capacidade.ano', valor: HOJE.slice(0, 4) },
      { chave: PARAM_DEMO, valor: 1 },
    ]);
    await db.auditoria.bulkAdd(auditoria);
    await db.auditoria.add({ id: gerarId(), em: new Date().toISOString(), pessoaId: gestor.id, tabela: '*', registroId: '*', acao: 'importar', detalhe: 'Base de demonstração (dados fictícios)' });
  });
}

export type { Etapa };
