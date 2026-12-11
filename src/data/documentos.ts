// Documentos elaborados na plataforma: criar, salvar versão (histórico) e emitir revisão oficial do entregável.
import { db } from './db';
import { novoId } from './store';
import type { Base } from './useBase';
import { camposAlterados, dadosIniciais, modeloPorId, type DadosDocumento, type Linha } from '../domain/documentos';
import { nomePessoa } from '../domain/rules';
import type { Entregavel, Formulario, FormularioVersao, Pessoa, Projeto, Revisao } from '../domain/types';

const agora = () => new Date().toISOString();

/** Abre o documento do entregável; se ainda não existe, cria já preenchido com o que o projeto tem. */
export async function abrirDocumento(base: Base, projeto: Projeto, modeloId: string, autor: Pessoa, entregavel?: Entregavel): Promise<string> {
  if (entregavel) {
    const existente = await db.formularios.where('entregavelId').equals(entregavel.id).first();
    if (existente) return existente.id;
  }
  const nome = (id?: string) => nomePessoa(base.pessoas, id) || undefined;
  const [kpis, riscos, eapForm] = await Promise.all([
    db.kpis.where('projetoId').equals(projeto.id).sortBy('ordem'),
    db.riscos.where('projetoId').equals(projeto.id).toArray(),
    db.formularios.where('projetoId').equals(projeto.id).filter((f) => f.modeloId === 'eap').first(),
  ]);
  const dados = dadosIniciais(modeloId, {
    objetivo: projeto.objetivo,
    kpisTexto: projeto.kpisTexto,
    lider: nome(projeto.liderId),
    sponsor: nome(projeto.sponsorId),
    etapas: base.etapasDe(projeto).map((e) => ({ codigo: e.etapa.codigo, nome: e.etapa.nome, fim: e.fimPlanejado })),
    equipe: projeto.equipe.map((m) => ({ nome: m.nomeLivre ?? nome(m.pessoaId) ?? '', papel: m.papel })).filter((m) => m.nome),
    kpis: kpis.map((k) => ({ nome: k.nome, unidade: k.unidade, linhaBase: k.linhaBase?.toString(), meta: k.meta?.toString() })),
    riscos: riscos.filter((r) => r.tipo === 'risco').map((r) => ({ titulo: r.titulo, descricao: r.descricao, p: r.probabilidade, i: r.impacto, resposta: r.resposta, dono: nome(r.donoId), prazo: r.prazo, situacao: r.situacao })),
    eap: (eapForm?.dados.itens as Linha[] | undefined) ?? undefined,
  });
  const f: Formulario = { id: novoId(), projetoId: projeto.id, entregavelId: entregavel?.id, modeloId, dados, versao: 0 };
  await db.transaction('rw', [db.formularios, db.auditoria], async () => {
    await db.formularios.add(f);
    await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: autor.id, tabela: 'formularios', registroId: projeto.id, acao: 'criar', detalhe: `Documento iniciado: ${modeloPorId(modeloId)?.nome ?? modeloId}` });
  });
  return f.id;
}

/** Grava nova versão: guarda a foto completa e a lista do que mudou. Entregável pendente passa a "em elaboração". */
export async function salvarDocumento(f: Formulario, dados: DadosDocumento, autor: Pessoa, comentario?: string) {
  const modelo = modeloPorId(f.modeloId);
  const alterados = modelo ? camposAlterados(modelo, f.dados as DadosDocumento, dados) : [];
  const versao = f.versao + 1;
  const em = agora();
  await db.transaction('rw', [db.formularios, db.formulariosHist, db.entregaveis, db.auditoria, db.projetos], async () => {
    await db.formularios.put({ ...f, dados, versao, atualizadoPor: autor.id, atualizadoEm: em });
    await db.formulariosHist.add({ id: novoId(), formularioId: f.id, projetoId: f.projetoId, versao, em, autorId: autor.id, alterados, comentario: comentario?.trim() || undefined, dados } satisfies FormularioVersao);
    if (f.entregavelId) {
      const e = await db.entregaveis.get(f.entregavelId);
      if (e && e.situacao === 'pendente') await db.entregaveis.put({ ...e, situacao: 'em_elaboracao' });
    }
    await db.projetos.update(f.projetoId, { atualizadoEm: em });
    await db.auditoria.add({
      id: novoId(), em, pessoaId: autor.id, tabela: 'formularios', registroId: f.projetoId, acao: 'alterar',
      detalhe: `${modelo?.nome ?? 'Documento'} v${versao}${alterados.length ? `: ${alterados.join(', ')}` : ''}`,
    });
  });
  return { versao, alterados };
}

/** Emite a revisão oficial do entregável a partir da versão salva (conta para a conferência do gate). */
export async function emitirRevisao(f: Formulario, autor: Pessoa, descricao?: string) {
  if (!f.entregavelId || !f.versao) throw new Error('Salve o documento antes de emitir a revisão.');
  const modelo = modeloPorId(f.modeloId);
  let numero = 0;
  await db.transaction('rw', [db.revisoes, db.formulariosHist, db.entregaveis, db.auditoria], async () => {
    const revs = await db.revisoes.where('entregavelId').equals(f.entregavelId!).toArray();
    numero = revs.length ? Math.max(...revs.map((r) => r.numero)) + 1 : 0;
    await db.revisoes.add({
      id: novoId(), entregavelId: f.entregavelId!, numero, data: agora().slice(0, 10), autorId: autor.id,
      descricao: `${descricao?.trim() ? `${descricao.trim()} · ` : ''}elaborado na plataforma, versão ${f.versao}`,
    } satisfies Revisao);
    const h = await db.formulariosHist.where('formularioId').equals(f.id).filter((x) => x.versao === f.versao).first();
    if (h) await db.formulariosHist.put({ ...h, revisao: numero });
    const e = await db.entregaveis.get(f.entregavelId!);
    if (e && (e.situacao === 'pendente' || e.situacao === 'em_elaboracao')) await db.entregaveis.put({ ...e, situacao: 'entregue' });
    await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: autor.id, tabela: 'revisoes', registroId: f.projetoId, acao: 'criar', detalhe: `${modelo?.nome ?? 'Documento'}: Rev. ${String(numero).padStart(2, '0')} emitida (versão ${f.versao})` });
  });
  return numero;
}
