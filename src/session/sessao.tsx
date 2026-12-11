import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Pessoa } from '../domain/types';
import { useTabela } from '../data/store';

// Fase local: o usuário escolhe quem é (seletor no topo).
// Fase servidor: a identidade vem do login Microsoft (Entra ID) e este seletor sai.
const CHAVE = 'vmo.usuarioId';

interface Sessao {
  usuario?: Pessoa;
  pessoas: Pessoa[];
  trocarUsuario: (id: string) => void;
}

const Ctx = createContext<Sessao>({ pessoas: [], trocarUsuario: () => {} });

export function SessaoProvider({ children }: { children: ReactNode }) {
  const pessoas = useTabela<Pessoa>('pessoas') ?? [];
  const [id, setId] = useState<string | null>(() => localStorage.getItem(CHAVE));
  const usuario = pessoas.find((p) => p.id === id && p.ativo) ?? pessoas.find((p) => p.perfil === 'gestor');
  const trocarUsuario = (novo: string) => {
    localStorage.setItem(CHAVE, novo);
    setId(novo);
  };
  return <Ctx.Provider value={{ usuario, pessoas, trocarUsuario }}>{children}</Ctx.Provider>;
}

export const useSessao = () => useContext(Ctx);
