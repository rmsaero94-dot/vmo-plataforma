import { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { useBase } from '../../data/useBase';
import { useIndicadores } from '../../data/useIndicadores';
import { useTabela } from '../../data/store';
import { useSessao } from '../../session/sessao';
import { pode } from '../../domain/permissoes';
import { formatarData, formatarMoeda, hoje } from '../../domain/rules';
import type { Projeto, Registro } from '../../domain/types';
import { avisar, Carregando } from '../../ui/componentes';
import { pct } from '../../ui/KpiCard';
import { baixarExcel, type AbaExcel, type TipoColuna } from '../../ui/excel';
import { anoCarteira } from '../dashboard/Carteira';
import { relatorioBeneficios, relatorioCarteira, relatorioPerformance, relatorioProjeto, type Relatorio, type TipoRelatorio } from './montar';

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

  const aprovados = useMemo(
    () => {
      // Em execução primeiro, depois finalizados e backlog.
      const peso = (p: Projeto) => ({ ativo: 0, finalizado: 1 } as Record<string, number>)[base?.categoria(p) ?? ''] ?? 2;
      return (base?.projetos ?? []).filter((p) => p.aprovacao === 'aprovado').sort((a, b) => peso(a) - peso(b) || a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
    },
    [base],
  );
  const anoPadrao = useMemo(() => (base ? anoCarteira(base.etapasProjeto) : hoje().slice(0, 4)), [base]);
  const ano = anoEscolhido || anoPadrao;

  const rel: Relatorio | undefined = useMemo(() => {
    if (!base || !ind || !registros) return undefined;
    const c = { base, ind, gestor, ano };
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
  }, [base, ind, registros, gestor, ano, tipo, programaId, projetoId, aprovados]);

  if (!base || !ind || !usuario) return <Carregando />;

  const exportar = async () => {
    if (!rel) return;
    const resumo: AbaExcel = {
      nome: 'Resumo',
      colunas: [{ titulo: rel.titulo, largura: 34 }, { titulo: rel.subtitulo, largura: 40 }],
      linhas: [...rel.destaques, ['Gerado em', `${formatarData(hoje())} por ${usuario.nome}`]],
    };
    try {
      await baixarExcel(`${rel.titulo.replace(/[^\p{L}\p{N} -]/gu, '').trim()} ${hoje()}`, [resumo, ...rel.tabelas]);
    } catch (e) {
      avisar(`Não foi possível gerar o Excel: ${(e as Error).message}`);
    }
  };

  const anos = [...new Set([anoPadrao, ...base.etapasProjeto.map((e) => e.fimPlanejado?.slice(0, 4)).filter(Boolean) as string[]])].sort();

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
          <button className="btn prim" onClick={() => window.print()} disabled={!rel}>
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
          {rel.tabelas.map((tab) => ({ ...tab, idx: tab.colunas.map((c, i) => (c.soExcel ? -1 : i)).filter((i) => i >= 0) })).map((t) => (
            <section key={t.nome} className="card relatorio-secao">
              <div className="card-topo">
                <h2>{t.titulo}</h2>
              </div>
              <div className="tabela-wrap">
                <table className="tabela">
                  <thead>
                    <tr>
                      {t.idx.map((i) => t.colunas[i]).map((c) => (
                        <th key={c.titulo} className={c.tipo && c.tipo !== 'texto' && c.tipo !== 'data' ? 'direita' : ''}>
                          {c.titulo}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {t.linhas.map((l, i) => (
                      <tr key={i}>
                        {t.idx.map((j) => [t.colunas[j], j] as const).map(([c, j]) => (
                          <td key={j} className={c.tipo && c.tipo !== 'texto' && c.tipo !== 'data' ? 'num direita' : (c.largura ?? 0) >= 30 ? 'quebra' : c.tipo === 'data' ? 'num' : ''}>
                            {formatar(l[j], c.tipo)}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {!t.linhas.length && (
                      <tr>
                        <td colSpan={t.idx.length} className="vazio">
                          {t.vazio ?? 'Sem dados.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </article>
      )}
    </>
  );
}
