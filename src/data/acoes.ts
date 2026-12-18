import { fotografarProposta } from '../domain/proposta';
// Operações de negócio que mexem em mais de uma tabela.
import { aplicarDatasReais } from '../domain/tarefas';
import { db } from './db';
import { novoId } from './store';
import { gerarDatasEtapas, hoje, proximoCodigo, proximoCodigoSub, somarDias } from '../domain/rules';
import { ETAPA_GERAL, type Auditoria, type EtapaProjeto, type Kpi, type Pessoa, type Projeto, type Registro, type Tarefa } from '../domain/types';
import { entregaveisMinimos, kpisDoTexto } from './geradores';
import type { ResultadoCarteira } from '../domain/carteiraExcel';
import type { TarefaImportada } from '../domain/cronogramaExcel';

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
  // Mesmo id para a mesma etapa: a troca de pacotes entre computadores casa os registros.
  const atuais = await db.etapasProjeto.where('projetoId').equals(projeto.id).toArray();
  const novas: EtapaProjeto[] = etapas.map((e) => ({
    id: atuais.find((a) => a.etapaId === e.id)?.id ?? `ep-${projeto.id}-${e.id}`,
    projetoId: projeto.id,
    etapaId: e.id,
    situacao: 'nao_iniciada',
    inicioPlanejado: datas[e.id]?.inicio,
    fimPlanejado: datas[e.id]?.fim,
  }));
  const ficam = new Set(novas.map((n) => n.id));
  await db.etapasProjeto.bulkDelete(atuais.filter((a) => !ficam.has(a.id)).map((a) => a.id));
  await db.etapasProjeto.bulkPut(novas);
}

/** Entregáveis mínimos do programa; remove os de outro programa que ainda não têm revisão. */
async function sincronizarEntregaveis(projeto: Projeto) {
  const etapas = await db.etapas.toArray();
  const doPrograma = new Set(etapas.filter((e) => e.programaId === projeto.programaId).map((e) => e.id));
  const atuais = await db.entregaveis.where('projetoId').equals(projeto.id).toArray();
  for (const en of atuais) {
    if (doPrograma.has(en.etapaId) || en.etapaId === ETAPA_GERAL) continue;
    if ((await db.revisoes.where('entregavelId').equals(en.id).count()) === 0) await db.entregaveis.delete(en.id);
  }
  if (!atuais.some((en) => doPrograma.has(en.etapaId)) && projeto.programaId) {
    await db.entregaveis.bulkAdd(entregaveisMinimos(projeto, etapas));
  }
}

