import { useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { useBase, type Base } from '../data/useBase';
import { useSessao } from '../session/sessao';
import { novoId, salvar, salvarParametro, useTabela } from '../data/store';
import { pode } from '../domain/permissoes';
import type { Etapa, Lookup, LookupKind, Parametro, Pessoa, Porte, Programa, StatusCategoria } from '../domain/types';
import { Abas, Carregando } from '../ui/componentes';

type Aba = 'programas' | 'etapas' | 'portes' | 'pessoas' | LookupKind | 'parametros';

const ABAS: [Aba, string][] = [
  ['programas', 'Programas'],
  ['etapas', 'Etapas e gates'],
  ['portes', 'Portes'],
  ['pessoas', 'Pessoas'],
  ['status', 'Status'],
  ['objetivo', 'Objetivos estratégicos'],
  ['frente', 'Frentes'],
  ['origem', 'Origens'],
  ['unidade', 'Unidades'],
  ['setor', 'Setores'],
  ['diretoria', 'Diretorias'],
  ['cargo', 'Cargos'],
  ['tipoKpi', 'Tipos de KPI'],
  ['tipoDocumento', 'Tipos de documento'],
  ['categoriaCusto', 'Categorias de custo'],
  ['parametros', 'Parâmetros'],
];

export function Cadastros() {
  const base = useBase();
  const { usuario } = useSessao();
  const [aba, setAba] = useState<Aba>('programas');
  if (!base || !usuario) return <Carregando />;
  if (!pode.editarCadastros(usuario)) return <div className="vazio">Acesso restrito ao gestor.</div>;
  const gravar = <T extends { id: string }>(tabela: Parameters<typeof salvar>[0], r: T) => salvar(tabela, r, usuario.id);

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Cadastros</h1>
        </div>
      </div>
      <Abas abas={ABAS} ativa={aba} onChange={setAba} />
      {aba === 'programas' && <Programas base={base} gravar={gravar} />}
      {aba === 'etapas' && <Etapas base={base} gravar={gravar} />}
      {aba === 'portes' && <Portes base={base} gravar={gravar} />}
      {aba === 'pessoas' && <Pessoas base={base} gravar={gravar} />}
      {aba === 'parametros' && <Parametros />}
      {!['programas', 'etapas', 'portes', 'pessoas', 'parametros'].includes(aba) && <Lista base={base} kind={aba as LookupKind} gravar={gravar} />}
    </>
  );
}

type Gravar = <T extends { id: string }>(tabela: Parameters<typeof salvar>[0], r: T) => void;

