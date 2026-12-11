// Pacote de projetos: troca de dados entre computadores na fase local (líder ↔ gestor), sem servidor.
import type { Projeto } from './types.ts';

export type SituacaoPacote = 'novo' | 'mais_recente' | 'mais_antigo' | 'igual';

export interface ItemPacote {
  id: string;
  codigo: string;
  nome: string;
  situacao: SituacaoPacote;
  /** Projeto novo com código já usado aqui por outro projeto: será renumerado. */
  codigoEmUso: boolean;
  /** Marcado por padrão: tudo que não é igual. */
  sugerido: boolean;
}

/** Compara cada projeto do pacote com a base local pela data da última atualização. */
export function analisarPacote(locais: Pick<Projeto, 'id' | 'codigo' | 'atualizadoEm'>[], doPacote: Pick<Projeto, 'id' | 'codigo' | 'nome' | 'atualizadoEm'>[]): ItemPacote[] {
  const porId = new Map(locais.map((p) => [p.id, p]));
  return doPacote.map((p) => {
    const local = porId.get(p.id);
    const situacao: SituacaoPacote = !local ? 'novo' : p.atualizadoEm > local.atualizadoEm ? 'mais_recente' : p.atualizadoEm < local.atualizadoEm ? 'mais_antigo' : 'igual';
    return {
      id: p.id,
      codigo: p.codigo,
      nome: p.nome,
      situacao,
      codigoEmUso: !local && locais.some((l) => l.codigo === p.codigo),
      // A importação mescla registro a registro: só o que é igual não precisa entrar.
      sugerido: situacao !== 'igual',
    };
  });
}

/** Inclui os subprojetos (em qualquer nível) dos projetos escolhidos. */
export function comSubprojetos(ids: string[], todos: Pick<Projeto, 'id' | 'paiId'>[]): string[] {
  const set = new Set(ids);
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const p of todos) if (p.paiId && set.has(p.paiId) && !set.has(p.id)) (set.add(p.id), (mudou = true));
  }
  return [...set];
}