/** Projeto do gestor nasce aprovado; do líder, aguarda aprovação. KPIs vêm do formulário. */
export async function criarProjeto(d: DadosProjeto, autor: Pessoa, kpis: Kpi[] = [], codigo?: string): Promise<Projeto> {
  const etapas = d.programaId ? await db.etapas.where('programaId').equals(d.programaId).sortBy('ordem') : [];
  const projeto: Projeto = {
    ...d,
    id: novoId(),
    codigo: codigo || (await gerarCodigo(d)),
    aprovacao: autor.perfil === 'gestor' ? 'aprovado' : 'pendente',
    etapaAtualId: etapas[0]?.id,
    criadoPor: autor.id,
    criadoEm: agora(),
    atualizadoEm: agora(),
  };
  await db.transaction('rw', [db.projetos, db.etapasProjeto, db.etapas, db.portes, db.auditoria, db.kpis, db.entregaveis, db.revisoes], async () => {
    await db.projetos.add(projeto);
    await regenerarEtapas(projeto);
    await sincronizarEntregaveis(projeto);
    await db.kpis.bulkAdd(kpis.map((k, i) => ({ ...k, projetoId: projeto.id, codigo: `${projeto.codigo}-K${i + 1}` })));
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
  await db.transaction('rw', [db.projetos, db.etapasProjeto, db.etapas, db.portes, db.auditoria, db.entregaveis, db.revisoes], async () => {
    await db.projetos.put(atualizado);
    if (recalcularEtapas) await regenerarEtapas(atualizado);
    if (anterior?.programaId !== atualizado.programaId) await sincronizarEntregaveis(atualizado);
    await auditar(autor.id, p.id, 'alterar', recalcularEtapas ? 'Datas das etapas recalculadas' : undefined);
  });
}

export async function decidirEntrada(p: Projeto, gestor: Pessoa, decisao: 'aprovar' | 'devolver' | 'backlog', comentario?: string) {
  const status = await db.lookups.where('kind').equals('status').toArray();
  const backlog = status.find((s) => s.categoria === 'backlog');
  const mudanca: Partial<Projeto> =
    decisao === 'aprovar'
      ? { aprovacao: 'aprovado', comentarioAprovacao: comentario, fotoDevolucao: undefined }
      : decisao === 'devolver'
        ? { aprovacao: 'devolvido', comentarioAprovacao: comentario, fotoDevolucao: fotografarProposta(p, await db.kpis.where('projetoId').equals(p.id).toArray(), agora()) }
        : { aprovacao: 'aprovado', statusId: backlog?.id ?? p.statusId, comentarioAprovacao: comentario, fotoDevolucao: undefined };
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
  if (autor.perfil !== 'gestor') throw new Error('Só o coordenador pode excluir projetos.');
  const subs = await db.projetos.where('paiId').equals(p.id).count();
  if (subs) throw new Error('Exclua ou mova os subprojetos antes.');
  await db.transaction('rw', [db.projetos, db.etapasProjeto, db.tarefas, db.auditoria, db.kpis, db.medicoes, db.entregaveis, db.revisoes, db.apontamentos, db.custos, db.registros, db.statusSemanais, db.riscos, db.formularios, db.formulariosHist], async () => {
    const kpiIds = (await db.kpis.where('projetoId').equals(p.id).toArray()).map((k) => k.id);
    const entIds = (await db.entregaveis.where('projetoId').equals(p.id).toArray()).map((e) => e.id);
    await db.medicoes.where('kpiId').anyOf(kpiIds).delete();
    await db.revisoes.where('entregavelId').anyOf(entIds).delete();
    await db.kpis.where('projetoId').equals(p.id).delete();
    await db.entregaveis.where('projetoId').equals(p.id).delete();
    await db.etapasProjeto.where('projetoId').equals(p.id).delete();
    await db.tarefas.where('projetoId').equals(p.id).delete();
    await db.apontamentos.where('projetoId').equals(p.id).delete();
    await db.custos.where('projetoId').equals(p.id).delete();
    await db.registros.where('projetoId').equals(p.id).delete();
    await db.statusSemanais.where('projetoId').equals(p.id).delete();
    await db.riscos.where('projetoId').equals(p.id).delete();
    await db.formularios.where('projetoId').equals(p.id).delete();
    await db.formulariosHist.where('projetoId').equals(p.id).delete();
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
  await db.transaction('rw', [db.etapasProjeto, db.etapas, db.projetos, db.auditoria, db.entregaveis], async () => {
    if (!aprovar) {
      await db.etapasProjeto.put({ ...ep, situacao: 'devolvida', comentario });
    } else {
      const hojeISO = hoje();
      await db.etapasProjeto.put({ ...ep, situacao: 'aprovada', fimReal: hojeISO, comentario });
      const entregues = await db.entregaveis.where('projetoId').equals(ep.projetoId).filter((e) => e.etapaId === ep.etapaId && e.situacao === 'entregue').toArray();
      await db.entregaveis.bulkPut(entregues.map((e) => ({ ...e, situacao: 'aprovado' as const })));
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

export async function excluirKpi(kpiId: string, autor: Pessoa) {
  await db.transaction('rw', [db.kpis, db.medicoes, db.auditoria], async () => {
    await db.medicoes.where('kpiId').equals(kpiId).delete();
    await db.kpis.delete(kpiId);
    await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: autor.id, tabela: 'kpis', registroId: kpiId, acao: 'excluir' });
  });
}

/** Nova revisão de um entregável (com ou sem arquivo). O entregável passa a "Entregue". */
export async function novaRevisao(entregavelId: string, autor: Pessoa, descricao: string, arquivo?: File) {
  await db.transaction('rw', [db.revisoes, db.entregaveis, db.auditoria, db.projetos], async () => {
    const anteriores = await db.revisoes.where('entregavelId').equals(entregavelId).toArray();
    const numero = anteriores.length ? Math.max(...anteriores.map((r) => r.numero)) + 1 : 0;
    await db.revisoes.add({
      id: novoId(), entregavelId, numero, data: hoje(), autorId: autor.id, descricao: descricao || undefined,
      arquivoNome: arquivo?.name, arquivoTipo: arquivo?.type, arquivoTamanho: arquivo?.size, arquivo,
    });
    const en = await db.entregaveis.get(entregavelId);
    if (en && (en.situacao === 'pendente' || en.situacao === 'em_elaboracao')) await db.entregaveis.put({ ...en, situacao: 'entregue' });
    if (en) await db.projetos.update(en.projetoId, { atualizadoEm: agora() });
    await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: autor.id, tabela: 'entregaveis', registroId: entregavelId, acao: 'alterar', detalhe: `Revisão ${numero}${arquivo ? ` · ${arquivo.name}` : ''}` });
  });
}

export async function excluirEntregavel(entregavelId: string, autor: Pessoa) {
  await db.transaction('rw', [db.revisoes, db.entregaveis, db.auditoria], async () => {
    await db.revisoes.where('entregavelId').equals(entregavelId).delete();
    await db.entregaveis.delete(entregavelId);
    await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: autor.id, tabela: 'entregaveis', registroId: entregavelId, acao: 'excluir' });
  });
}

/** Ata ou nota; encaminhamentos da ata podem virar tarefas do cronograma (um por linha). */
export async function salvarRegistro(r: Registro, autor: Pessoa, criarTarefas: boolean, prazo: string) {
  await db.transaction('rw', [db.registros, db.tarefas, db.projetos, db.auditoria], async () => {
    const novo = !(await db.registros.get(r.id));
    await db.registros.put(r);
    let tarefas = 0;
    if (criarTarefas && r.encaminhamentos) {
      const projeto = await db.projetos.get(r.projetoId);
      const linhas = r.encaminhamentos.split('\n').map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);
      const ordem = (await db.tarefas.where('projetoId').equals(r.projetoId).toArray()).reduce((m, t) => Math.max(m, t.ordem), 0);
      await db.tarefas.bulkAdd(
        linhas.map((nome, i): Tarefa => ({
          id: novoId(), projetoId: r.projetoId, nome, inicio: r.data, fim: prazo < r.data ? r.data : prazo, progresso: 0, situacao: 'a_fazer',
          marco: false, responsavelId: projeto?.liderId, etapaId: projeto?.etapaAtualId, ordem: ordem + i + 1,
        })),
      );
      tarefas = linhas.length;
    }
    await db.projetos.update(r.projetoId, { atualizadoEm: agora() });
    await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: autor.id, tabela: 'registros', registroId: r.id, acao: novo ? 'criar' : 'alterar', detalhe: `${r.titulo}${tarefas ? ` · ${tarefas} tarefas criadas` : ''}` });
  });
}

