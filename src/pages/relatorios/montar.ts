import { ehHora, formatarHoras } from '../../domain/horas';
import { emAtraso, ROTULO_STATUS_TAREFA, statusTarefa } from '../../domain/tarefas';
import { abertos, criticidade, TAG_CRITICIDADE, TIPO_PONTO } from '../../domain/status';
// Monta os relatórios como dados neutros (destaques, gráficos e tabelas). A mesma estrutura vira tela, PDF (impressão) e Excel.
import type { Base } from '../../data/useBase';
import type { Indicadores } from '../../data/useIndicadores';
import { beneficioMensal, curvaS, desempenhoKpi, ROTULO_FAIXA, type FaixaKpi } from '../../domain/indicadores';
import { custoAreaRoi } from '../../domain/custos';
import { formatarData, hoje, nomePessoa, type Farol } from '../../domain/rules';
import { ROTULO_STATUS_BENEFICIO, type Kpi, type Projeto, type Registro, type StatusCategoria } from '../../domain/types';
import { CORES } from '../../ui/Grafico';
import type { AbaExcel } from '../../ui/excel';
import { moedaCurta, pct } from '../../ui/KpiCard';
import { rotuloMes } from '../projeto/AbaBeneficios';
import { barras, beneficioAcumulado, COR_FAROL, curva, rosca, type GraficoRelatorio } from './graficos';

export type TipoRelatorio = 'portfolio' | 'programa' | 'projeto' | 'beneficios' | 'performance';

export interface Tabela extends AbaExcel {
  titulo: string;
  vazio?: string;
  /** Rótulo do grupo de cada linha (ex.: programa). Na tela e no PDF a tabela sai dividida por grupo; o Excel fica inteiro. */
  grupos?: string[];
}
export interface Relatorio {
  titulo: string;
  subtitulo: string;
  destaques: [string, string][];
  graficos: GraficoRelatorio[];
  tabelas: Tabela[];
}

export const FAROL: Record<Farol, string> = { verde: 'No prazo', amarelo: 'Atenção', vermelho: 'Crítico', cinza: 'Sem dados' };
const COR_FAIXA: Record<FaixaKpi, string> = { superou: CORES.verde, meta: CORES.ok, minimo: CORES.warn, abaixo: CORES.bad };
const fracao = (a: number, b: number) => (b ? `${a}/${b}` : '—');
const FAROIS: Farol[] = ['verde', 'amarelo', 'vermelho', 'cinza'];
type Resumo = ReturnType<Indicadores['resumo']>;

interface Ctx {
  base: Base;
  ind: Indicadores;
  /** Perfil gestor: inclui HH em R$. */
  gestor: boolean;
  ano: string;
  /** Situações de projeto incluídas (backlog, em execução...). Vazio ou ausente = todas. */
  situacoes?: StatusCategoria[];
}

export const SITUACOES_PROJETO: [StatusCategoria, string][] = [
  ['backlog', 'Backlog'],
  ['ativo', 'Em execução'],
  ['finalizado', 'Finalizado'],
  ['cancelado', 'Cancelado'],
];

/** Projeto aprovado e numa das situações escolhidas. */
export const noFiltro = (c: Pick<Ctx, 'base' | 'situacoes'>, p: Projeto) =>
  p.aprovacao === 'aprovado' && (!c.situacoes?.length || c.situacoes.includes(c.base.categoria(p) as StatusCategoria));

/** Texto do filtro de situação para o subtítulo. */
const textoSituacoes = (c: Ctx) =>
  !c.situacoes?.length || c.situacoes.length === SITUACOES_PROJETO.length ? '' : ` · ${SITUACOES_PROJETO.filter(([k]) => c.situacoes!.includes(k)).map(([, r]) => r.toLowerCase()).join(', ')}`;

/** Ordem de exibição: em execução, finalizados, backlog. */
const peso = (b: Base, p: Projeto) => ({ ativo: 0, finalizado: 1 } as Record<string, number>)[b.categoria(p) ?? ''] ?? 2;
const nomeStatus = (b: Base, p: Projeto) => b.lista('status').find((s) => s.id === p.statusId)?.nome ?? '';
const codEtapa = (b: Base, id?: string) => b.etapas.find((e) => e.id === id)?.codigo ?? '';
const ordenar = (b: Base, ps: Projeto[]) => [...ps].sort((x, y) => peso(b, x) - peso(b, y) || x.codigo.localeCompare(y.codigo, 'pt-BR', { numeric: true }));

