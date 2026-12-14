import { useState } from 'react';
import { ClipboardCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Base } from '../../data/useBase';
import type { Indicadores } from '../../data/useIndicadores';
import { useSessao } from '../../session/sessao';
import { excluir, novoId, salvar } from '../../data/store';
import { pode } from '../../domain/permissoes';
import { formatarData, hoje, nomePessoa } from '../../domain/rules';
import { abertos, criticidade, diasSemStatus, rascunhoStatus, SITUACAO_PONTO, TAG_CRITICIDADE, TIPO_PONTO, ultimoStatus, type Criticidade } from '../../domain/status';
import type { PontoAtencao, Projeto, SituacaoPonto, StatusSemanal, TipoPonto } from '../../domain/types';
import { avisar, Farol, Modal } from '../../ui/componentes';

const NIVEL = ['', 'Baixa', 'Média', 'Alta'];

/** Status semanal do líder e pontos de atenção do projeto (riscos, issues e decisões pendentes). */
export function AbaStatus({ base, ind, projeto }: { base: Base; ind: Indicadores; projeto: Projeto }) {
  const { usuario } = useSessao();
  const editor = pode.editarProjeto(usuario, projeto);
  const ref = hoje();
  const status = ind.statusSemanais.filter((s) => s.projetoId === projeto.id).sort((a, b) => b.data.localeCompare(a.data));
  const ultimo = ultimoStatus(status);
  const dias = diasSemStatus(status, projeto.inicioPlanejado, ref);
  const limite = ind.parametro('status.diasCorte', 7);
  const [novoStatus, setNovoStatus] = useState<StatusSemanal | null>(null);
  const [verTodos, setVerTodos] = useState(false);

  const registrar = () =>
    usuario &&
    setNovoStatus(
      rascunhoStatus(ultimo, { id: novoId(), projetoId: projeto.id, data: ref, farol: base.farol(projeto), avanco: ind.resumo(projeto).avancoReal, autorId: usuario.id }),
    );

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card">
        <div className="card-topo">
          <h2>Status semanal</h2>
          {ultimo ? (
            <span className={`tag ${dias > limite ? 'alerta' : ''}`} style={{ marginLeft: 8 }}>
              {dias === 0 ? 'Registrado hoje' : `Último há ${dias} dia(s)`}
            </span>
          ) : (
            <span className="tag alerta" style={{ marginLeft: 8 }}>
              Nenhum status registrado
            </span>
          )}
          {editor && (
            <button className="btn prim" style={{ marginLeft: 'auto' }} onClick={registrar}>
              <ClipboardCheck size={15} /> Registrar status
            </button>
          )}
        </div>
        <div className="card-corpo" style={{ display: 'grid', gap: 12 }}>
          {!status.length && <div className="vazio">O líder registra aqui, toda semana, o que foi feito, os próximos passos e os pontos de atenção. O farol vem da régua de prazo.</div>}
          {(verTodos ? status : status.slice(0, 1)).map((s) => (
            <CartaoStatus key={s.id} base={base} s={s} podeExcluir={!!usuario && (usuario.perfil === 'gestor' || usuario.id === s.autorId)} />
          ))}
          {status.length > 1 && (
            <button className="btn-link" onClick={() => setVerTodos(!verTodos)} style={{ justifySelf: 'start' }}>
              {verTodos ? 'Mostrar só o último' : `Ver histórico (${status.length} registros)`}
            </button>
          )}
        </div>
      </div>

      <Pontos base={base} ind={ind} projeto={projeto} editor={editor} />

      {novoStatus && <FormStatus status={novoStatus} onFechar={() => setNovoStatus(null)} />}
    </div>
  );
}

function CartaoStatus({ base, s, podeExcluir }: { base: Base; s: StatusSemanal; podeExcluir: boolean }) {
  const { usuario } = useSessao();
  return (
    <div className="status-semanal">
      <div className="status-cab">
        <Farol valor={s.farol} rotulo />
        <span className="fraco num">
          {formatarData(s.data)} · {nomePessoa(base.pessoas, s.autorId)} · avanço {Math.round(s.avanco * 100)}%
        </span>
        {podeExcluir && (
          <button className="btn so-icone" style={{ marginLeft: 'auto' }} aria-label="Excluir status" onClick={() => usuario && excluir('statusSemanais', s.id, usuario.id).then(() => avisar('Status excluído'))}>
            <Trash2 size={15} strokeWidth={1.6} />
          </button>
        )}
      </div>
      <div className="status-colunas">
        <div>
          <div className="rotulo">Realizado</div>
          <div className="texto-livre">{s.realizado || '—'}</div>
        </div>
        <div>
          <div className="rotulo">Próximos passos</div>
          <div className="texto-livre">{s.proximos || '—'}</div>
        </div>
        <div>
          <div className="rotulo">Pontos de atenção</div>
          <div className="texto-livre">{s.atencao || '—'}</div>
        </div>
      </div>
    </div>
  );
}

