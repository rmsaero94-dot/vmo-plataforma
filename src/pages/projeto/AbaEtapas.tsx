import { useState } from 'react';
import type { Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { decidirEtapa, enviarEtapa, regenerarEtapas } from '../../data/acoes';
import { salvar } from '../../data/store';
import { pode } from '../../domain/permissoes';
import { formatarData, hoje } from '../../domain/rules';
import type { EtapaProjeto, Projeto, SituacaoEtapa } from '../../domain/types';
import { avisar, Modal } from '../../ui/componentes';

const SITUACAO: Record<SituacaoEtapa, string> = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  aguardando_aprovacao: 'Aguardando aprovação',
  aprovada: 'Aprovada',
  devolvida: 'Devolvida',
};
const CLASSE: Partial<Record<SituacaoEtapa, string>> = { aprovada: 'ok', aguardando_aprovacao: 'alerta', devolvida: 'erro' };

export function AbaEtapas({ base, projeto }: { base: Base; projeto: Projeto }) {
  const { usuario } = useSessao();
  const etapas = base.etapasDe(projeto);
  const [acao, setAcao] = useState<{ ep: EtapaProjeto; tipo: 'enviar' | 'devolver' } | null>(null);
  const [comentario, setComentario] = useState('');
  const editor = pode.editarProjeto(usuario, projeto);
  const gestor = pode.aprovar(usuario);
  const ehLider = usuario?.id === projeto.liderId;
  const nenhumaAprovada = !etapas.some((e) => e.situacao === 'aprovada');
  const hj = hoje();

  if (!etapas.length) {
    return (
      <div className="card vazio">
        Sem etapas. Defina programa e datas planejadas na ficha.
        {gestor && projeto.programaId && (
          <div style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => regenerarEtapas(projeto)}>
              Gerar etapas
            </button>
          </div>
        )}
      </div>
    );
  }

  const alterarData = (ep: EtapaProjeto, campo: 'inicioPlanejado' | 'fimPlanejado', v: string) => {
    if (usuario) salvar('etapasProjeto', { ...ep, [campo]: v || undefined }, usuario.id);
  };

  const confirmar = async () => {
    if (!acao || !usuario) return;
    if (acao.tipo === 'enviar') await enviarEtapa(acao.ep, usuario, comentario.trim() || undefined);
    else await decidirEtapa(acao.ep, usuario, false, comentario.trim());
    avisar(acao.tipo === 'enviar' ? 'Etapa enviada para aprovação' : 'Etapa devolvida ao líder');
    setAcao(null);
    setComentario('');
  };

  return (
    <>
      <div className="etapas" style={{ marginBottom: 16 }}>
        {etapas.map((ep) => {
          const atual = ep.etapaId === projeto.etapaAtualId && ep.situacao !== 'aprovada';
          return (
            <div key={ep.id} className={`etapa ${ep.situacao} ${atual ? 'atual' : ''}`}>
              <div className="cod">{ep.etapa.codigo}</div>
              <div className="nome">{ep.etapa.nome}</div>
              <div className="data">{formatarData(ep.fimReal ?? ep.fimPlanejado)}</div>
            </div>
          );
        })}
      </div>

      <div className="card tabela-wrap">
        <div className="card-topo">
          <h2>Etapas e gates</h2>
          {gestor && nenhumaAprovada && (
            <button className="btn" style={{ marginLeft: 'auto' }} onClick={() => regenerarEtapas(projeto).then(() => avisar('Datas recalculadas pela regra do porte'))}>
              Recalcular datas pela regra do porte
            </button>
          )}
        </div>
        <table className="tabela">
          <thead>
            <tr>
              <th>Etapa</th>
              <th>Decisor</th>
              <th>Entregáveis mínimos</th>
              <th>Início planejado</th>
              <th>Gate planejado</th>
              <th>Gate real</th>
              <th>Situação</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {etapas.map((ep) => {
              const atual = ep.etapaId === projeto.etapaAtualId && ep.situacao !== 'aprovada';
              const vencida = ep.situacao !== 'aprovada' && !!ep.fimPlanejado && ep.fimPlanejado < hj;
              return (
                <tr key={ep.id}>
                  <td>
                    <b>{ep.etapa.codigo}</b> {ep.etapa.nome}
                  </td>
                  <td>{ep.etapa.decisor}</td>
                  <td className="quebra" style={{ color: 'var(--grey)', fontSize: 13 }}>{ep.etapa.artefatos.join(', ')}</td>
                  <td style={{ width: 150 }}>
                    {editor && ep.situacao !== 'aprovada' ? (
                      <input type="date" value={ep.inicioPlanejado ?? ''} onChange={(e) => alterarData(ep, 'inicioPlanejado', e.target.value)} />
                    ) : (
                      formatarData(ep.inicioPlanejado)
                    )}
                  </td>
                  <td style={{ width: 150 }}>
                    {editor && ep.situacao !== 'aprovada' ? (
                      <input type="date" value={ep.fimPlanejado ?? ''} onChange={(e) => alterarData(ep, 'fimPlanejado', e.target.value)} />
                    ) : (
                      formatarData(ep.fimPlanejado)
                    )}
                  </td>
                  <td className="num">{formatarData(ep.fimReal)}</td>
                  <td>
                    <span className={`tag ${CLASSE[ep.situacao] ?? ''} ${vencida ? 'erro' : ''}`} title={ep.comentario}>
                      {vencida && ep.situacao !== 'aguardando_aprovacao' ? 'Vencida' : SITUACAO[ep.situacao]}
                    </span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    {atual && ehLider && !gestor && ep.situacao !== 'aguardando_aprovacao' && (
                      <button className="btn" onClick={() => setAcao({ ep, tipo: 'enviar' })}>
                        Enviar para aprovação
                      </button>
                    )}
                    {atual && gestor && (
                      <span style={{ display: 'inline-flex', gap: 6 }}>
                        {ep.situacao === 'aguardando_aprovacao' && (
                          <button className="btn" onClick={() => setAcao({ ep, tipo: 'devolver' })}>
                            Devolver
                          </button>
                        )}
                        <button
                          className="btn prim"
                          onClick={() => usuario && decidirEtapa(ep, usuario, true).then(() => avisar(`${ep.etapa.codigo} aprovada`))}
                        >
                          Aprovar gate
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {acao && (
        <Modal
          titulo={acao.tipo === 'enviar' ? `Enviar ${base.etapas.find((e) => e.id === acao.ep.etapaId)?.codigo} para aprovação` : 'Devolver etapa'}
          onFechar={() => setAcao(null)}
          rodape={
            <>
              <button className="btn" onClick={() => setAcao(null)}>
                Cancelar
              </button>
              <button className="btn prim" disabled={acao.tipo === 'devolver' && !comentario.trim()} onClick={confirmar}>
                Confirmar
              </button>
            </>
          }
        >
          <label className="campo w12">
            <span>{acao.tipo === 'enviar' ? 'Resumo da etapa e onde estão os entregáveis' : 'O que falta para aprovar'}</span>
            <textarea value={comentario} onChange={(e) => setComentario(e.target.value)} autoFocus />
          </label>
        </Modal>
      )}
    </>
  );
}
