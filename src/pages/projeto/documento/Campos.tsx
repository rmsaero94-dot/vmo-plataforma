// Edição e leitura (impressão/histórico) dos itens de um modelo de documento.
import { Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { CATEGORIAS_6M, nivelCodigo, totalMatriz, type Coluna, type DadosDocumento, type Item, type Linha, type Matriz, type TipoCampo } from '../../../domain/documentos';
import { formatarData } from '../../../domain/rules';
import { DiagramaIshikawa } from './Ishikawa';

export const LISTA_PESSOAS = 'doc-pessoas';

type Mudar = (id: string, valor: DadosDocumento[string]) => void;

function Entrada({ tipo, valor, opcoes, onChange, rotulo }: { tipo: TipoCampo; valor: string; opcoes?: string[]; onChange: (v: string) => void; rotulo: string }) {
  if (tipo === 'area') return <textarea aria-label={rotulo} rows={2} value={valor} onChange={(e) => onChange(e.target.value)} />;
  if (tipo === 'opcao')
    return (
      <select aria-label={rotulo} value={valor} onChange={(e) => onChange(e.target.value)}>
        <option value="" />
        {opcoes?.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  return (
    <input
      aria-label={rotulo}
      type={tipo === 'data' ? 'date' : tipo === 'numero' ? 'number' : 'text'}
      list={tipo === 'pessoa' ? LISTA_PESSOAS : undefined}
      value={valor}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

const textoValor = (tipo: TipoCampo | 'calc', v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  if (!s) return '';
  if (tipo === 'data') return formatarData(s);
  if (tipo === 'numero') return Number(s).toLocaleString('pt-BR');
  return s;
};

const colunasGrid = (cols: Coluna[], extra = '') => `${cols.map((c) => `${c.peso ?? 1}fr`).join(' ')}${extra}`;

// ---------- edição ----------

export function EditorItem({ item, dados, onChange }: { item: Item; dados: DadosDocumento; onChange: Mudar }) {
  const v = dados[item.id];
  if (item.tipo === 'tabela') return <EditorTabela item={item} linhas={(v as Linha[] | undefined) ?? []} onChange={(l) => onChange(item.id, l)} />;
  if (item.tipo === 'matriz') return <EditorMatriz item={item} m={(v as Matriz | undefined) ?? { colunas: [], linhas: [] }} onChange={(m) => onChange(item.id, m)} />;
  if (item.tipo === 'ishikawa') {
    const causas = (v as Record<string, string> | undefined) ?? {};
    return (
      <div className={`doc-campo w12`}>
        <span className="doc-rotulo">{item.rotulo}</span>
        {item.ajuda && <span className="doc-ajuda">{item.ajuda}</span>}
        <div className="ishikawa-campos">
          {CATEGORIAS_6M.map((c) => (
            <label key={c}>
              <span>{c}</span>
              <textarea aria-label={`Causas: ${c}`} rows={3} value={causas[c] ?? ''} onChange={(e) => onChange(item.id, { ...causas, [c]: e.target.value })} />
            </label>
          ))}
        </div>
        <DiagramaIshikawa efeito={String(dados.efeito ?? '')} causas={causas} />
      </div>
    );
  }
  return (
    <label className={`doc-campo w${item.largura ?? 12}`}>
      <span className="doc-rotulo">{item.rotulo}</span>
      <Entrada tipo={item.tipo} rotulo={item.rotulo} valor={String(v ?? '')} opcoes={item.opcoes} onChange={(x) => onChange(item.id, x)} />
    </label>
  );
}

function EditorTabela({ item, linhas, onChange }: { item: Extract<Item, { tipo: 'tabela' }>; linhas: Linha[]; onChange: (l: Linha[]) => void }) {
  const grid = colunasGrid(item.colunas, ' 84px');
  const mudar = (i: number, col: string, val: string) => onChange(linhas.map((l, j) => (j === i ? { ...l, [col]: val } : l)));
  const mover = (i: number, d: number) => {
    const n = [...linhas];
    const [x] = n.splice(i, 1);
    n.splice(i + d, 0, x);
    onChange(n);
  };
  return (
    <div className="doc-campo w12">
      <span className="doc-rotulo">{item.rotulo}</span>
      {item.ajuda && <span className="doc-ajuda">{item.ajuda}</span>}
      <div className="doc-tabela" role="table" aria-label={item.rotulo}>
        <div className="doc-tr doc-th" style={{ gridTemplateColumns: grid }} role="row">
          {item.colunas.map((c) => (
            <span key={c.id} role="columnheader">{c.rotulo}</span>
          ))}
          <span />
        </div>
        {linhas.map((l, i) => (
          <div key={i} className="doc-tr" style={{ gridTemplateColumns: grid }} role="row">
            {item.colunas.map((c) =>
              c.tipo === 'calc' ? (
                <span key={c.id} className="doc-calc">{c.calc?.(l) ?? ''}</span>
              ) : (
                <span key={c.id} style={c.id === item.recuoPor ? undefined : item.recuoPor && c.id === 'nome' ? { paddingLeft: nivelCodigo(l[item.recuoPor]) * 18 } : undefined}>
                  <Entrada tipo={c.tipo} rotulo={`${c.rotulo}, linha ${i + 1}`} valor={l[c.id] ?? ''} opcoes={c.opcoes} onChange={(x) => mudar(i, c.id, x)} />
                </span>
              ),
            )}
            <span className="doc-acoes">
              <button type="button" className="btn so-icone" title="Subir" aria-label="Subir linha" disabled={i === 0} onClick={() => mover(i, -1)}>
                <ArrowUp size={13} />
              </button>
              <button type="button" className="btn so-icone" title="Descer" aria-label="Descer linha" disabled={i === linhas.length - 1} onClick={() => mover(i, 1)}>
                <ArrowDown size={13} />
              </button>
              <button type="button" className="btn so-icone" title="Excluir linha" aria-label="Excluir linha" onClick={() => onChange(linhas.filter((_, j) => j !== i))}>
                <Trash2 size={13} />
              </button>
            </span>
          </div>
        ))}
      </div>
      <button type="button" className="btn peq doc-mais" onClick={() => onChange([...linhas, {}])}>
        <Plus size={14} /> Linha
      </button>
    </div>
  );
}

function EditorMatriz({ item, m, onChange }: { item: Extract<Item, { tipo: 'matriz' }>; m: Matriz; onChange: (m: Matriz) => void }) {
  const proximo = (pref: string, ids: string[]) => {
    let n = ids.length + 1;
    while (ids.includes(`${pref}${n}`)) n++;
    return `${pref}${n}`;
  };
  const grid = `minmax(220px, 2.4fr) repeat(${m.colunas.length}, minmax(92px, 1fr))${item.pesos ? ' 80px' : ''} 36px`;
  const semUmA = item.id === 'matriz' && !item.pesos ? m.linhas.filter((l) => l.nome && Object.values(l.v).filter((x) => x === 'A' || x === 'A/R').length !== 1) : [];
  return (
    <div className="doc-campo w12">
      <span className="doc-rotulo">{item.rotulo}</span>
      {item.ajuda && <span className="doc-ajuda">{item.ajuda}</span>}
      <div className="doc-tabela doc-matriz" role="table" aria-label={item.rotulo}>
        <div className="doc-tr doc-th" style={{ gridTemplateColumns: grid }} role="row">
          <span>{item.rotuloLinha}</span>
          {m.colunas.map((c) => (
            <span key={c.id} className="doc-col-matriz">
              <input aria-label={item.rotuloColuna} placeholder={item.rotuloColuna} value={c.nome} onChange={(e) => onChange({ ...m, colunas: m.colunas.map((x) => (x.id === c.id ? { ...x, nome: e.target.value } : x)) })} />
              {item.pesos && (
                <input aria-label={`Peso de ${c.nome}`} type="number" min={1} max={10} placeholder="peso" value={c.peso ?? ''} onChange={(e) => onChange({ ...m, colunas: m.colunas.map((x) => (x.id === c.id ? { ...x, peso: e.target.value } : x)) })} />
              )}
              <button type="button" className="btn so-icone" title="Excluir coluna" aria-label={`Excluir coluna ${c.nome}`} onClick={() => onChange({ colunas: m.colunas.filter((x) => x.id !== c.id), linhas: m.linhas.map((l) => ({ ...l, v: Object.fromEntries(Object.entries(l.v).filter(([k]) => k !== c.id)) })) })}>
                <Trash2 size={12} />
              </button>
            </span>
          ))}
          {item.pesos && <span className="direita">Total</span>}
          <span />
        </div>
        {m.linhas.map((l) => (
          <div key={l.id} className="doc-tr" style={{ gridTemplateColumns: grid }} role="row">
            <span>
              <input aria-label={item.rotuloLinha} value={l.nome} onChange={(e) => onChange({ ...m, linhas: m.linhas.map((x) => (x.id === l.id ? { ...x, nome: e.target.value } : x)) })} />
            </span>
            {m.colunas.map((c) => (
              <span key={c.id}>
                <select aria-label={`${l.nome} x ${c.nome}`} value={l.v[c.id] ?? ''} onChange={(e) => onChange({ ...m, linhas: m.linhas.map((x) => (x.id === l.id ? { ...x, v: { ...x.v, [c.id]: e.target.value } } : x)) })}>
                  <option value="" />
                  {item.valores.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </span>
            ))}
            {item.pesos && <span className="doc-calc direita">{totalMatriz(m, l.id)}</span>}
            <span className="doc-acoes">
              <button type="button" className="btn so-icone" title="Excluir linha" aria-label="Excluir linha" onClick={() => onChange({ ...m, linhas: m.linhas.filter((x) => x.id !== l.id) })}>
                <Trash2 size={13} />
              </button>
            </span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn peq doc-mais" onClick={() => onChange({ ...m, linhas: [...m.linhas, { id: proximo('l', m.linhas.map((x) => x.id)), nome: '', v: {} }] })}>
          <Plus size={14} /> {item.rotuloLinha.split(' ')[0]}
        </button>
        <button type="button" className="btn peq doc-mais" onClick={() => onChange({ ...m, colunas: [...m.colunas, { id: proximo('c', m.colunas.map((x) => x.id)), nome: '', ...(item.pesos ? { peso: '5' } : {}) }] })}>
          <Plus size={14} /> {item.rotuloColuna.split(' ')[0]}
        </button>
      </div>
      {semUmA.length > 0 && <span className="doc-aviso">Cada atividade deve ter um único A. Confira: {semUmA.map((l) => l.nome).join(', ')}.</span>}
    </div>
  );
}

// ---------- leitura (impressão e versões anteriores) ----------

export function LeituraItem({ item, dados }: { item: Item; dados: DadosDocumento }) {
  const v = dados[item.id];
  if (item.tipo === 'tabela') {
    const linhas = ((v as Linha[] | undefined) ?? []).filter((l) => Object.values(l).some(Boolean));
    return (
      <div className="doc-campo w12">
        <span className="doc-rotulo">{item.rotulo}</span>
        {linhas.length ? (
          <table className="doc-tabela-leitura">
            <colgroup>
              {item.colunas.map((c) => (
                <col key={c.id} style={{ width: `${((c.peso ?? 1) / item.colunas.reduce((a, x) => a + (x.peso ?? 1), 0)) * 100}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {item.colunas.map((c) => (
                  <th key={c.id}>{c.rotulo}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l, i) => (
                <tr key={i}>
                  {item.colunas.map((c) => (
                    <td key={c.id} style={item.recuoPor && c.id === 'nome' ? { paddingLeft: 6 + nivelCodigo(l[item.recuoPor]) * 18, fontWeight: nivelCodigo(l[item.recuoPor]) === 0 ? 600 : undefined } : undefined}>
                      {c.tipo === 'calc' ? c.calc?.(l) ?? '' : textoValor(c.tipo, l[c.id])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="doc-vazio">—</p>
        )}
      </div>
    );
  }
  if (item.tipo === 'matriz') {
    const m = (v as Matriz | undefined) ?? { colunas: [], linhas: [] };
    return (
      <div className="doc-campo w12">
        <span className="doc-rotulo">{item.rotulo}</span>
        <table className="doc-tabela-leitura matriz">
          <thead>
            <tr>
              <th>{item.rotuloLinha}</th>
              {m.colunas.map((c) => (
                <th key={c.id} className="centro">
                  {c.nome}
                  {item.pesos && <small> peso {c.peso}</small>}
                </th>
              ))}
              {item.pesos && <th className="centro">Total</th>}
            </tr>
          </thead>
          <tbody>
            {[...m.linhas]
              .filter((l) => l.nome)
              .sort((a, b) => (item.pesos ? totalMatriz(m, b.id) - totalMatriz(m, a.id) : 0))
              .map((l) => (
                <tr key={l.id}>
                  <td>{l.nome}</td>
                  {m.colunas.map((c) => (
                    <td key={c.id} className="centro">{l.v[c.id] ?? ''}</td>
                  ))}
                  {item.pesos && <td className="centro"><b>{totalMatriz(m, l.id)}</b></td>}
                </tr>
              ))}
          </tbody>
        </table>
        {item.pesos && <span className="doc-ajuda">Ordenado pelo total, do maior para o menor.</span>}
      </div>
    );
  }
  if (item.tipo === 'ishikawa') return <div className="doc-campo w12"><DiagramaIshikawa efeito={String(dados.efeito ?? '')} causas={(v as Record<string, string>) ?? {}} /></div>;
  return (
    <div className={`doc-campo w${item.largura ?? 12}`}>
      <span className="doc-rotulo">{item.rotulo}</span>
      <p className="doc-texto">{textoValor(item.tipo, v) || '—'}</p>
    </div>
  );
}