function roi(c: Ctx, hardSaving: number) {
  const den = custoAreaRoi(c.ind.custosArea, c.ano, c.ind.parametro('roi.custoAreaAnual', 1_450_000));
  return den ? hardSaving / den : 0;
}

/** Benefício financeiro do ano: no mês, acumulado e se há lançamentos. */
function serieBeneficio(c: Ctx, kpis: Kpi[]) {
  const porMes = beneficioMensal(kpis, c.ind.medicoes, c.base.lista('tipoKpi'));
  const meses = Array.from({ length: 12 }, (_, i) => `${c.ano}-${String(i + 1).padStart(2, '0')}`);
  const atual = hoje().slice(0, 7);
  let acum = 0;
  return {
    meses,
    noMes: meses.map((m) => porMes.get(m) ?? 0),
    acumulado: meses.map((m) => (m <= atual ? (acum += porMes.get(m) ?? 0) : null)),
    tem: [...porMes.entries()].some(([m, v]) => m.startsWith(c.ano) && v),
  };
}

/** Portfólio inteiro ou um programa. */
export function relatorioCarteira(c: Ctx, programaId?: string): Relatorio {
  const { base, ind } = c;
  const programa = base.programa(programaId);
  const projetos = ordenar(base, base.projetos.filter((p) => noFiltro(c, p) && (!programaId || p.programaId === programaId)));
  // Portfólio: agrupado por programa (na ordem do cadastro), para o PDF sair dividido por programa.
  if (!programaId) {
    const ordemPg = (p: Projeto) => { const i = base.programas.findIndex((g) => g.id === p.programaId); return i < 0 ? 99 : i; };
    projetos.sort((x, y) => ordemPg(x) - ordemPg(y));
  }
  const ativos = projetos.filter((p) => base.categoria(p) === 'ativo');
  const r = new Map(projetos.map((p) => [p.id, ind.resumo(p)]));
  const soma = (f: (x: Resumo) => number) => projetos.reduce((a, p) => a + f(r.get(p.id)!), 0);
  const hard = soma((x) => x.hardSaving);
  const beneficioMeta = soma((x) => x.beneficioMeta);
  const ids = new Set(projetos.map((p) => p.id));
  const metaRoi = ind.parametro('roi.meta', 1.5);
  const comTarefas = ativos.filter((p) => r.get(p.id)!.tarefasTotal);

  const colunas: Tabela['colunas'] = [
    { titulo: 'Código', largura: 10 },
    { titulo: 'Projeto', largura: 62 },
    { titulo: 'Programa', largura: 10, opcional: true },
    { titulo: 'Líder', largura: 18, opcional: true },
    { titulo: 'Sponsor', largura: 18, opcional: true },
    { titulo: 'Status', largura: 14 },
    { titulo: 'Etapa atual', largura: 8, opcional: true },
    { titulo: 'Início planejado', tipo: 'data' },
    { titulo: 'Fim planejado', tipo: 'data' },
    { titulo: 'Início real', tipo: 'data' },
    { titulo: 'Fim real', tipo: 'data' },
    { titulo: 'Avanço real', tipo: 'pct', barra: true },
    { titulo: 'Avanço previsto', tipo: 'pct', opcional: true },
    { titulo: 'Prazo', largura: 10, opcional: true },
    { titulo: 'Horas apontadas', tipo: 'num', opcional: true },
    { titulo: 'Horas previstas', tipo: 'num', opcional: true },
    { titulo: 'Custo direto realizado', tipo: 'moeda', opcional: true },
    { titulo: 'Custo direto orçado', tipo: 'moeda', opcional: true },
    ...(c.gestor ? [{ titulo: 'HH realizado (R$)', tipo: 'moeda' as const, opcional: true }, { titulo: 'HH previsto (R$)', tipo: 'moeda' as const, opcional: true }] : []),
    { titulo: 'Custo', largura: 10, opcional: true },
    { titulo: 'Benefício realizado', tipo: 'moeda', opcional: true },
    { titulo: 'Benefício meta', tipo: 'moeda', opcional: true },
  ];
  const linhas = projetos.map((p) => {
    const x = r.get(p.id)!;
    const k = ind.custo(p);
    const backlog = base.categoria(p) === 'backlog';
    return [
      p.codigo,
      p.nome,
      base.programa(p.programaId)?.nome ?? '',
      nomePessoa(base.pessoas, p.liderId),
      nomePessoa(base.pessoas, p.sponsorId),
      nomeStatus(base, p),
      codEtapa(base, p.etapaAtualId),
      p.inicioPlanejado,
      p.fimPlanejado,
      p.inicioReal,
      p.fimReal,
      x.tarefasTotal ? x.avancoReal : undefined,
      x.tarefasTotal ? x.avancoPrevisto : undefined,
      backlog ? '' : FAROL[base.farol(p)],
      Math.round(k.horasApontadas),
      Math.round(k.horasPrevistas),
      k.diretoRealizado,
      k.diretoOrcado,
      ...(c.gestor ? [Math.round(k.hhRealizado), Math.round(k.hhPrevisto)] : []),
      backlog ? '' : FAROL[k.farol],
      x.beneficioRealizado,
      x.beneficioMeta,
    ];
  });

  const ben = serieBeneficio(c, ind.kpis.filter((k) => ids.has(k.projetoId)));
  const categorias: [string, string, string][] = [
    ['ativo', 'Em execução', CORES.verde],
    ['finalizado', 'Finalizados', CORES.lima],
    ['backlog', 'Backlog', CORES.cinza],
  ];
  const graficos: GraficoRelatorio[] = [
    programa
      ? { titulo: 'Projetos por situação', opcao: rosca(categorias.map(([cat, nome, cor]) => ({ nome, cor, valor: projetos.filter((p) => base.categoria(p) === cat).length }))) }
      : {
          titulo: 'Projetos por programa',
          opcao: barras(
            [...base.programas.map((g) => g.nome), ...(projetos.some((p) => !p.programaId) ? ['Sem programa'] : [])],
            categorias.map(([cat, nome, cor]) => ({
              nome,
              cor,
              valores: [...base.programas.map((g) => g.id), ...(projetos.some((p) => !p.programaId) ? [undefined] : [])].map((gid) => projetos.filter((p) => p.programaId === gid && base.categoria(p) === cat).length),
            })),
            { empilhar: true },
          ),
        },
    {
      titulo: 'Farol de prazo dos projetos em execução',
      opcao: rosca(FAROIS.map((f) => ({ nome: FAROL[f], cor: COR_FAROL[f], valor: ativos.filter((p) => base.farol(p) === f).length }))),
      vazio: ativos.length ? undefined : 'Nenhum projeto em execução.',
    },
    {
      titulo: 'Avanço real x previsto (em execução)',
      largo: true,
      opcao: barras(
        comTarefas.map((p) => p.codigo),
        [
          { nome: 'Previsto', cor: CORES.cinza, valores: comTarefas.map((p) => r.get(p.id)!.avancoPrevisto) },
          { nome: 'Real', cor: (i) => COR_FAROL[base.farol(comTarefas[i])], valores: comTarefas.map((p) => r.get(p.id)!.avancoReal) },
        ],
        { formato: 'pct' },
      ),
      vazio: comTarefas.length ? undefined : 'Sem cronogramas lançados.',
    },
    {
      titulo: `Benefício financeiro ${c.ano}`,
      largo: true,
      opcao: beneficioAcumulado(ben.meses.map(rotuloMes), ben.noMes, ben.acumulado, beneficioMeta),
      vazio: ben.tem ? undefined : `Sem benefício financeiro lançado em ${c.ano}.`,
    },
  ];

  return {
    titulo: programa ? `Relatório do programa ${programa.nome}` : 'Relatório do portfólio',
    subtitulo: `${projetos.length} projetos aprovados${textoSituacoes(c)}`,
    destaques: [
      ['Em execução', String(ativos.length)],
      ['Finalizados', String(projetos.filter((p) => base.categoria(p) === 'finalizado').length)],
      ['Backlog', String(projetos.filter((p) => base.categoria(p) === 'backlog').length)],
      ['Críticos / atenção', `${ativos.filter((p) => base.farol(p) === 'vermelho').length} / ${ativos.filter((p) => base.farol(p) === 'amarelo').length}`],
      ['Benefício realizado / meta', `${moedaCurta(soma((x) => x.beneficioRealizado))} / ${moedaCurta(beneficioMeta)}`],
      ...(programa ? [['Hard saving', moedaCurta(hard)] as [string, string]] : [['ROI do VMO', `${roi(c, hard).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}x (meta ${metaRoi.toLocaleString('pt-BR')}x)`] as [string, string]]),
    ],
    graficos,
    tabelas: [{ nome: 'Projetos', titulo: 'Projetos', colunas, linhas, vazio: 'Nenhum projeto nesse filtro.', grupos: programa ? undefined : projetos.map((p) => base.programa(p.programaId)?.nome ?? 'Sem programa') }],
  };
}

