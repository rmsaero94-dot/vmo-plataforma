// Capacidade da equipe e custos dos projetos (puro, testável).
// Regras iguais às do Estudo de Capacidade 2027 (planilha Rev.09).
import type { Apontamento, Atividade, CustoArea, CustoDireto, ISODate, OrcamentoMes, Pessoa, Porte, Projeto } from './types.ts';
import { farolPorDesvio, hoje, prazoDecorrido, type Farol } from './rules.ts';

export interface ParametrosCapacidade {
  horasSemana: number;
  semanasAno: number;
  semanasFerias: number;
  feriados: number;
  eficiencia: number;
}

/** Horas produtivas por mês de uma pessoa: (jornada × semanas úteis − feriados) × eficiência ÷ 12. */
export function capacidadeMensal(p: ParametrosCapacidade): number {
  const horasDia = p.horasSemana / 5;
  return ((p.horasSemana * (p.semanasAno - p.semanasFerias) - p.feriados * horasDia) * p.eficiencia) / 12;
}

/** Horas previstas do líder no projeto: valor informado ou horas do porte × fator de liderança. */
export function horasPrevistas(projeto: Projeto, porte: Porte | undefined, lider: Pessoa | undefined): number {
  if (projeto.horasPrevistas !== undefined) return projeto.horasPrevistas;
  return (porte?.horasLider ?? 0) * (lider?.fatorLideranca ?? 1);
}

const numMes = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
const deNumMes = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;

/** Distribui horas por igual entre os meses do período (inclusive), como na planilha. */
export function distribuirPorMes(horas: number, inicio: ISODate, fim: ISODate): Map<string, number> {
  const a = numMes(inicio);
  const b = Math.max(a, numMes(fim));
  const porMes = horas / (b - a + 1);
  const m = new Map<string, number>();
  for (let n = a; n <= b; n++) m.set(deNumMes(n), porMes);
  return m;
}

export interface CargaPessoa {
  pessoa: Pessoa;
  capacidadeMes: number;
  limite: number;
  /** Mês (AAAA-MM) → horas. */
  projetos: Map<string, number>;
  outras: Map<string, number>;
  /** Projetos que a pessoa lidera no ano, com horas no ano. */
  lista: { projeto: Projeto; horasAno: number }[];
}

export function mesesDoAno(ano: string): string[] {
  return Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
}

/** Carga de projetos (como líder) e de outras atividades por pessoa e mês. */
export function cargaEquipe(args: {
  pessoas: Pessoa[];
  projetos: Projeto[];
  portes: Porte[];
  atividades: Atividade[];
  capacidadeMes: number;
  limitePadrao: number;
  limiteGestor: number;
  ano: string;
}): CargaPessoa[] {
  const meses = new Set(mesesDoAno(args.ano));
  return args.pessoas.map((pessoa) => {
    const projetos = new Map<string, number>();
    const outras = new Map<string, number>();
    const lista: CargaPessoa['lista'] = [];
    for (const p of args.projetos.filter((x) => x.liderId === pessoa.id && x.inicioPlanejado && x.fimPlanejado)) {
      const dist = distribuirPorMes(horasPrevistas(p, args.portes.find((x) => x.id === p.porteId), pessoa), p.inicioPlanejado!, p.fimPlanejado!);
      let noAno = 0;
      dist.forEach((h, m) => {
        if (!meses.has(m)) return;
        projetos.set(m, (projetos.get(m) ?? 0) + h);
        noAno += h;
      });
      if (noAno) lista.push({ projeto: p, horasAno: noAno });
    }
    for (const a of args.atividades.filter((x) => x.pessoaId === pessoa.id)) {
      for (let n = numMes(`${a.inicio}-01`); n <= numMes(`${a.fim}-01`); n++) {
        const m = deNumMes(n);
        if (meses.has(m)) outras.set(m, (outras.get(m) ?? 0) + a.horasMes);
      }
    }
    return {
      pessoa,
      capacidadeMes: args.capacidadeMes,
      limite: pessoa.limiteCarga ?? (pessoa.perfil === 'gestor' ? args.limiteGestor : args.limitePadrao),
      projetos,
      outras,
      lista,
    };
  });
}

export const soma = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

/** Ocupação de um mês (0 a 1+). */
export const ocupacao = (c: CargaPessoa, mes: string) => ((c.projetos.get(mes) ?? 0) + (c.outras.get(mes) ?? 0)) / c.capacidadeMes;

export interface ResumoCusto {
  horasPrevistas: number;
  /** Horas do líder (base da aderência, comparadas às previstas do líder). */
  horasApontadas: number;
  /** Horas de suporte: outras pessoas do time (ex.: outro líder ajudando). */
  horasSuporte: number;
  diretoOrcado: number;
  diretoRealizado: number;
  /** Custo das horas (R$), só para o gestor. */
  hhPrevisto: number;
  hhRealizado: number;
  hhLider: number;
  hhSuporte: number;
  /** Parte do prazo já decorrida (0 a 1). */
  prazo: number;
  farol: Farol;
  /** Pior consumo entre horas e custo direto, comparado ao prazo decorrido (pontos de 0 a 1). */
  desvio?: number;
}

/**
 * Aderência a custo: o consumo (horas e custo direto) não deve correr à frente do prazo.
 * Desvio = consumo − prazo decorrido; farol pela régua do prazo (≤5% verde, ≤10% amarelo).
 * Estourar o previsto é vermelho.
 */
