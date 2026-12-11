// Modelo Excel da carteira: exportar os projetos, preencher no Excel e importar (cria e atualiza pelo código).
// Sem dependência de tela ou banco, para testar com node --test.
import { lerData } from './cronogramaExcel.ts';
import type { Lookup, LookupKind, Projeto } from './types';

export const COLUNAS_CARTEIRA = [
  'Código',
  'Nome do projeto',
  'Programa',
  'Situação',
  'Líder',
  'Sponsor',
  'Unidade',
  'Setor',
  'Frente',
  'Origem',
  'Objetivos estratégicos',
  'Porte',
  'Início planejado',
  'Fim planejado',
  'Horas previstas do líder',
  'Orçamento direto (R$)',
  'Objetivo do projeto',
  'KPIs',
  'Projeto pai',
] as const;

export interface CtxCarteira {
  projetos: Pick<Projeto, 'id' | 'codigo' | 'nome' | 'programaId' | 'inicioPlanejado' | 'fimPlanejado' | 'porteId'>[];
  programas: { id: string; nome: string; prefixo: string }[];
  portes: { id: string; programaId: string; codigo: string }[];
  lookups: Lookup[];
  pessoas: { id: string; nome: string }[];
}

export interface ProjetoImportado {
  linha: number;
  /** Projeto existente (atualização) ou vazio (novo). */
  id?: string;
  codigo?: string;
  /** Só os campos preenchidos na planilha (célula vazia mantém o valor atual). */
  campos: Partial<Projeto>;
  kpis: string[];
  /** Pessoas que não existem no cadastro e serão criadas. */
  liderNovo?: string;
  sponsorNovo?: string;
  paiCodigo?: string;
  /** Mudou programa, porte ou datas: as etapas planejadas precisam ser recalculadas. */
  mudouPlano: boolean;
}

export interface ResultadoCarteira {
  projetos: ProjetoImportado[];
  pessoasNovas: { nome: string; perfil: 'lider' | 'sponsor' }[];
  erros: string[];
  avisos: string[];
}

const normalizar = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
const texto = (v: unknown) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());

/** Linha da planilha para um projeto (exportação). */
export function linhaDaCarteira(p: Projeto, ctx: CtxCarteira, kpis: string[]): (string | number | undefined)[] {
  const lk = (id?: string) => ctx.lookups.find((l) => l.id === id);
  const nome = (id?: string) => ctx.pessoas.find((x) => x.id === id)?.nome;
  return [
    p.codigo,
    p.nome,
    ctx.programas.find((x) => x.id === p.programaId)?.nome,
    lk(p.statusId)?.nome,
    nome(p.liderId),
    nome(p.sponsorId),
    lk(p.unidadeId)?.nome,
    lk(p.setorId)?.nome,
    lk(p.frenteId)?.nome,
    lk(p.origemId)?.nome,
    p.objetivoIds.map((id) => lk(id)?.codigo ?? lk(id)?.nome).filter(Boolean).join('; ') || undefined,
    ctx.portes.find((x) => x.id === p.porteId)?.codigo,
    p.inicioPlanejado,
    p.fimPlanejado,
    p.horasPrevistas,
    p.orcamentoDireto,
    p.objetivo || undefined,
    kpis.join('; ') || p.kpisTexto || undefined,
    ctx.projetos.find((x) => x.id === p.paiId)?.codigo,
  ];
}