function colunasKpi(comProjeto: boolean): Tabela['colunas'] {
  return [
    ...(comProjeto ? [{ titulo: 'Projeto', largura: 10 }] : []),
    { titulo: 'Código', largura: 12 },
    { titulo: 'Indicador', largura: 36 },
    { titulo: 'Tipo', largura: 16, opcional: true },
    { titulo: 'Unidade', largura: 10 },
    { titulo: 'Sentido', largura: 14, opcional: true },
    { titulo: 'Linha de base', tipo: 'num', opcional: true },
    { titulo: 'Mínimo', tipo: 'num', opcional: true },
    { titulo: 'Meta', tipo: 'num' },
    { titulo: 'Superação', tipo: 'num', opcional: true },
    { titulo: 'Realizado', tipo: 'num' },
    { titulo: 'Atingimento', tipo: 'pct' },
    { titulo: 'Faixa', largura: 18 },
    { titulo: 'Status do benefício', largura: 16 },
    { titulo: 'Meses medidos', tipo: 'num', opcional: true },
    { titulo: 'Último mês', largura: 10, opcional: true },
  ];
}

function linhaKpi(c: Ctx, k: Kpi, codigoProjeto?: string) {
  const d = desempenhoKpi(k, c.ind.medicoes, hoje().slice(0, 7));
  return [
    ...(codigoProjeto !== undefined ? [codigoProjeto] : []),
    k.codigo, k.nome, c.base.lista('tipoKpi').find((t) => t.id === k.tipoId)?.nome ?? '', k.unidade,
    k.sentido === 'maior' ? 'Maior é melhor' : 'Menor é melhor',
    ...[k.linhaBase, k.minimo, k.meta, k.superacao, d.realizado].map((v) => (v !== undefined && ehHora(k.unidade) ? formatarHoras(v) : v)), d.atingimento, d.faixa && ROTULO_FAIXA[d.faixa], ROTULO_STATUS_BENEFICIO[k.statusBeneficio ?? 'projetado'], d.meses,
    d.ultimoMes ? `${d.ultimoMes.slice(5)}/${d.ultimoMes.slice(0, 4)}` : '',
  ];
}

