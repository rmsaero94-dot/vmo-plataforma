import { credenciais } from '../domain/senha';
import { MINIMOS, RECOMENDADOS } from './artefatos';
// Carga inicial: cadastros padrão (manuais Rev.02) + carteira 2027 da planilha de capacidade.
// Valores de HH ficam no padrão do parâmetro; não há salário real na base de testes.
import carteira from './carteira-2027.json';
import { db } from './db';
import { semCarimbo } from './carimbo';
import { novoId } from './store';
import { classificar, entregaveisMinimos, kpisDoTexto, lookupsNovos } from './geradores';
import { SETORES, UNIDADE_LIQUIDOS } from '../domain/classificacao';
import { PARAMETROS_V2 } from './migracoes';
import { atividadesIniciais, CATEGORIAS_CUSTO, FATORES, PARAMETROS_V3 } from './capacidade-inicial';
import { gerarDatasEtapas, porteMaisProximo } from '../domain/rules';
import type { Etapa, EtapaProjeto, Lookup, Parametro, Pessoa, Porte, Programa, Projeto } from '../domain/types';

type Linha = { code: string; name: string; leader?: string; start?: string; end?: string; objective: string; kpis: string; sponsor: string; status?: string; role?: string };

const agora = () => new Date().toISOString();

export const PROGRAMAS: Programa[] = [
  { id: 'prog-vetor', nome: 'Vetor', prefixo: 'VET', cor: '#157D3C', logo: 'vetor', ordem: 1, ativo: true, descricao: 'Projetos estratégicos e transformacionais' },
  { id: 'prog-fluxo', nome: 'Fluxo', prefixo: 'FLX', cor: '#C6E83C', logo: 'fluxo', ordem: 2, ativo: true, descricao: 'Excelência operacional e melhoria contínua' },
  { id: 'prog-lastro', nome: 'Lastro', prefixo: 'LAS', cor: '#5A6B62', logo: 'lastro', ordem: 3, ativo: true, descricao: 'Redesenho e modelagem de processos' },
];

function etapa(programaId: string, prefixo: string, ordem: number, codigo: string, nome: string, decisor: string, pctHoras: number): Etapa {
  const id = `et-${prefixo}-${codigo.toLowerCase()}`;
  return { id, programaId, codigo, nome, ordem, decisor, pctHoras, artefatos: MINIMOS[id] ?? [], recomendados: RECOMENDADOS[id] ?? [] };
}

export const ETAPAS: Etapa[] = [
  etapa('prog-vetor', 'vet', 1, 'G0', 'Ideia', 'VMO', 0.05),
  etapa('prog-vetor', 'vet', 2, 'G1', 'Iniciação', 'Comitê', 0.1),
  etapa('prog-vetor', 'vet', 3, 'G2', 'Planejamento', 'Sponsor', 0.15),
  etapa('prog-vetor', 'vet', 4, 'G3', 'Execução por fase', 'Sponsor', 0.5),
  etapa('prog-vetor', 'vet', 5, 'G4', 'Encerramento', 'Comitê', 0.15),
  etapa('prog-vetor', 'vet', 6, 'G5', 'Sustentação', 'VMO', 0.05),

  etapa('prog-fluxo', 'flx', 1, 'G0', 'Kick-off', 'Comitê', 0.05),
  etapa('prog-fluxo', 'flx', 2, 'D', 'Define', 'Mentor e sponsor', 0.15),
  etapa('prog-fluxo', 'flx', 3, 'M', 'Measure', 'Mentor e sponsor', 0.2),
  etapa('prog-fluxo', 'flx', 4, 'A', 'Analyze', 'Mentor e sponsor', 0.2),
  etapa('prog-fluxo', 'flx', 5, 'I', 'Improve', 'Mentor e sponsor', 0.25),
  etapa('prog-fluxo', 'flx', 6, 'C', 'Control', 'Comitê', 0.1),
  etapa('prog-fluxo', 'flx', 7, 'EST', 'Estabilizar', 'VMO', 0.03),
  etapa('prog-fluxo', 'flx', 8, 'COM', 'Comprovar', 'Comitê e Controladoria', 0.02),
  etapa('prog-fluxo', 'flx', 9, 'SUS', 'Sustentar', 'VMO', 0),

  etapa('prog-lastro', 'las', 1, 'G0', 'Seleção', 'Comitê', 0.05),
  etapa('prog-lastro', 'las', 2, 'G1', 'Diagnóstico AS-IS', 'Sponsor', 0.25),
  etapa('prog-lastro', 'las', 3, 'G2', 'Desenho TO-BE', 'Comitê', 0.25),
  etapa('prog-lastro', 'las', 4, 'G3', 'Implantação', 'Sponsor', 0.3),
  etapa('prog-lastro', 'las', 5, 'G4', 'Encerramento', 'Comitê', 0.1),
  etapa('prog-lastro', 'las', 6, 'G5', 'Sustentação', 'VMO', 0.05),
];

