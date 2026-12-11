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

// Padrão VMO: faixa escura com a marca e o título, cabeçalho verde, linhas zebradas, sem linhas de grade.
const VMO = { fundo: '#0B1712', lima: '#C6E83C', verde: '#157D3C', apagado: '#A9BDB0', zebra: '#F2F6F3', linha: '#D9E3DC', texto: '#1C2A22' };

function celula(v: ValorExcel, tipo: TipoColuna = 'texto') {
  if (v === undefined || v === '') return { value: undefined };
  if (tipo === 'data' && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) {
    const [a, m, d] = v.slice(0, 10).split('-').map(Number);
    return { value: new Date(Date.UTC(a, m - 1, d)), type: Date, format: FORMATO.data, align: 'center' as const };
  }
  if (typeof v === 'number') return { value: v, type: Number, format: FORMATO[tipo], align: 'right' as const };
  return { value: String(v), type: String };
}

export interface OpcoesExcel {
  /** Título no topo de cada aba (padrão: nome do arquivo). */
  titulo?: string;
  /** Linha abaixo do título (ex.: filtros, data de geração). */
  subtitulo?: string;
}

function faixa(valor: string, n: number, estilo: Record<string, unknown>) {
  return [{ value: valor, type: String, columnSpan: n, backgroundColor: VMO.fundo, ...estilo }, ...Array(n - 1).fill(null)];
}

export async function baixarExcel(arquivo: string, abas: AbaExcel[], opcoes: OpcoesExcel = {}) {
  const { default: escrever } = await import('write-excel-file/universal-single-thread');
  const nomes = nomesAbas(abas);
  const titulo = opcoes.titulo ?? arquivo;
  const folhas = abas.map((a, i) => {
    const n = Math.max(a.colunas.length, 1);
    const sub = [nomes[i], opcoes.subtitulo].filter(Boolean).join('  ·  ');
    const borda = { borderColor: VMO.linha, borderStyle: 'thin' };
    return {
      sheet: nomes[i],
      showGridLines: false,
      orientation: 'landscape',
      stickyRowsCount: 5,
      columns: a.colunas.map((c) => ({ width: c.largura ?? (c.tipo === 'texto' || !c.tipo ? 24 : 14) })),
      data: [
        faixa('VMO  ·  EXCELÊNCIA DE NEGÓCIOS  ·  AGEO TERMINAIS', n, { textColor: VMO.lima, fontWeight: 'bold', fontSize: 9, height: 20, alignVertical: 'center', indent: 1 }),
        faixa(titulo, n, { textColor: '#FFFFFF', fontWeight: 'bold', fontSize: 16, height: 28, alignVertical: 'center', indent: 1 }),
        faixa(sub, n, { textColor: VMO.apagado, fontSize: 10, height: 20, alignVertical: 'top', indent: 1 }),
        a.colunas.map(() => ({ value: undefined, height: 8 })),
        a.colunas.map((c) => ({
          value: c.titulo,
          type: String,
          fontWeight: 'bold' as const,
          textColor: '#FFFFFF',
          backgroundColor: VMO.verde,
          height: 24,
          alignVertical: 'center' as const,
          align: c.tipo && c.tipo !== 'texto' ? ('center' as const) : ('left' as const),
          wrap: true,
          ...borda,
          borderColor: VMO.verde,
        })),
        ...a.linhas.map((l, r) =>
          a.colunas.map((c, j) => ({
            ...celula(l[j], c.tipo),
            textColor: VMO.texto,
            alignVertical: 'center' as const,
            ...(r % 2 ? { backgroundColor: VMO.zebra } : {}),
            ...borda,
          })),
        ),
      ],
    };
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blob = await escrever(folhas as any, { fontFamily: 'Calibri', fontSize: 10 }).toBlob();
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