function FormStatus({ status, onFechar }: { status: StatusSemanal; onFechar: () => void }) {
  const { usuario } = useSessao();
  const [s, setS] = useState(status);
  const set = (m: Partial<StatusSemanal>) => setS({ ...s, ...m });
  const gravar = async () => {
    if (!usuario) return;
    await salvar('statusSemanais', { ...s, atencao: s.atencao?.trim() || undefined }, usuario.id, 'criar', `Status ${formatarData(s.data)}`);
    avisar('Status registrado');
    onFechar();
  };
  return (
    <Modal
      titulo="Registrar status semanal"
      onFechar={onFechar}
      rodape={
        <>
          <button className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn prim" disabled={!s.realizado.trim() && !s.proximos.trim()} onClick={gravar}>
            Salvar
          </button>
        </>
      }
    >
      <div className="form">
        <div className="campo w12" style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Farol valor={s.farol} rotulo />
          <span className="fraco">Farol pela régua de prazo · avanço real {Math.round(s.avanco * 100)}%</span>
        </div>
        <label className="campo w12">
          <span>Realizado na semana</span>
          <textarea value={s.realizado} onChange={(e) => set({ realizado: e.target.value })} autoFocus style={{ minHeight: 90 }} />
        </label>
        <label className="campo w12">
          <span>Próximos passos</span>
          <textarea value={s.proximos} onChange={(e) => set({ proximos: e.target.value })} style={{ minHeight: 90 }} />
        </label>
        <label className="campo w12">
          <span>Pontos de atenção</span>
          <textarea value={s.atencao ?? ''} onChange={(e) => set({ atencao: e.target.value })} placeholder="Opcional. Riscos e problemas com dono e prazo vão na lista abaixo do status." />
        </label>
      </div>
    </Modal>
  );
}

