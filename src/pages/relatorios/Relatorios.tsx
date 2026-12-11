import { useEffect, useMemo, useRef, useState } from 'react';
import { Columns3, FileSpreadsheet, Printer } from 'lucide-react';
import { useBase } from '../../data/useBase';
import { useIndicadores } from '../../data/useIndicadores';
import { useTabela } from '../../data/store';
import { useSessao } from '../../session/sessao';
import { pode } from '../../domain/permissoes';
import { formatarData, formatarMoeda, hoje } from '../../domain/rules';
import type { Projeto, Registro } from '../../domain/types';
import { avisar, BarraAvanco, Carregando } from '../../ui/componentes';
import { pct } from '../../ui/KpiCard';
import { baixarExcel, type AbaExcel, type TipoColuna } from '../../ui/excel';
import { anoCarteira } from '../dashboard/Carteira';
import { noFiltro, relatorioBeneficios, relatorioCarteira, relatorioPerformance, relatorioProjeto, SITUACOES_PROJETO, type Relatorio, type Tabela, type TipoRelatorio } from './montar';
import type { StatusCategoria } from '../../domain/types';
import logoVmo from '../../assets/brand/vmo.png';
import { Grafico } from '../../ui/Grafico';

/**
 * Impressão/PDF: os gráficos (SVG) têm a largura da tela. Antes de imprimir, a página assume a largura da folha
 * A4 paisagem, os gráficos se redimensionam e só então o navegador imprime (evita gráfico sobreposto).
 */
function imprimir() {
  const raiz = document.documentElement;
  raiz.classList.add('imprimindo');
  window.dispatchEvent(new Event('resize'));
  const fim = () => {
    raiz.classList.remove('imprimindo');
    window.dispatchEvent(new Event('resize'));
    window.removeEventListener('afterprint', fim);
  };
  window.addEventListener('afterprint', fim);
  setTimeout(() => window.print(), 450);
}

const CHAVE_COLUNAS = 'vmo.relatorios.colunas';
const CHAVE_SITUACOES = 'vmo.relatorios.situacoes';
const SITUACOES_PADRAO: StatusCategoria[] = ['backlog', 'ativo', 'finalizado'];

const TIPOS: [TipoRelatorio, string][] = [
  ['portfolio', 'Portfólio'],
  ['programa', 'Programa'],
  ['projeto', 'Projeto'],
  ['beneficios', 'Benefícios'],
  ['performance', 'Performance'],
];

