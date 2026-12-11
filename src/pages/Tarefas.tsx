// Quadro de tarefas por responsável (todos os projetos aprovados): linhas = pessoas, colunas = status.
// O responsável e quem edita o projeto podem marcar início e fim real direto no cartão.
import { useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, Play } from 'lucide-react';
import { useBase } from '../data/useBase';
import { salvar, useTabela } from '../data/store';
import { useSessao } from '../session/sessao';
import { pode } from '../domain/permissoes';
import { formatarData, hoje, nomePessoa } from '../domain/rules';
import { aplicarDatasReais, ROTULO_STATUS_TAREFA, statusTarefa, type StatusTarefa } from '../domain/tarefas';
import type { Tarefa } from '../domain/types';
import { Carregando } from '../ui/componentes';

const COLUNAS: StatusTarefa[] = ['nao_iniciada', 'em_andamento', 'atrasada', 'concluida'];

export function Tarefas() {
  const base = useBase();
  const todas = useTabela<Tarefa>('tarefas');
  const { usuario } = useSessao();
  const [pessoa, setPessoa] = useState<string>(() => (usuario && usuario.perfil !== 'gestor' ? usuario.id : ''));
  const [programa, setPrograma] = useState('');
  const [dias, setDias] = useState(30);
  if (!base || !todas || !usuario) return <Carregando />;
  const hj = hoje();
  const corte = new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10);
  const projetos = new Map(base.projetos.filter((p) => p.aprovacao === 'aprovado' && ['ativo', 'backlog'].includes(base.categoria(p) ?? '')).map((p) => [p.id, p]));

  const tarefas = todas
    .filter((t) => projetos.has(t.projetoId) && t.situacao !== 'cancelada')
    .filter((t) => !programa || projetos.get(t.projetoId)!.programaId === programa)
    .filter((t) => !pessoa || t.responsavelId === pessoa)
    .map((t) => ({ t, st: statusTarefa(t, hj) }))
    // Concluídas: só as recentes, para o quadro não crescer sem fim.
    .filter(({ t, st }) => !(st === 'concluida' || st === 'concluida_atraso') || (t.fimReal ?? t.concluidaEm ?? t.fim) >= corte)
    .map(({ t, st }) => ({ t, st: (st === 'concluida_atraso' ? 'concluida' : st) as StatusTarefa, atrasoConcluida: st === 'concluida_atraso' }));

  const responsaveis = [...new Set(tarefas.map((x) => x.t.responsavelId ?? ''))].sort((a, b) => nomePessoa(base.pessoas, a).localeCompare(nomePessoa(base.pessoas, b)));
  const pessoasFiltro = base.pessoas.filter((p) => p.ativo && p.perfil !== 'sponsor');
  const podeMexer = (t: Tarefa) => t.responsavelId === usuario.id || pode.editarProjeto(usuario, projetos.get(t.projetoId)!);
  const marcar = (t: Tarefa, m: Partial<Tarefa>) => salvar('tarefas', aplicarDatasReais({ ...t, ...m }), usuario.id);

  return (
    <div className="pagina">
      <div className="cabecalho">
        <h1>Tarefas</h1>
      </div>
      <div className="filtros" style={{ marginBottom: 16 }}>
        <select aria-label="Responsável" value={pessoa} onChange={(e) => setPessoa(e.target.value)}>
          <option value="">Todos os responsáveis</option>
          {pessoasFiltro.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
        <select aria-label="Programa" value={programa} onChange={(e) => setPrograma(e.target.value)}>
          <option value="">Todos os programas</option>
          {base.programas.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nome}
            </option>
          ))}
        </select>
        <select aria-label="Concluídas desde" value={dias} onChange={(e) => setDias(Number(e.target.value))}>
          <option value={7}>Concluídas nos últimos 7 dias</option>
          <option value={30}>Concluídas nos últimos 30 dias</option>
          <option value={90}>Concluídas nos últimos 90 dias</option>
        </select>
        <span className="fraco" style={{ fontSize: 13 }}>{tarefas.length} tarefas</span>
      </div>

      <div className="quadro">
        <div className="quadro-linha quadro-cab">
          <span />
          {COLUNAS.map((c) => (
            <span key={c} className={`quadro-col-titulo ${c}`}>
              {ROTULO_STATUS_TAREFA[c]} <b>{tarefas.filter((x) => x.st === c).length}</b>
            </span>
          ))}
        </div>
        {responsaveis.map((r) => (
          <div key={r || 'sem'} className="quadro-linha">
            <div className="quadro-pessoa">
              <b>{r ? nomePessoa(base.pessoas, r) : 'Sem responsável'}</b>
              <span className="fraco">{tarefas.filter((x) => (x.t.responsavelId ?? '') === r).length} tarefas</span>
            </div>
            {COLUNAS.map((c) => (
              <div key={c} className={`quadro-celula ${c}`}>
                {tarefas
                  .filter((x) => (x.t.responsavelId ?? '') === r && x.st === c)
                  .sort((a, b) => a.t.fim.localeCompare(b.t.fim))
                  .map(({ t, atrasoConcluida }) => {
                    const p = projetos.get(t.projetoId)!;
                    return (
                      <article key={t.id} className="cartao-tarefa">
                        <Link to={`/projeto/${p.id}?aba=cronograma`} className="cartao-projeto" title={p.nome}>
                          {p.codigo}
                        </Link>
                        <div className="cartao-nome">{t.marco ? `◆ ${t.nome}` : t.nome}</div>
                        <div className="cartao-datas">
                          {c === 'concluida' ? `Concluída ${formatarData(t.fimReal ?? t.concluidaEm)}${atrasoConcluida ? ' · com atraso' : ''}` : `Fim ${formatarData(t.fim)}`}
                        </div>
                        {podeMexer(t) && c !== 'concluida' && (
                          <div className="cartao-acoes">
                            {!t.inicioReal && (
                              <button className="btn peq" onClick={() => marcar(t, { inicioReal: hj })} title="Marcar início real hoje">
                                <Play size={13} /> Iniciar
                              </button>
                            )}
                            <button className="btn peq" onClick={() => marcar(t, { fimReal: hj, inicioReal: t.inicioReal ?? (hj < t.inicio ? hj : t.inicio) })} title="Marcar fim real hoje">
                              <CheckCircle2 size={13} /> Concluir
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
              </div>
            ))}
          </div>
        ))}
        {!responsaveis.length && <div className="card vazio">Nenhuma tarefa com esses filtros.</div>}
      </div>
    </div>
  );
}
