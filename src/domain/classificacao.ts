// Sugestões de unidade e setor a partir do nome do projeto (carga inicial). São palpites para o gestor revisar
// no cadastro do projeto; nada aqui sobrescreve um valor já preenchido.

export const SETORES = [
  'Operações',
  'Manutenção e Engenharia',
  'Suprimentos',
  'Aduaneiro e Fiscal',
  'Financeiro e Controladoria',
  'Tecnologia da Informação',
  'Pessoas',
  'SSMA',
  'Jurídico',
];

/** Unidade nova para os projetos "- Líquidos" (os 3 terminais de Santos). */
export const UNIDADE_LIQUIDOS = 'Líquidos · Santos';

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Pelo sufixo do nome: "- Líquidos", "- Sólidos", "- Líquidos e Sólidos". Sem sufixo: Corporativo. */
export function unidadeSugerida(nome: string): string {
  const n = sem(nome);
  const liq = /liquidos/.test(n);
  const sol = /solidos/.test(n);
  if (liq && sol) return 'Corporativo';
  if (liq) return UNIDADE_LIQUIDOS;
  if (sol) return 'Ageo Novo Remanso';
  return 'Corporativo';
}

const REGRAS: [RegExp, string][] = [
  [/juridic/, 'Jurídico'],
  [/residuo|meio ambiente/, 'SSMA'],
  [/\brh\b|pessoas/, 'Pessoas'],
  [/aduane|fiscal|documental/, 'Aduaneiro e Fiscal'],
  [/compra|suprimento|materia|sourcing/, 'Suprimentos'],
  [/manutenc|tanque|alarme|engenharia/, 'Manutenção e Engenharia'],
  [/data|dados|plataforma|arquivo|chamado|erp/, 'Tecnologia da Informação'],
  [/custo|obz|economic|viage/, 'Financeiro e Controladoria'],
];

/** Primeira regra que casa com o nome; o resto vai para Operações. */
export function setorSugerido(nome: string): string {
  const n = sem(nome);
  return REGRAS.find(([r]) => r.test(n))?.[1] ?? 'Operações';
}
