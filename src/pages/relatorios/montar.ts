// Monta os relatórios como dados neutros (destaques + tabelas). A mesma estrutura vira tela, PDF (impressão) e Excel.
import type { Base } from '../../data/useBase';
import type { Indicadores } from '../../data/useIndicadores';
import { beneficioMensal, desempenhoKpi, ROTULO_FAIXA } from '../../domain/indicadores';
import { custoAreaRoi } from '../../domain/custos';
import { formatarData, hoje, nomePessoa, type Farol } from '../../domain/rules';
import type { Projeto, Registro, SituacaoEtapa } from '../../domain/types';
import type { AbaExcel } from '../../ui/excel';
import { moedaCurta, pct } from '../../ui/KpiCard';

export type TipoRelatorio = 'portfolio' | 'programa' | 'projeto' | 'beneficios' | 'performance';

export interface Tabela extends AbaExcel {
  titulo: string;
  vazio?: string;
}
export interface Relatorio {
  titulo: string;
  subtitulo: string;
  destaques: [string, string][];
  tabelas: Tabela[];
}

export const FAROL: Record<Farol, string> = { verde: 'No prazo', amarelo: 'Atenção', vermelho: 'Crítico', cinza: 'Sem dados' };
const SITUACAO: Record<SituacaoEtapa, string> = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  aguardando_aprovacao: 'Aguardando aprovação',
  aprovada: 'Aprovada',
  devolvida: 'Devolvida',
};
const fracao = (a: number, b: number) => (b ? `${a}/${b}` : '—');

interface Ctx {
  base: Base;
  ind: Indicadores;
  /** Perfil gestor: inclui HH em R$. */
  gestor: boolean;
  ano: string;
}

/** Ordem de exibição: em execução, finalizados, backlog. */
const peso = (b: Base, p: Projeto) => ({ ativo: 0, finalizado: 1 } as Record<string, number>)[b.categoria(p) ?? ''] ?? 2;
const nomeStatus = (b: Base, p: Projeto) => b.lista('status').find((s) => s.id === p.statusId)?.nome ?? '';
const codEtapa = (b: Base, id?: string) => b.etapas.find((e) => e.id === id)?.codigo ?? '';

function roi(c: Ctx, hardSaving: number) {
  const den = custoAreaRoi(c.ind.custosArea, c.ano, c.ind.parametro('roi.custoAreaAnual', 1_450_000));
  return den ? hardSaving / den : 0;
}

