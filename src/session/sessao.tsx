import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Pessoa } from '../domain/types';
import { useTabela } from '../data/store';
import { temAcesso } from '../domain/senha';
import { Login } from './Login';

// Fase local: login com usuário e senha definidos pelo gestor (hash na base do navegador).
// Fase servidor: a identidade vem da conta Microsoft (Entra ID); perfis e permissões continuam iguais.
const CHAVE = 'vmo.sessao';

interface Sessao {
  usuario?: Pessoa;
  pessoas: Pessoa[];
  entrar: (id: string) => void;
  sair: () => void;
}

const Ctx = createContext<Sessao>({ pessoas: [], entrar: () => {}, sair: () => {} });

export function SessaoProvider({ children }: { children: ReactNode }) {
  const lidas = useTabela<Pessoa>('pessoas');
  const pessoas = lidas ?? [];
  const [id, setId] = useState<string | null>(() => sessionStorage.getItem(CHAVE));
  const entrar = (novo: string) => {
    sessionStorage.setItem(CHAVE, novo);
    setId(novo);
  };
  const sair = () => {
    sessionStorage.removeItem(CHAVE);
    setId(null);
  };
  // Acesso bloqueado, pessoa inativada ou senha redefinida pelo gestor: a sessão cai na hora.
  const usuario = pessoas.find((p) => p.id === id && temAcesso(p));
  const valor = { usuario, pessoas, entrar, sair };
  if (!lidas) return null;
  return <Ctx.Provider value={valor}>{usuario && !usuario.trocarSenha ? children : <Login />}</Ctx.Provider>;
}

export const useSessao = () => useContext(Ctx);
