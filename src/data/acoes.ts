// Operações de negócio que mexem em mais de uma tabela.
import { db } from './db';
import { novoId } from './store';
import { gerarDatasEtapas, hoje, proximoCodigo, proximoCodigoSub } from '../domain/rules';
import type { Auditoria, EtapaProjeto, Pessoa, Projeto } from '../domain/types';

const agora = () => new Date().toISOString();

async function auditar(pessoaId: string, registroId: string, acao: Auditoria['acao'], detalhe?: string) {
  await db.auditoria.add({ id: novoId(), em: agora(), pessoaId, tabela: 'projetos', registroId, acao, detalhe });
}

export type DadosProjeto = Omit<Projeto, 'id' | 'codigo' | 'aprovacao' | 'criadoPor' | 'criadoEm' | 'atualizadoEm' | 'etapaAtualId'>;

async function gerarCodigo(d: DadosProjeto): Promise<string> {
  const codigos = (await db.projetos.toArray()).map((p) => p.codigo);
  if (d.paiId) {
    const pai = await db.projetos.get(d.paiId);
    if (pai) return proximoCodigoSub(pai.codigo, codigos);
  }
  const programa = d.programaId ? await db.programas.get(d.programaId) : undefined;
  return proximoCodigo(programa?.prefixo ?? 'BKL', codigos);
}

/** Etapas planejadas conforme programa, porte e datas. Substitui as existentes. */
export async function regenerarEtapas(projeto: Projeto) {
  const etapas = await db.etapas.where('programaId').equals(projeto.programaId ?? '').toArray();
  const porte = projeto.porteId ? await db.portes.get(projeto.porteId) : undefined;
  const datas =
    projeto.inicioPlanejado && projeto.fimPlanejado ? gerarDatasEtapas(projeto.inicioPlanejado, projeto.fimPlanejado, etapas, porte) : {};
  const novas: EtapaProjeto[] = etapas.map((e) => ({
    id: novoId(),
    projetoId: projeto.id,
    etapaId: e.id,
    situacao: 'nao_iniciada',
    inicioPlanejado: datas[e.id]?.inicio,
    fimPlanejado: datas[e.id]?.fim,
  }));
  await db.etapasProjeto.where('projetoId').equals(projeto.id).delete();
  await db.etapasProjeto.bulkAdd(novas);
}

/** Projeto do gestor nasce aprovado; do líder, aguarda aprovação. */
export async function criarProjeto(d: DadosProjeto, autor: Pessoa): Promise<Projeto> {
  const etapas = d.programaId ? await db.etapas.where('programaId').equals(d.programaId).sortBy('ordem') : [];
  const projeto: Projeto = {
    ...d,
    id: novoId(),
    codigo: await gerarCodigo(d),
    aprovacao: autor.perfil === 'gestor' ? 'aprovado' : 'pendente',
    etapaAtualId: etapas[0]?.id,
    criadoPor: autor.id,
    criadoEm: agora(),
    atualizadoEm: agora(),
  };
  await db.transaction('rw', [db.projetos, db.etapasProjeto, db.etapas, db.portes, db.auditoria], async () => {
    await db.projetos.add(projeto);
    await regenerarEtapas(projeto);
    await auditar(autor.id, projeto.id, 'criar', projeto.aprovacao === 'pendente' ? 'Enviado para aprovação' : undefined);
  });
  return projeto;
}

export async function atualizarProjeto(p: Projeto, autor: Pessoa, recalcularEtapas = false) {
  const atualizado = { ...p, atualizadoEm: agora() };
  const anterior = await db.projetos.get(p.id);
  if (anterior && anterior.programaId !== p.programaId && !p.paiId) {
    // Mudou de programa (ex.: ideia do backlog que ganhou programa): novo código e etapas do novo programa.
    atualizado.codigo = await gerarCodigo(p);
    const etapas = await db.etapas.where('programaId').equals(p.programaId ?? '').sortBy('ordem');
    atualizado.etapaAtualId = etapas[0]?.id;
    const porte = p.porteId ? await db.portes.get(p.porteId) : undefined;
    if (porte?.programaId !== p.programaId) atualizado.porteId = undefined;
    recalcularEtapas = true;
  }
  await db.transaction('rw', [db.projetos, db.etapasProjeto, db.etapas, db.portes, db.auditoria], async () => {
    await db.projetos.put(atualizado);
    if (recalcularEtapas) await regenerarEtapas(atualizado);
    await auditar(autor.id, p.id, 'alterar', recalcularEtapas ? 'Datas das etapas recalculadas' : undefined);
  });
}