/** Atingimento de cada KPI, colorido pela faixa. */
function graficoKpis(c: Ctx, kpis: Kpi[]): GraficoRelatorio {
  const medidos = kpis.map((k) => ({ k, d: desempenhoKpi(k, c.ind.medicoes, hoje().slice(0, 7)) })).filter((x) => x.d.atingimento !== undefined);
  return {
    titulo: 'Atingimento dos KPIs',
    opcao: barras(
      medidos.map((x) => x.k.codigo),
      [{ nome: 'Atingimento', valores: medidos.map((x) => x.d.atingimento!), cor: (i) => (medidos[i].d.faixa ? COR_FAIXA[medidos[i].d.faixa!] : CORES.cinza) }],
      { formato: 'pct', horizontal: true },
    ),
    vazio: medidos.length ? undefined : 'Nenhum KPI com medição.',
  };
}

/** Um projeto: ficha, curva S, KPIs, tarefas e atas. */
export function relatorioProjeto(c: Ctx, p: Projeto, registros: Registro[]): Relatorio {
  const { base, ind } = c;
  const x = ind.resumo(p);
  const k = ind.custo(p);
  const ref = hoje();
  const daqui30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const lookup = (kind: Parameters<Base['lista']>[0], id?: string) => base.lista(kind).find((l) => l.id === id)?.nome ?? '';
  const doProjeto = ind.tarefas.filter((t) => t.projetoId === p.id);
  const tarefas = doProjeto.filter((t) => t.situacao !== 'concluida' && t.situacao !== 'cancelada' && t.inicio <= daqui30).sort((a, b) => a.fim.localeCompare(b.fim));
  const kpis = ind.kpis.filter((q) => q.projetoId === p.id).sort((a, b) => a.ordem - b.ordem);
  const atas = registros.filter((r) => r.projetoId === p.id).sort((a, b) => b.data.localeCompare(a.data));
  const pts = curvaS(doProjeto, ref);
  const status = ind.statusSemanais.filter((q) => q.projetoId === p.id).sort((a, b) => b.data.localeCompare(a.data));
  const pontos = abertos(ind.riscos.filter((q) => q.projetoId === p.id));

  const ficha: [string, string][] = [
    ['Programa', base.programa(p.programaId)?.nome ?? ''],
    ['Objetivo', p.objetivo],
    ['Líder', nomePessoa(base.pessoas, p.liderId)],
    ['Sponsor', nomePessoa(base.pessoas, p.sponsorId)],
    ['Equipe', p.equipe.map((m) => (m.pessoaId ? nomePessoa(base.pessoas, m.pessoaId) : (m.nomeLivre ?? ''))).filter(Boolean).join(', ')],
    ['Status', nomeStatus(base, p)],
    ['Etapa atual', codEtapa(base, p.etapaAtualId)],
    ['Frente', lookup('frente', p.frenteId)],
    ['Origem', lookup('origem', p.origemId)],
    ['Planejado', `${formatarData(p.inicioPlanejado)} a ${formatarData(p.fimPlanejado)}`],
    ['Real', p.inicioReal ? `${formatarData(p.inicioReal)} a ${formatarData(p.fimReal) || 'em andamento'}` : 'Não iniciado'],
    ['Horas do líder / previstas', `${Math.round(k.horasApontadas)} / ${Math.round(k.horasPrevistas)} h`],
    ['Horas de suporte (time)', `${Math.round(k.horasSuporte)} h`],
    ['Custo direto realizado / orçado', `${moedaCurta(k.diretoRealizado)} / ${moedaCurta(k.diretoOrcado)}`],
    ...(c.gestor ? [['HH realizado / previsto (R$)', `${moedaCurta(k.hhRealizado)} / ${moedaCurta(k.hhPrevisto)}`] as [string, string]] : []),
  ];

  return {
    titulo: `${p.codigo} · ${p.nome}`,
    subtitulo: `Relatório do projeto · situação em ${formatarData(ref)}`,
    destaques: [
      ['Prazo', FAROL[base.farol(p)]],
      ['Avanço real / previsto', x.tarefasTotal ? `${pct(x.avancoReal)} / ${pct(x.avancoPrevisto)}` : '—'],
      ['Entregáveis prontos', fracao(x.entregaveisProntos, x.entregaveisTotal)],
      ['Tarefas atrasadas', String(x.tarefasAtrasadas)],
      ['Riscos e problemas abertos', String(pontos.length)],
      ['Custo', FAROL[k.farol]],
      ['Benefício realizado / meta', `${moedaCurta(x.beneficioRealizado)} / ${moedaCurta(x.beneficioMeta)}`],
    ],
    graficos: [
      {
        titulo: 'Curva S',
        largo: true,
        opcao: curva(pts.map((q) => formatarData(q.data).slice(0, 5)), pts.map((q) => q.previsto), pts.map((q) => q.realizado ?? null)),
        vazio: pts.length ? undefined : 'Sem cronograma lançado.',
      },
      {
        titulo: 'Consumo x prazo decorrido',
        opcao: barras(
          ['Prazo decorrido', 'Horas', 'Custo direto'],
          [{ nome: 'Consumo', valores: [k.prazo, k.horasPrevistas ? k.horasApontadas / k.horasPrevistas : null, k.diretoOrcado ? k.diretoRealizado / k.diretoOrcado : null], cor: (i) => (i === 0 ? CORES.cinza : COR_FAROL[k.farol]) }],
          { formato: 'pct' },
        ),
      },
      graficoKpis(c, kpis),
    ],
    tabelas: [
      { nome: 'Ficha', titulo: 'Ficha', colunas: [{ titulo: 'Campo', largura: 28 }, { titulo: 'Valor', largura: 80 }], linhas: ficha },
      { nome: 'KPIs', titulo: 'Benefícios (KPIs)', colunas: colunasKpi(false), linhas: kpis.map((q) => linhaKpi(c, q)), vazio: 'Nenhum KPI cadastrado.' },
      {
        nome: 'Tarefas',
        titulo: 'Tarefas abertas até os próximos 30 dias',
        colunas: [{ titulo: 'Tarefa', largura: 44 }, { titulo: 'Responsável', largura: 18 }, { titulo: 'Início planejado', tipo: 'data' }, { titulo: 'Fim planejado', tipo: 'data' }, { titulo: 'Início real', tipo: 'data' }, { titulo: 'Status', largura: 14 }],
        linhas: tarefas.map((t) => [t.nome, nomePessoa(base.pessoas, t.responsavelId), t.inicio, t.fim, t.inicioReal, ROTULO_STATUS_TAREFA[statusTarefa(t, ref)]]),
        vazio: 'Nenhuma tarefa aberta no período.',
      },
      {
        nome: 'Atas',
        titulo: 'Atas e notas',
        colunas: [{ titulo: 'Data', tipo: 'data' }, { titulo: 'Tipo', largura: 8 }, { titulo: 'Título', largura: 30 }, { titulo: 'Decisões', largura: 50 }, { titulo: 'Encaminhamentos', largura: 50 }],
        linhas: atas.map((a) => [a.data, a.tipo === 'ata' ? 'Ata' : 'Nota', a.titulo, a.decisoes, a.encaminhamentos]),
        vazio: 'Nenhuma ata ou nota registrada.',
      },
      {
        nome: 'Status',
        titulo: 'Status semanal (últimos 8)',
        colunas: [{ titulo: 'Data', tipo: 'data' }, { titulo: 'Farol', largura: 10 }, { titulo: 'Avanço', tipo: 'pct' }, { titulo: 'Realizado', largura: 50 }, { titulo: 'Próximos passos', largura: 50 }, { titulo: 'Pontos de atenção', largura: 40 }],
        linhas: status.slice(0, 8).map((q) => [q.data, FAROL[q.farol], q.avanco, q.realizado, q.proximos, q.atencao]),
        vazio: 'Nenhum status semanal registrado.',
      },
      {
        nome: 'Riscos',
        titulo: 'Riscos, problemas e decisões em aberto',
        colunas: [{ titulo: 'Tipo', largura: 14 }, { titulo: 'Descrição', largura: 44 }, { titulo: 'Criticidade', largura: 11 }, { titulo: 'Dono', largura: 18 }, { titulo: 'Prazo', tipo: 'data' }, { titulo: 'Resposta', largura: 40 }, { titulo: 'Comitê', largura: 10 }],
        linhas: pontos.map((q) => [TIPO_PONTO[q.tipo], q.titulo, TAG_CRITICIDADE[criticidade(q, ref)][0], nomePessoa(base.pessoas, q.donoId), q.prazo, q.resposta, q.escalonar ? 'Sim' : '']),
        vazio: 'Nenhum risco, issue ou decisão em aberto.',
      },
    ],
  };
}

