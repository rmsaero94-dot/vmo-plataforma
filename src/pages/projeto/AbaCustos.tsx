import { useMemo } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { EChartsOption } from 'echarts';
import type { Base } from '../../data/useBase';
import { useIndicadores } from '../../data/useIndicadores';
import { useSessao } from '../../session/sessao';
import { atualizarProjeto } from '../../data/acoes';
import { excluir, novoId, salvar } from '../../data/store';
import { pode } from '../../domain/permissoes';
import { distribuirPorMes, horasPrevistas, orcamentoPorMes, resumoOrcamento } from '../../domain/custos';
import { formatarData, formatarMoeda, hoje } from '../../domain/rules';
import type { Apontamento, CustoDireto, OrcamentoMes, Projeto } from '../../domain/types';
import { avisar, Carregando, Farol } from '../../ui/componentes';
import { CORES, eixos, Grafico } from '../../ui/Grafico';
import { KpiCard, moedaCurta, pct } from '../../ui/KpiCard';
import { rotuloMes } from './AbaBeneficios';

const h = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`;
const numero = (t: string) => Number(t.replace(/\./g, '').replace(',', '.'));

export function AbaCustos({ base, projeto }: { base: Base; projeto: Projeto }) {
  const { usuario } = useSessao();
  const ind = useIndicadores(base);
  const gestor = pode.verDadosSensiveis(usuario);
  const lider = usuario?.id === projeto.liderId && projeto.aprovacao === 'aprovado';
  // Suporte: pessoa do time (ex.: outro líder ajudando) aponta as próprias horas.
  const doTime = !!usuario && projeto.aprovacao === 'aprovado' && projeto.equipe.some((m) => m.pessoaId === usuario.id);
  const podeApontar = gestor || lider || doTime;
  const podeLancarCusto = gestor || lider;
  const editaLinha = (a: Apontamento) => gestor || lider || a.pessoaId === usuario?.id;
  const apontamentos = useMemo(() => (ind?.apontamentos ?? []).filter((a) => a.projetoId === projeto.id).sort((a, b) => b.data.localeCompare(a.data)), [ind, projeto.id]);
  const custos = useMemo(() => (ind?.custos ?? []).filter((c) => c.projetoId === projeto.id).sort(ordemDeLancamento), [ind, projeto.id]);
  const padraoHoras = horasPrevistas({ ...projeto, horasPrevistas: undefined }, base.portes.find((x) => x.id === projeto.porteId), base.pessoa(projeto.liderId));

  const graficos = useMemo(() => {
    if (!ind || !projeto.inicioPlanejado || !projeto.fimPlanejado) return undefined;
    const r = ind.custo(projeto);
    const plano = distribuirPorMes(r.horasPrevistas, projeto.inicioPlanejado, projeto.fimPlanejado);
    const meses = [...new Set([...plano.keys(), ...apontamentos.map((a) => a.data.slice(0, 7)), ...custos.map((c) => c.data.slice(0, 7))])].sort();
    const { grid, eixo, tinta } = eixos();
    const porMes = (xs: { data: string }[], v: (x: never) => number) => meses.map((m) => xs.filter((x) => x.data.startsWith(m)).reduce((a, x) => a + v(x as never), 0));
    const hor: EChartsOption = {
      grid: { ...grid, top: 34 },
      tooltip: { trigger: 'axis' },
      legend: { right: 0, top: 0, textStyle: { color: tinta } },
      xAxis: { type: 'category', data: meses.map(rotuloMes), ...eixo, splitLine: { show: false } },
      yAxis: { type: 'value', ...eixo },
      series: [
        { type: 'bar', name: 'Líder', stack: 'h', barMaxWidth: 18, itemStyle: { color: CORES.verde }, data: porMes(apontamentos.filter((a) => a.pessoaId === projeto.liderId), (a: Apontamento) => a.horas) },
        { type: 'bar', name: 'Suporte', stack: 'h', barMaxWidth: 18, itemStyle: { color: CORES.lima, borderRadius: [3, 3, 0, 0] }, data: porMes(apontamentos.filter((a) => a.pessoaId !== projeto.liderId), (a: Apontamento) => a.horas) },
        { type: 'line', name: 'Previstas (líder)', step: 'middle', showSymbol: false, lineStyle: { color: CORES.cinza, type: 'dashed', width: 2 }, itemStyle: { color: CORES.cinza }, data: meses.map((m) => Math.round((plano.get(m) ?? 0) * 10) / 10) },
      ],
    };
    const o = resumoOrcamento(projeto, custos);
    const din: EChartsOption = {
      grid: { ...grid, top: 34 },
      tooltip: { trigger: 'axis', valueFormatter: (v) => (v == null ? '—' : moedaCurta(Number(v))) },
      legend: { right: 0, top: 0, textStyle: { color: tinta } },
      xAxis: { type: 'category', data: o.curva.meses.map(rotuloMes), boundaryGap: false, ...eixo, splitLine: { show: false } },
      yAxis: { type: 'value', ...eixo, axisLabel: { ...eixo.axisLabel, formatter: (v: number) => moedaCurta(v).replace('R$ ', '') } },
      series: [
        { type: 'line', name: 'Orçado', smooth: true, showSymbol: false, lineStyle: { color: CORES.cinza, type: 'dashed', width: 2 }, itemStyle: { color: CORES.cinza }, data: o.curva.orcado },
        { type: 'line', name: 'Realizado + comprometido', smooth: true, showSymbol: false, lineStyle: { color: CORES.limaEsc, width: 2 }, itemStyle: { color: CORES.limaEsc }, data: o.curva.comprometido },
        { type: 'line', name: 'Realizado', smooth: true, symbolSize: 6, lineStyle: { color: CORES.verde, width: 3 }, itemStyle: { color: CORES.verde }, areaStyle: { color: 'rgba(21,125,60,0.12)' }, data: o.curva.realizado },
      ],
    };
    return { hor, din };
  }, [ind, projeto, apontamentos, custos]);

  if (!ind) return <Carregando />;
  const r = ind.custo(projeto);
  const categorias = base.lista('categoriaCusto').filter((c) => c.ativo);
  const pessoas = base.pessoas.filter((p) => p.ativo && p.perfil !== 'sponsor');

  const salvarPlano = (campo: 'horasPrevistas' | 'orcamentoDireto', texto: string) => {
    if (!usuario) return;
    const v = texto.trim() ? numero(texto) : undefined;
    if (v !== undefined && Number.isNaN(v)) return avisar('Valor inválido');
    if (v === projeto[campo]) return;
    atualizarProjeto({ ...projeto, [campo]: v }, usuario).then(() => avisar('Plano de custo atualizado'));
  };
  const novoApontamento = () =>
    usuario &&
    salvar('apontamentos', { id: novoId(), projetoId: projeto.id, pessoaId: gestor || lider ? (projeto.liderId ?? usuario.id) : usuario.id, data: hoje(), horas: 0 } satisfies Apontamento, usuario.id, 'criar');
  // Quem não é do time e recebe horas de suporte entra no time do projeto.
  const trocarPessoa = async (a: Apontamento, pessoaId: string) => {
    if (!usuario) return;
    await gravarA(a, { pessoaId });
    if (pessoaId !== projeto.liderId && !projeto.equipe.some((m) => m.pessoaId === pessoaId)) {
      await atualizarProjeto({ ...projeto, equipe: [...projeto.equipe, { id: novoId(), pessoaId, papel: 'Suporte' }] }, usuario);
      avisar(`${base.pessoa(pessoaId)?.nome ?? 'Pessoa'} entrou no time do projeto como suporte`);
    }
  };
  const idsTime = new Set(projeto.equipe.map((m) => m.pessoaId).filter(Boolean));
  const opcoesPessoa = [...pessoas].sort((a, b) => Number(b.id === projeto.liderId) - Number(a.id === projeto.liderId) || Number(idsTime.has(b.id)) - Number(idsTime.has(a.id)) || a.nome.localeCompare(b.nome));
  const rotuloPessoa = (id: string) => (id === projeto.liderId ? 'líder' : idsTime.has(id) ? 'time' : 'entra no time');
  const novoCusto = () =>
    usuario && salvar('custos', { id: novoId(), projetoId: projeto.id, data: hoje(), descricao: '', valor: 0, categoriaId: categorias[0]?.id, criadoEm: new Date().toISOString() } satisfies CustoDireto, usuario.id, 'criar');
  const gravarA = (a: Apontamento, m: Partial<Apontamento>) => usuario && salvar('apontamentos', { ...a, ...m }, usuario.id);
  const gravarC = (c: CustoDireto, m: Partial<CustoDireto>) => usuario && salvar('custos', { ...c, ...m }, usuario.id);
  const estado = r.farol === 'verde' ? 'ok' : r.farol === 'amarelo' ? 'warn' : r.farol === 'vermelho' ? 'bad' : undefined;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className={`grade ${gestor ? 'c6' : 'c5'}`}>
        <KpiCard rotulo="Aderência a custo" valor={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Farol valor={r.farol} />{r.desvio === undefined ? 'Sem dados' : `${r.desvio > 0 ? '+' : ''}${Math.round(r.desvio * 100)} p.p.`}</span>} nota={`Consumo x prazo decorrido (${pct(r.prazo)})`} estado={estado} />
        <KpiCard rotulo="Horas do líder" valor={h(r.horasApontadas)} nota={`de ${h(r.horasPrevistas)} previstas`} barra={r.horasPrevistas ? r.horasApontadas / r.horasPrevistas : undefined} />
        <KpiCard rotulo="Horas de suporte" valor={h(r.horasSuporte)} nota="Outras pessoas do time" />
        <KpiCard rotulo="Custo direto" valor={moedaCurta(r.diretoRealizado)} nota={r.diretoOrcado ? `de ${moedaCurta(r.diretoOrcado)} orçados` : 'Sem orçamento'} barra={r.diretoOrcado ? r.diretoRealizado / r.diretoOrcado : undefined} />
        {gestor ? (
          <>
            <KpiCard rotulo="Custo HH" valor={moedaCurta(r.hhRealizado)} nota={`líder ${moedaCurta(r.hhLider)} · suporte ${moedaCurta(r.hhSuporte)} · só gestor`} barra={r.hhPrevisto ? r.hhRealizado / r.hhPrevisto : undefined} />
            <KpiCard rotulo="Custo total" valor={moedaCurta(r.hhRealizado + r.diretoRealizado)} nota={`Previsto ${moedaCurta(r.hhPrevisto + r.diretoOrcado)} · só gestor`} />
          </>
        ) : (
          <KpiCard rotulo="Prazo decorrido" valor={pct(r.prazo)} nota={`${formatarData(projeto.inicioPlanejado)} a ${formatarData(projeto.fimPlanejado)}`} barra={r.prazo} />
        )}
      </div>

      <div className="card">
        <div className="card-topo">
          <h2>Plano de custo</h2>
        </div>
        <div className="card-corpo form">
          <label className="campo w3">
            <span>Horas previstas do líder</span>
            <input
              key={`h-${projeto.horasPrevistas}`}
              defaultValue={projeto.horasPrevistas?.toLocaleString('pt-BR') ?? ''}
              placeholder={`${padraoHoras.toLocaleString('pt-BR')} (porte × fator)`}
              disabled={!gestor}
              inputMode="decimal"
              onBlur={(e) => salvarPlano('horasPrevistas', e.target.value)}
            />
          </label>
          <label className="campo w3">
            <span>Orçamento de custos diretos (R$)</span>
            <input
              key={`o-${projeto.orcamentoDireto}`}
              defaultValue={projeto.orcamentoDireto?.toLocaleString('pt-BR') ?? ''}
              placeholder="0"
              title={projeto.orcamentoMensal?.length ? 'Soma do orçamento mensal abaixo' : undefined}
              disabled={!gestor || !!projeto.orcamentoMensal?.length}
              inputMode="decimal"
              onBlur={(e) => salvarPlano('orcamentoDireto', e.target.value)}
            />
          </label>
          <div className="campo w6 fraco" style={{ alignSelf: 'end', fontSize: 13 }}>
            O plano de custo é definido pelo gestor. A aderência compara o consumo de horas e do orçamento com o prazo decorrido. Até 5 p.p. à frente fica verde, até 10 p.p. amarelo, e acima disso ou com estouro, vermelho.
          </div>
        </div>
      </div>

      <OrcamentoMensal projeto={projeto} custos={custos} podeOrcar={gestor} podeEtc={gestor || lider} />

      {graficos && (
        <div className="grade c2">
          <div className="card">
            <div className="card-topo">
              <h2>Horas por mês</h2>
            </div>
            <div className="card-corpo">
              <Grafico opcao={graficos.hor} altura={230} />
            </div>
          </div>
          <div className="card">
            <div className="card-topo">
              <h2>Curva S de custo direto</h2>
            </div>
            <div className="card-corpo">{custos.length || orcamentoPorMes(projeto).length ? <Grafico opcao={graficos.din} altura={230} /> : <div className="vazio">Sem orçamento nem custos lançados.</div>}</div>
          </div>
        </div>
      )}

      <div className="grade">
        <div className="card tabela-wrap">
          <div className="card-topo">
            <h2>Horas apontadas</h2>
            {podeApontar && (
              <button className="btn peq" style={{ marginLeft: 'auto' }} onClick={novoApontamento}>
                <Plus size={14} /> Apontar horas
              </button>
            )}
          </div>
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Pessoa</th>
                <th>Papel</th>
                <th className="direita">Horas</th>
                <th>O que foi feito</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {apontamentos.map((a) => (
                <tr key={a.id}>
                  <td style={{ width: 140 }}>
                    <input type="date" value={a.data} disabled={!editaLinha(a)} onChange={(e) => e.target.value && gravarA(a, { data: e.target.value })} />
                  </td>
                  <td style={{ width: 190 }}>
                    <select value={a.pessoaId} aria-label="Pessoa do apontamento" disabled={!(gestor || lider)} onChange={(e) => trocarPessoa(a, e.target.value)}>
                      {opcoesPessoa.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} · {rotuloPessoa(p.id)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td style={{ width: 80 }}>
                    <span className={`tag ${a.pessoaId === projeto.liderId ? 'escura' : ''}`}>{a.pessoaId === projeto.liderId ? 'Líder' : 'Suporte'}</span>
                  </td>
                  <td style={{ width: 80 }}>
                    <input
                      key={a.horas}
                      defaultValue={a.horas || ''}
                      disabled={!editaLinha(a)}
                      inputMode="decimal"
                      aria-label="Horas apontadas"
                      style={{ textAlign: 'right' }}
                      onBlur={(e) => {
                        const v = numero(e.target.value || '0');
                        if (!Number.isNaN(v) && v !== a.horas) gravarA(a, { horas: Math.max(0, v) });
                      }}
                    />
                  </td>
                  <td>
                    <input defaultValue={a.descricao ?? ''} disabled={!editaLinha(a)} placeholder="Ex.: workshop de causas" onBlur={(e) => e.target.value !== (a.descricao ?? '') && gravarA(a, { descricao: e.target.value || undefined })} />
                  </td>
                  <td style={{ width: 44 }}>
                    {editaLinha(a) && (
                      <button className="btn so-icone" aria-label="Excluir apontamento" onClick={() => usuario && excluir('apontamentos', a.id, usuario.id)}>
                        <Trash2 size={15} strokeWidth={1.6} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!apontamentos.length && (
                <tr>
                  <td colSpan={6} className="vazio">
                    Nenhuma hora apontada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="card tabela-wrap">
          <div className="card-topo">
            <h2>Custos diretos</h2>
            {podeLancarCusto && (
              <button className="btn peq" style={{ marginLeft: 'auto' }} onClick={novoCusto}>
                <Plus size={14} /> Lançar custo
              </button>
            )}
          </div>
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Categoria</th>
                <th>Natureza</th>
                <th>Situação</th>
                <th>Descrição</th>
                <th className="direita">Valor (R$)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {custos.map((c) => (
                <tr key={c.id}>
                  <td style={{ width: 140 }}>
                    <input type="date" value={c.data} disabled={!podeLancarCusto} onChange={(e) => e.target.value && gravarC(c, { data: e.target.value })} />
                  </td>
                  <td style={{ width: 150 }}>
                    <select value={c.categoriaId ?? ''} disabled={!podeLancarCusto} onChange={(e) => gravarC(c, { categoriaId: e.target.value || undefined })}>
                      <option value="">—</option>
                      {categorias.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.nome}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td style={{ width: 100 }}>
                    <select aria-label="Natureza" value={c.natureza ?? 'opex'} disabled={!podeLancarCusto} onChange={(e) => gravarC(c, { natureza: e.target.value as 'capex' | 'opex' })}>
                      <option value="opex">OPEX</option>
                      <option value="capex">CAPEX</option>
                    </select>
                  </td>
                  <td style={{ width: 140 }}>
                    <select aria-label="Situação do custo" value={c.situacao ?? 'realizado'} disabled={!podeLancarCusto} onChange={(e) => gravarC(c, { situacao: e.target.value as 'comprometido' | 'realizado' })}>
                      <option value="realizado">Realizado</option>
                      <option value="comprometido">Comprometido</option>
                    </select>
                  </td>
                  <td>
                    <input defaultValue={c.descricao} disabled={!podeLancarCusto} placeholder="Ex.: calibração de medidores (fornecedor)" onBlur={(e) => e.target.value !== c.descricao && gravarC(c, { descricao: e.target.value })} />
                  </td>
                  <td style={{ width: 120 }}>
                    <input
                      key={c.valor}
                      defaultValue={c.valor ? c.valor.toLocaleString('pt-BR') : ''}
                      disabled={!podeLancarCusto}
                      inputMode="decimal"
                      aria-label="Valor do custo"
                      style={{ textAlign: 'right' }}
                      onBlur={(e) => {
                        const v = numero(e.target.value || '0');
                        if (!Number.isNaN(v) && v !== c.valor) gravarC(c, { valor: Math.max(0, v) });
                      }}
                    />
                  </td>
                  <td style={{ width: 44 }}>
                    {podeLancarCusto && (
                      <button className="btn so-icone" aria-label="Excluir custo" onClick={() => usuario && excluir('custos', c.id, usuario.id)}>
                        <Trash2 size={15} strokeWidth={1.6} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!custos.length && (
                <tr>
                  <td colSpan={7} className="vazio">
                    Nenhum custo lançado.
                  </td>
                </tr>
              )}
            </tbody>
            {custos.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={5} className="fraco">Total realizado</td>
                  <td className="num direita" style={{ fontWeight: 650 }}>{formatarMoeda(r.diretoRealizado)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}

/** Orçamento mensal CAPEX/OPEX (gestor), comprometido, ETC (líder) e EAC. */
function OrcamentoMensal({ projeto, custos, podeOrcar, podeEtc }: { projeto: Projeto; custos: CustoDireto[]; podeOrcar: boolean; podeEtc: boolean }) {
  const { usuario } = useSessao();
  const o = resumoOrcamento(projeto, custos);
  const atual = orcamentoPorMes(projeto);
  const meses = projeto.inicioPlanejado && projeto.fimPlanejado ? [...new Set([...distribuirPorMes(1, projeto.inicioPlanejado, projeto.fimPlanejado).keys(), ...atual.map((m) => m.mes)])].sort() : atual.map((m) => m.mes);
  const linha = (mes: string): OrcamentoMes => atual.find((m) => m.mes === mes) ?? { mes, capex: 0, opex: 0 };
  const gravarMes = (mes: string, campo: 'capex' | 'opex', texto: string) => {
    if (!usuario) return;
    const v = texto.trim() ? numero(texto) : 0;
    if (Number.isNaN(v)) return avisar('Valor inválido');
    if (v === linha(mes)[campo]) return;
    const novo = meses.map((m) => (m === mes ? { ...linha(m), [campo]: Math.max(0, v) } : linha(m))).filter((m) => m.capex || m.opex);
    const total = novo.reduce((a, m) => a + m.capex + m.opex, 0);
    atualizarProjeto({ ...projeto, orcamentoMensal: novo, orcamentoDireto: total || undefined }, usuario);
  };
  const gravarEtc = (texto: string) => {
    if (!usuario) return;
    const v = texto.trim() ? numero(texto) : undefined;
    if (v !== undefined && Number.isNaN(v)) return avisar('Valor inválido');
    if (v === projeto.etcDireto) return;
    atualizarProjeto({ ...projeto, etcDireto: v }, usuario).then(() => avisar('Estimativa para terminar atualizada'));
  };
  const estadoVac = o.bac ? (o.vac < 0 ? 'bad' : 'ok') : undefined;
  return (
    <div className="card">
      <div className="card-topo">
        <h2>Orçamento de custos diretos (CAPEX/OPEX)</h2>
      </div>
      <div className="card-corpo" style={{ display: 'grid', gap: 14 }}>
        <div className="grade c5">
          <KpiCard rotulo="Orçado (BAC)" valor={moedaCurta(o.bac)} nota={`CAPEX ${moedaCurta(o.capexOrcado)} · OPEX ${moedaCurta(o.opexOrcado)}`} />
          <KpiCard rotulo="Realizado" valor={moedaCurta(o.realizado)} nota={`CAPEX ${moedaCurta(o.capexReal)} · OPEX ${moedaCurta(o.opexReal)}`} barra={o.bac ? o.realizado / o.bac : undefined} />
          <KpiCard rotulo="Comprometido" valor={moedaCurta(o.comprometido)} nota="Pedidos e contratos ainda não pagos" />
          <KpiCard rotulo="Estimativa no término (EAC)" valor={moedaCurta(o.eac)} nota={`Realizado + comprometido + ETC ${moedaCurta(o.etc)}`} />
          <KpiCard rotulo="Variação (VAC)" valor={moedaCurta(o.vac)} nota={o.vac < 0 ? 'Estouro previsto' : 'Dentro do orçamento'} estado={estadoVac} />
        </div>
        <div className="form">
          <label className="campo w3">
            <span>Estimativa para terminar (ETC, R$)</span>
            <input key={`etc-${projeto.etcDireto}`} defaultValue={projeto.etcDireto?.toLocaleString('pt-BR') ?? ''} placeholder={`${Math.max(0, o.bac - o.realizado - o.comprometido).toLocaleString('pt-BR')} (o que falta do orçamento)`} disabled={!podeEtc} inputMode="decimal" onBlur={(e) => gravarEtc(e.target.value)} />
          </label>
          <div className="campo w9 fraco" style={{ alignSelf: 'end', fontSize: 13 }}>
            O gestor define o orçamento mês a mês; o líder lança os custos (realizado ou comprometido) e revisa a estimativa para terminar quando o ritmo mudar.
          </div>
        </div>
        {meses.length > 0 && (
          <div className="tabela-wrap">
            <table className="tabela medicoes orcamento-mensal">
              <thead>
                <tr>
                  <th />
                  {meses.map((m) => (
                    <th key={m} className="direita">{rotuloMes(m)}</th>
                  ))}
                  <th className="direita">Total</th>
                </tr>
              </thead>
              <tbody>
                {(['capex', 'opex'] as const).map((campo) => (
                  <tr key={campo}>
                    <th>{campo.toUpperCase()}</th>
                    {meses.map((m) => (
                      <td key={m} style={{ minWidth: 92 }}>
                        <input
                          key={`${m}-${campo}-${linha(m)[campo]}`}
                          aria-label={`${campo.toUpperCase()} ${rotuloMes(m)}`}
                          defaultValue={linha(m)[campo] ? linha(m)[campo].toLocaleString('pt-BR') : ''}
                          disabled={!podeOrcar}
                          inputMode="decimal"
                          style={{ textAlign: 'right' }}
                          onBlur={(e) => gravarMes(m, campo, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="num direita" style={{ fontWeight: 650 }}>{moedaCurta(campo === 'capex' ? o.capexOrcado : o.opexOrcado)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/** Ordem de lançamento: o mais antigo em cima, o novo no fim. Custos antigos sem carimbo usam a data. */
function ordemDeLancamento(a: CustoDireto, b: CustoDireto) {
  return (a.criadoEm ?? a.data).localeCompare(b.criadoEm ?? b.data) || a.id.localeCompare(b.id);
}
