// Mesclagem de pacotes por registro (líder ↔ gestor), sem servidor.
// Cada registro do projeto carrega alteradoEm (carimbo gravado pela base a cada alteração).
// Regras: nos dois lados → fica o mais recente; só aqui → fica, a não ser que o outro lado o tenha excluído;
// só no pacote → entra, a não ser que tenha sido excluído aqui.

export interface ComCarimbo {
  id: string;
  alteradoEm?: string;
}

export interface Contagem {
  novos: number;
  atualizados: number;
  removidos: number;
}

export const contagemVazia = (): Contagem => ({ novos: 0, atualizados: 0, removidos: 0 });

export function mesclarRegistros<T extends ComCarimbo>(
  locais: T[],
  remotos: T[],
  excluidosRemoto: Set<string>,
  excluidosLocal: Set<string>,
  conta: Contagem = contagemVazia(),
): { gravar: T[]; remover: string[] } {
  const porIdRemoto = new Map(remotos.map((r) => [r.id, r]));
  const idsLocais = new Set(locais.map((l) => l.id));
  const gravar: T[] = [];
  const remover: string[] = [];
  for (const l of locais) {
    const r = porIdRemoto.get(l.id);
    if (r) {
      if ((r.alteradoEm ?? '') > (l.alteradoEm ?? '')) (gravar.push(r), conta.atualizados++);
    } else if (excluidosRemoto.has(l.id)) (remover.push(l.id), conta.removidos++);
  }
  for (const r of remotos) if (!idsLocais.has(r.id) && !excluidosLocal.has(r.id)) (gravar.push(r), conta.novos++);
  return { gravar, remover };
}

/**
 * Registros excluídos desde a última troca: estavam na foto da última troca e não existem mais.
 * Somam-se aos já conhecidos, para que a exclusão chegue mesmo se um pacote se perder.
 */
export function excluidosDesde(foto: { ids: string[]; excluidos: string[] } | undefined, atuais: string[]): string[] {
  if (!foto) return [];
  const agora = new Set(atuais);
  return [...new Set([...foto.excluidos, ...foto.ids.filter((id) => !agora.has(id))])].filter((id) => !agora.has(id));
}
