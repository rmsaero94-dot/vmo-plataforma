import type { Kpi, MembroEquipe, Projeto } from './types.ts';

// Proposta devolvida: o gestor devolve, o sistema guarda uma foto da ficha e dos KPIs.
// No reenvio, a tela de aprovação compara a foto com a proposta atual e destaca o que o líder mudou.

export const CAMPOS_PROPOSTA = [
  'programaId', 'nome', 'porteId', 'objetivo', 'liderId', 'sponsorId', 'inicioPlanejado', 'fimPlanejado',
  'trilha', 'papelExcelencia', 'frenteId', 'origemId', 'unidadeId', 'setorId', 'objetivoIds', 'equipe', 'observacoes',
] as const;

export type CampoProposta = (typeof CAMPOS_PROPOSTA)[number] | 'kpis';

export const ROTULOS_PROPOSTA: Record<CampoProposta, string> = {
  programaId: 'Programa', nome: 'Nome', porteId: 'Porte', objetivo: 'Objetivo', liderId: 'Líder', sponsorId: 'Sponsor',
  inicioPlanejado: 'Início planejado', fimPlanejado: 'Fim planejado', trilha: 'Trilha', papelExcelencia: 'Papel da Excelência',
  frenteId: 'Frente', origemId: 'Origem', unidadeId: 'Unidade', setorId: 'Setor', objetivoIds: 'Objetivos estratégicos',
  equipe: 'Equipe', observacoes: 'Observações', kpis: 'KPIs',
};

export interface FotoProposta {
  em: string;
  campos: Partial<Pick<Projeto, (typeof CAMPOS_PROPOSTA)[number]>>;
  kpis: string[];
}

const equipe = (e: MembroEquipe[] = []) => e.map((m) => `${m.pessoaId ?? m.nomeLivre ?? ''}|${m.papel ?? ''}`).sort();

/** Assinatura de um KPI: o que o gestor avalia na proposta. */
const assinaturaKpi = (k: Kpi) =>
  [k.nome, k.tipoId, k.unidade, k.sentido, k.agregacao, k.linhaBase, k.minimo, k.meta, k.superacao, k.formaMedicao, k.responsavelId, k.inicioMedicao]
    .map((v) => (v ?? '') + '')
    .join('|');

function normal(campo: (typeof CAMPOS_PROPOSTA)[number], v: unknown): string {
  if (campo === 'equipe') return JSON.stringify(equipe(v as MembroEquipe[]));
  if (campo === 'objetivoIds') return JSON.stringify([...((v as string[]) ?? [])].sort());
  return v === undefined || v === null ? '' : String(v).trim();
}

export function fotografarProposta(p: Projeto, kpis: Kpi[], em: string): FotoProposta {
  const campos: FotoProposta['campos'] = {};
  for (const c of CAMPOS_PROPOSTA) (campos as Record<string, unknown>)[c] = p[c];
  return { em, campos, kpis: kpis.filter((k) => k.projetoId === p.id).map(assinaturaKpi).sort() };
}

/** Campos que mudaram desde a devolução. */
export function camposAlterados(foto: FotoProposta, p: Projeto, kpis: Kpi[]): CampoProposta[] {
  const mudou: CampoProposta[] = CAMPOS_PROPOSTA.filter((c) => normal(c, foto.campos[c]) !== normal(c, p[c]));
  const atuais = kpis.filter((k) => k.projetoId === p.id).map(assinaturaKpi).sort();
  if (JSON.stringify(atuais) !== JSON.stringify(foto.kpis)) mudou.push('kpis');
  return mudou;
}