const FLX = (c: string) => `et-flx-${c}`;
const divisaoFluxo = (d: number, m: number, a: number, i: number, c: number) => ({ [FLX('d')]: d, [FLX('m')]: m, [FLX('a')]: a, [FLX('i')]: i, [FLX('c')]: c });
/** Vetor e Lastro: o prazo de G0 a G4 segue o percentual de horas; G5 fica após o encerramento. */
const divisaoPorHoras = (programaId: string) =>
  Object.fromEntries(
    ETAPAS.filter((e) => e.programaId === programaId)
      .sort((a, b) => a.ordem - b.ordem)
      .slice(0, -1)
      .map((e) => [e.id, e.pctHoras]),
  );

export const PORTES: Porte[] = [
  ...(['P', 'M', 'G', 'GG'] as const).flatMap((codigo, i) => [
    { id: `porte-vet-${codigo}`, programaId: 'prog-vetor', codigo, horasLider: [100, 200, 300, 600][i], divisaoPrazo: divisaoPorHoras('prog-vetor') },
    { id: `porte-las-${codigo}`, programaId: 'prog-lastro', codigo, horasLider: [100, 200, 300, 600][i], divisaoPrazo: divisaoPorHoras('prog-lastro') },
  ]),
  { id: 'porte-flx-P', programaId: 'prog-fluxo', codigo: 'P', horasLider: 80, beltReferencia: 'Kaizen', prazoRefMeses: 2, carenciaMeses: 2, divisaoPrazo: divisaoFluxo(0.15, 0.2, 0.2, 0.3, 0.15) },
  { id: 'porte-flx-M', programaId: 'prog-fluxo', codigo: 'M', horasLider: 180, beltReferencia: 'Yellow Belt', prazoRefMeses: 3, carenciaMeses: 2, divisaoPrazo: divisaoFluxo(0.15, 0.2, 0.2, 0.3, 0.15) },
  { id: 'porte-flx-G', programaId: 'prog-fluxo', codigo: 'G', horasLider: 250, beltReferencia: 'Green Belt', prazoRefMeses: 6, carenciaMeses: 3, divisaoPrazo: divisaoFluxo(0.1, 0.25, 0.25, 0.25, 0.15) },
  { id: 'porte-flx-GG', programaId: 'prog-fluxo', codigo: 'GG', horasLider: 300, beltReferencia: 'Black Belt', prazoRefMeses: 9, carenciaMeses: 3, divisaoPrazo: divisaoFluxo(0.1, 0.25, 0.25, 0.25, 0.15) },
];

function lista(kind: Lookup['kind'], nomes: (string | [string, string])[], extra?: (i: number) => Partial<Lookup>): Lookup[] {
  return nomes.map((n, i) => {
    const [codigo, nome] = Array.isArray(n) ? n : [undefined, n];
    return { id: `${kind}-${i + 1}`, kind, codigo, nome, ordem: i + 1, ativo: true, ...extra?.(i) };
  });
}

export const LOOKUPS: Lookup[] = [
  ...lista('status', ['Backlog', 'Não iniciado', 'Em andamento', 'Suspenso', 'Concluído', 'Cancelado'], (i) => ({
    categoria: (['backlog', 'ativo', 'ativo', 'ativo', 'finalizado', 'cancelado'] as const)[i],
  })),
  ...lista('frente', ['Eficiência operacional', 'Eficiência financeira', 'Experiência do cliente']),
  ...lista('origem', ['Planejamento estratégico', 'Plano diretor de TI', 'Plano diretor de TA', 'Plano diretor de segurança', 'Plano diretor de pessoas', 'Diretoria']),
  ...lista('objetivo', [
    ['OE1', 'Crescer preservando a margem'],
    ['OE2', 'Otimizar custos, despesas e uso de recursos'],
    ['OE3', 'Maximizar o retorno dos investimentos'],
    ['OE4', 'Ampliar a capacidade efetiva e o giro'],
    ['OE5', 'Otimizar o planejamento e o fluxo logístico-operacional'],
    ['OE6', 'Simplificar, padronizar e digitalizar processos'],
    ['OE7', 'Assegurar a qualidade e a confiabilidade dos serviços'],
    ['OE8', 'Melhorar a experiência e o relacionamento com os clientes'],
    ['OE9', 'Estruturar as capacidades para o crescimento'],
  ]),
  ...lista('unidade', ['Corporativo', 'Ageo', 'Ageo Leste', 'Ageo Norte', 'Ageo Novo Remanso', 'S3', UNIDADE_LIQUIDOS]),
  ...lista('setor', SETORES),
  ...lista('cargo', ['Coordenador', 'Especialista BB', 'Analista SR', 'Analista PL', 'Analista JR', 'Assistente', 'Diretor']),
  ...lookupsNovos('tipoKpi'),
  ...lookupsNovos('tipoDocumento'),
  ...CATEGORIAS_CUSTO,
];

