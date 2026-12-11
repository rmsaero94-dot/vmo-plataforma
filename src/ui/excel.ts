// Excel sem servidor: gera e lê .xlsx no navegador. Bibliotecas carregadas só quando usadas.
// Versões "single-thread": funcionam também no arquivo único aberto por file:// (sem Web Worker).

export type TipoColuna = 'texto' | 'num' | 'pct' | 'moeda' | 'data';
export interface ColunaExcel {
  titulo: string;
  tipo?: TipoColuna;
  largura?: number;
  /** Fora do padrão: aparece só se a pessoa escolher a coluna. */
  opcional?: boolean;
  /** Na tela e no PDF, percentual com barrinha. */
  barra?: boolean;
}
export type ValorExcel = string | number | undefined;
export interface AbaExcel {
  nome: string;
  colunas: ColunaExcel[];
  linhas: ValorExcel[][];
}

const FORMATO: Partial<Record<TipoColuna, string>> = { pct: '0%', moeda: '#,##0', num: '#,##0.##', data: 'dd/mm/yyyy' };

/** Nome de aba válido no Excel: até 31 caracteres, sem []:*?/\ e sem repetir. */
function nomesAbas(abas: AbaExcel[]): string[] {
  const usados = new Set<string>();
  return abas.map((a) => {
    const base = a.nome.replace(/[[\]:*?/\\]/g, ' ').slice(0, 28).trim() || 'Aba';
    let nome = base;
    for (let i = 2; usados.has(nome.toLowerCase()); i++) nome = `${base} ${i}`;
    usados.add(nome.toLowerCase());
    return nome;
  });
}

function celula(v: ValorExcel, tipo: TipoColuna = 'texto') {
  if (v === undefined || v === '') return null;
  if (tipo === 'data' && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) {
    const [a, m, d] = v.slice(0, 10).split('-').map(Number);
    return { value: new Date(Date.UTC(a, m - 1, d)), type: Date, format: FORMATO.data };
  }
  if (typeof v === 'number') return { value: v, type: Number, format: FORMATO[tipo] };
  return { value: String(v), type: String };
}

export async function baixarExcel(arquivo: string, abas: AbaExcel[]) {
  const { default: escrever } = await import('write-excel-file/universal-single-thread');
  const nomes = nomesAbas(abas);
  const folhas = abas.map((a, i) => ({
    sheet: nomes[i],
    stickyRowsCount: 1,
    columns: a.colunas.map((c) => ({ width: c.largura ?? (c.tipo === 'texto' || !c.tipo ? 24 : 14) })),
    data: [
      a.colunas.map((c) => ({ value: c.titulo, fontWeight: 'bold' as const, backgroundColor: '#E8EFE9' })),
      ...a.linhas.map((l) => a.colunas.map((c, j) => celula(l[j], c.tipo))),
    ],
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blob = await escrever(folhas as any, { fontFamily: 'Calibri', fontSize: 11 }).toBlob();
  // Sem acentos no nome: alguns navegadores trocam nomes não ASCII por "download".
  const nome = arquivo.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  baixarBlob(blob, nome.endsWith('.xlsx') ? nome : `${nome}.xlsx`);
}

export function baixarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Lê uma aba como matriz de valores (texto, número, data ou vazio). */
export async function lerAba(arquivo: File, aba?: string): Promise<unknown[][]> {
  const { readSheet } = await import('read-excel-file/universal-single-thread');
  try {
    return (await readSheet(arquivo, aba)) as unknown[][];
  } catch (e) {
    if (aba) return (await readSheet(arquivo)) as unknown[][]; // aba renomeada: usa a primeira
    throw e;
  }
}