/** KPIs de benefício da carteira e benefício financeiro mês a mês. */
export function relatorioBeneficios(c: Ctx, programaId?: string): Relatorio {
  const { base, ind } = c;
  const projetos = base.projetos.filter((p) => noFiltro(c, p) && (!programaId || p.programaId === programaId));
  const porId = new Map(projetos.map((p) => [p.id, p]));
  const ref = hoje().slice(0, 7);
  const kpis = ind.kpis.filter((k) => porId.has(k.projetoId)).sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
  const desemp = new Map(kpis.map((k) => [k.id, desempenhoKpi(k, ind.medicoes, ref)]));
  const resumos = new Map(projetos.map((p) => [p.id, ind.resumo(p)]));
  const total = (f: (r: Resumo) => number) => [...resumos.values()].reduce((a, r) => a + f(r), 0);
  const hard = total((r) => r.hardSaving);
  const meta = total((r) => r.beneficioMeta);
  const realizado = total((r) => r.beneficioRealizado);
  const ben = serieBeneficio(c, kpis);
  const faixas = Object.keys(ROTULO_FAIXA) as FaixaKpi[];
  // Benefício por programa (carteira toda) ou por projeto (um programa).
  const grupos = programaId
    ? ordenar(base, projetos).filter((p) => resumos.get(p.id)!.beneficioMeta || resumos.get(p.id)!.beneficioRealizado).map((p) => ({ nome: p.codigo, ids: [p.id] }))
    : base.programas.map((g) => ({ nome: g.nome, ids: projetos.filter((p) => p.programaId === g.id).map((p) => p.id) }));
  const somaGrupo = (ids: string[], f: (r: Resumo) => number) => ids.reduce((a, id) => a + f(resumos.get(id)!), 0);

  return {
    titulo: programaId ? `Benefícios do programa ${base.programa(programaId)?.nome}` : 'Relatório de benefícios',
    subtitulo: `${kpis.length} KPIs em ${new Set(kpis.map((k) => k.projetoId)).size} projetos${textoSituacoes(c)}`,
    destaques: [
      ['Benefício financeiro realizado', moedaCurta(realizado)],
      ['Meta financeira', moedaCurta(meta)],
      ['Hard saving (ROI)', moedaCurta(hard)],
      ['ROI do VMO', `${roi(c, hard).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}x`],
      ['KPIs com medição', fracao(kpis.filter((k) => desemp.get(k.id)!.meses).length, kpis.length)],
      ['KPIs pior que a meta', String(kpis.filter((k) => desemp.get(k.id)!.faixa === 'abaixo').length)],
    ],
    graficos: [
      {
        titulo: `Benefício financeiro ${c.ano}`,
        largo: true,
        opcao: beneficioAcumulado(ben.meses.map(rotuloMes), ben.noMes, ben.acumulado, meta),
        vazio: ben.tem ? undefined : `Sem benefício financeiro lançado em ${c.ano}.`,
      },
      {
        titulo: 'KPIs por faixa de desempenho',
        opcao: rosca(faixas.map((f) => ({ nome: ROTULO_FAIXA[f], cor: COR_FAIXA[f], valor: kpis.filter((k) => desemp.get(k.id)!.faixa === f).length }))),
        vazio: kpis.some((k) => desemp.get(k.id)!.faixa) ? undefined : 'Nenhum KPI com medição e meta.',
      },
      {
        titulo: programaId ? 'Benefício por projeto' : 'Benefício por programa',
        opcao: barras(
          grupos.map((g) => g.nome),
          [
            { nome: 'Meta', cor: CORES.cinza, valores: grupos.map((g) => somaGrupo(g.ids, (r) => r.beneficioMeta)) },
            { nome: 'Realizado', cor: CORES.verde, valores: grupos.map((g) => somaGrupo(g.ids, (r) => r.beneficioRealizado)) },
          ],
          { formato: 'moeda' },
        ),
        vazio: meta || realizado ? undefined : 'Sem metas financeiras cadastradas.',
      },
    ],
    tabelas: [
      { nome: 'KPIs', titulo: 'Indicadores de benefício', colunas: colunasKpi(true), linhas: kpis.map((k) => linhaKpi(c, k, porId.get(k.projetoId)!.codigo)), vazio: 'Nenhum KPI cadastrado.' },
      {
        nome: `Mensal ${c.ano}`,
        titulo: `Benefício financeiro mês a mês (${c.ano})`,
        colunas: [{ titulo: 'Mês', largura: 10 }, { titulo: 'No mês', tipo: 'moeda' }, { titulo: 'Acumulado', tipo: 'moeda' }],
        linhas: ben.meses.map((m, i) => [rotuloMes(m), ben.noMes[i], ben.noMes.slice(0, i + 1).reduce((a, v) => a + v, 0)]),
      },
    ],
  };
}