/** Importa tarefas do modelo Excel. Substituir apaga as tarefas atuais do projeto antes. */
export async function importarTarefas(projetoId: string, novas: TarefaImportada[], substituir: boolean, pessoaId: string) {
  await db.transaction('rw', [db.tarefas, db.projetos, db.auditoria], async () => {
    const projeto = await db.projetos.get(projetoId);
    const atuais = await db.tarefas.where('projetoId').equals(projetoId).toArray();
    if (substituir) await db.tarefas.bulkDelete(atuais.map((t) => t.id));
    const ordem = substituir ? 0 : atuais.reduce((m, t) => Math.max(m, t.ordem), 0);
    await db.tarefas.bulkAdd(
      novas.map((t, i): Tarefa =>
        aplicarDatasReais({
          id: novoId(), projetoId, nome: t.nome, inicio: t.inicio, fim: t.fim, progresso: 0, situacao: 'a_fazer', marco: t.marco,
          etapaId: t.etapaId, responsavelId: t.responsavelId ?? projeto?.liderId, ordem: ordem + i + 1,
          ...(t.inicioReal ? { inicioReal: t.inicioReal } : {}),
          ...(t.fimReal ? { fimReal: t.fimReal } : {}),
        }),
      ),
    );
    await db.projetos.update(projetoId, { atualizadoEm: agora() });
    await auditar(pessoaId, projetoId, 'alterar', `Cronograma importado do Excel: ${novas.length} tarefas (${substituir ? 'substituiu' : 'acrescentou'})`);
  });
}

