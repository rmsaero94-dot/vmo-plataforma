import { useMemo } from 'react';
import { useTabela } from './store';
import type { Etapa, EtapaProjeto, Lookup, LookupKind, Pessoa, Porte, Programa, Projeto } from '../domain/types';
import { categoriaStatus, farolPrazo, type Farol } from '../domain/rules';

export interface Base {
  programas: Programa[];
  lookups: Lookup[];
  pessoas: Pessoa[];
  projetos: Projeto[];
  etapas: Etapa[];
  portes: Porte[];
  etapasProjeto: EtapaProjeto[];
  lista: (kind: LookupKind) => Lookup[];
  programa: (id?: string) => Programa | undefined;
  pessoa: (id?: string) => Pessoa | undefined;
  categoria: (p: Projeto) => ReturnType<typeof categoriaStatus>;
  farol: (p: Projeto) => Farol;
  etapasDe: (p: Projeto) => (EtapaProjeto & { etapa: Etapa })[];
}

/** Tabelas mais usadas, já ordenadas, com atalhos. undefined enquanto carrega. */
export function useBase(): Base | undefined {
  const programas = useTabela<Programa>('programas');
  const lookups = useTabela<Lookup>('lookups');
  const pessoas = useTabela<Pessoa>('pessoas');
  const projetos = useTabela<Projeto>('projetos');
  const etapas = useTabela<Etapa>('etapas');
  const portes = useTabela<Porte>('portes');
  const etapasProjeto = useTabela<EtapaProjeto>('etapasProjeto');

  return useMemo(() => {
    if (!programas || !lookups || !pessoas || !projetos || !etapas || !portes || !etapasProjeto) return undefined;
    const progs = [...programas].sort((a, b) => a.ordem - b.ordem);
    const looks = [...lookups].sort((a, b) => a.ordem - b.ordem);
    const status = looks.filter((l) => l.kind === 'status');
    const etapaPorId = new Map(etapas.map((e) => [e.id, e]));
    const porProjeto = new Map<string, EtapaProjeto[]>();
    etapasProjeto.forEach((ep) => porProjeto.set(ep.projetoId, [...(porProjeto.get(ep.projetoId) ?? []), ep]));
    const etapasDe = (p: Projeto) =>
      (porProjeto.get(p.id) ?? [])
        .filter((ep) => etapaPorId.has(ep.etapaId))
        .map((ep) => ({ ...ep, etapa: etapaPorId.get(ep.etapaId)! }))
        .sort((a, b) => a.etapa.ordem - b.etapa.ordem);
    return {
      programas: progs,
      lookups: looks,
      pessoas: [...pessoas].sort((a, b) => a.nome.localeCompare(b.nome)),
      projetos: [...projetos].sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true })),
      etapas: [...etapas].sort((a, b) => a.ordem - b.ordem),
      portes,
      etapasProjeto,
      lista: (kind) => looks.filter((l) => l.kind === kind),
      programa: (id) => progs.find((p) => p.id === id),
      pessoa: (id) => pessoas.find((p) => p.id === id),
      categoria: (p) => categoriaStatus(p.statusId, status),
      farol: (p) => farolPrazo(p, porProjeto.get(p.id) ?? [], categoriaStatus(p.statusId, status)),
      etapasDe,
    };
  }, [programas, lookups, pessoas, projetos, etapas, portes, etapasProjeto]);
}