function Pontos({ base, ind, projeto, editor }: { base: Base; ind: Indicadores; projeto: Projeto; editor: boolean }) {
  const { usuario } = useSessao();
  const ref = hoje();
  const [filtro, setFiltro] = useState<'abertos' | 'todos'>('abertos');
  const [editando, setEditando] = useState<PontoAtencao | null>(null);
  const todos = ind.riscos.filter((r) => r.projetoId === projeto.id);
  const ordem: Record<Criticidade, number> = { alta: 0, media: 1, baixa: 2 };
  const lista = (filtro === 'abertos' ? abertos(todos) : todos).sort(
    (a, b) => Number(a.situacao === 'fechado') - Number(b.situacao === 'fechado') || ordem[criticidade(a, ref)] - ordem[criticidade(b, ref)] || (a.prazo ?? '9').localeCompare(b.prazo ?? '9'),
  );
  const novo = (tipo: TipoPonto) =>
    setEditando({ id: novoId(), projetoId: projeto.id, tipo, titulo: '', situacao: 'aberto', escalonar: false, criadoEm: new Date().toISOString(), donoId: projeto.liderId, probabilidade: tipo === 'risco' ? 2 : undefined, impacto: tipo === 'decisao' ? undefined : 2 });

  return (
    <div className="card tabela-wrap">
      <div className="card-topo">
        <h2>Riscos, problemas e decisões</h2>
        <div className="segmentado" style={{ marginLeft: 8 }}>
          <button className={filtro === 'abertos' ? 'ativa' : ''} onClick={() => setFiltro('abertos')}>
            Abertos ({abertos(todos).length})
          </button>
          <button className={filtro === 'todos' ? 'ativa' : ''} onClick={() => setFiltro('todos')}>
            Todos ({todos.length})
          </button>
        </div>
        {editor && (
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button className="btn" onClick={() => novo('decisao')}>
              <Plus size={15} /> Decisão
            </button>
            <button className="btn" onClick={() => novo('issue')}>
              <Plus size={15} /> Problema
            </button>
            <button className="btn prim" onClick={() => novo('risco')}>
              <Plus size={15} /> Risco
            </button>
          </span>
        )}
      </div>
      <table className="tabela compacta">
        <thead>
          <tr>
            <th>Tipo</th>
            <th>Descrição</th>
            <th>Criticidade</th>
            <th>Dono</th>
            <th>Prazo</th>
            <th>Situação</th>
            <th>Comitê</th>
            {editor && <th />}
          </tr>
        </thead>
        <tbody>
          {lista.map((r) => {
            const [rot, cls] = TAG_CRITICIDADE[criticidade(r, ref)];
            const vencido = r.situacao !== 'fechado' && r.prazo && r.prazo < ref;
            return (
              <tr key={r.id} className={r.situacao === 'fechado' ? 'apagada' : ''}>
                <td>{TIPO_PONTO[r.tipo]}</td>
                <td className="quebra">
                  <b>{r.titulo}</b>
                  {r.resposta && <div className="fraco" style={{ fontSize: 12 }}>{r.resposta}</div>}
                </td>
                <td>
                  <span className={`tag ${cls}`}>{rot}</span>
                </td>
                <td>{nomePessoa(base.pessoas, r.donoId) || '—'}</td>
                <td className="num" style={vencido ? { color: 'var(--bad-txt)', fontWeight: 600 } : undefined}>
                  {formatarData(r.prazo) || '—'}
                </td>
                <td>{SITUACAO_PONTO[r.situacao]}</td>
                <td>{r.escalonar ? <span className="tag escura">Escalonado</span> : ''}</td>
                {editor && (
                  <td style={{ whiteSpace: 'nowrap', width: 80 }}>
                    <button className="btn so-icone" aria-label="Editar ponto" onClick={() => setEditando(r)}>
                      <Pencil size={15} strokeWidth={1.6} />
                    </button>
                    <button className="btn so-icone" aria-label="Excluir ponto" onClick={() => usuario && excluir('riscos', r.id, usuario.id).then(() => avisar('Excluído'))}>
                      <Trash2 size={15} strokeWidth={1.6} />
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
          {!lista.length && (
            <tr>
              <td colSpan={8} className="vazio">
                {filtro === 'abertos' ? 'Nenhum risco, problema ou decisão em aberto.' : 'Nada registrado.'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {editando && <FormPonto base={base} ponto={editando} novo={!todos.some((t) => t.id === editando.id)} onFechar={() => setEditando(null)} />}
    </div>
  );
}

function FormPonto({ base, ponto, novo, onFechar }: { base: Base; ponto: PontoAtencao; novo: boolean; onFechar: () => void }) {
  const { usuario } = useSessao();
  const [r, setR] = useState(ponto);
  const set = (m: Partial<PontoAtencao>) => setR({ ...r, ...m });
  const pessoas = base.pessoas.filter((p) => p.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
  const gravar = async () => {
    if (!usuario) return;
    const fechando = r.situacao === 'fechado' && ponto.situacao !== 'fechado';
    await salvar('riscos', { ...r, titulo: r.titulo.trim(), fechadoEm: r.situacao === 'fechado' ? (fechando ? hoje() : r.fechadoEm) : undefined }, usuario.id, novo ? 'criar' : 'alterar', `${TIPO_PONTO[r.tipo]}: ${r.titulo}`);
    avisar('Salvo');
    onFechar();
  };
  const nivel = (campo: 'probabilidade' | 'impacto', rotulo: string) => (
    <label className="campo w3">
      <span>{rotulo}</span>
      <select value={r[campo] ?? 2} onChange={(e) => set({ [campo]: Number(e.target.value) as 1 | 2 | 3 })}>
        {[1, 2, 3].map((n) => (
          <option key={n} value={n}>
            {NIVEL[n]}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Modal
      titulo={`${novo ? 'Novo' : 'Editar'}: ${TIPO_PONTO[r.tipo].toLowerCase()}`}
      onFechar={onFechar}
      rodape={
        <>
          <button className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn prim" disabled={!r.titulo.trim()} onClick={gravar}>
            Salvar
          </button>
        </>
      }
    >
      <div className="form">
        <label className="campo w12">
          <span>{r.tipo === 'decisao' ? 'Decisão necessária' : r.tipo === 'issue' ? 'Problema' : 'Risco'}</span>
          <input value={r.titulo} onChange={(e) => set({ titulo: e.target.value })} autoFocus />
        </label>
        <label className="campo w12">
          <span>Descrição</span>
          <textarea value={r.descricao ?? ''} onChange={(e) => set({ descricao: e.target.value || undefined })} />
        </label>
        {r.tipo === 'risco' && nivel('probabilidade', 'Probabilidade')}
        {r.tipo !== 'decisao' && nivel('impacto', 'Impacto')}
        <label className="campo w3">
          <span>Dono</span>
          <select value={r.donoId ?? ''} onChange={(e) => set({ donoId: e.target.value || undefined })}>
            <option value="">—</option>
            {pessoas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo w3">
          <span>Prazo</span>
          <input type="date" value={r.prazo ?? ''} onChange={(e) => set({ prazo: e.target.value || undefined })} />
        </label>
        <label className="campo w12">
          <span>{r.tipo === 'risco' ? 'Plano de resposta' : r.tipo === 'issue' ? 'Ação corretiva' : 'Decisão tomada'}</span>
          <textarea value={r.resposta ?? ''} onChange={(e) => set({ resposta: e.target.value || undefined })} />
        </label>
        <label className="campo w3">
          <span>Situação</span>
          <select value={r.situacao} onChange={(e) => set({ situacao: e.target.value as SituacaoPonto })}>
            {(Object.keys(SITUACAO_PONTO) as SituacaoPonto[]).map((s) => (
              <option key={s} value={s}>
                {SITUACAO_PONTO[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="campo w9" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'end' }}>
          <input type="checkbox" checked={r.escalonar} onChange={(e) => set({ escalonar: e.target.checked })} style={{ width: 'auto' }} />
          Escalonar ao Comitê (aparece nas pendências do gestor)
        </label>
      </div>
    </Modal>
  );
}
