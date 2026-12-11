// Modelo Excel de cronograma: colunas, leitura tolerante e validação. Sem dependência de tela ou banco.
import type { ISODate } from './types.ts';

export const COLUNAS_CRONOGRAMA = ['Etapa', 'Tarefa', 'Responsável', 'Início planejado', 'Fim planejado', 'Início real', 'Fim real', 'Marco'] as const;

export interface TarefaImportada {
  linha: number;
  etapaId?: string;
  nome: string;
  responsavelId?: string;
  inicio: ISODate;
  fim: ISODate;
  inicioReal?: ISODate;
  fimReal?: ISODate;
  marco: boolean;
}

export interface ResultadoImportacao {
  tarefas: TarefaImportada[];
  erros: string[];
  avisos: string[];
}

const normalizar = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();

const pad = (n: number) => String(n).padStart(2, '0');

/** Aceita Date, número de série do Excel, dd/mm/aaaa e aaaa-mm-dd. */
export function lerData(v: unknown): ISODate | undefined {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5);
    return lerData(d);
  }
  const s = String(v ?? '').trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return valida(`${m[3]}-${pad(+m[2])}-${pad(+m[1])}`);
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return valida(`${m[1]}-${m[2]}-${m[3]}`);
  return undefined;
}

function valida(iso: string): ISODate | undefined {
  const [a, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? iso : undefined;
}

/** 0,5 ou 50 ou "50%" → 50. Valores até 1 são lidos como fração (formato % do Excel). */
export function lerPercentual(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(String(v).replace('%', '').replace(',', '.').trim());
  if (Number.isNaN(n) || n < 0) return undefined;
  const p = n <= 1 && !(typeof v === 'string' && v.includes('%')) ? n * 100 : n;
  return Math.min(100, Math.round(p));
}

const SIM = new Set(['sim', 's', 'x', 'true', 'verdadeiro', '1', 'yes']);

export function interpretarCronograma(
  linhas: unknown[][],
  ctx: { etapas: { id: string; codigo: string; nome: string }[]; pessoas: { id: string; nome: string }[] },
): ResultadoImportacao {
  const erros: string[] = [];
  const avisos: string[] = [];
  const iCab = linhas.findIndex((l) => l.some((c) => normalizar(c) === 'tarefa'));
  if (iCab < 0) return { tarefas: [], erros: ['Não encontrei a linha de títulos com a coluna "Tarefa". Use o modelo baixado da plataforma.'], avisos };
  const cab = linhas[iCab].map(normalizar);
  const col = (nome: string) => cab.indexOf(normalizar(nome));
  const c = {
    etapa: col('Etapa'),
    tarefa: col('Tarefa'),
    resp: col('Responsável'),
    inicio: col('Início planejado') >= 0 ? col('Início planejado') : col('Início'),
    fim: col('Fim planejado') >= 0 ? col('Fim planejado') : col('Fim'),
    inicioReal: col('Início real'),
    fimReal: col('Fim real'),
    // Modelo antigo (até a inc8) tinha "% concluído": 100% vira fim real = fim planejado.
    pct: cab.findIndex((x) => x.startsWith('%') || x.startsWith('percent')),
    marco: col('Marco'),
  };
  if (c.inicio < 0 || c.fim < 0) return { tarefas: [], erros: ['Faltam as colunas "Início planejado" e "Fim planejado".'], avisos };

  const etapa = (v: unknown) => {
    const n = normalizar(v);
    if (!n) return undefined;
    return ctx.etapas.find((e) => normalizar(e.codigo) === n || normalizar(e.nome) === n || normalizar(`${e.codigo} · ${e.nome}`) === n);
  };
  const pessoa = (v: unknown) => {
    const n = normalizar(v);
    if (!n) return undefined;
    const exata = ctx.pessoas.find((p) => normalizar(p.nome) === n);
    if (exata) return exata;
    const parciais = ctx.pessoas.filter((p) => normalizar(p.nome).split(/\s+/)[0] === n.split(/\s+/)[0]);
    return parciais.length === 1 ? parciais[0] : undefined;
  };

  const tarefas: TarefaImportada[] = [];
  linhas.slice(iCab + 1).forEach((l, i) => {
    const linha = iCab + i + 2; // número da linha no Excel
    const nome = String(l[c.tarefa] ?? '').trim();
    if (!nome) return;
    const inicio = lerData(l[c.inicio]);
    const marco = c.marco >= 0 && SIM.has(normalizar(l[c.marco]));
    const fim = lerData(l[c.fim]) ?? (marco ? inicio : undefined);
    if (!inicio || !fim) return erros.push(`Linha ${linha} ("${nome}"): data de início ou fim inválida.`);
    if (fim < inicio) return erros.push(`Linha ${linha} ("${nome}"): fim antes do início.`);
    const progresso = c.pct >= 0 ? lerPercentual(l[c.pct]) : 0;
    if (progresso === undefined) return erros.push(`Linha ${linha} ("${nome}"): % concluído inválido.`);
    const celula = (i: number) => (i >= 0 && String(l[i] ?? '').trim() !== '' ? l[i] : undefined);
    let inicioReal = celula(c.inicioReal) !== undefined ? lerData(l[c.inicioReal]) : undefined;
    let fimReal = celula(c.fimReal) !== undefined ? lerData(l[c.fimReal]) : undefined;
    if ((celula(c.inicioReal) !== undefined && !inicioReal) || (celula(c.fimReal) !== undefined && !fimReal))
      return erros.push(`Linha ${linha} ("${nome}"): data real inválida.`);
    if (progresso >= 100 && !fimReal) fimReal = fim;
    if ((progresso > 0 || fimReal) && !inicioReal) inicioReal = fimReal && fimReal < inicio ? fimReal : inicio;
    if (inicioReal && fimReal && fimReal < inicioReal) return erros.push(`Linha ${linha} ("${nome}"): fim real antes do início real.`);
    const e = c.etapa >= 0 ? etapa(l[c.etapa]) : undefined;
    if (c.etapa >= 0 && normalizar(l[c.etapa]) && !e) avisos.push(`Linha ${linha}: etapa "${l[c.etapa]}" não existe neste projeto; tarefa ficará sem etapa.`);
    const p = c.resp >= 0 ? pessoa(l[c.resp]) : undefined;
    if (c.resp >= 0 && normalizar(l[c.resp]) && !p) avisos.push(`Linha ${linha}: responsável "${l[c.resp]}" não cadastrado; ficará com o líder.`);
    tarefas.push({
      linha,
      nome,
      etapaId: e?.id,
      responsavelId: p?.id,
      inicio,
      fim,
      ...(inicioReal ? { inicioReal } : {}),
      ...(fimReal ? { fimReal } : {}),
      marco,
    });
  });
  if (!tarefas.length && !erros.length) erros.push('Nenhuma tarefa preenchida no arquivo.');
  return { tarefas, erros, avisos };
}
