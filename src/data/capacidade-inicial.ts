// Dados iniciais de capacidade, do Estudo de Capacidade 2027 (planilha Rev.09, abas Premissas capacidade e Outras atividades).
import { gerarId } from '../domain/id';
import type { Atividade, Lookup, Parametro, Pessoa } from '../domain/types';
import carteira from './carteira-2027.json';

/** Fator de liderança por maturidade (Premissas capacidade). */
export const FATORES: Record<string, number> = { 'Flávio Augusto': 1.05, 'Melannie Sena': 1.05, 'Isabella Gonzaga': 1.15 };

/** Horas usadas na planilha (porte × fator, com ajustes como o ERP). */
export const HORAS_CARTEIRA = carteira.horas as Record<string, number>;

const ATIVIDADES: [pessoa: string, nome: string, frente: string, horasMes: number, inicio: number, fim: number][] = [
  ['Richelmy Sanches', 'Ciclo anual do Capex', 'Lastro', 15, 5, 12],
  ['Richelmy Sanches', 'Ciclo anual do PE', 'Gestão', 15, 5, 12],
  ['Richelmy Sanches', 'Decisões de portfólio', 'Gestão', 5, 1, 12],
  ['Richelmy Sanches', 'Comitê Executivo (bimestral)', 'Gestão', 3, 1, 12],
  ['Richelmy Sanches', 'Gestão de pessoas', 'Gestão', 18, 1, 12],
  ['Richelmy Sanches', 'Rodada com acionistas', 'Gestão', 16 / 12, 1, 12],
  ['Richelmy Sanches', 'Mentoria interna de projetos · Vetor', 'Vetor', 10, 1, 12],
  ['Richelmy Sanches', 'Mentoria interna de projetos · Fluxo', 'Fluxo', 10, 1, 12],
  ['Richelmy Sanches', 'Mentoria interna de projetos · Lastro', 'Lastro', 10, 1, 12],
  ['Especialista', 'Owner do Fluxo', 'Fluxo', 25, 1, 12],
  ['Camila Braga', 'Owner do Vetor', 'Vetor', 20, 1, 12],
  ['Melannie Sena', 'Owner do Lastro', 'Lastro', 10, 1, 12],
  ['Melannie Sena', 'Ciclo anual do Capex (apoio)', 'Lastro', 7.5, 5, 12],
  ['Melannie Sena', 'Ciclo anual do PE (apoio)', 'Gestão', 7.5, 5, 12],
  ['Melannie Sena', 'Gestão do PPR', 'Gestão', 4, 1, 12],
  ['Isabella Gonzaga', 'Semana de Inovação', 'Fluxo', 30, 7, 10],
  ['Isabella Gonzaga', 'Secretaria do programa', 'Gestão', 30, 1, 12],
];

export function atividadesIniciais(pessoas: Pessoa[], ano = '2027'): Atividade[] {
  const mes = (n: number) => `${ano}-${String(n).padStart(2, '0')}`;
  return ATIVIDADES.flatMap(([nomePessoa, nome, frente, horasMes, ini, fim]) => {
    const p = pessoas.find((x) => x.nome === nomePessoa);
    return p ? [{ id: gerarId(), pessoaId: p.id, nome, frente, horasMes, inicio: mes(ini), fim: mes(fim) }] : [];
  });
}

export const CATEGORIAS_CUSTO: Lookup[] = ['Material', 'Serviço de terceiros', 'Software e licenças', 'Viagem', 'Treinamento', 'Outro'].map((nome, i) => ({
  id: `categoriaCusto-${i + 1}`, kind: 'categoriaCusto', nome, ordem: i + 1, ativo: true,
}));

export const PARAMETROS_V3: Parametro[] = [{ chave: 'capacidade.ano', valor: '2027' }];