function Tabela({ cabecalho, children, onNovo, rotuloNovo = 'Adicionar', topo }: { cabecalho: string[]; children: ReactNode; onNovo?: () => void; rotuloNovo?: string; topo?: ReactNode }) {
  return (
    <div className="card tabela-wrap">
      {(onNovo || topo) && (
        <div className="card-topo">
          {topo}
          {onNovo && (
            <button className="btn" style={{ marginLeft: 'auto' }} onClick={onNovo}>
              <Plus size={15} /> {rotuloNovo}
            </button>
          )}
        </div>
      )}
      <table className="tabela">
        <thead>
          <tr>
            {cabecalho.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** Campo de texto que grava ao sair (evita uma gravação por tecla). */
function Texto({ valor, onSalvar, tipo = 'text', largura }: { valor: string | number | undefined; onSalvar: (v: string) => void; tipo?: string; largura?: number }) {
  return (
    <input
      key={String(valor ?? '')}
      type={tipo}
      defaultValue={valor ?? ''}
      style={largura ? { width: largura } : undefined}
      step="any"
      onBlur={(e) => e.target.value !== String(valor ?? '') && onSalvar(e.target.value)}
    />
  );
}

function Ativo({ valor, onChange }: { valor: boolean; onChange: (v: boolean) => void }) {
  return <input type="checkbox" checked={valor} onChange={(e) => onChange(e.target.checked)} style={{ width: 'auto' }} aria-label="Ativo" />;
}

function SeletorPrograma({ base, valor, onChange }: { base: Base; valor: string; onChange: (v: string) => void }) {
  return (
    <div className="segmentado">
      {base.programas.map((p) => (
        <button key={p.id} className={valor === p.id ? 'ativa' : ''} onClick={() => onChange(p.id)}>
          {p.nome}
        </button>
      ))}
    </div>
  );
}

function Programas({ base, gravar }: { base: Base; gravar: Gravar }) {
  const novo = () =>
    gravar<Programa>('programas', { id: novoId(), nome: 'Novo programa', prefixo: 'NOV', cor: '#157D3C', descricao: '', ordem: base.programas.length + 1, ativo: true });
  return (
    <Tabela cabecalho={['Nome', 'Prefixo do código', 'Cor', 'Descrição', 'Ordem', 'Ativo']} onNovo={novo}>
      {base.programas.map((p) => (
        <tr key={p.id}>
          <td>
            <Texto valor={p.nome} onSalvar={(v) => gravar('programas', { ...p, nome: v })} />
          </td>
          <td style={{ width: 130 }}>
            <Texto valor={p.prefixo} onSalvar={(v) => gravar('programas', { ...p, prefixo: v.toUpperCase().slice(0, 4) })} />
          </td>
          <td style={{ width: 80 }}>
            <input type="color" value={p.cor} onChange={(e) => gravar('programas', { ...p, cor: e.target.value })} style={{ height: 30, padding: 2 }} />
          </td>
          <td>
            <Texto valor={p.descricao} onSalvar={(v) => gravar('programas', { ...p, descricao: v })} />
          </td>
          <td style={{ width: 80 }}>
            <Texto tipo="number" valor={p.ordem} onSalvar={(v) => gravar('programas', { ...p, ordem: Number(v) })} />
          </td>
          <td style={{ width: 60 }}>
            <Ativo valor={p.ativo} onChange={(v) => gravar('programas', { ...p, ativo: v })} />
          </td>
        </tr>
      ))}
    </Tabela>
  );
}

function Etapas({ base, gravar }: { base: Base; gravar: Gravar }) {
  const [programaId, setProgramaId] = useState(base.programas[0]?.id ?? '');
  const etapas = base.etapas.filter((e) => e.programaId === programaId);
  const soma = etapas.reduce((a, e) => a + e.pctHoras, 0);
  const novo = () =>
    gravar<Etapa>('etapas', { id: novoId(), programaId, codigo: 'N', nome: 'Nova etapa', ordem: etapas.length + 1, decisor: '', pctHoras: 0, artefatos: [] });
  return (
    <Tabela
      cabecalho={['Ordem', 'Código', 'Nome', 'Decisor', '% horas do líder', 'Entregáveis mínimos (separe por ;)', 'Entregáveis recomendados (separe por ;)']}
      onNovo={novo}
      rotuloNovo="Etapa"
      topo={
        <>
          <SeletorPrograma base={base} valor={programaId} onChange={setProgramaId} />
          <span className={`tag ${Math.abs(soma - 1) > 0.001 ? 'alerta' : ''}`}>Soma das horas: {Math.round(soma * 100)}%</span>
        </>
      }
    >
      {etapas.map((e) => (
        <tr key={e.id}>
          <td style={{ width: 70 }}>
            <Texto tipo="number" valor={e.ordem} onSalvar={(v) => gravar('etapas', { ...e, ordem: Number(v) })} />
          </td>
          <td style={{ width: 90 }}>
            <Texto valor={e.codigo} onSalvar={(v) => gravar('etapas', { ...e, codigo: v })} />
          </td>
          <td>
            <Texto valor={e.nome} onSalvar={(v) => gravar('etapas', { ...e, nome: v })} />
          </td>
          <td>
            <Texto valor={e.decisor} onSalvar={(v) => gravar('etapas', { ...e, decisor: v })} />
          </td>
          <td style={{ width: 120 }}>
            <Texto tipo="number" valor={Math.round(e.pctHoras * 1000) / 10} onSalvar={(v) => gravar('etapas', { ...e, pctHoras: Number(v) / 100 })} />
          </td>
          <td>
            <Texto valor={e.artefatos.join('; ')} onSalvar={(v) => gravar('etapas', { ...e, artefatos: lista(v) })} />
          </td>
          <td>
            <Texto valor={(e.recomendados ?? []).join('; ')} onSalvar={(v) => gravar('etapas', { ...e, recomendados: lista(v) })} />
          </td>
        </tr>
      ))}
    </Tabela>
  );
}

const lista = (v: string) => v.split(';').map((s) => s.trim()).filter(Boolean);

function Portes({ base, gravar }: { base: Base; gravar: Gravar }) {
  const [programaId, setProgramaId] = useState(base.programas[0]?.id ?? '');
  const portes = base.portes.filter((p) => p.programaId === programaId).sort((a, b) => a.horasLider - b.horasLider);
  const etapas = base.etapas.filter((e) => e.programaId === programaId);
  const novo = () => gravar<Porte>('portes', { id: novoId(), programaId, codigo: 'X', horasLider: 0, divisaoPrazo: {} });
  return (
    <Tabela
      cabecalho={['Porte', 'Horas do líder', 'Belt de referência', 'Prazo ref. (meses)', 'Carência (meses)', ...etapas.map((e) => `% prazo ${e.codigo}`)]}
      onNovo={novo}
      rotuloNovo="Porte"
      topo={<SeletorPrograma base={base} valor={programaId} onChange={setProgramaId} />}
    >
      {portes.map((p) => (
        <tr key={p.id}>
          <td style={{ width: 70 }}>
            <Texto valor={p.codigo} onSalvar={(v) => gravar('portes', { ...p, codigo: v })} />
          </td>
          <td style={{ width: 110 }}>
            <Texto tipo="number" valor={p.horasLider} onSalvar={(v) => gravar('portes', { ...p, horasLider: Number(v) })} />
          </td>
          <td style={{ width: 140 }}>
            <Texto valor={p.beltReferencia} onSalvar={(v) => gravar('portes', { ...p, beltReferencia: v || undefined })} />
          </td>
          <td style={{ width: 100 }}>
            <Texto tipo="number" valor={p.prazoRefMeses} onSalvar={(v) => gravar('portes', { ...p, prazoRefMeses: v ? Number(v) : undefined })} />
          </td>
          <td style={{ width: 100 }}>
            <Texto tipo="number" valor={p.carenciaMeses} onSalvar={(v) => gravar('portes', { ...p, carenciaMeses: v ? Number(v) : undefined })} />
          </td>
          {etapas.map((e) => (
            <td key={e.id} style={{ width: 76 }}>
              <Texto
                tipo="number"
                valor={p.divisaoPrazo?.[e.id] ? Math.round(p.divisaoPrazo[e.id] * 1000) / 10 : ''}
                onSalvar={(v) => {
                  const divisao = { ...(p.divisaoPrazo ?? {}) };
                  if (Number(v)) divisao[e.id] = Number(v) / 100;
                  else delete divisao[e.id];
                  gravar('portes', { ...p, divisaoPrazo: divisao });
                }}
              />
            </td>
          ))}
        </tr>
      ))}
    </Tabela>
  );
}

function Pessoas({ base, gravar }: { base: Base; gravar: Gravar }) {
  const cargos = base.lista('cargo');
  const diretorias = base.lista('diretoria').filter((d) => d.ativo);
  const novo = () => gravar<Pessoa>('pessoas', { id: novoId(), nome: 'Nova pessoa', perfil: 'lider', equipeVmo: false, placeholder: false, ativo: true });
  return (
    <Tabela cabecalho={['Nome', 'Cargo', 'Perfil', 'Diretoria', 'E-mail', 'Equipe VMO', 'Vaga em aberto', 'Assumida por', 'R$/h', 'Ativo']} onNovo={novo} rotuloNovo="Pessoa">
      {base.pessoas.map((p) => (
        <tr key={p.id}>
          <td>
            <Texto valor={p.nome} onSalvar={(v) => gravar('pessoas', { ...p, nome: v })} />
          </td>
          <td style={{ width: 150 }}>
            <select value={p.cargoId ?? ''} onChange={(e) => gravar('pessoas', { ...p, cargoId: e.target.value || undefined })}>
              <option value="">—</option>
              {cargos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </td>
          <td style={{ width: 110 }}>
            <select value={p.perfil} onChange={(e) => gravar('pessoas', { ...p, perfil: e.target.value as Pessoa['perfil'] })}>
              <option value="gestor">Gestor</option>
              <option value="lider">Líder</option>
              <option value="sponsor">Sponsor</option>
            </select>
          </td>
          <td style={{ width: 150 }}>
            <select value={p.diretoriaId ?? ''} aria-label={`Diretoria de ${p.nome}`} onChange={(e) => gravar('pessoas', { ...p, diretoriaId: e.target.value || undefined })}>
              <option value="">—</option>
              {diretorias.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
          </td>
          <td>
            <Texto valor={p.email} onSalvar={(v) => gravar('pessoas', { ...p, email: v || undefined })} />
          </td>
          <td style={{ width: 90, textAlign: 'center' }}>
            <Ativo valor={p.equipeVmo} onChange={(v) => gravar('pessoas', { ...p, equipeVmo: v })} />
          </td>
          <td style={{ width: 100, textAlign: 'center' }}>
            <Ativo valor={p.placeholder} onChange={(v) => gravar('pessoas', { ...p, placeholder: v })} />
          </td>
          <td style={{ width: 160 }}>
            {p.placeholder && (
              <select value={p.substitutoId ?? ''} onChange={(e) => gravar('pessoas', { ...p, substitutoId: e.target.value || undefined })}>
                <option value="">Ainda em aberto</option>
                {base.pessoas
                  .filter((x) => x.id !== p.id && !x.placeholder)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.nome}
                    </option>
                  ))}
              </select>
            )}
          </td>
          <td style={{ width: 90 }}>
            <Texto tipo="number" valor={p.valorHora} onSalvar={(v) => gravar('pessoas', { ...p, valorHora: v ? Number(v) : undefined })} />
          </td>
          <td style={{ width: 60 }}>
            <Ativo valor={p.ativo} onChange={(v) => gravar('pessoas', { ...p, ativo: v })} />
          </td>
        </tr>
      ))}
    </Tabela>
  );
}

const CATEGORIAS: [StatusCategoria, string][] = [
  ['backlog', 'Backlog'],
  ['ativo', 'Em execução'],
  ['finalizado', 'Finalizado'],
  ['cancelado', 'Cancelado'],
];

function Lista({ base, kind, gravar }: { base: Base; kind: LookupKind; gravar: Gravar }) {
  const itens = base.lista(kind);
  const comCodigo = kind === 'objetivo';
  const status = kind === 'status';
  const novo = () =>
    gravar<Lookup>('lookups', { id: novoId(), kind, nome: 'Novo item', ordem: itens.length + 1, ativo: true, ...(status ? { categoria: 'ativo' as const } : {}) });
  const cab = ['Ordem', ...(comCodigo ? ['Código'] : []), 'Nome', ...(status ? ['Conta como'] : []), 'Ativo'];
  return (
    <Tabela cabecalho={cab} onNovo={novo}>
      {itens.map((l) => (
        <tr key={l.id}>
          <td style={{ width: 70 }}>
            <Texto tipo="number" valor={l.ordem} onSalvar={(v) => gravar('lookups', { ...l, ordem: Number(v) })} />
          </td>
          {comCodigo && (
            <td style={{ width: 90 }}>
              <Texto valor={l.codigo} onSalvar={(v) => gravar('lookups', { ...l, codigo: v || undefined })} />
            </td>
          )}
          <td>
            <Texto valor={l.nome} onSalvar={(v) => gravar('lookups', { ...l, nome: v })} />
          </td>
          {status && (
            <td style={{ width: 160 }}>
              <select value={l.categoria} onChange={(e) => gravar('lookups', { ...l, categoria: e.target.value as StatusCategoria })}>
                {CATEGORIAS.map(([v, r]) => (
                  <option key={v} value={v}>
                    {r}
                  </option>
                ))}
              </select>
            </td>
          )}
          <td style={{ width: 60 }}>
            <Ativo valor={l.ativo} onChange={(v) => gravar('lookups', { ...l, ativo: v })} />
          </td>
        </tr>
      ))}
    </Tabela>
  );
}

const ROTULOS: Record<string, string> = {
  'capacidade.horasSemana': 'Horas por semana',
  'capacidade.semanasAno': 'Semanas no ano',
  'capacidade.semanasFerias': 'Semanas de férias',
  'capacidade.feriados': 'Feriados (dias)',
  'capacidade.eficiencia': 'Eficiência (0 a 1)',
  'capacidade.limiteAtencao': 'Ocupação: limite de atenção',
  'capacidade.limiteSobrecarga': 'Ocupação: limite de sobrecarga',
  'capacidade.limiteCoordenador': 'Ocupação: limite do coordenador',
  'hh.valorPadrao': 'Valor padrão do HH (R$/h)',
  'pendencia.diasSemAtualizacao': 'Dias sem atualização para gerar pendência',
  'status.diasCorte': 'Dias até cobrar o status semanal do líder',
  'roi.custoAreaAnual': 'ROI: custo anual orçado da área (R$)',
  'roi.meta': 'ROI: meta (x)',
  'capacidade.ano': 'Capacidade: ano em análise',
};

function Parametros() {
  const { usuario } = useSessao();
  const params = useTabela<Parametro>('parametros') ?? [];
  const gravar = (p: Parametro, v: string) => usuario && salvarParametro(p.chave, Number(v), usuario.id);
  return (
    <Tabela cabecalho={['Parâmetro', 'Valor']}>
      {params.map((p) => (
        <tr key={p.chave}>
          <td>{ROTULOS[p.chave] ?? p.chave}</td>
          <td style={{ width: 160 }}>
            <Texto tipo="number" valor={p.valor} onSalvar={(v) => gravar(p, v)} />
          </td>
        </tr>
      ))}
    </Tabela>
  );
}
