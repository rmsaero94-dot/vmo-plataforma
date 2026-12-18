import type { Base } from '../../data/useBase';
import type { DadosProjeto } from '../../data/acoes';
import { EditorEquipe } from './EditorEquipe';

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
  /** Campos alterados pelo líder desde a devolução (destacados na aprovação). */
  alterados?: Set<string>;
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

export function FormProjeto({ base, valor: v, onChange, somenteLeitura, podeStatus, programaFixo, erros = {}, alterados }: Props) {
  const cls = (w: string, k: string) => `campo ${w}${alterados?.has(k) ? ' alterado' : ''}`;
  const marca = (k: string) => alterados?.has(k) && <em className="marca-alterado">Alterado</em>;
  const set = <K extends keyof DadosProjeto>(k: K, val: DadosProjeto[K]) => onChange({ ...v, [k]: val });
  const programa = base.programa(v.programaId);
  const portes = base.portes.filter((p) => p.programaId === v.programaId).sort((a, b) => a.horasLider - b.horasLider);
  const pessoasAtivas = base.pessoas.filter((p) => p.ativo);
  const lideres = pessoasAtivas.filter((p) => p.perfil !== 'sponsor');
  const sponsors = pessoasAtivas.filter((p) => p.perfil === 'sponsor');
  const ativos = (kind: Parameters<Base['lista']>[0]) => base.lista(kind).filter((l) => l.ativo);
  const dis = somenteLeitura;

  const alternar = (k: 'objetivoIds', id: string) => {
    const atual = v[k];
    set(k, atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]);
  };

  return (
    <div className="form">
      <label className={cls('w3', 'programaId')}>
        <span>Programa{marca('programaId')}</span>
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
      <label className={cls('w6', 'nome')}>
        <span>Nome{marca('nome')}</span>
        <input value={v.nome} disabled={dis} onChange={(e) => set('nome', e.target.value)} autoFocus={!dis} />
        {erros.nome && <small className="erro">{erros.nome}</small>}
      </label>
      <label className={cls('w3', 'porteId')}>
        <span>Porte {portes.length > 0 && '(horas do líder)'}{marca('porteId')}</span>
        <select value={v.porteId ?? ''} disabled={dis || !portes.length} onChange={(e) => set('porteId', e.target.value || undefined)}>
          <option value="">—</option>
          {portes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.codigo} · {p.horasLider} h{p.beltReferencia ? ` · ${p.beltReferencia}` : ''}
            </option>
          ))}
        </select>
      </label>

      <label className={cls('w12', 'objetivo')}>
        <span>Objetivo{marca('objetivo')}</span>
        <textarea value={v.objetivo} disabled={dis} onChange={(e) => set('objetivo', e.target.value)} />
      </label>
      <label className={cls('w3', 'liderId')}>
        <span>Líder{marca('liderId')}</span>
        <select value={v.liderId ?? ''} disabled={dis} onChange={(e) => set('liderId', e.target.value || undefined)}>
          <option value="">—</option>
          {lideres.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      <label className={cls('w3', 'sponsorId')}>
        <span>Sponsor{marca('sponsorId')}</span>
        <select value={v.sponsorId ?? ''} disabled={dis} onChange={(e) => set('sponsorId', e.target.value || undefined)}>
          <option value="">—</option>
          {sponsors.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      <label className={cls('w3', 'inicioPlanejado')}>
        <span>Início planejado{marca('inicioPlanejado')}</span>
        <input type="date" value={v.inicioPlanejado ?? ''} disabled={dis} onChange={(e) => set('inicioPlanejado', e.target.value || undefined)} />
      </label>
      <label className={cls('w3', 'fimPlanejado')}>
        <span>Fim planejado{marca('fimPlanejado')}</span>
        <input type="date" value={v.fimPlanejado ?? ''} disabled={dis} onChange={(e) => set('fimPlanejado', e.target.value || undefined)} />
        {erros.fimPlanejado && <small className="erro">{erros.fimPlanejado}</small>}
      </label>

      <label className={cls('w3', 'statusId')}>
        <span>Status{marca('statusId')}</span>
        <select value={v.statusId} disabled={dis || !podeStatus} onChange={(e) => set('statusId', e.target.value)}>
          {ativos('status').map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        </select>
      </label>
      {programa?.logo === 'vetor' && (
        <label className={cls('w3', 'trilha')}>
          <span>Trilha{marca('trilha')}</span>
          <select value={v.trilha ?? 'cascata'} disabled={dis} onChange={(e) => set('trilha', e.target.value as DadosProjeto['trilha'])}>
            <option value="cascata">Cascata</option>
            <option value="agil">Ágil</option>
          </select>
        </label>
      )}
      {programa?.logo === 'fluxo' && (
        <label className={cls('w3', 'papelExcelencia')}>
          <span>Papel da Excelência{marca('papelExcelencia')}</span>
          <select value={v.papelExcelencia ?? 'executora'} disabled={dis} onChange={(e) => set('papelExcelencia', e.target.value as DadosProjeto['papelExcelencia'])}>
            <option value="executora">Executora</option>
            <option value="mentora">Mentora</option>
          </select>
        </label>
      )}
      <label className={cls('w3', 'frenteId')}>
        <span>Frente{marca('frenteId')}</span>
        <select value={v.frenteId ?? ''} disabled={dis} onChange={(e) => set('frenteId', e.target.value || undefined)}>
          <option value="">—</option>
          {ativos('frente').map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </label>
      <label className={cls('w3', 'origemId')}>
        <span>Origem{marca('origemId')}</span>
        <select value={v.origemId ?? ''} disabled={dis} onChange={(e) => set('origemId', e.target.value || undefined)}>
          <option value="">—</option>
          {ativos('origem').map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </label>
      <label className={cls('w3', 'unidadeId')}>
        <span>Unidade{marca('unidadeId')}</span>
        <select value={v.unidadeId ?? ''} disabled={dis} onChange={(e) => set('unidadeId', e.target.value || undefined)}>
          <option value="">—</option>
          {ativos('unidade').map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </label>
      <label className={cls('w3', 'setorId')}>
        <span>Setor{marca('setorId')}</span>
        <select value={v.setorId ?? ''} disabled={dis} onChange={(e) => set('setorId', e.target.value || undefined)}>
          <option value="">—</option>
          {ativos('setor').map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </label>

      <div className={cls('w12', 'objetivoIds')}>
        <span>Objetivos estratégicos{marca('objetivoIds')}</span>
        <div className="chips">
          {ativos('objetivo').map((o) => (
            <label key={o.id} className={v.objetivoIds.includes(o.id) ? 'on' : ''} title={o.nome}>
              <input type="checkbox" disabled={dis} checked={v.objetivoIds.includes(o.id)} onChange={() => alternar('objetivoIds', o.id)} />
              {o.codigo ?? o.nome}
            </label>
          ))}
        </div>
      </div>
      <div className={cls('w12', 'equipe')}>
        <span>Equipe{marca('equipe')}</span>
        <EditorEquipe base={base} equipe={v.equipe} somenteLeitura={dis} onChange={(equipe) => set('equipe', equipe)} />
      </div>
      <label className={cls('w12', 'observacoes')}>
        <span>Observações{marca('observacoes')}</span>
        <textarea value={v.observacoes ?? ''} disabled={dis} onChange={(e) => set('observacoes', e.target.value)} style={{ minHeight: 60 }} />
      </label>
    </div>
  );
}