export const PARAMETROS: Parametro[] = [
  { chave: 'capacidade.horasSemana', valor: 42 },
  { chave: 'capacidade.semanasAno', valor: 52 },
  { chave: 'capacidade.semanasFerias', valor: 4.3 },
  { chave: 'capacidade.feriados', valor: 11 },
  { chave: 'capacidade.eficiencia', valor: 0.8 },
  { chave: 'capacidade.limiteAtencao', valor: 0.95 },
  { chave: 'capacidade.limiteSobrecarga', valor: 1 },
  { chave: 'capacidade.limiteCoordenador', valor: 1.2 },
  { chave: 'hh.valorPadrao', valor: 75 },
  { chave: 'pendencia.diasSemAtualizacao', valor: 7 },
  { chave: 'status.diasCorte', valor: 7 },
  ...PARAMETROS_V2,
  ...PARAMETROS_V3,
];

const cargo = (nome: string) => LOOKUPS.find((l) => l.kind === 'cargo' && l.nome === nome)?.id;

const EQUIPE: [string, string, Pessoa['perfil'], boolean?][] = [
  ['Richelmy Sanches', 'Coordenador', 'gestor'],
  ['Especialista', 'Especialista BB', 'lider', true],
  ['Flávio Augusto', 'Analista SR', 'lider'],
  ['Camila Braga', 'Analista PL', 'lider'],
  ['Melannie Sena', 'Analista JR', 'lider'],
  ['Isabella Gonzaga', 'Assistente', 'lider'],
];

// IDs fixos na carga inicial: computadores diferentes que carregam a mesma carteira enxergam os mesmos
// projetos e pessoas, e os pacotes de troca (líder ↔ gestor) casam pelo id.
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const CARGA = '2026-12-01T00:00:00.000Z';

function pessoasIniciais(): Pessoa[] {
  const equipe: Pessoa[] = EQUIPE.map(([nome, c, perfil, placeholder]) => ({
    id: `pes-${slug(nome)}`, nome, cargoId: cargo(c), perfil, equipeVmo: true, placeholder: !!placeholder, ativo: true, fatorLideranca: FATORES[nome],
  }));
  const linhas: Linha[] = [...carteira.vetor, ...carteira.fluxo, ...carteira.lastro, ...carteira.backlog.map((b) => ({ ...b, code: '' }))];
  const sponsors = [...new Set(linhas.map((l) => l.sponsor).filter(Boolean))].sort();
  return [
    ...equipe,
    ...sponsors.map((nome): Pessoa => ({ id: `pes-${slug(nome)}`, nome, cargoId: cargo('Diretor'), perfil: 'sponsor', equipeVmo: false, placeholder: false, ativo: true })),
  ];
}

function statusId(texto?: string): string {
  const nome = texto === 'Em andamento' ? 'Em andamento' : 'Não iniciado';
  return LOOKUPS.find((l) => l.kind === 'status' && l.nome === nome)!.id;
}

function etapasDoProjeto(p: Projeto): EtapaProjeto[] {
  const etapas = ETAPAS.filter((e) => e.programaId === p.programaId);
  if (!p.inicioPlanejado || !p.fimPlanejado) return [];
  const porte = PORTES.find((x) => x.id === p.porteId);
  const datas = gerarDatasEtapas(p.inicioPlanejado, p.fimPlanejado, etapas, porte);
  return etapas.map((e) => ({
    id: `ep-${p.codigo}-${e.id}`, projetoId: p.id, etapaId: e.id, situacao: 'nao_iniciada',
    inicioPlanejado: datas[e.id]?.inicio, fimPlanejado: datas[e.id]?.fim,
  }));
}

