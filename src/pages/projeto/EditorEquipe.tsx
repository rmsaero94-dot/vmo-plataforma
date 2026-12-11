import { gerarId } from '../../domain/id';
import { Plus, X } from 'lucide-react';
import type { Base } from '../../data/useBase';
import type { MembroEquipe } from '../../domain/types';

const LIVRE = '__livre';

/** Equipe do projeto: pessoa cadastrada ou nome livre (quem não usa a plataforma). */
export function EditorEquipe({ base, equipe, onChange, somenteLeitura }: { base: Base; equipe: MembroEquipe[]; onChange: (e: MembroEquipe[]) => void; somenteLeitura?: boolean }) {
  const pessoas = base.pessoas.filter((p) => p.ativo && p.perfil !== 'sponsor');
  const alterar = (id: string, m: Partial<MembroEquipe>) => onChange(equipe.map((x) => (x.id === id ? { ...x, ...m } : x)));

  if (somenteLeitura) {
    if (!equipe.length) return <div className="fraco">Sem equipe definida.</div>;
    return (
      <div className="chips">
        {equipe.map((m) => (
          <span key={m.id} className="tag">
            {m.pessoaId ? base.pessoa(m.pessoaId)?.nome : m.nomeLivre}
            {m.papel && <span className="fraco">· {m.papel}</span>}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {equipe.map((m) => {
        const livre = !m.pessoaId;
        return (
          <div key={m.id} style={{ display: 'grid', gridTemplateColumns: livre ? 'minmax(160px,1fr) minmax(160px,1fr) minmax(140px,1fr) auto' : 'minmax(160px,2fr) minmax(140px,1fr) auto', gap: 8 }}>
            <select
              aria-label="Membro"
              value={m.pessoaId ?? LIVRE}
              onChange={(e) => alterar(m.id, e.target.value === LIVRE ? { pessoaId: undefined } : { pessoaId: e.target.value, nomeLivre: undefined })}
            >
              {pessoas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
              <option value={LIVRE}>Outra pessoa (nome livre)</option>
            </select>
            {livre && <input placeholder="Nome" value={m.nomeLivre ?? ''} onChange={(e) => alterar(m.id, { nomeLivre: e.target.value })} />}
            <input placeholder="Papel (ex.: ponto focal, especialista)" value={m.papel ?? ''} onChange={(e) => alterar(m.id, { papel: e.target.value })} />
            <button type="button" className="btn so-icone" aria-label="Remover membro" onClick={() => onChange(equipe.filter((x) => x.id !== m.id))}>
              <X size={15} />
            </button>
          </div>
        );
      })}
      <div>
        <button type="button" className="btn peq" onClick={() => onChange([...equipe, { id: gerarId(), pessoaId: undefined, nomeLivre: '' }])}>
          <Plus size={14} /> Adicionar membro
        </button>
      </div>
    </div>
  );
}