/** Congela a baseline do cronograma: guarda as datas planejadas atuais de cada tarefa. Rebaseline exige justificativa. */
export async function congelarBaseline(projeto: Projeto, autor: Pessoa, justificativa?: string) {
  const em = agora();
  await db.transaction('rw', [db.tarefas, db.projetos, db.auditoria], async () => {
    const ts = await db.tarefas.where('projetoId').equals(projeto.id).toArray();
    await db.tarefas.bulkPut(ts.map((t) => ({ ...t, baseInicio: t.inicio, baseFim: t.fim })));
    const versao = (projeto.baselineVersao ?? 0) + 1;
    await db.projetos.update(projeto.id, { baselineEm: em, baselineVersao: versao, atualizadoEm: em });
    await auditar(autor.id, projeto.id, 'alterar', `Baseline ${versao} congelada (${ts.length} tarefas)${justificativa ? `: ${justificativa}` : ''}`);
  });
}

export type TipoDecisaoGate = 'aprovar' | 'condicionantes' | 'devolver' | 'reprogramar' | 'cancelar';

/**
 * Decisão do gate pelo coordenador (Comitê): aprovar; aprovar com condicionantes (viram tarefas do líder na etapa seguinte);
 * devolver; reprogramar a data do gate; cancelar o projeto. Tudo fica no histórico.
 */
export async function decidirGate(
  ep: EtapaProjeto,
  gestor: Pessoa,
  d: { tipo: TipoDecisaoGate; comentario?: string; condicionantes?: string[]; novaData?: string },
) {
  const comentario = d.comentario?.trim() || undefined;
  if (d.tipo === 'aprovar' || d.tipo === 'condicionantes' || d.tipo === 'devolver') {
    const conds = d.tipo === 'condicionantes' ? (d.condicionantes ?? []).map((c) => c.trim()).filter(Boolean) : [];
    const texto = conds.length ? `Aprovado com condicionantes: ${conds.join('; ')}${comentario ? `. ${comentario}` : ''}` : comentario;
    await decidirEtapa(ep, gestor, d.tipo !== 'devolver', texto);
    if (conds.length) {
      const projeto = await db.projetos.get(ep.projetoId);
      const ts = await db.tarefas.where('projetoId').equals(ep.projetoId).toArray();
      const etapa = await db.etapas.get(ep.etapaId);
      const inicio = hoje();
      await db.tarefas.bulkAdd(
        conds.map((c, i): Tarefa => ({
          id: novoId(), projetoId: ep.projetoId, nome: `Condicionante ${etapa?.codigo ?? ''}: ${c}`, inicio, fim: somarDias(inicio, 14), progresso: 0,
          situacao: 'a_fazer', marco: false, responsavelId: projeto?.liderId, etapaId: projeto?.etapaAtualId, ordem: ts.reduce((m, t) => Math.max(m, t.ordem), 0) + i + 1,
        })),
      );
    }
    return;
  }
  await db.transaction('rw', [db.etapasProjeto, db.projetos, db.lookups, db.auditoria], async () => {
    if (d.tipo === 'reprogramar') {
      if (!d.novaData) throw new Error('Informe a nova data do gate.');
      await db.etapasProjeto.put({ ...ep, fimPlanejado: d.novaData, situacao: ep.situacao === 'aguardando_aprovacao' ? 'em_andamento' : ep.situacao, comentario: `Gate reprogramado para ${d.novaData.split('-').reverse().join('/')}${comentario ? `: ${comentario}` : ''}` });
      await auditar(gestor.id, ep.projetoId, 'alterar', `Gate reprogramado de ${ep.fimPlanejado ?? '—'} para ${d.novaData}${comentario ? `: ${comentario}` : ''}`);
    } else {
      const cancelado = (await db.lookups.where('kind').equals('status').toArray()).find((l) => l.categoria === 'cancelado');
      if (!cancelado) throw new Error('Cadastre um status da categoria "Cancelado" em Cadastros.');
      await db.projetos.update(ep.projetoId, { statusId: cancelado.id, atualizadoEm: agora() });
      await db.etapasProjeto.put({ ...ep, comentario: `Projeto cancelado no gate${comentario ? `: ${comentario}` : ''}` });
      await auditar(gestor.id, ep.projetoId, 'alterar', `Projeto cancelado no gate${comentario ? `: ${comentario}` : ''}`);
    }
  });
}

