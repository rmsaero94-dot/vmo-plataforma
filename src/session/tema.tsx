import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type PreferenciaTema = 'claro' | 'escuro' | 'auto';
type Resolvido = 'claro' | 'escuro';

const CHAVE = 'vmo.tema';
const midia = () => window.matchMedia('(prefers-color-scheme: dark)');

const Ctx = createContext<{ preferencia: PreferenciaTema; tema: Resolvido; mudar: (p: PreferenciaTema) => void }>({
  preferencia: 'auto',
  tema: 'claro',
  mudar: () => {},
});

export function TemaProvider({ children }: { children: ReactNode }) {
  const [preferencia, setPreferencia] = useState<PreferenciaTema>(() => (localStorage.getItem(CHAVE) as PreferenciaTema) || 'auto');
  const [sistemaEscuro, setSistemaEscuro] = useState(() => midia().matches);

  useEffect(() => {
    const m = midia();
    const ouvir = (e: MediaQueryListEvent) => setSistemaEscuro(e.matches);
    m.addEventListener('change', ouvir);
    return () => m.removeEventListener('change', ouvir);
  }, []);

  const tema: Resolvido = preferencia === 'auto' ? (sistemaEscuro ? 'escuro' : 'claro') : preferencia;
  useEffect(() => {
    document.documentElement.dataset.tema = tema;
  }, [tema]);

  const mudar = (p: PreferenciaTema) => {
    localStorage.setItem(CHAVE, p);
    setPreferencia(p);
  };
  return <Ctx.Provider value={{ preferencia, tema, mudar }}>{children}</Ctx.Provider>;
}

export const useTema = () => useContext(Ctx);