/** Performance por pessoa (só gestor): carteira liderada, prazos, tarefas e horas. */
export function relatorioPerformance(c: Ctx): Relatorio {
  const { base, ind } = c;
  const ref = hoje();
  const aprovados = base.projetos.filter((p) => noFiltro(c, p));
  const idsAprovados = new Set(aprovados.map((p) => p.id));
  const liderDe = (projetoId: string) => base.projetos.find((p) => p.id === projetoId)?.liderId;
  const dados = base.pessoas
    .filter((p) => p.ativo && p.perfil !== 'sponsor')
    .map((u) => {
      const lidera = aprovados.filter((p) => p.liderId === u.id && ['ativo', 'finalizado'].includes(base.categoria(p) ?? ''));
      const ativos = lidera.filter((p) => base.categoria(p) === 'ativo');
      const rs = lidera.map((p) => ind.resumo(p));
      const comTarefas = rs.filter((r) => r.tarefasTotal);
      const minhas = ind.tarefas.filter((t) => t.responsavelId === u.id && t.situacao !== 'cancelada' && idsAprovados.has(t.projetoId));
      const abertas = minhas.filter((t) => t.situacao !== 'concluida');
      return {
        nome: u.nome,
        ativos: ativos.length,
        finalizados: lidera.length - ativos.length,
        criticos: ativos.filter((p) => base.farol(p) === 'vermelho').length,
        desvio: comTarefas.length ? comTarefas.reduce((a, r) => a + (r.avancoReal - r.avancoPrevisto), 0) / comTarefas.length : undefined,
        concluidas: minhas.filter((t) => t.situacao === 'concluida').length,
        abertas: abertas.length,
        atrasadas: abertas.filter((t) => emAtraso(t, ref)).length,
        // Horas como líder do projeto x como suporte em projetos de outros líderes.
        horas: Math.round(ind.apontamentos.filter((a) => a.pessoaId === u.id && a.data.startsWith(c.ano) && liderDe(a.projetoId) === u.id).reduce((a, x) => a + x.horas, 0)),
        horasSuporte: Math.round(ind.apontamentos.filter((a) => a.pessoaId === u.id && a.data.startsWith(c.ano) && liderDe(a.projetoId) !== u.id).reduce((a, x) => a + x.horas, 0)),
        horasPrev: Math.round(lidera.reduce((a, p) => a + ind.custo(p).horasPrevistas, 0)),
        beneficio: rs.reduce((a, r) => a + r.beneficioRealizado, 0),
      };
    })
    .filter((d) => d.ativos || d.finalizados || d.concluidas || d.abertas || d.horas || d.horasSuporte);
  const nomes = dados.map((d) => d.nome.split(' ')[0]);
  return {
    titulo: 'Performance dos colaboradores',
    subtitulo: `Projetos aprovados em execução ou finalizados · horas de ${c.ano} · visão restrita ao gestor${textoSituacoes(c)}`,
    destaques: [
      ['Pessoas com atividade', String(dados.length)],
      ['Tarefas atrasadas', String(dados.reduce((a, d) => a + d.atrasadas, 0))],
      ['Horas apontadas no ano (líder + suporte)', `${dados.reduce((a, d) => a + d.horas + d.horasSuporte, 0).toLocaleString('pt-BR')} h`],
    ],
    graficos: [
      {
        titulo: 'Tarefas por pessoa',
        opcao: barras(
          nomes,
          [
            { nome: 'Concluídas', cor: CORES.verde, valores: dados.map((d) => d.concluidas) },
            { nome: 'Abertas no prazo', cor: CORES.cinza, valores: dados.map((d) => d.abertas - d.atrasadas) },
            { nome: 'Atrasadas', cor: CORES.bad, valores: dados.map((d) => d.atrasadas) },
          ],
          { empilhar: true },
        ),
        vazio: dados.some((d) => d.concluidas || d.abertas) ? undefined : 'Sem tarefas atribuídas.',
      },
      {
        titulo: `Horas apontadas x previstas (${c.ano})`,
        opcao: barras(nomes, [
          { nome: 'Previstas (projetos liderados)', cor: CORES.cinza, valores: dados.map((d) => d.horasPrev) },
          { nome: 'Como líder', cor: CORES.verde, valores: dados.map((d) => d.horas) },
          { nome: 'Como suporte', cor: CORES.lima, valores: dados.map((d) => d.horasSuporte) },
        ]),
        vazio: dados.length ? undefined : 'Sem dados.',
      },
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
          { titulo: 'Avanço vs. previsto', tipo: 'pct' },
          { titulo: 'Tarefas concluídas', tipo: 'num' },
          { titulo: 'Tarefas abertas', tipo: 'num' },
          { titulo: 'Tarefas atrasadas', tipo: 'num' },
          { titulo: 'Horas como líder', tipo: 'num' },
          { titulo: 'Horas de suporte', tipo: 'num' },
          { titulo: 'Horas previstas', tipo: 'num', opcional: true },
          { titulo: 'Benefício realizado', tipo: 'moeda', opcional: true },
        ],
        linhas: dados.map((d) => [d.nome, d.ativos, d.finalizados, d.criticos, d.desvio, d.concluidas, d.abertas, d.atrasadas, d.horas, d.horasSuporte, d.horasPrev, d.beneficio]),
        vazio: 'Sem dados de execução.',
      },
    ],
  };
}