export async function decidirEntrada(p: Projeto, gestor: Pessoa, decisao: 'aprovar' | 'devolver' | 'backlog', comentario?: string) {
  const status = await db.lookups.where('kind').equals('status').toArray();
  const backlog = status.find((s) => s.categoria === 'backlog');
  const mudanca: Partial<Projeto> =
    decisao === 'aprovar'
      ? { aprovacao: 'aprovado', comentarioAprovacao: comentario }
      : decisao === 'devolver'
        ? { aprovacao: 'devolvido', comentarioAprovacao: comentario }
        : { aprovacao: 'aprovado', statusId: backlog?.id ?? p.statusId, comentarioAprovacao: comentario };
  await db.transaction('rw', [db.projetos, db.auditoria], async () => {
    await db.projetos.put({ ...p, ...mudanca, atualizadoEm: agora() });
    await auditar(gestor.id, p.id, decisao === 'devolver' ? 'devolver' : 'aprovar', comentario || (decisao === 'backlog' ? 'Enviado ao backlog' : undefined));
  });
}

/** Líder reenvia a proposta depois de ajustar. */
export async function reenviarProposta(p: Projeto, autor: Pessoa) {
  await db.transaction('rw', [db.projetos, db.auditoria], async () => {
    await db.projetos.put({ ...p, aprovacao: 'pendente', atualizadoEm: agora() });
    await auditar(autor.id, p.id, 'alterar', 'Proposta reenviada');
  });
}

export async function excluirProjeto(p: Projeto, autor: Pessoa) {
  const subs = await db.projetos.where('paiId').equals(p.id).count();
  if (subs) throw new Error('Exclua ou mova os subprojetos antes.');
  await db.transaction('rw', [db.projetos, db.etapasProjeto, db.tarefas, db.auditoria], async () => {
    await db.etapasProjeto.where('projetoId').equals(p.id).delete();
    await db.tarefas.where('projetoId').equals(p.id).delete();
    await db.projetos.delete(p.id);
    await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: autor.id, tabela: 'projetos', registroId: p.id, acao: 'excluir', detalhe: `${p.codigo} ${p.nome}` });
  });
}

/** Líder conclui a etapa e pede aprovação do gestor (que confere os documentos). */
export async function enviarEtapa(ep: EtapaProjeto, autor: Pessoa, comentario?: string) {
  await db.transaction('rw', [db.etapasProjeto, db.auditoria], async () => {
    await db.etapasProjeto.put({ ...ep, situacao: 'aguardando_aprovacao', comentario });
    await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: autor.id, tabela: 'etapasProjeto', registroId: ep.id, acao: 'alterar', detalhe: 'Etapa enviada para aprovação' });
  });
}

/** Gestor aprova (libera a próxima etapa) ou devolve com comentário. */
export async function decidirEtapa(ep: EtapaProjeto, gestor: Pessoa, aprovar: boolean, comentario?: string) {
  await db.transaction('rw', [db.etapasProjeto, db.etapas, db.projetos, db.auditoria], async () => {
    if (!aprovar) {
      await db.etapasProjeto.put({ ...ep, situacao: 'devolvida', comentario });
    } else {
      const hojeISO = hoje();
      await db.etapasProjeto.put({ ...ep, situacao: 'aprovada', fimReal: hojeISO, comentario });
      const projeto = await db.projetos.get(ep.projetoId);
      const etapas = await db.etapas.where('programaId').equals(projeto?.programaId ?? '').sortBy('ordem');
      const atual = etapas.findIndex((e) => e.id === ep.etapaId);
      const proxima = etapas[atual + 1];
      if (projeto) {
        await db.projetos.put({ ...projeto, etapaAtualId: proxima?.id ?? ep.etapaId, atualizadoEm: agora() });
      }
      if (proxima) {
        const epProx = await db.etapasProjeto.where('projetoId').equals(ep.projetoId).filter((x) => x.etapaId === proxima.id).first();
        if (epProx && epProx.situacao === 'nao_iniciada') await db.etapasProjeto.put({ ...epProx, situacao: 'em_andamento' });
      }
    }
    await db.auditoria.add({
      id: novoId(), em: agora(), pessoaId: gestor.id, tabela: 'etapasProjeto', registroId: ep.id,
      acao: aprovar ? 'aprovar' : 'devolver', detalhe: comentario,
    });
  });
}