export function resumoCusto(args: {
  projeto: Projeto;
  horasPrevistas: number;
  apontamentos: Apontamento[];
  custos: CustoDireto[];
  valorHora: (pessoaId: string) => number;
  valorHoraLider: number;
  ref: ISODate;
}): ResumoCusto {
  const { projeto } = args;
  // Apontamento de quem não é o líder do projeto conta como suporte do time.
  const doLider = args.apontamentos.filter((x) => x.pessoaId === projeto.liderId);
  const suporte = args.apontamentos.filter((x) => x.pessoaId !== projeto.liderId);
  const hh = (xs: Apontamento[]) => xs.reduce((a, x) => a + x.horas * args.valorHora(x.pessoaId), 0);
  const horasApontadas = doLider.reduce((a, x) => a + x.horas, 0);
  const horasSuporte = suporte.reduce((a, x) => a + x.horas, 0);
  const diretoRealizado = args.custos.filter((x) => x.situacao !== 'comprometido').reduce((a, x) => a + x.valor, 0);
  const diretoOrcado = projeto.orcamentoDireto ?? 0;
  const prazo = prazoDecorrido(projeto.inicioPlanejado, projeto.fimPlanejado, args.ref);
  const consumos: number[] = [];
  if (args.horasPrevistas > 0 && horasApontadas > 0) consumos.push(horasApontadas / args.horasPrevistas);
  if (diretoOrcado > 0 && diretoRealizado > 0) consumos.push(diretoRealizado / diretoOrcado);
  const desvio = consumos.length ? Math.max(...consumos) - prazo : undefined;
  const estourou = consumos.some((c) => c > 1);
  const farol: Farol = desvio === undefined ? 'cinza' : farolPorDesvio(Math.max(0, desvio), estourou);
  return {
    horasPrevistas: args.horasPrevistas,
    horasApontadas,
    horasSuporte,
    diretoOrcado,
    diretoRealizado,
    hhPrevisto: args.horasPrevistas * args.valorHoraLider,
    hhRealizado: hh(doLider) + hh(suporte),
    hhLider: hh(doLider),
    hhSuporte: hh(suporte),
    prazo,
    farol,
    desvio,
  };
}

/** Denominador do ROI: custo realizado no ano, ou o orçado proporcional aos meses já decorridos. */
export function custoAreaRoi(lancamentos: CustoArea[], ano: string, orcadoAnual: number, ref = hoje()): number {
  const doAno = lancamentos.filter((c) => c.mes.startsWith(ano));
  if (doAno.length) return doAno.reduce((a, c) => a + c.valor, 0);
  const meses = ref.slice(0, 4) < ano ? 0 : ref.slice(0, 4) > ano ? 12 : Number(ref.slice(5, 7));
  return (orcadoAnual * meses) / 12;
}

// ---------- orçamento mensal, comprometido, EAC e curva S de custo ----------

export interface ResumoOrcamento {
  /** Orçamento total (BAC). */
  bac: number;
  capexOrcado: number;
  opexOrcado: number;
  realizado: number;
  comprometido: number;
  capexReal: number;
  opexReal: number;
  /** Estimativa para terminar. */
  etc: number;
  /** Estimativa no término = realizado + comprometido + ETC. */
  eac: number;
  /** Variação no término = BAC − EAC (negativo = estouro). */
  vac: number;
  curva: { meses: string[]; orcado: number[]; realizado: (number | null)[]; comprometido: (number | null)[] };
}

/** Orçamento por mês: o mensal do gestor ou, sem ele, o total distribuído igualmente no prazo (como OPEX). */
export function orcamentoPorMes(p: Projeto): OrcamentoMes[] {
  if (p.orcamentoMensal?.length) return [...p.orcamentoMensal].sort((a, b) => a.mes.localeCompare(b.mes));
  if (!p.orcamentoDireto || !p.inicioPlanejado || !p.fimPlanejado) return [];
  return [...distribuirPorMes(p.orcamentoDireto, p.inicioPlanejado, p.fimPlanejado)].map(([mes, v]) => ({ mes, capex: 0, opex: v }));
}

export function resumoOrcamento(p: Projeto, custos: CustoDireto[], ref: ISODate = hoje()): ResumoOrcamento {
  const orc = orcamentoPorMes(p);
  const capexOrcado = orc.reduce((a, m) => a + m.capex, 0);
  const opexOrcado = orc.reduce((a, m) => a + m.opex, 0);
  const bac = orc.length ? capexOrcado + opexOrcado : (p.orcamentoDireto ?? 0);
  const real = custos.filter((c) => c.situacao !== 'comprometido');
  const comp = custos.filter((c) => c.situacao === 'comprometido');
  const soma = (xs: CustoDireto[]) => xs.reduce((a, c) => a + c.valor, 0);
  const realizado = soma(real);
  const comprometido = soma(comp);
  const etc = p.etcDireto ?? Math.max(0, bac - realizado - comprometido);
  const eac = realizado + comprometido + etc;
  const meses = [...new Set([...orc.map((m) => m.mes), ...custos.map((c) => c.data.slice(0, 7))])].sort();
  const atual = ref.slice(0, 7);
  let ao = 0, ar = 0, ac = 0;
  return {
    bac, capexOrcado, opexOrcado, realizado, comprometido,
    capexReal: soma(real.filter((c) => c.natureza === 'capex')),
    opexReal: soma(real.filter((c) => c.natureza !== 'capex')),
    etc, eac, vac: bac - eac,
    curva: {
      meses,
      orcado: meses.map((m) => (ao += orc.filter((o) => o.mes === m).reduce((a, o) => a + o.capex + o.opex, 0))),
      realizado: meses.map((m) => { ar += soma(real.filter((c) => c.data.startsWith(m))); return m <= atual ? ar : null; }),
      // Realizado + comprometido (compromissos entram no mês em que foram emitidos).
      comprometido: meses.map((m) => { ac += soma(custos.filter((c) => c.data.startsWith(m))); return m <= atual ? ac : null; }),
    },
  };
}