export async function carregarBaseInicial() {
  return semCarimbo(carregar);
}

async function carregar() {
  const pessoas = pessoasIniciais();
  const pessoaPorNome = (n?: string) => pessoas.find((p) => p.nome === n?.trim())?.id;
  const gestorId = pessoas.find((p) => p.perfil === 'gestor')!.id;
  const horas = carteira.horas as Record<string, number>;
  const gates = carteira.gates as Record<string, { porte: string }>;

  const projetos: Projeto[] = [];
  const montar = (l: Linha, programaId: string): Projeto => {
    const portes = PORTES.filter((p) => p.programaId === programaId);
    const porte = gates[l.code]
      ? portes.find((p) => p.codigo === gates[l.code].porte)
      : porteMaisProximo(portes, horas[l.code] ?? 0);
    const etapaInicial = ETAPAS.filter((e) => e.programaId === programaId).sort((a, b) => a.ordem - b.ordem)[0];
    return {
      id: `prj-${l.code}`, codigo: l.code, programaId, nome: l.name, objetivo: l.objective, kpisTexto: l.kpis,
      liderId: pessoaPorNome(l.leader), sponsorId: pessoaPorNome(l.sponsor), equipe: [],
      statusId: statusId(l.status), aprovacao: 'aprovado', porteId: porte?.id,
      trilha: programaId === 'prog-vetor' ? 'cascata' : undefined,
      papelExcelencia: l.role === 'Mentora' ? 'mentora' : programaId === 'prog-fluxo' ? 'executora' : undefined,
      objetivoIds: [], etapaAtualId: etapaInicial?.id,
      inicioPlanejado: l.start, fimPlanejado: l.end, horasPrevistas: horas[l.code],
      ...classificar(l.name, LOOKUPS),
      criadoPor: gestorId, criadoEm: CARGA, atualizadoEm: CARGA,
    };
  };
  carteira.vetor.forEach((l) => projetos.push(montar(l, 'prog-vetor')));
  carteira.fluxo.forEach((l) => projetos.push(montar(l, 'prog-fluxo')));
  carteira.lastro.forEach((l) => projetos.push(montar(l, 'prog-lastro')));
  const backlogId = LOOKUPS.find((l) => l.kind === 'status' && l.categoria === 'backlog')!.id;
  carteira.backlog.forEach((b, i) =>
    projetos.push({
      id: `prj-BKL-${String(i + 1).padStart(2, '0')}`, codigo: `BKL-${String(i + 1).padStart(2, '0')}`, nome: b.name, objetivo: b.objective, kpisTexto: b.kpis,
      sponsorId: pessoaPorNome(b.sponsor), equipe: [], statusId: backlogId, aprovacao: 'aprovado', objetivoIds: [],
      ...classificar(b.name, LOOKUPS),
      criadoPor: gestorId, criadoEm: CARGA, atualizadoEm: CARGA,
    }),
  );

  await db.transaction('rw', db.tables, async () => {
    // Recarregar a base não apaga os acessos: usuário, senha e perfil escolhido pelo gestor ficam.
    const acessos = new Map((await db.pessoas.toArray()).map((p) => [p.id, credenciais(p)]));
    for (const p of pessoas) Object.assign(p, acessos.get(p.id));
    await Promise.all(db.tables.map((t) => t.clear()));
    await db.programas.bulkAdd(PROGRAMAS);
    await db.etapas.bulkAdd(ETAPAS);
    await db.portes.bulkAdd(PORTES);
    await db.lookups.bulkAdd(LOOKUPS);
    await db.parametros.bulkAdd(PARAMETROS);
    await db.pessoas.bulkAdd(pessoas);
    await db.projetos.bulkAdd(projetos);
    await db.etapasProjeto.bulkAdd(projetos.flatMap(etapasDoProjeto));
    await db.kpis.bulkAdd(projetos.flatMap(kpisDoTexto));
    await db.entregaveis.bulkAdd(projetos.filter((p) => p.programaId).flatMap((p) => entregaveisMinimos(p, ETAPAS)));
    await db.atividades.bulkAdd(atividadesIniciais(pessoas));
    await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: gestorId, tabela: '*', registroId: '*', acao: 'importar', detalhe: 'Carga inicial: carteira 2027 (planilha Rev.09)' });
  });
}