/** Portfólio inteiro ou um programa. */
export function relatorioCarteira(c: Ctx, programaId?: string): Relatorio {
  const { base, ind } = c;
  const programa = base.programa(programaId);
  const projetos = base.projetos
    .filter((p) => p.aprovacao === 'aprovado' && (!programaId || p.programaId === programaId))
    .sort((a, b) => peso(base, a) - peso(base, b) || a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
  const ativos = projetos.filter((p) => base.categoria(p) === 'ativo');
  const r = new Map(projetos.map((p) => [p.id, ind.resumo(p)]));
  const soma = (f: (x: ReturnType<Indicadores['resumo']>) => number) => projetos.reduce((a, p) => a + f(r.get(p.id)!), 0);
  const gatesNoPrazo = soma((x) => x.gatesNoPrazo);
  const gatesDevidos = soma((x) => x.gatesDevidos);
  const hard = soma((x) => x.hardSaving);
  const ids = new Set(projetos.map((p) => p.id));
  const metaRoi = ind.parametro('roi.meta', 1.5);

  const colunas: Tabela['colunas'] = [
    { titulo: 'Código', largura: 10 },
    { titulo: 'Projeto', largura: 44 },
    ...(programa ? [] : [{ titulo: 'Programa', largura: 10 }]),
    { titulo: 'Líder', largura: 18 },
    { titulo: 'Sponsor', largura: 18, soExcel: true },
    { titulo: 'Status', largura: 14 },
    { titulo: 'Etapa', largura: 8 },
    { titulo: 'Início', tipo: 'data', soExcel: true },
    { titulo: 'Fim', tipo: 'data' },
    { titulo: 'Avanço real', tipo: 'pct' },
    { titulo: 'Avanço previsto', tipo: 'pct' },
    { titulo: 'Gates no prazo', largura: 10 },
    { titulo: 'Prazo', largura: 10 },
    { titulo: 'Horas apontadas', tipo: 'num', soExcel: true },
    { titulo: 'Horas previstas', tipo: 'num', soExcel: true },
    { titulo: 'Custo direto realizado', tipo: 'moeda', soExcel: true },
    { titulo: 'Custo direto orçado', tipo: 'moeda', soExcel: true },
    ...(c.gestor ? [{ titulo: 'HH realizado (R$)', tipo: 'moeda' as const, soExcel: true }, { titulo: 'HH previsto (R$)', tipo: 'moeda' as const, soExcel: true }] : []),
    { titulo: 'Custo', largura: 10 },
    { titulo: 'Benefício realizado', tipo: 'moeda' },
    { titulo: 'Benefício meta', tipo: 'moeda', soExcel: true },
  ];
  const linhas = projetos.map((p) => {
    const x = r.get(p.id)!;
    const k = ind.custo(p);
    return [
      p.codigo,
      p.nome,
      ...(programa ? [] : [base.programa(p.programaId)?.nome ?? '']),
      nomePessoa(base.pessoas, p.liderId),
      nomePessoa(base.pessoas, p.sponsorId),
      nomeStatus(base, p),
      codEtapa(base, p.etapaAtualId),
      p.inicioPlanejado,
      p.fimPlanejado,
      x.tarefasTotal ? x.avancoReal : undefined,
      x.tarefasTotal ? x.avancoPrevisto : undefined,
      fracao(x.gatesNoPrazo, x.gatesDevidos),
      base.categoria(p) === 'backlog' ? '' : FAROL[base.farol(p)],
      Math.round(k.horasApontadas),
      Math.round(k.horasPrevistas),
      k.diretoRealizado,
      k.diretoOrcado,
      ...(c.gestor ? [Math.round(k.hhRealizado), Math.round(k.hhPrevisto)] : []),
      base.categoria(p) === 'backlog' ? '' : FAROL[k.farol],
      x.beneficioRealizado,
      x.beneficioMeta,
    ];
  });

  const gates = base.etapasProjeto
    .filter((e) => ids.has(e.projetoId) && e.fimPlanejado?.startsWith(c.ano))
    .map((e) => ({ e, p: projetos.find((p) => p.id === e.projetoId)! }))
    .sort((a, b) => (a.e.fimPlanejado ?? '').localeCompare(b.e.fimPlanejado ?? '') || a.p.codigo.localeCompare(b.p.codigo));
  const ref = hoje();

  return {
    titulo: programa ? `Relatório do programa ${programa.nome}` : 'Relatório do portfólio',
    subtitulo: `${projetos.length} projetos aprovados · gates de ${c.ano}`,
    destaques: [
      ['Em execução', String(ativos.length)],
      ['Finalizados', String(projetos.filter((p) => base.categoria(p) === 'finalizado').length)],
      ['Backlog', String(projetos.filter((p) => base.categoria(p) === 'backlog').length)],
      ['Críticos / atenção', `${ativos.filter((p) => base.farol(p) === 'vermelho').length} / ${ativos.filter((p) => base.farol(p) === 'amarelo').length}`],
      ['Gates no prazo', gatesDevidos ? `${pct(gatesNoPrazo / gatesDevidos)} (${gatesNoPrazo}/${gatesDevidos})` : '—'],
      ['Benefício realizado / meta', `${moedaCurta(soma((x) => x.beneficioRealizado))} / ${moedaCurta(soma((x) => x.beneficioMeta))}`],
      ...(programa ? [['Hard saving', moedaCurta(hard)] as [string, string]] : [['ROI do VMO', `${roi(c, hard).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}x (meta ${metaRoi.toLocaleString('pt-BR')}x)`] as [string, string]]),
    ],
    tabelas: [
      { nome: 'Projetos', titulo: 'Projetos', colunas, linhas, vazio: 'Nenhum projeto aprovado.' },
      {
        nome: `Gates ${c.ano}`,
        titulo: `Gates de ${c.ano}`,
        colunas: [
          { titulo: 'Código', largura: 10 },
          { titulo: 'Projeto', largura: 44 },
          { titulo: 'Gate', largura: 8 },
          { titulo: 'Previsto', tipo: 'data' },
          { titulo: 'Realizado', tipo: 'data' },
          { titulo: 'Situação', largura: 20 },
          { titulo: 'No prazo', largura: 10 },
        ],
        linhas: gates.map(({ e, p }) => [
          p.codigo,
          p.nome,
          codEtapa(base, e.etapaId),
          e.fimPlanejado,
          e.fimReal,
          SITUACAO[e.situacao],
          e.situacao === 'aprovada' ? (e.fimReal && e.fimPlanejado && e.fimReal <= e.fimPlanejado ? 'Sim' : 'Não') : e.fimPlanejado && e.fimPlanejado < ref ? 'Vencido' : '',
        ]),
        vazio: `Nenhum gate previsto em ${c.ano}.`,
      },
    ],
  };
}

/** Um projeto: ficha, gates, KPIs, tarefas críticas e atas. */
export function relatorioProjeto(c: Ctx, p: Projeto, registros: Registro[]): Relatorio {
  const { base, ind } = c;
  const x = ind.resumo(p);
  const k = ind.custo(p);
  const ref = hoje();
  const daqui30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const lookup = (kind: Parameters<Base['lista']>[0], id?: string) => base.lista(kind).find((l) => l.id === id)?.nome ?? '';
  const tarefas = ind.tarefas
    .filter((t) => t.projetoId === p.id && t.situacao !== 'concluida' && t.situacao !== 'cancelada' && t.inicio <= daqui30)
    .sort((a, b) => a.fim.localeCompare(b.fim));
  const kpis = ind.kpis.filter((q) => q.projetoId === p.id).sort((a, b) => a.ordem - b.ordem);
  const atas = registros.filter((r) => r.projetoId === p.id).sort((a, b) => b.data.localeCompare(a.data));

  const ficha: [string, string][] = [
    ['Programa', base.programa(p.programaId)?.nome ?? ''],
    ['Objetivo', p.objetivo],
    ['Líder', nomePessoa(base.pessoas, p.liderId)],
    ['Sponsor', nomePessoa(base.pessoas, p.sponsorId)],
    ['Equipe', p.equipe.map((m) => m.pessoaId ? nomePessoa(base.pessoas, m.pessoaId) : (m.nomeLivre ?? '')).filter(Boolean).join(', ')],
    ['Status', nomeStatus(base, p)],
    ['Etapa atual', codEtapa(base, p.etapaAtualId)],
    ['Frente', lookup('frente', p.frenteId)],
    ['Origem', lookup('origem', p.origemId)],
    ['Período planejado', `${formatarData(p.inicioPlanejado)} a ${formatarData(p.fimPlanejado)}`],
    ['Horas apontadas / previstas', `${Math.round(k.horasApontadas)} / ${Math.round(k.horasPrevistas)} h`],
    ['Custo direto realizado / orçado', `${moedaCurta(k.diretoRealizado)} / ${moedaCurta(k.diretoOrcado)}`],
    ...(c.gestor ? [['HH realizado / previsto (R$)', `${moedaCurta(k.hhRealizado)} / ${moedaCurta(k.hhPrevisto)}`] as [string, string]] : []),
  ];

  return {
    titulo: `${p.codigo} · ${p.nome}`,
    subtitulo: `Relatório do projeto · situação em ${formatarData(ref)}`,
    destaques: [
      ['Prazo', FAROL[base.farol(p)]],
      ['Avanço real / previsto', x.tarefasTotal ? `${pct(x.avancoReal)} / ${pct(x.avancoPrevisto)}` : '—'],
      ['Gates aprovados', fracao(x.gatesAprovados, x.gatesTotal)],
      ['Entregáveis prontos', fracao(x.entregaveisProntos, x.entregaveisTotal)],
      ['Tarefas atrasadas', String(x.tarefasAtrasadas)],
      ['Custo', FAROL[k.farol]],
      ['Benefício realizado / meta', `${moedaCurta(x.beneficioRealizado)} / ${moedaCurta(x.beneficioMeta)}`],
    ],
    tabelas: [
      { nome: 'Ficha', titulo: 'Ficha', colunas: [{ titulo: 'Campo', largura: 28 }, { titulo: 'Valor', largura: 80 }], linhas: ficha },
      {
        nome: 'Gates',
        titulo: 'Etapas e gates',
        colunas: [{ titulo: 'Gate', largura: 8 }, { titulo: 'Etapa', largura: 30 }, { titulo: 'Previsto', tipo: 'data' }, { titulo: 'Realizado', tipo: 'data' }, { titulo: 'Situação', largura: 20 }, { titulo: 'Comentário', largura: 40 }],
        linhas: base.etapasDe(p).map((e) => [e.etapa.codigo, e.etapa.nome, e.fimPlanejado, e.fimReal, SITUACAO[e.situacao], e.comentario]),
      },
      {
        nome: 'KPIs',
        titulo: 'Benefícios (KPIs)',
        colunas: [
          { titulo: 'Código', largura: 12 },
          { titulo: 'Indicador', largura: 36 },
          { titulo: 'Unidade', largura: 10 },
          { titulo: 'Linha de base', tipo: 'num' },
          { titulo: 'Mínimo', tipo: 'num' },
          { titulo: 'Meta', tipo: 'num' },
          { titulo: 'Superação', tipo: 'num' },
          { titulo: 'Realizado', tipo: 'num' },
          { titulo: 'Atingimento', tipo: 'pct' },
          { titulo: 'Faixa', largura: 18 },
          { titulo: 'Meses medidos', tipo: 'num' },
        ],
        linhas: kpis.map((q) => {
          const d = desempenhoKpi(q, ind.medicoes, ref.slice(0, 7));
          return [q.codigo, q.nome, q.unidade, q.linhaBase, q.minimo, q.meta, q.superacao, d.realizado, d.atingimento, d.faixa && ROTULO_FAIXA[d.faixa], d.meses];
        }),
        vazio: 'Nenhum KPI cadastrado.',
      },
      {
        nome: 'Tarefas',
        titulo: 'Tarefas abertas até os próximos 30 dias',
        colunas: [{ titulo: 'Tarefa', largura: 44 }, { titulo: 'Responsável', largura: 18 }, { titulo: 'Início', tipo: 'data' }, { titulo: 'Fim', tipo: 'data' }, { titulo: '% concluído', tipo: 'pct' }, { titulo: 'Situação', largura: 12 }],
        linhas: tarefas.map((t) => [t.nome, nomePessoa(base.pessoas, t.responsavelId), t.inicio, t.fim, t.progresso / 100, t.fim < ref ? 'Atrasada' : 'No prazo']),
        vazio: 'Nenhuma tarefa aberta no período.',
      },
      {
        nome: 'Atas',
        titulo: 'Atas e notas',
        colunas: [{ titulo: 'Data', tipo: 'data' }, { titulo: 'Tipo', largura: 8 }, { titulo: 'Título', largura: 30 }, { titulo: 'Decisões', largura: 50 }, { titulo: 'Encaminhamentos', largura: 50 }],
        linhas: atas.map((a) => [a.data, a.tipo === 'ata' ? 'Ata' : 'Nota', a.titulo, a.decisoes, a.encaminhamentos]),
        vazio: 'Nenhuma ata ou nota registrada.',
      },
    ],
  };
}

/** KPIs de benefício da carteira e benefício financeiro mês a mês. */
export function relatorioBeneficios(c: Ctx, programaId?: string): Relatorio {
  const { base, ind } = c;
  const projetos = base.projetos.filter((p) => p.aprovacao === 'aprovado' && (!programaId || p.programaId === programaId));
  const porId = new Map(projetos.map((p) => [p.id, p]));
  const tipos = base.lista('tipoKpi');
  const ref = hoje().slice(0, 7);
  const kpis = ind.kpis
    .filter((k) => porId.has(k.projetoId))
    .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
  const linhas = kpis.map((k) => {
    const d = desempenhoKpi(k, ind.medicoes, ref);
    const p = porId.get(k.projetoId)!;
    return [p.codigo, k.codigo, k.nome, tipos.find((t) => t.id === k.tipoId)?.nome ?? '', k.unidade, k.sentido === 'maior' ? 'Maior é melhor' : 'Menor é melhor', k.linhaBase, k.minimo, k.meta, k.superacao, d.realizado, d.atingimento, d.faixa && ROTULO_FAIXA[d.faixa], d.meses, d.ultimoMes ? `${d.ultimoMes.slice(5)}/${d.ultimoMes.slice(0, 4)}` : ''];
  });
  const porMes = beneficioMensal(kpis, ind.medicoes, tipos);
  const meses = Array.from({ length: 12 }, (_, i) => `${c.ano}-${String(i + 1).padStart(2, '0')}`);
  let acum = 0;
  const resumos = projetos.map((p) => ind.resumo(p));
  const hard = resumos.reduce((a, r) => a + r.hardSaving, 0);
  const comMedicao = kpis.filter((k) => ind.medicoes.some((m) => m.kpiId === k.id)).length;
  return {
    titulo: programaId ? `Benefícios do programa ${base.programa(programaId)?.nome}` : 'Relatório de benefícios',
    subtitulo: `${kpis.length} KPIs em ${new Set(kpis.map((k) => k.projetoId)).size} projetos`,
    destaques: [
      ['Benefício financeiro realizado', moedaCurta(resumos.reduce((a, r) => a + r.beneficioRealizado, 0))],
      ['Meta financeira', moedaCurta(resumos.reduce((a, r) => a + r.beneficioMeta, 0))],
      ['Hard saving (ROI)', moedaCurta(hard)],
      ['ROI do VMO', `${roi(c, hard).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}x`],
      ['KPIs com medição', fracao(comMedicao, kpis.length)],
      ['KPIs pior que a meta', String(kpis.filter((k) => desempenhoKpi(k, ind.medicoes, ref).faixa === 'abaixo').length)],
    ],
    tabelas: [
      {
        nome: 'KPIs',
        titulo: 'Indicadores de benefício',
        colunas: [
          { titulo: 'Projeto', largura: 10 },
          { titulo: 'Código', largura: 12 },
          { titulo: 'Indicador', largura: 36 },
          { titulo: 'Tipo', largura: 16 },
          { titulo: 'Unidade', largura: 10 },
          { titulo: 'Sentido', largura: 14, soExcel: true },
          { titulo: 'Linha de base', tipo: 'num' },
          { titulo: 'Mínimo', tipo: 'num' },
          { titulo: 'Meta', tipo: 'num' },
          { titulo: 'Superação', tipo: 'num' },
          { titulo: 'Realizado', tipo: 'num' },
          { titulo: 'Atingimento', tipo: 'pct' },
          { titulo: 'Faixa', largura: 18 },
          { titulo: 'Meses medidos', tipo: 'num' },
          { titulo: 'Último mês', largura: 10, soExcel: true },
        ],
        linhas,
        vazio: 'Nenhum KPI cadastrado.',
      },
      {
        nome: `Mensal ${c.ano}`,
        titulo: `Benefício financeiro mês a mês (${c.ano})`,
        colunas: [{ titulo: 'Mês', largura: 10 }, { titulo: 'No mês', tipo: 'moeda' }, { titulo: 'Acumulado', tipo: 'moeda' }],
        linhas: meses.map((m) => {
          const v = porMes.get(m) ?? 0;
          acum += v;
          return [`${m.slice(5)}/${m.slice(0, 4)}`, v, acum];
        }),
      },
    ],
  };
}

/** Performance por pessoa (só gestor): carteira liderada, prazos, tarefas e horas. */
export function relatorioPerformance(c: Ctx): Relatorio {
  const { base, ind } = c;
  const ref = hoje();
  const aprovados = base.projetos.filter((p) => p.aprovacao === 'aprovado');
  const pessoas = base.pessoas.filter((p) => p.ativo && p.perfil !== 'sponsor');
  const linhas = pessoas
    .map((u) => {
      const lidera = aprovados.filter((p) => p.liderId === u.id && ['ativo', 'finalizado'].includes(base.categoria(p) ?? ''));
      const ativos = lidera.filter((p) => base.categoria(p) === 'ativo');
      const rs = lidera.map((p) => ind.resumo(p));
      const gNo = rs.reduce((a, r) => a + r.gatesNoPrazo, 0);
      const gDev = rs.reduce((a, r) => a + r.gatesDevidos, 0);
      const comTarefas = rs.filter((r) => r.tarefasTotal);
      const minhas = ind.tarefas.filter((t) => t.responsavelId === u.id && t.situacao !== 'cancelada' && aprovados.some((p) => p.id === t.projetoId));
      const abertas = minhas.filter((t) => t.situacao !== 'concluida');
      const horasAno = ind.apontamentos.filter((a) => a.pessoaId === u.id && a.data.startsWith(c.ano)).reduce((a, x) => a + x.horas, 0);
      const horasPrev = lidera.reduce((a, p) => a + ind.custo(p).horasPrevistas, 0);
      return [
        u.nome,
        ativos.length,
        lidera.length - ativos.length,
        ativos.filter((p) => base.farol(p) === 'vermelho').length,
        comTarefas.length ? comTarefas.reduce((a, r) => a + (r.avancoReal - r.avancoPrevisto), 0) / comTarefas.length : undefined,
        gDev ? gNo / gDev : undefined,
        minhas.filter((t) => t.situacao === 'concluida').length,
        abertas.length,
        abertas.filter((t) => t.fim < ref).length,
        Math.round(horasAno),
        Math.round(horasPrev),
        rs.reduce((a, r) => a + r.beneficioRealizado, 0),
      ] as (string | number | undefined)[];
    })
    .filter((l) => (l.slice(1) as (number | undefined)[]).some((v) => v));
  return {
    titulo: 'Performance dos colaboradores',
    subtitulo: `Projetos aprovados em execução ou finalizados · horas de ${c.ano} · visão restrita ao gestor`,
    destaques: [
      ['Pessoas com atividade', String(linhas.length)],
      ['Tarefas atrasadas', String(linhas.reduce((a, l) => a + (Number(l[8]) || 0), 0))],
      ['Horas apontadas no ano', `${linhas.reduce((a, l) => a + (Number(l[9]) || 0), 0).toLocaleString('pt-BR')} h`],
    ],
    tabelas: [
      {
        nome: 'Performance',
        titulo: 'Por pessoa',
        colunas: [
          { titulo: 'Pessoa', largura: 22 },
          { titulo: 'Projetos em execução', tipo: 'num' },
          { titulo: 'Finalizados', tipo: 'num' },
          { titulo: 'Críticos', tipo: 'num' },
          { titulo: 'Avanço vs. previsto (p.p.)', tipo: 'pct' },
          { titulo: 'Gates no prazo', tipo: 'pct' },
          { titulo: 'Tarefas concluídas', tipo: 'num' },
          { titulo: 'Tarefas abertas', tipo: 'num' },
          { titulo: 'Tarefas atrasadas', tipo: 'num' },
          { titulo: 'Horas apontadas', tipo: 'num' },
          { titulo: 'Horas previstas (projetos)', tipo: 'num' },
          { titulo: 'Benefício realizado', tipo: 'moeda' },
        ],
        linhas,
        vazio: 'Sem dados de execução.',
      },
    ],
  };
}
