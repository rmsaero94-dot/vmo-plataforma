import { setorSugerido, unidadeSugerida } from '../domain/classificacao';
// Geram registros derivados (sem gravar). Usados na carga inicial, na migração e na criação de projetos.
import type { Entregavel, Etapa, Kpi, Lookup, Projeto } from '../domain/types';


export const TIPOS_KPI: Omit<Lookup, 'id' | 'ordem'>[] = [
  { kind: 'tipoKpi', nome: 'Hard saving', ativo: true, financeiro: true, contaRoi: true },
  { kind: 'tipoKpi', nome: 'Custo evitado', ativo: true, financeiro: true },
  { kind: 'tipoKpi', nome: 'Capex evitado', ativo: true, financeiro: true },
  { kind: 'tipoKpi', nome: 'Receita nova', ativo: true, financeiro: true },
  { kind: 'tipoKpi', nome: 'Horas liberadas', ativo: true },
  { kind: 'tipoKpi', nome: 'Y operacional', ativo: true },
  { kind: 'tipoKpi', nome: 'Gestão do projeto', ativo: true },
];

export const TIPOS_DOCUMENTO = ['Charter', 'Relatório', 'Planilha', 'Apresentação', 'Mapa de processo', 'Procedimento (POP)', 'Plano', 'Ata', 'Termo', 'Outro'];

/** Unidade e setor sugeridos pelo nome do projeto, já como ids das listas de Cadastros. */
export function classificar(nome: string, lookups: Lookup[]): { unidadeId?: string; setorId?: string } {
  const id = (kind: Lookup['kind'], n: string) => lookups.find((l) => l.kind === kind && l.nome === n)?.id;
  return { unidadeId: id('unidade', unidadeSugerida(nome)), setorId: id('setor', setorSugerido(nome)) };
}

export function lookupsNovos(kind: 'tipoKpi' | 'tipoDocumento'): Lookup[] {
  if (kind === 'tipoKpi') return TIPOS_KPI.map((t, i) => ({ ...t, id: `tipoKpi-${i + 1}`, ordem: i + 1 }));
  return TIPOS_DOCUMENTO.map((nome, i) => ({ id: `tipoDocumento-${i + 1}`, kind, nome, ordem: i + 1, ativo: true }));
}

/** Tipo de documento sugerido pelo nome do entregável. */
export function tipoDocumentoSugerido(nome: string): string {
  const n = nome.toLowerCase();
  if (n.includes('charter')) return 'tipoDocumento-1';
  if (/mapa|fluxograma|vsm|sipoc|bpmn/.test(n)) return 'tipoDocumento-5';
  if (/pop/.test(n)) return 'tipoDocumento-6';
  if (/plano|5w2h|cronograma|eap|raci/.test(n)) return 'tipoDocumento-7';
  if (/termo/.test(n)) return 'tipoDocumento-9';
  if (/orçamento|baseline|matriz|riscos|change log|pareto/.test(n)) return 'tipoDocumento-3';
  return 'tipoDocumento-2';
}

export function entregaveisMinimos(projeto: Projeto, etapas: Etapa[]): Entregavel[] {
  return etapas
    .filter((e) => e.programaId === projeto.programaId)
    .flatMap((e) =>
      e.artefatos.map(
        (nome, i): Entregavel => ({
          // Id fixo por projeto/etapa/posição: computadores diferentes geram o mesmo registro (troca de pacotes).
          id: `en-${projeto.id}-${e.id}-${i + 1}`, projetoId: projeto.id, etapaId: e.id, nome, tipoDocumentoId: tipoDocumentoSugerido(nome),
          obrigatorio: true, situacao: 'pendente', responsavelId: projeto.liderId, ordem: i + 1,
        }),
      ),
    );
}

/** KPIs a partir do texto da planilha (um por linha). Tipo, sentido e unidade são palpites para revisar. */
export function kpisDoTexto(projeto: Projeto): Kpi[] {
  const linhas = (projeto.kpisTexto ?? '').split(/\n|;/).map((l) => l.trim()).filter(Boolean);
  return linhas.map((nome, i): Kpi => {
    const financeiro = /\(R\$\)|economia|saving/i.test(nome);
    const gestao = /aderência a prazo|aderência ao cronograma/i.test(nome);
    return {
      id: `kpi-${projeto.id}-${i + 1}`,
      projetoId: projeto.id,
      codigo: `${projeto.codigo}-K${i + 1}`,
      nome: nome.replace(/\s*\((%|R\$)\)\s*$/, ''),
      tipoId: financeiro ? 'tipoKpi-1' : gestao ? 'tipoKpi-7' : /força de trabalho|horas/i.test(nome) ? 'tipoKpi-5' : 'tipoKpi-6',
      unidade: /\(%\)|índice|taxa|aderência|acuracidade|cobertura/i.test(nome) ? '%' : financeiro ? 'R$' : /força de trabalho|horas/i.test(nome) ? 'h' : '',
      sentido: /custo|tempo|redução|reprovação|lead time|perd|ruptura|corretiva|alarme|emergenc|geração|consumo/i.test(nome) ? 'menor' : 'maior',
      agregacao: financeiro ? 'soma' : 'media',
      ordem: i + 1,
    };
  });
}

export function proximoCodigoKpi(codigoProjeto: string, existentes: Kpi[]): string {
  const n = existentes.reduce((m, k) => {
    const r = /-K(\d+)$/.exec(k.codigo);
    return r ? Math.max(m, Number(r[1])) : m;
  }, 0);
  return `${codigoProjeto}-K${n + 1}`;
}
