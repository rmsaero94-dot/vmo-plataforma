import { ehHora, formatarHoras, lerValorKpi, textoValorKpi } from '../../domain/horas';
import { gerarId } from '../../domain/id';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Base } from '../../data/useBase';
import type { Agregacao, Kpi } from '../../domain/types';
import { formatarData } from '../../domain/rules';
import { Modal } from '../../ui/componentes';

export const AGREGACAO: Record<Agregacao, string> = { soma: 'Soma (acumulado)', media: 'Média', ultimo: 'Último valor' };

export function formatarValor(v: number | undefined, unidade: string): string {
  if (v === undefined || Number.isNaN(v)) return '—';
  if (ehHora(unidade)) return formatarHoras(v);
  if (unidade === 'R$') return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const n = v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return unidade === '%' ? `${n}%` : unidade ? `${n} ${unidade}` : n;
}

interface Props {
  base: Base;
  kpis: Kpi[];
  /** Código do projeto para numerar (VET-01-K3). Vazio no cadastro de projeto novo. */
  codigoProjeto?: string;
  inicioPadrao?: string;
  somenteLeitura?: boolean;
  onSalvar: (k: Kpi) => void;
  onExcluir: (k: Kpi) => void;
}

export function EditorKpis({ base, kpis, codigoProjeto, inicioPadrao, somenteLeitura, onSalvar, onExcluir }: Props) {
  const [editando, setEditando] = useState<Kpi | null>(null);
  const tipos = base.lista('tipoKpi').filter((t) => t.ativo);
  const ordenados = [...kpis].sort((a, b) => a.ordem - b.ordem);

  const novo = () => {
    const n = kpis.reduce((m, k) => Math.max(m, Number(/-K(\d+)$/.exec(k.codigo)?.[1] ?? k.ordem)), 0) + 1;
    setEditando({
      id: gerarId(), projetoId: '', codigo: codigoProjeto ? `${codigoProjeto}-K${n}` : `K${n}`,
      nome: '', tipoId: tipos.find((t) => t.nome === 'Y operacional')?.id, unidade: '', sentido: 'maior', agregacao: 'media', ordem: n,
    });
  };

  return (
    <>
      <div className="card" style={{ boxShadow: 'none' }}>
        <div className="tabela-wrap">
          <table className="tabela">
            <thead>
              <tr>
                <th>Código</th>
                <th>KPI</th>
                <th>Tipo</th>
                <th>Unidade</th>
                <th>Sentido</th>
                <th className="direita">Linha de base</th>
                <th className="direita">Mínimo</th>
                <th className="direita">Meta</th>
                <th className="direita">Superação</th>
                <th>Consolida por</th>
                <th>Medição a partir de</th>
                {!somenteLeitura && <th />}
              </tr>
            </thead>
            <tbody>
              {ordenados.map((k) => (
                <tr key={k.id}>
                  <td className="codigo">{k.codigo}</td>
                  <td className="quebra">
                    {k.nome}
                    {k.formaMedicao && <div className="fraco" style={{ fontSize: 12 }}>{k.formaMedicao}</div>}
                  </td>
                  <td>{base.lookups.find((l) => l.id === k.tipoId)?.nome}</td>
                  <td>{k.unidade || '—'}</td>
                  <td>
                    <span className="tag">
                      {k.sentido === 'maior' ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
                      {k.sentido === 'maior' ? 'Maior, melhor' : 'Menor, melhor'}
                    </span>
                  </td>
                  <td className="direita num">{formatarValor(k.linhaBase, k.unidade)}</td>
                  <td className="direita num">{formatarValor(k.minimo, k.unidade)}</td>
                  <td className="direita num">{formatarValor(k.meta, k.unidade)}</td>
                  <td className="direita num">{formatarValor(k.superacao, k.unidade)}</td>
                  <td>{AGREGACAO[k.agregacao]}</td>
                  <td className="num">{k.inicioMedicao ? formatarData(k.inicioMedicao) : <span className="fraco">Padrão{inicioPadrao ? ` (${formatarData(inicioPadrao)})` : ''}</span>}</td>
                  {!somenteLeitura && (
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn so-icone" aria-label="Editar KPI" onClick={() => setEditando(k)}>
                        <Pencil size={14} />
                      </button>{' '}
                      <button className="btn so-icone" aria-label="Excluir KPI" onClick={() => onExcluir(k)}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {!ordenados.length && (
                <tr>
                  <td colSpan={10} className="vazio">
                    Nenhum KPI. Os KPIs medem os benefícios do projeto.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!somenteLeitura && (
          <div className="card-rodape" style={{ justifyContent: 'flex-start' }}>
            <button type="button" className="btn peq" onClick={novo}>
              <Plus size={14} /> Adicionar KPI
            </button>
          </div>
        )}
      </div>
      {editando && <FormKpi base={base} kpi={editando} onFechar={() => setEditando(null)} onSalvar={(k) => (onSalvar(k), setEditando(null))} />}
    </>
  );
}

function FormKpi({ base, kpi, onFechar, onSalvar }: { base: Base; kpi: Kpi; onFechar: () => void; onSalvar: (k: Kpi) => void }) {
  const [k, setK] = useState(kpi);
  const [erro, setErro] = useState('');
  const [erroFaixa, setErroFaixa] = useState('');
  const set = <C extends keyof Kpi>(c: C, v: Kpi[C]) => setK({ ...k, [c]: v });
  const numero = (s: string) => lerValorKpi(s, k.unidade);
  const tipos = base.lista('tipoKpi').filter((t) => t.ativo || t.id === k.tipoId);
  const tipo = base.lookups.find((l) => l.id === k.tipoId);

  const salvar = () => {
    if (!k.nome.trim()) return setErro('Informe o nome do KPI.');
    const faixas = [k.minimo, k.meta, k.superacao].filter((v): v is number => v !== undefined && !Number.isNaN(v));
    const ordenada = faixas.every((v, i) => i === 0 || (k.sentido === 'maior' ? v >= faixas[i - 1] : v <= faixas[i - 1]));
    if (!ordenada) return setErroFaixa(k.sentido === 'maior' ? 'Maior é melhor: mínimo ≤ meta ≤ superação.' : 'Menor é melhor: mínimo ≥ meta ≥ superação.');
    if ((k.minimo !== undefined || k.superacao !== undefined) && k.meta === undefined) return setErroFaixa('Informe a meta.');
    onSalvar({ ...k, nome: k.nome.trim() });
  };

  return (
    <Modal
      titulo={`KPI ${k.codigo}`}
      onFechar={onFechar}
      rodape={
        <>
          <button className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn prim" onClick={salvar}>
            Salvar KPI
          </button>
        </>
      }
    >
      <div className="form">
        <label className="campo w8">
          <span>Nome do KPI</span>
          <input value={k.nome} onChange={(e) => set('nome', e.target.value)} autoFocus />
          {erro && <small className="erro">{erro}</small>}
        </label>
        <label className="campo">
          <span>Tipo</span>
          <select
            value={k.tipoId ?? ''}
            onChange={(e) => {
              const t = base.lookups.find((l) => l.id === e.target.value);
              setK({ ...k, tipoId: e.target.value || undefined, ...(t?.financeiro ? { unidade: 'R$', agregacao: 'soma', sentido: 'maior' } : {}) });
            }}
          >
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Unidade de medida</span>
          <input list="unidades-kpi" value={k.unidade} onChange={(e) => set('unidade', e.target.value)} placeholder="%, R$, h (00:00), t/h, dias…" />
          <datalist id="unidades-kpi">
            {['%', 'R$', 'h', 'dias', 't', 't/h', 'm³', 'un', 'veículos/h'].map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </label>
        <label className="campo">
          <span>Sentido</span>
          <select value={k.sentido} onChange={(e) => set('sentido', e.target.value as Kpi['sentido'])}>
            <option value="maior">Maior é melhor</option>
            <option value="menor">Menor é melhor</option>
          </select>
        </label>
        <label className="campo">
          <span>Como consolida no período</span>
          <select value={k.agregacao} onChange={(e) => set('agregacao', e.target.value as Agregacao)}>
            {Object.entries(AGREGACAO).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Linha de base</span>
          <input inputMode="decimal" defaultValue={textoValorKpi(k.linhaBase, k.unidade)} onChange={(e) => set('linhaBase', numero(e.target.value))} disabled={!!tipo?.financeiro} placeholder={tipo?.financeiro ? 'Ganho parte de zero' : ''} />
        </label>
        <label className="campo">
          <span>Mínimo</span>
          <input inputMode="decimal" defaultValue={textoValorKpi(k.minimo, k.unidade)} onChange={(e) => (set('minimo', numero(e.target.value)), setErroFaixa(''))} placeholder="Aceitável (amarelo)" />
        </label>
        <label className="campo">
          <span>Meta</span>
          <input inputMode="decimal" defaultValue={textoValorKpi(k.meta, k.unidade)} onChange={(e) => (set('meta', numero(e.target.value)), setErroFaixa(''))} placeholder={tipo?.financeiro ? 'Ganho em 12 meses' : ''} />
          {erroFaixa && <small className="erro">{erroFaixa}</small>}
        </label>
        <label className="campo">
          <span>Superação</span>
          <input inputMode="decimal" defaultValue={textoValorKpi(k.superacao, k.unidade)} onChange={(e) => (set('superacao', numero(e.target.value)), setErroFaixa(''))} placeholder="Desafio" />
        </label>
        <label className="campo">
          <span>Responsável pela medição</span>
          <select value={k.responsavelId ?? ''} onChange={(e) => set('responsavelId', e.target.value || undefined)}>
            <option value="">—</option>
            {base.pessoas.filter((p) => p.ativo).map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Início da medição (12 meses)</span>
          <input type="date" value={k.inicioMedicao ?? ''} onChange={(e) => set('inicioMedicao', e.target.value || undefined)} />
        </label>
        <label className="campo w12">
          <span>Como é medido (fonte, fórmula, frequência)</span>
          <textarea value={k.formaMedicao ?? ''} onChange={(e) => set('formaMedicao', e.target.value)} style={{ minHeight: 64 }} />
        </label>
      </div>
    </Modal>
  );
}