/** Lê a planilha (já como matriz). Acha o cabeçalho pela coluna "Nome do projeto". */
export function interpretarCarteira(linhas: unknown[][], ctx: CtxCarteira): ResultadoCarteira {
  const erros: string[] = [];
  const avisos: string[] = [];
  const iCab = linhas.findIndex((l) => l.some((c) => normalizar(c) === 'nome do projeto'));
  if (iCab < 0) return { projetos: [], pessoasNovas: [], erros: ['Não encontrei a linha de títulos com a coluna "Nome do projeto". Use o modelo baixado da plataforma.'], avisos };
  const cab = linhas[iCab].map(normalizar);
  const col = (nome: string) => cab.indexOf(normalizar(nome));
  const C = Object.fromEntries(COLUNAS_CARTEIRA.map((n) => [n, col(n)])) as Record<(typeof COLUNAS_CARTEIRA)[number], number>;

  const lista = (kind: LookupKind) => ctx.lookups.filter((l) => l.kind === kind && l.ativo);
  const acharLookup = (kind: LookupKind, v: string) => {
    const n = normalizar(v);
    return lista(kind).find((l) => normalizar(l.nome) === n || (l.codigo && normalizar(l.codigo) === n));
  };
  const acharPessoa = (v: string) => ctx.pessoas.find((p) => normalizar(p.nome) === normalizar(v));
  const codigosUsados = new Set(ctx.projetos.map((p) => normalizar(p.codigo)));
  const codigosPlanilha = new Set<string>();
  const novasPessoas = new Map<string, { nome: string; perfil: 'lider' | 'sponsor' }>();

  const projetos: ProjetoImportado[] = [];
  linhas.slice(iCab + 1).forEach((l, i) => {
    const linha = iCab + i + 2;
    const cel = (k: (typeof COLUNAS_CARTEIRA)[number]) => (C[k] >= 0 ? texto(l[C[k]]) : '');
    const nomeProj = cel('Nome do projeto');
    const codigo = cel('Código');
    if (!nomeProj && !codigo) return;
    const existente = codigo ? ctx.projetos.find((p) => normalizar(p.codigo) === normalizar(codigo)) : undefined;
    if (!existente && !nomeProj) return erros.push(`Linha ${linha}: projeto novo sem nome.`);
    if (codigo) {
      if (codigosPlanilha.has(normalizar(codigo))) return erros.push(`Linha ${linha}: código ${codigo} repetido na planilha.`);
      codigosPlanilha.add(normalizar(codigo));
    }
    const campos: Partial<Projeto> = {};
    if (nomeProj) campos.nome = nomeProj;
    const aviso = (m: string) => avisos.push(`Linha ${linha}: ${m}`);

    // Programa (vazio em projeto novo = ideia do backlog).
    const progTxt = cel('Programa');
    let programaId = existente?.programaId;
    if (progTxt) {
      const prog = ctx.programas.find((x) => normalizar(x.nome) === normalizar(progTxt) || normalizar(x.prefixo) === normalizar(progTxt));
      if (prog) programaId = campos.programaId = prog.id;
      else aviso(`programa "${progTxt}" não existe; ${existente ? 'mantido o atual' : 'vai para o backlog'}.`);
    }

    // Listas de Cadastros.
    const pares: [(typeof COLUNAS_CARTEIRA)[number], LookupKind, 'statusId' | 'unidadeId' | 'setorId' | 'frenteId' | 'origemId'][] = [
      ['Situação', 'status', 'statusId'],
      ['Unidade', 'unidade', 'unidadeId'],
      ['Setor', 'setor', 'setorId'],
      ['Frente', 'frente', 'frenteId'],
      ['Origem', 'origem', 'origemId'],
    ];
    for (const [coluna, kind, campo] of pares) {
      const v = cel(coluna);
      if (!v) continue;
      const lk = acharLookup(kind, v);
      if (lk) campos[campo] = lk.id;
      else aviso(`${coluna.toLowerCase()} "${v}" não está em Cadastros; ignorado.`);
    }
    if (!existente && !campos.statusId) {
      const padrao = lista('status').find((s) => (programaId ? s.categoria === 'ativo' : s.categoria === 'backlog'));
      if (padrao) campos.statusId = padrao.id;
    }

    const objs = cel('Objetivos estratégicos');
    if (objs) {
      const ids = objs.split(/[;,\n]/).map((x) => x.trim()).filter(Boolean).map((x) => {
        const lk = acharLookup('objetivo', x);
        if (!lk) aviso(`objetivo "${x}" não encontrado.`);
        return lk?.id;
      });
      campos.objetivoIds = ids.filter((x): x is string => !!x);
    } else if (!existente) campos.objetivoIds = [];

    // Pessoas: quem não existe é cadastrado.
    let liderNovo: string | undefined;
    let sponsorNovo: string | undefined;
    const lid = cel('Líder');
    if (lid) {
      const p = acharPessoa(lid);
      if (p) campos.liderId = p.id;
      else {
        liderNovo = lid;
        if (!novasPessoas.has(normalizar(lid))) novasPessoas.set(normalizar(lid), { nome: lid, perfil: 'lider' });
      }
    }
    const sp = cel('Sponsor');
    if (sp) {
      const p = acharPessoa(sp);
      if (p) campos.sponsorId = p.id;
      else {
        sponsorNovo = sp;
        if (!novasPessoas.has(normalizar(sp))) novasPessoas.set(normalizar(sp), { nome: sp, perfil: 'sponsor' });
      }
    }

    const porteTxt = cel('Porte');
    if (porteTxt) {
      const porte = ctx.portes.find((x) => x.programaId === programaId && normalizar(x.codigo) === normalizar(porteTxt));
      if (porte) campos.porteId = porte.id;
      else aviso(`porte "${porteTxt}" não existe ${programaId ? 'no programa' : 'sem programa'}; ignorado.`);
    }

    for (const [coluna, campo] of [['Início planejado', 'inicioPlanejado'], ['Fim planejado', 'fimPlanejado']] as const) {
      const bruto = C[coluna] >= 0 ? l[C[coluna]] : undefined;
      if (texto(bruto) === '') continue;
      const d = lerData(bruto);
      if (d) campos[campo] = d;
      else aviso(`${coluna.toLowerCase()} "${texto(bruto)}" inválido; ignorado.`);
    }
    const ini = campos.inicioPlanejado ?? existente?.inicioPlanejado;
    const fim = campos.fimPlanejado ?? existente?.fimPlanejado;
    if (ini && fim && fim < ini) return erros.push(`Linha ${linha}: fim planejado antes do início.`);

    const numero = (coluna: (typeof COLUNAS_CARTEIRA)[number]) => {
      const bruto = C[coluna] >= 0 ? l[C[coluna]] : undefined;
      if (texto(bruto) === '') return undefined;
      const n = typeof bruto === 'number' ? bruto : Number(texto(bruto).replace(/R\$|\s|\./g, '').replace(',', '.'));
      if (!Number.isFinite(n) || n < 0) {
        aviso(`${coluna.toLowerCase()} "${texto(bruto)}" inválido; ignorado.`);
        return undefined;
      }
      return n;
    };
    const horas = numero('Horas previstas do líder');
    if (horas !== undefined) campos.horasPrevistas = horas;
    const orc = numero('Orçamento direto (R$)');
    if (orc !== undefined) campos.orcamentoDireto = orc;

    const obj = cel('Objetivo do projeto');
    if (obj) campos.objetivo = obj;
    else if (!existente) campos.objetivo = '';
    const kpisTxt = cel('KPIs');
    const kpis = kpisTxt.split(/[;\n]/).map((x) => x.trim()).filter(Boolean);
    if (kpisTxt) campos.kpisTexto = kpis.join('\n');
    else if (!existente) campos.kpisTexto = '';

    const pai = cel('Projeto pai');
    if (pai && !ctx.projetos.some((p) => normalizar(p.codigo) === normalizar(pai)) && !codigosPlanilha.has(normalizar(pai)))
      aviso(`projeto pai "${pai}" não encontrado; ignorado.`);

    if (!existente && codigo && codigosUsados.has(normalizar(codigo))) return erros.push(`Linha ${linha}: código ${codigo} já existe.`);
    const mudouPlano =
      !existente ||
      (campos.programaId !== undefined && campos.programaId !== existente.programaId) ||
      (campos.porteId !== undefined && campos.porteId !== existente.porteId) ||
      (campos.inicioPlanejado !== undefined && campos.inicioPlanejado !== existente.inicioPlanejado) ||
      (campos.fimPlanejado !== undefined && campos.fimPlanejado !== existente.fimPlanejado);

    projetos.push({
      linha,
      id: existente?.id,
      codigo: codigo || undefined,
      campos,
      kpis,
      liderNovo,
      sponsorNovo,
      paiCodigo: pai || undefined,
      mudouPlano,
    });
  });
  if (!projetos.length && !erros.length) erros.push('Nenhum projeto preenchido no arquivo.');
  return { projetos, pessoasNovas: [...novasPessoas.values()], erros, avisos };
}
