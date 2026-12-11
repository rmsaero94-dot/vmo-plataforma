import type { Base } from '../../data/useBase';
import type { DadosProjeto } from '../../data/acoes';

interface Props {
  base: Base;
  valor: DadosProjeto;
  onChange: (v: DadosProjeto) => void;
  somenteLeitura?: boolean;
  /** Status só o gestor altera. */
  podeStatus?: boolean;
  /** Subprojeto herda o programa do pai. */
  programaFixo?: boolean;
  erros?: Partial<Record<keyof DadosProjeto, string>>;
}

export function validarProjeto(v: DadosProjeto, base: Base) {
  const erros: Partial<Record<keyof DadosProjeto, string>> = {};
  const backlog = base.lookups.find((l) => l.id === v.statusId)?.categoria === 'backlog';
  if (!v.nome.trim()) erros.nome = 'Informe o nome.';
  if (!v.programaId && !backlog) erros.programaId = 'Escolha o programa.';
  if (!backlog && (!v.inicioPlanejado || !v.fimPlanejado)) erros.fimPlanejado = 'Informe início e fim.';
  if (v.inicioPlanejado && v.fimPlanejado && v.fimPlanejado < v.inicioPlanejado) erros.fimPlanejado = 'O fim é anterior ao início.';
  return erros;
}