function formatar(v: string | number | undefined, tipo: TipoColuna = 'texto') {
  if (v === undefined || v === '') return '—';
  if (typeof v === 'string') return tipo === 'data' ? formatarData(v) : v;
  if (tipo === 'pct') return pct(v);
  if (tipo === 'moeda') return formatarMoeda(v);
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

/** Relatórios para Comitê e acompanhamento: tela, PDF (impressão do navegador) e Excel. */
export function Relatorios() {
  const base = useBase();
  const ind = useIndicadores(base);
  const registros = useTabela<Registro>('registros');
  const { usuario } = useSessao();
  const gestor = pode.verDadosSensiveis(usuario);
  const [tipo, setTipo] = useState<TipoRelatorio>('portfolio');
  const [programaId, setProgramaId] = useState('');
  const [projetoId, setProjetoId] = useState('');
  const [anoEscolhido, setAno] = useState('');
  // Situações de projeto no relatório (vale para todas as abas; fica salvo no navegador).
  const [situacoes, setSituacoes] = useState<StatusCategoria[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_SITUACOES) ?? 'null');
      return Array.isArray(v) && v.length ? v : SITUACOES_PADRAO;
    } catch {
      return SITUACOES_PADRAO;
    }
  });
  const alternarSituacao = (k: StatusCategoria) => {
    const n = situacoes.includes(k) ? situacoes.filter((x) => x !== k) : [...situacoes, k];
    if (!n.length) return; // ao menos uma
    setSituacoes(n);
    localStorage.setItem(CHAVE_SITUACOES, JSON.stringify(n));
  };

  // Ctrl+P: aplica a largura da folha antes dos gráficos se redimensionarem (captura roda primeiro).
  useEffect(() => {
    const raiz = document.documentElement;
    const antes = () => raiz.classList.add('imprimindo');
    const depois = () => { raiz.classList.remove('imprimindo'); window.dispatchEvent(new Event('resize')); };
    window.addEventListener('beforeprint', antes, { capture: true });
    window.addEventListener('afterprint', depois);
    return () => {
      window.removeEventListener('beforeprint', antes, { capture: true });
      window.removeEventListener('afterprint', depois);
    };
  }, []);
  const [escolhas, setEscolhas] = useState<Record<string, string[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem(CHAVE_COLUNAS) ?? '{}');
    } catch {
      return {};
    }
  });
  const mudarColunas = (chave: string, titulos?: string[]) => {
    const novo = { ...escolhas };
    if (titulos) novo[chave] = titulos;
    else delete novo[chave];
    setEscolhas(novo);
    localStorage.setItem(CHAVE_COLUNAS, JSON.stringify(novo));
  };
  /** Colunas visíveis: a escolha salva da pessoa ou as padrão (não opcionais). */
  const recortar = (t: Tabela): Tabela => {
    const salvas = escolhas[`${tipo}:${t.nome}`];
    const idx = t.colunas.map((c, i) => ((salvas ? salvas.includes(c.titulo) : !c.opcional) ? i : -1)).filter((i) => i >= 0);
    return { ...t, colunas: idx.map((i) => t.colunas[i]), linhas: t.linhas.map((l) => idx.map((i) => l[i])) };
  };

  const aprovados = useMemo(
    () => {
      // Em execução primeiro, depois finalizados e backlog.
      const peso = (p: Projeto) => ({ ativo: 0, finalizado: 1 } as Record<string, number>)[base?.categoria(p) ?? ''] ?? 2;
      return (base?.projetos ?? []).filter((p) => base && noFiltro({ base, situacoes }, p)).sort((a, b) => peso(a) - peso(b) || a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
    },
    [base, situacoes],
  );
  const anoPadrao = useMemo(() => (base ? anoCarteira(base.etapasProjeto) : hoje().slice(0, 4)), [base]);
  const ano = anoEscolhido || anoPadrao;

  const rel: Relatorio | undefined = useMemo(() => {
    if (!base || !ind || !registros) return undefined;
    const c = { base, ind, gestor, ano, situacoes };
    const prog = programaId || base.programas[0]?.id;
    switch (tipo) {
      case 'programa':
        return relatorioCarteira(c, prog);
      case 'projeto': {
        const p = aprovados.find((x) => x.id === projetoId) ?? aprovados[0];
        return p ? relatorioProjeto(c, p, registros) : undefined;
      }
      case 'beneficios':
        return relatorioBeneficios(c, programaId || undefined);
      case 'performance':
        return gestor ? relatorioPerformance(c) : undefined;
      default:
        return relatorioCarteira(c);
    }
  }, [base, ind, registros, gestor, ano, tipo, programaId, projetoId, aprovados, situacoes]);

  if (!base || !ind || !usuario) return <Carregando />;

  const exportar = async () => {
    if (!rel) return;
    const resumo: AbaExcel = {
      nome: 'Resumo',
      colunas: [{ titulo: 'Indicador', largura: 34 }, { titulo: 'Valor', largura: 40 }],
      linhas: rel.destaques,
    };
    try {
      await baixarExcel(`${rel.titulo.replace(/[^\p{L}\p{N} -]/gu, '').trim()} ${hoje()}`, [resumo, ...rel.tabelas.map(recortar)], {
        titulo: rel.titulo,
        subtitulo: `${rel.subtitulo}  ·  gerado em ${formatarData(hoje())} por ${usuario.nome}`,
      });
    } catch (e) {
      avisar(`Não foi possível gerar o Excel: ${(e as Error).message}`);
    }
  };

  const anos = [...new Set([anoPadrao, ...base.etapasProjeto.map((e) => e.fimPlanejado?.slice(0, 4)).filter(Boolean) as string[]])].sort();
  const numerica = (t?: TipoColuna) => !!t && t !== 'texto' && t !== 'data';

  return (
    <>
      <div className="cabecalho nao-imprimir">
        <div>
          <h1>Relatórios</h1>
        </div>
        <div className="acoes">
          <button className="btn" onClick={exportar} disabled={!rel}>
            <FileSpreadsheet size={16} /> Exportar Excel
          </button>
          <button className="btn prim" onClick={imprimir} disabled={!rel}>
            <Printer size={16} /> Imprimir / PDF
          </button>
        </div>
      </div>

      <div className="filtros nao-imprimir" style={{ marginBottom: 18 }}>
        <div className="segmentado" role="radiogroup" aria-label="Tipo de relatório">
          {TIPOS.filter(([t]) => t !== 'performance' || gestor).map(([t, r]) => (
            <button key={t} role="radio" aria-checked={tipo === t} className={tipo === t ? 'ativa' : ''} onClick={() => setTipo(t)}>
              {r}
            </button>
          ))}
        </div>
        {(tipo === 'programa' || tipo === 'beneficios') && (
          <select aria-label="Programa" value={programaId} onChange={(e) => setProgramaId(e.target.value)}>
            {tipo === 'beneficios' && <option value="">Todos os programas</option>}
            {base.programas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        )}
        {tipo === 'projeto' && (
          <select aria-label="Projeto" value={projetoId || aprovados[0]?.id || ''} onChange={(e) => setProjetoId(e.target.value)} style={{ maxWidth: 420 }}>
            {aprovados.map((p) => (
              <option key={p.id} value={p.id}>
                {p.codigo} · {p.nome}
              </option>
            ))}
          </select>
        )}
        <div className="chips-situacao" role="group" aria-label="Situação dos projetos">
          {SITUACOES_PROJETO.map(([k, r]) => (
            <button key={k} type="button" aria-pressed={situacoes.includes(k)} className={`chip ${situacoes.includes(k) ? 'ativo' : ''}`} onClick={() => alternarSituacao(k)}>
              {r}
            </button>
          ))}
        </div>
        {tipo !== 'projeto' && (
          <select aria-label="Ano" value={ano} onChange={(e) => setAno(e.target.value)}>
            {anos.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        )}
      </div>

      {!rel ? (
        <div className="card vazio">Nada para mostrar com esses filtros.</div>
      ) : (
        <article className="relatorio">
          {/* Capa: só na impressão/PDF */}
          <section className="relatorio-capa">
            <img src={logoVmo} alt="VMO" />
            <div className="capa-titulo">
              <span>AGEO Terminais · Excelência de Negócios</span>
              <h1>{rel.titulo}</h1>
              <p>{rel.subtitulo}</p>
            </div>
            <div className="capa-rodape">
              Gerado em {formatarData(hoje())} por {usuario.nome}
              {tipo !== 'projeto' && ` · ano ${ano}`}
            </div>
          </section>
          <header className="relatorio-topo">
            <div className="sobre">VMO · AGEO Terminais</div>
            <h2>{rel.titulo}</h2>
            <div className="sub">
              {rel.subtitulo} · gerado em {formatarData(hoje())}
            </div>
          </header>
          <div className="relatorio-destaques">
            {rel.destaques.map(([r, v]) => (
              <div key={r} className="card card-corpo">
                <div className="rotulo">{r}</div>
                <div className="valor num">{v}</div>
              </div>
            ))}
          </div>
          <div className="relatorio-graficos">
            {rel.graficos.map((g) => (
              <section key={g.titulo} className={`card relatorio-grafico ${g.largo ? 'largo' : ''}`}>
                <div className="card-topo">
                  <h2>{g.titulo}</h2>
                </div>
                <div className="card-corpo">{g.vazio ? <div className="vazio">{g.vazio}</div> : <Grafico opcao={g.opcao} altura={g.largo ? 260 : 240} />}</div>
              </section>
            ))}
          </div>
          {rel.tabelas.flatMap((completa) => {
            const t = recortar(completa);
            const chave = `${tipo}:${completa.nome}`;
            // Dividida por grupo (programa): cada parte é uma seção própria, que o PDF não parte no meio quando cabe na folha.
            const partes = completa.grupos?.length
              ? [...new Set(completa.grupos)].map((g) => ({ g, linhas: t.linhas.filter((_, i) => completa.grupos![i] === g) }))
              : [{ g: '', linhas: t.linhas }];
            return partes.map(({ g, linhas }, k) => (
              <section key={`${completa.nome}-${g}`} className={`card relatorio-secao ${g ? 'grupo' : ''}`}>
                <div className="card-topo">
                  <h2>
                    {t.titulo}
                    {g && <span className="fraco"> · {g} ({linhas.length})</span>}
                  </h2>
                  {k === 0 && completa.colunas.some((c) => c.opcional) && (
                    <SeletorColunas
                      colunas={completa.colunas.map((c) => c.titulo)}
                      visiveis={t.colunas.map((c) => c.titulo)}
                      personalizado={!!escolhas[chave]}
                      onMudar={(titulos) => mudarColunas(chave, titulos)}
                    />
                  )}
                </div>
                <div className="tabela-wrap">
                  <table className="tabela">
                    <thead>
                      <tr>
                        {t.colunas.map((c) => (
                          <th key={c.titulo} className={numerica(c.tipo) ? 'direita' : ''}>
                            {c.titulo}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {linhas.map((l, i) => (
                        <tr key={i}>
                          {t.colunas.map((c, j) => (
                            <td key={c.titulo} className={numerica(c.tipo) ? 'num direita' : (c.largura ?? 0) >= 30 ? 'quebra' : c.tipo === 'data' ? 'num' : ''}>
                              {c.barra && typeof l[j] === 'number' ? <BarraAvanco valor={l[j] as number} /> : formatar(l[j], c.tipo)}
                            </td>
                          ))}
                        </tr>
                      ))}
                      {!linhas.length && (
                        <tr>
                          <td colSpan={t.colunas.length || 1} className="vazio">
                            {t.vazio ?? 'Sem dados.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            ));
          })}
        </article>
      )}
    </>
  );
}

/** Escolha das colunas da tabela (vale para tela, PDF e Excel; fica salva no navegador). */
function SeletorColunas({ colunas, visiveis, personalizado, onMudar }: { colunas: string[]; visiveis: string[]; personalizado: boolean; onMudar: (titulos?: string[]) => void }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);
  const alternar = (c: string) => {
    const novo = visiveis.includes(c) ? visiveis.filter((x) => x !== c) : colunas.filter((x) => x === c || visiveis.includes(x));
    if (novo.length) onMudar(novo);
  };
  return (
    <div className="seletor-colunas nao-imprimir" ref={ref}>
      <button className="btn peq" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <Columns3 size={14} /> Colunas ({visiveis.length}/{colunas.length})
      </button>
      {aberto && (
        <div className="seletor-painel card" role="dialog" aria-label="Escolher colunas">
          {colunas.map((c) => (
            <label key={c}>
              <input type="checkbox" checked={visiveis.includes(c)} onChange={() => alternar(c)} /> {c}
            </label>
          ))}
          <div className="seletor-acoes">
            <button className="btn-link" onClick={() => onMudar(colunas)}>
              Todas
            </button>
            {personalizado && (
              <button className="btn-link" onClick={() => onMudar(undefined)}>
                Voltar ao padrão
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
