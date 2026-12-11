import type { Pessoa, Projeto } from './types';

// Regras de acesso por perfil. Na fase servidor, a API repete estas checagens.
export const pode = {
  verDadosSensiveis: (u?: Pessoa) => u?.perfil === 'gestor', // HH, custo da área, capacidade, performance
  editarCadastros: (u?: Pessoa) => u?.perfil === 'gestor',
  aprovar: (u?: Pessoa) => u?.perfil === 'gestor',
  criarProjeto: (u?: Pessoa) => u?.perfil === 'gestor' || u?.perfil === 'lider',
  gerenciarDados: (u?: Pessoa) => u?.perfil === 'gestor',
  /** Mudar o status do projeto (inclusive cancelar) e excluir: só o coordenador (gestor). */
  cancelarOuExcluir: (u?: Pessoa) => u?.perfil === 'gestor',

  /** Ficha completa: gestor sempre; líder só no próprio projeto já aprovado. */
  editarProjeto: (u: Pessoa | undefined, p: Projeto) =>
    u?.perfil === 'gestor' || (u?.perfil === 'lider' && p.liderId === u.id && p.aprovacao === 'aprovado'),

  /** Proposta de entrada: o líder ajusta enquanto aguarda aprovação ou após devolução. */
  editarProposta: (u: Pessoa | undefined, p: Projeto) =>
    u?.perfil === 'gestor' || (u?.perfil === 'lider' && p.criadoPor === u.id && p.aprovacao !== 'aprovado'),
};