/**
 * Importa a planilha da carteira: cadastra pessoas que faltam, cria projetos novos e atualiza os existentes
 * (só os campos preenchidos). Etapas são recalculadas quando o plano muda e nenhuma etapa começou.
 */
export async function importarCarteira(r: ResultadoCarteira, autor: Pessoa): Promise<{ criados: number; atualizados: number; iguais: number; pessoas: number; etapasMantidas: string[] }> {
  const pessoas = await db.pessoas.toArray();
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const novas: Pessoa[] = r.pessoasNovas
    .filter((n) => !pessoas.some((p) => norm(p.nome) === norm(n.nome)))
    .map((n) => ({ id: novoId(), nome: n.nome, perfil: n.perfil, equipeVmo: n.perfil === 'lider', placeholder: false, ativo: true }));
  if (novas.length) await db.pessoas.bulkAdd(novas);
  const idPessoa = (nome?: string) => (nome ? [...pessoas, ...novas].find((p) => norm(p.nome) === norm(nome))?.id : undefined);

  let criados = 0;
  let atualizados = 0;
  let iguais = 0;
  const etapasMantidas: string[] = [];
  // Pais antes dos filhos (o filho procura o pai pelo código).
  const ordem = [...r.projetos].sort((a, b) => Number(!!a.paiCodigo) - Number(!!b.paiCodigo));
  for (const it of ordem) {
    const campos = { ...it.campos };
    if (it.liderNovo) campos.liderId = idPessoa(it.liderNovo);
    if (it.sponsorNovo) campos.sponsorId = idPessoa(it.sponsorNovo);
    if (it.paiCodigo) {
      const pai = await db.projetos.where('codigo').equals(it.paiCodigo).first();
      if (pai) campos.paiId = pai.id;
    }
    if (!it.id) {
      const d = { nome: '', objetivo: '', kpisTexto: '', equipe: [], objetivoIds: [], statusId: '', ...campos } as DadosProjeto;
      const kpis = kpisDoTexto({ id: 'x', codigo: 'x', kpisTexto: d.kpisTexto } as Projeto).map((k) => ({ ...k, id: novoId() }));
      await criarProjeto(d, { ...autor, perfil: 'gestor' }, kpis, it.codigo);
      criados++;
      continue;
    }
    const atual = await db.projetos.get(it.id);
    if (!atual) continue;
    const semMudanca = Object.entries(campos).every(([k, v]) => JSON.stringify(atual[k as keyof Projeto] ?? null) === JSON.stringify(v ?? null));
    if (semMudanca && !(it.kpis.length && (await db.kpis.where('projetoId').equals(atual.id).count()) === 0)) {
      iguais++;
      continue;
    }
    const etapas = await db.etapasProjeto.where('projetoId').equals(atual.id).toArray();
    const comecou = etapas.some((e) => e.situacao !== 'nao_iniciada');
    if (it.mudouPlano && comecou && atual.programaId === (campos.programaId ?? atual.programaId)) etapasMantidas.push(atual.codigo);
    await atualizarProjeto({ ...atual, ...campos }, autor, it.mudouPlano && !comecou);
    if (it.kpis.length && (await db.kpis.where('projetoId').equals(atual.id).count()) === 0) {
      const p = (await db.projetos.get(atual.id))!;
      await db.kpis.bulkAdd(kpisDoTexto(p).map((k) => ({ ...k, id: novoId() })));
    }
    atualizados++;
  }
  await db.auditoria.add({ id: novoId(), em: agora(), pessoaId: autor.id, tabela: 'projetos', registroId: '*', acao: 'importar', detalhe: `Carteira em Excel: ${criados} criado(s), ${atualizados} atualizado(s)` });
  return { criados, atualizados, iguais, pessoas: novas.length, etapasMantidas };
}