export function FormProjeto({ base, valor: v, onChange, somenteLeitura, podeStatus, programaFixo, erros = {} }: Props) {
  const set = <K extends keyof DadosProjeto>(k: K, val: DadosProjeto[K]) => onChange({ ...v, [k]: val });
  const programa = base.programa(v.programaId);
  const portes = base.portes.filter((p) => p.programaId === v.programaId).sort((a, b) => a.horasLider - b.horasLider);
  const pessoasAtivas = base.pessoas.filter((p) => p.ativo);
  const lideres = pessoasAtivas.filter((p) => p.perfil !== 'sponsor');
  const sponsors = pessoasAtivas.filter((p) => p.perfil === 'sponsor');
  const ativos = (kind: Parameters<Base['lista']>[0]) => base.lista(kind).filter((l) => l.ativo);
  const dis = somenteLeitura;

  const alternar = (k: 'objetivoIds' | 'equipeIds', id: string) => {
    const atual = v[k];
    set(k, atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]);
  };

  return (
    <div className="form">
      <label className="campo w3">
        <span>Programa</span>
        <select value={v.programaId ?? ''} disabled={dis || programaFixo} onChange={(e) => onChange({ ...v, programaId: e.target.value || undefined, porteId: undefined })}>
          <option value="">Sem programa (backlog)</option>
          {base.programas.filter((p) => p.ativo || p.id === v.programaId).map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
        {erros.programaId && <small className="erro">{erros.programaId}</small>}
      </label>
      <label className="campo w6">
        <span>Nome</span>
        <input value={v.nome} disabled={dis} onChange={(e) => set('nome', e.target.value)} autoFocus={!dis} />
        {erros.nome && <small className="erro">{erros.nome}</small>}
      </label>
      <label className="campo w3">
        <span>Porte {portes.length > 0 && '(horas do líder)'}</span>
        <select value={v.porteId ?? ''} disabled={dis || !portes.length} onChange={(e) => set('porteId', e.target.value || undefined)}>
          <option value="">—</option>
          {portes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.codigo} · {p.horasLider} h{p.beltReferencia ? ` · ${p.beltReferencia}` : ''}
            </option>
          ))}
        </select>
      </label>

      <label className="campo w12">
        <span>Objetivo</span>
        <textarea value={v.objetivo} disabled={dis} onChange={(e) => set('objetivo', e.target.value)} />
      </label>
      <label className="campo w12">
        <span>KPIs</span>
        <textarea value={v.kpisTexto} disabled={dis} onChange={(e) => set('kpisTexto', e.target.value)} style={{ minHeight: 60 }} />
      </label>

      <label className="campo w3">
        <span>Líder</span>
        <select value={v.liderId ?? ''} disabled={dis} onChange={(e) => set('liderId', e.target.value || undefined)}>
          <option value="">—</option>
          {lideres.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      <label className="campo w3">
        <span>Sponsor</span>
        <select value={v.sponsorId ?? ''} disabled={dis} onChange={(e) => set('sponsorId', e.target.value || undefined)}>
          <option value="">—</option>
          {sponsors.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      <label className="campo w3">
        <span>Início planejado</span>
        <input type="date" value={v.inicioPlanejado ?? ''} disabled={dis} onChange={(e) => set('inicioPlanejado', e.target.value || undefined)} />
      </label>
      <label className="campo w3">
        <span>Fim planejado</span>
        <input type="date" value={v.fimPlanejado ?? ''} disabled={dis} onChange={(e) => set('fimPlanejado', e.target.value || undefined)} />
        {erros.fimPlanejado && <small className="erro">{erros.fimPlanejado}</small>}
      </label>

      <label className="campo w3">
        <span>Status</span>
        <select value={v.statusId} disabled={dis || !podeStatus} onChange={(e) => set('statusId', e.target.value)}>
          {ativos('status').map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        </select>
      </label>
      {programa?.logo === 'vetor' && (
        <label className="campo w3">
          <span>Trilha</span>
          <select value={v.trilha ?? 'cascata'} disabled={dis} onChange={(e) => set('trilha', e.target.value as DadosProjeto['trilha'])}>
            <option value="cascata">Cascata</option>
            <option value="agil">Ágil</option>
          </select>
        </label>
      )}
      {programa?.logo === 'fluxo' && (
        <label className="campo w3">
          <span>Papel da Excelência</span>
          <select value={v.papelExcelencia ?? 'executora'} disabled={dis} onChange={(e) => set('papelExcelencia', e.target.value as DadosProjeto['papelExcelencia'])}>
            <option value="executora">Executora</option>
            <option value="mentora">Mentora</option>
          </select>
        </label>
      )}
      <label className="campo w3">
        <span>Frente</span>
        <select value={v.frenteId ?? ''} disabled={dis} onChange={(e) => set('frenteId', e.target.value || undefined)}>
          <option value="">—</option>
          {ativos('frente').map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </label>
      <label className="campo w3">
        <span>Origem</span>
        <select value={v.origemId ?? ''} disabled={dis} onChange={(e) => set('origemId', e.target.value || undefined)}>
          <option value="">—</option>
          {ativos('origem').map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </label>
      <label className="campo w3">
        <span>Unidade</span>
        <select value={v.unidadeId ?? ''} disabled={dis} onChange={(e) => set('unidadeId', e.target.value || undefined)}>
          <option value="">—</option>
          {ativos('unidade').map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </label>

      <div className="campo w12">
        <span>Objetivos estratégicos</span>
        <div className="chips">
          {ativos('objetivo').map((o) => (
            <label key={o.id} className={v.objetivoIds.includes(o.id) ? 'on' : ''} title={o.nome}>
              <input type="checkbox" disabled={dis} checked={v.objetivoIds.includes(o.id)} onChange={() => alternar('objetivoIds', o.id)} />
              {o.codigo ?? o.nome}
            </label>
          ))}
        </div>
      </div>
      <div className="campo w12">
        <span>Equipe</span>
        <div className="chips">
          {lideres.map((p) => (
            <label key={p.id} className={v.equipeIds.includes(p.id) ? 'on' : ''}>
              <input type="checkbox" disabled={dis} checked={v.equipeIds.includes(p.id)} onChange={() => alternar('equipeIds', p.id)} />
              {p.nome}
            </label>
          ))}
        </div>
      </div>
      <label className="campo w12">
        <span>Observações</span>
        <textarea value={v.observacoes ?? ''} disabled={dis} onChange={(e) => set('observacoes', e.target.value)} style={{ minHeight: 60 }} />
      </label>
    </div>
  );
}
