// Pendências de cada pessoa, calculadas a partir dos dados (nada é guardado). Sem e-mail: aparecem no sino e na Minha mesa.
import type { Entregavel, Etapa, EtapaProjeto, ISODate, Kpi, Medicao, Pessoa, Projeto, StatusCategoria, Tarefa } from './types.ts';
import { diasEntre, somarMeses } from './rules.ts';

export type Gravidade = 'alta' | 'media' | 'baixa';

export interface Pendencia {
  id: string;
  projetoId?: string;
  /** Aba do projeto que resolve a pendência. */
  aba?: 'etapas' | 'cronograma' | 'beneficios' | 'geral' | 'painel';
  gravidade: Gravidade;
  texto: string;
  detalhe?: string;
}

export interface DadosPendencias {
  projetos: Projeto[];
  categoria: (p: Projeto) => StatusCategoria | undefined;
  etapas: Etapa[];
  etapasProjeto: EtapaProjeto[];
  tarefas: Tarefa[];
  entregaveis: Entregavel[];
  kpis: Kpi[];
  medicoes: Medicao[];
  inicioMedicao: (p: Projeto) => ISODate | undefined;
  diasSemAtualizacao: number;
}

const ORDEM: Record<Gravidade, number> = { alta: 0, media: 1, baixa: 2 };

export function pendencias(u: Pessoa | undefined, d: DadosPendencias, ref: ISODate): Pendencia[] {
  if (!u) return [];
  const lista: Pendencia[] = [];
  const etapa = (id: string) => d.etapas.find((e) => e.id === id);
  const emExecucao = d.projetos.filter((p) => p.aprovacao === 'aprovado' && d.categoria(p) === 'ativo');
  const semAtualizacao = (p: Projeto) => diasEntre(p.atualizadoEm.slice(0, 10), ref) > d.diasSemAtualizacao && (!p.inicioPlanejado || p.inicioPlanejado <= ref);

  if (u.perfil === 'gestor') {
    for (const p of d.projetos.filter((x) => x.aprovacao === 'pendente'))
      lista.push({ id: `prop-${p.id}`, projetoId: p.id, aba: 'geral', gravidade: 'alta', texto: `Aprovar proposta ${p.codigo}`, detalhe: p.nome });
    for (const ep of d.etapasProjeto.filter((e) => e.situacao === 'aguardando_aprovacao')) {
      const p = d.projetos.find((x) => x.id === ep.projetoId);
      if (p) lista.push({ id: `gate-${ep.id}`, projetoId: p.id, aba: 'etapas', gravidade: 'alta', texto: `Decidir gate ${etapa(ep.etapaId)?.codigo ?? ''} de ${p.codigo}`, detalhe: p.nome });
    }
    for (const p of emExecucao.filter(semAtualizacao))
      lista.push({ id: `inativo-${p.id}`, projetoId: p.id, aba: 'painel', gravidade: 'media', texto: `${p.codigo} sem atualização há ${diasEntre(p.atualizadoEm.slice(0, 10), ref)} dias`, detalhe: p.nome });
  }

  if (u.perfil === 'lider' || u.perfil === 'gestor') {
    const meus = emExecucao.filter((p) => p.liderId === u.id);
    for (const p of d.projetos.filter((x) => x.criadoPor === u.id && x.aprovacao === 'devolvido'))
      lista.push({ id: `dev-${p.id}`, projetoId: p.id, aba: 'geral', gravidade: 'alta', texto: `Ajustar proposta devolvida ${p.codigo}`, detalhe: p.comentarioAprovacao });
    for (const p of meus) {
      const ep = d.etapasProjeto.find((e) => e.projetoId === p.id && e.etapaId === p.etapaAtualId);
      if (ep?.situacao === 'devolvida') lista.push({ id: `gdev-${ep.id}`, projetoId: p.id, aba: 'etapas', gravidade: 'alta', texto: `Gate ${etapa(ep.etapaId)?.codigo} de ${p.codigo} devolvido`, detalhe: ep.comentario });
      else if (ep?.fimPlanejado && ep.fimPlanejado < ref && ep.situacao !== 'aguardando_aprovacao' && ep.situacao !== 'aprovada')
        lista.push({ id: `gvenc-${ep.id}`, projetoId: p.id, aba: 'etapas', gravidade: 'alta', texto: `Gate ${etapa(ep.etapaId)?.codigo} de ${p.codigo} vencido em ${ep.fimPlanejado.split('-').reverse().join('/')}`, detalhe: 'Envie para aprovação ou replaneje' });
      if (u.perfil === 'lider' && semAtualizacao(p))
        lista.push({ id: `inativo-${p.id}`, projetoId: p.id, aba: 'cronograma', gravidade: 'media', texto: `Atualizar ${p.codigo}: ${diasEntre(p.atualizadoEm.slice(0, 10), ref)} dias sem atualização`, detalhe: p.nome });
      // KPI sem medição do mês anterior, dentro dos 12 meses de acompanhamento.
      const mesAnterior = somarMeses(`${ref.slice(0, 7)}-01`, -1).slice(0, 7);
      for (const k of d.kpis.filter((x) => x.projetoId === p.id)) {
        const ini = (k.inicioMedicao ?? d.inicioMedicao(p))?.slice(0, 7);
        if (!ini || mesAnterior < ini || mesAnterior > somarMeses(`${ini}-01`, 11).slice(0, 7)) continue;
        if (!d.medicoes.some((m) => m.kpiId === k.id && m.mes === mesAnterior))
          lista.push({ id: `kpi-${k.id}-${mesAnterior}`, projetoId: p.id, aba: 'beneficios', gravidade: 'media', texto: `Lançar ${k.codigo} de ${mesAnterior.slice(5)}/${mesAnterior.slice(0, 4)}`, detalhe: k.nome });
      }
    }
    // Tarefas e entregáveis sob responsabilidade da pessoa, em projetos em execução.
    const ativos = new Set(emExecucao.map((p) => p.id));
    const codigo = (id: string) => d.projetos.find((p) => p.id === id)?.codigo ?? '';
    const atrasadas = d.tarefas.filter((t) => ativos.has(t.projetoId) && t.responsavelId === u.id && t.fim < ref && t.situacao !== 'concluida' && t.situacao !== 'cancelada');
    for (const projetoId of new Set(atrasadas.map((t) => t.projetoId))) {
      const ts = atrasadas.filter((t) => t.projetoId === projetoId);
      lista.push({ id: `tar-${projetoId}`, projetoId, aba: 'cronograma', gravidade: 'media', texto: `${ts.length} tarefa(s) atrasada(s) em ${codigo(projetoId)}`, detalhe: ts.slice(0, 3).map((t) => t.nome).join(', ') });
    }
    for (const e of d.entregaveis.filter((x) => ativos.has(x.projetoId) && x.responsavelId === u.id && (x.situacao === 'pendente' || x.situacao === 'em_elaboracao'))) {
      const prazo = e.prazo ?? d.etapasProjeto.find((ep) => ep.projetoId === e.projetoId && ep.etapaId === e.etapaId)?.fimPlanejado;
      if (prazo && prazo < ref) lista.push({ id: `ent-${e.id}`, projetoId: e.projetoId, aba: 'etapas', gravidade: 'baixa', texto: `Entregável vencido em ${codigo(e.projetoId)}: ${e.nome}` });
    }
  }
  return lista.sort((a, b) => ORDEM[a.gravidade] - ORDEM[b.gravidade]);
}
