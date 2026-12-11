import { useMemo, useState } from 'react';
import { Lock, Plus, Trash2, Users } from 'lucide-react';
import type { EChartsOption } from 'echarts';
import { useBase, type Base } from '../data/useBase';
import { useIndicadores, type Indicadores } from '../data/useIndicadores';
import { useSessao } from '../session/sessao';
import { excluir, novoId, salvar, salvarParametro, useTabela } from '../data/store';
import { pode } from '../domain/permissoes';
import { capacidadeMensal, cargaEquipe, custoAreaRoi, mesesDoAno, ocupacao, soma, type CargaPessoa } from '../domain/custos';
import { formatarData, formatarMoeda, hoje } from '../domain/rules';
import type { Atividade, CustoArea, Pessoa } from '../domain/types';
import { avisar, Carregando } from '../ui/componentes';
import { CORES, eixos, Grafico } from '../ui/Grafico';
import { KpiCard, moedaCurta, pct } from '../ui/KpiCard';
import { rotuloMes } from './projeto/AbaBeneficios';

type Visao = 'capacidade' | 'atividades' | 'area';
const h0 = (v: number) => `${Math.round(v).toLocaleString('pt-BR')} h`;
const numero = (t: string) => Number(t.replace(/\./g, '').replace(',', '.'));

export function Capacidade() {
  const base = useBase();
  const ind = useIndicadores(base);
  const { usuario } = useSessao();
  const atividades = useTabela<Atividade>('atividades');
  const [visao, setVisao] = useState<Visao>('capacidade');
  if (!pode.verDadosSensiveis(usuario)) {
    return (
      <div className="card vazio">
        <Lock size={18} /> Capacidade, horas e custos da equipe são visíveis só para o gestor.
      </div>
    );
  }
  if (!base || !ind || !atividades) return <Carregando />;
  const ano = String(ind.parametro('capacidade.ano', Number(hoje().slice(0, 4))));
  const equipe = base.pessoas.filter((p) => p.equipeVmo && p.ativo);

  return (
    <>
      <div className="cabecalho">
        <div>
          <div className="sobre">
            <Lock size={11} /> Visão exclusiva do gestor
          </div>
          <h1>Capacidade e custos da área</h1>
          <div className="sub">Carga da equipe, outras atividades e custo da área (base do ROI)</div>
        </div>
        <div className="acoes">
          <select
            aria-label="Ano"
            value={ano}
            onChange={(e) => usuario && salvarParametro('capacidade.ano', e.target.value, usuario.id)}
            style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '8px 11px', background: 'var(--superficie)' }}
          >
            {[2026, 2027, 2028, 2029, 2030].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <div className="segmentado">
            {(
              [
                ['capacidade', 'Capacidade'],
                ['atividades', 'Outras atividades'],
                ['area', 'Custo da área'],
              ] as const
            ).map(([v, r]) => (
              <button key={v} className={visao === v ? 'ativa' : ''} onClick={() => setVisao(v)}>
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>
      {visao === 'capacidade' && <Painel base={base} ind={ind} ano={ano} equipe={equipe} atividades={atividades} />}
      {visao === 'atividades' && <Atividades ano={ano} equipe={equipe} atividades={atividades} />}
      {visao === 'area' && <CustoDaArea base={base} ind={ind} ano={ano} />}
    </>
  );
}

function calcularCarga(base: Base, ind: Indicadores, ano: string, equipe: Pessoa[], atividades: Atividade[]) {
  const capMes = capacidadeMensal({
    horasSemana: ind.parametro('capacidade.horasSemana', 42),
    semanasAno: ind.parametro('capacidade.semanasAno', 52),
    semanasFerias: ind.parametro('capacidade.semanasFerias', 4.3),
    feriados: ind.parametro('capacidade.feriados', 11),
    eficiencia: ind.parametro('capacidade.eficiencia', 0.8),
  });
  // Entram os projetos aprovados em execução ou finalizados; backlog e cancelados ficam fora, como na planilha.
  const projetos = base.projetos.filter((p) => p.aprovacao === 'aprovado' && ['ativo', 'finalizado'].includes(base.categoria(p) ?? ''));
  const cargas = cargaEquipe({
    pessoas: equipe,
    projetos,
    portes: base.portes,
    atividades,
    capacidadeMes: capMes,
    limitePadrao: ind.parametro('capacidade.limiteSobrecarga', 1),
    limiteGestor: ind.parametro('capacidade.limiteCoordenador', 1.2),
    ano,
  });
  return { capMes, cargas, atencao: ind.parametro('capacidade.limiteAtencao', 0.95) };
}

function Painel({ base, ind, ano, equipe, atividades }: { base: Base; ind: Indicadores; ano: string; equipe: Pessoa[]; atividades: Atividade[] }) {
  const { usuario } = useSessao();
  const { capMes, cargas, atencao } = calcularCarga(base, ind, ano, equipe, atividades);
  const meses = mesesDoAno(ano);
  const [aberta, setAberta] = useState<string | null>(null);
  const capAno = capMes * 12 * cargas.length;
  const proj = cargas.reduce((a, c) => a + soma(c.projetos), 0);
  const outras = cargas.reduce((a, c) => a + soma(c.outras), 0);
  const status = (c: CargaPessoa) => {
    const pico = Math.max(...meses.map((m) => ocupacao(c, m)));
    const media = (soma(c.projetos) + soma(c.outras)) / (c.capacidadeMes * 12);
    // Como na planilha: o status olha a média do ano; o pico do mês é informativo.
    return { pico, media, rotulo: media > c.limite ? 'Sobrecarga' : media >= atencao * c.limite ? 'Atenção' : 'OK' };
  };
  const acima = cargas.filter((c) => status(c).rotulo !== 'OK').length;

  const grafico = useMemo<EChartsOption>(() => {
    const { grid, eixo, tinta } = eixos();
    return {
      grid: { ...grid, top: 34 },
      tooltip: { trigger: 'axis', valueFormatter: (v) => (v == null ? '—' : h0(Number(v))) },
      legend: { right: 0, top: 0, textStyle: { color: tinta } },
      xAxis: { type: 'category', data: meses.map(rotuloMes), ...eixo, splitLine: { show: false } },
      yAxis: { type: 'value', ...eixo },
      series: [
        { type: 'bar', stack: 'c', name: 'Projetos', barMaxWidth: 26, itemStyle: { color: CORES.verde }, data: meses.map((m) => Math.round(cargas.reduce((a, c) => a + (c.projetos.get(m) ?? 0), 0))) },
        { type: 'bar', stack: 'c', name: 'Outras atividades', barMaxWidth: 26, itemStyle: { color: CORES.lima, borderRadius: [3, 3, 0, 0] }, data: meses.map((m) => Math.round(cargas.reduce((a, c) => a + (c.outras.get(m) ?? 0), 0))) },
        { type: 'line', name: 'Capacidade', step: 'middle', showSymbol: false, lineStyle: { color: CORES.bad, type: 'dashed', width: 2 }, itemStyle: { color: CORES.bad }, data: meses.map(() => Math.round(capMes * cargas.length)) },
      ],
    };
  }, [cargas, capMes, ano]);

  const gravarPessoa = (p: Pessoa, m: Partial<Pessoa>) => usuario && salvar('pessoas', { ...p, ...m }, usuario.id).then(() => avisar('Premissa atualizada'));
  const cor = (o: number, limite: number) => (o > limite ? 'var(--bad-suave)' : o >= atencao ? 'var(--warn-suave)' : o > 0 ? 'color-mix(in srgb, var(--ok) 14%, transparent)' : 'transparent');

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="grade c5">
        <KpiCard rotulo="Capacidade da equipe" valor={h0(capAno)} nota={`${cargas.length} pessoas · ${capMes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h/mês cada`} icone={<Users size={16} />} />
        <KpiCard rotulo="Projetos" valor={h0(proj)} nota="Horas do líder no ano" />
        <KpiCard rotulo="Outras atividades" valor={h0(outras)} nota="Gestão, ritos, owners" />
        <KpiCard rotulo="Ocupação média" valor={pct(capAno ? (proj + outras) / capAno : 0)} estado={(proj + outras) / capAno >= atencao ? 'warn' : 'ok'} barra={capAno ? (proj + outras) / capAno : 0} />
        <KpiCard rotulo="Pessoas em alerta" valor={acima} nota="Média do ano perto ou acima do limite" estado={acima ? 'bad' : 'ok'} />
      </div>

      <div className="card">
        <div className="card-topo">
          <h2>Carga x capacidade por mês</h2>
        </div>
        <div className="card-corpo">
          <Grafico opcao={grafico} altura={260} />
        </div>
      </div>

      <div className="card tabela-wrap">
        <div className="card-topo">
          <h2>Ocupação por pessoa</h2>
          <span className="fraco" style={{ marginLeft: 'auto', fontSize: 12 }}>
            Clique na pessoa para ver os projetos. Fator e limite são editáveis.
          </span>
        </div>
        <table className="tabela capacidade">
          <thead>
            <tr>
              <th>Pessoa</th>
              <th className="direita">Fator</th>
              <th className="direita">Limite</th>
              <th className="direita">Projetos</th>
              <th className="direita">Outras</th>
              <th className="direita">Média</th>
              {meses.map((m) => (
                <th key={m} className="direita">
                  {rotuloMes(m).slice(0, 3)}
                </th>
              ))}
              <th className="direita">Pico</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {cargas.map((c) => {
              const st = status(c);
              return [
                <tr key={c.pessoa.id} className="clicavel" onClick={() => setAberta(aberta === c.pessoa.id ? null : c.pessoa.id)}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <b>{c.pessoa.nome}</b>
                    <div className="fraco" style={{ fontSize: 12 }}>{base.lookups.find((l) => l.id === c.pessoa.cargoId)?.nome}</div>
                  </td>
                  <td style={{ width: 66 }} onClick={(e) => e.stopPropagation()}>
                    <input
                      key={`f${c.pessoa.fatorLideranca}`}
                      defaultValue={(c.pessoa.fatorLideranca ?? 1).toLocaleString('pt-BR')}
                      inputMode="decimal"
                      aria-label={`Fator de liderança de ${c.pessoa.nome}`}
                      style={{ textAlign: 'right' }}
                      onBlur={(e) => {
                        const v = numero(e.target.value);
                        if (!Number.isNaN(v) && v > 0 && v !== (c.pessoa.fatorLideranca ?? 1)) gravarPessoa(c.pessoa, { fatorLideranca: v });
                      }}
                    />
                  </td>
                  <td style={{ width: 70 }} onClick={(e) => e.stopPropagation()}>
                    <input
                      key={`l${c.limite}`}
                      defaultValue={`${Math.round(c.limite * 100)}%`}
                      aria-label={`Limite de carga de ${c.pessoa.nome}`}
                      style={{ textAlign: 'right' }}
                      onBlur={(e) => {
                        const v = numero(e.target.value.replace('%', '')) / 100;
                        if (!Number.isNaN(v) && v > 0 && Math.abs(v - c.limite) > 0.001) gravarPessoa(c.pessoa, { limiteCarga: v });
                      }}
                    />
                  </td>
                  <td className="num direita">{h0(soma(c.projetos))}</td>
                  <td className="num direita">{h0(soma(c.outras))}</td>
                  <td className="num direita" style={{ fontWeight: 650 }}>{pct(st.media)}</td>
                  {meses.map((m) => {
                    const o = ocupacao(c, m);
                    return (
                      <td key={m} className="num direita" style={{ background: cor(o, c.limite), fontSize: 12 }}>
                        {o ? Math.round(o * 100) : '—'}
                      </td>
                    );
                  })}
                  <td className="num direita" style={{ color: st.pico > c.limite ? 'var(--bad-txt)' : undefined }}>{pct(st.pico)}</td>
                  <td>
                    <span className={`tag ${st.rotulo === 'OK' ? 'ok' : st.rotulo === 'Atenção' ? 'alerta' : 'erro'}`}>{st.rotulo}</span>
                  </td>
                </tr>,
                aberta === c.pessoa.id && (
                  <tr key={`${c.pessoa.id}-det`} className="grupo">
                    <td colSpan={8 + meses.length}>
                      {c.lista.length ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {c.lista.map(({ projeto, horasAno }) => (
                            <span key={projeto.id} className="tag" title={`${formatarData(projeto.inicioPlanejado)} a ${formatarData(projeto.fimPlanejado)}`}>
                              {projeto.codigo} · {h0(horasAno)}
                            </span>
                          ))}
                          {atividades
                            .filter((a) => a.pessoaId === c.pessoa.id)
                            .map((a) => (
                              <span key={a.id} className="tag alerta">
                                {a.nome} · {a.horasMes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h/mês
                              </span>
                            ))}
                        </div>
                      ) : (
                        <span className="fraco">Sem projetos como líder no ano.</span>
                      )}
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
      <div className="fraco" style={{ fontSize: 12 }}>
        Premissas (Cadastros &gt; Parâmetros): jornada, férias, feriados e eficiência definem a capacidade; horas do projeto = horas previstas do líder, distribuídas por igual entre os meses do projeto; atenção a partir de {pct(atencao)}.
      </div>
    </div>
  );
}

function Atividades({ ano, equipe, atividades }: { ano: string; equipe: Pessoa[]; atividades: Atividade[] }) {
  const { usuario } = useSessao();
  const lista = [...atividades].sort((a, b) => (equipe.findIndex((p) => p.id === a.pessoaId) - equipe.findIndex((p) => p.id === b.pessoaId)) || a.nome.localeCompare(b.nome));
  const gravar = (a: Atividade, m: Partial<Atividade>) => usuario && salvar('atividades', { ...a, ...m }, usuario.id);
  const nova = () =>
    usuario &&
    salvar('atividades', { id: novoId(), pessoaId: equipe[0]?.id ?? usuario.id, nome: 'Nova atividade', horasMes: 0, inicio: `${ano}-01`, fim: `${ano}-12` } satisfies Atividade, usuario.id, 'criar');
  const mesesNoAno = (a: Atividade) => mesesDoAno(ano).filter((m) => m >= a.inicio && m <= a.fim).length;
  return (
    <div className="card tabela-wrap">
      <div className="card-topo">
        <h2>Outras atividades</h2>
        <span className="fraco" style={{ fontSize: 12 }}>Tudo que consome capacidade fora dos projetos</span>
        <button className="btn prim peq" style={{ marginLeft: 'auto' }} onClick={nova}>
          <Plus size={14} /> Atividade
        </button>
      </div>
      <table className="tabela">
        <thead>
          <tr>
            <th>Pessoa</th>
            <th>Atividade</th>
            <th>Frente</th>
            <th className="direita">h/mês</th>
            <th>De</th>
            <th>Até</th>
            <th className="direita">Horas em {ano}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {lista.map((a) => (
            <tr key={a.id}>
              <td style={{ width: 180 }}>
                <select value={a.pessoaId} onChange={(e) => gravar(a, { pessoaId: e.target.value })}>
                  {equipe.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <input defaultValue={a.nome} onBlur={(e) => e.target.value.trim() && e.target.value !== a.nome && gravar(a, { nome: e.target.value.trim() })} />
              </td>
              <td style={{ width: 120 }}>
                <input defaultValue={a.frente ?? ''} onBlur={(e) => e.target.value !== (a.frente ?? '') && gravar(a, { frente: e.target.value || undefined })} />
              </td>
              <td style={{ width: 80 }}>
                <input
                  key={a.horasMes}
                  defaultValue={a.horasMes.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}
                  inputMode="decimal"
                  aria-label="Horas por mês"
                  style={{ textAlign: 'right' }}
                  onBlur={(e) => {
                    const v = numero(e.target.value || '0');
                    if (!Number.isNaN(v) && v !== a.horasMes) gravar(a, { horasMes: Math.max(0, v) });
                  }}
                />
              </td>
              <td style={{ width: 150 }}>
                <input type="month" value={a.inicio} onChange={(e) => e.target.value && gravar(a, { inicio: e.target.value, fim: e.target.value > a.fim ? e.target.value : a.fim })} />
              </td>
              <td style={{ width: 150 }}>
                <input type="month" value={a.fim} onChange={(e) => e.target.value && gravar(a, { fim: e.target.value < a.inicio ? a.inicio : e.target.value })} />
              </td>
              <td className="num direita">{h0(a.horasMes * mesesNoAno(a))}</td>
              <td style={{ width: 44 }}>
                <button className="btn so-icone" aria-label="Excluir atividade" onClick={() => usuario && excluir('atividades', a.id, usuario.id)}>
                  <Trash2 size={15} strokeWidth={1.6} />
                </button>
              </td>
            </tr>
          ))}
          {!lista.length && (
            <tr>
              <td colSpan={8} className="vazio">
                Nenhuma atividade cadastrada.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function CustoDaArea({ base, ind, ano }: { base: Base; ind: Indicadores; ano: string }) {
  const { usuario } = useSessao();
  const lancs = ind.custosArea.filter((c) => c.mes.startsWith(ano)).sort((a, b) => a.mes.localeCompare(b.mes));
  const orcado = ind.parametro('roi.custoAreaAnual', 1_450_000);
  const metaRoi = ind.parametro('roi.meta', 1.5);
  const realizado = lancs.reduce((a, c) => a + c.valor, 0);
  const hardSaving = base.projetos.reduce((a, p) => a + (p.aprovacao === 'aprovado' ? ind.resumo(p).hardSaving : 0), 0);
  const denominador = custoAreaRoi(ind.custosArea, ano, orcado);
  const roi = denominador ? hardSaving / denominador : 0;
  const gravar = (c: CustoArea, m: Partial<CustoArea>) => usuario && salvar('custosArea', { ...c, ...m }, usuario.id);
  const novo = () => usuario && salvar('custosArea', { id: novoId(), mes: hoje().startsWith(ano) ? hoje().slice(0, 7) : `${ano}-01`, descricao: '', valor: 0 } satisfies CustoArea, usuario.id, 'criar');

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="grade c4">
        <KpiCard rotulo="Custo orçado da área" valor={moedaCurta(orcado)} nota="Por ano (editável abaixo)" />
        <KpiCard rotulo="Custo realizado" valor={moedaCurta(realizado)} nota={`${lancs.length} lançamentos em ${ano}`} barra={orcado ? realizado / orcado : undefined} />
        <KpiCard rotulo="Hard saving comprovado" valor={moedaCurta(hardSaving)} nota="KPIs que entram no ROI" />
        <KpiCard rotulo="ROI do VMO" valor={`${roi.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}x`} nota={`Meta ${metaRoi.toLocaleString('pt-BR')}x · ${lancs.length ? 'sobre o realizado' : 'sobre o orçado'}`} estado={!hardSaving ? undefined : roi >= metaRoi ? 'ok' : 'warn'} />
      </div>
      <div className="card">
        <div className="card-topo">
          <h2>Premissas do ROI</h2>
        </div>
        <div className="card-corpo form">
          <label className="campo w3">
            <span>Custo anual orçado da área (R$)</span>
            <input key={orcado} defaultValue={orcado.toLocaleString('pt-BR')} inputMode="decimal" onBlur={(e) => { const v = numero(e.target.value); if (usuario && !Number.isNaN(v) && v !== orcado) salvarParametro('roi.custoAreaAnual', v, usuario.id); }} />
          </label>
          <label className="campo w3">
            <span>Meta de ROI (x)</span>
            <input key={metaRoi} defaultValue={metaRoi.toLocaleString('pt-BR')} inputMode="decimal" onBlur={(e) => { const v = numero(e.target.value); if (usuario && !Number.isNaN(v) && v !== metaRoi) salvarParametro('roi.meta', v, usuario.id); }} />
          </label>
          <div className="campo w6 fraco" style={{ alignSelf: 'end', fontSize: 13 }}>
            ROI = hard saving comprovado ÷ custo da área. Com lançamentos no ano, usa o custo realizado; sem lançamentos, o orçado proporcional aos meses decorridos.
          </div>
        </div>
      </div>
      <div className="card tabela-wrap">
        <div className="card-topo">
          <h2>Lançamentos do custo da área</h2>
          <button className="btn prim peq" style={{ marginLeft: 'auto' }} onClick={novo}>
            <Plus size={14} /> Lançamento
          </button>
        </div>
        <table className="tabela">
          <thead>
            <tr>
              <th>Mês</th>
              <th>Descrição</th>
              <th className="direita">Valor (R$)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lancs.map((c) => (
              <tr key={c.id}>
                <td style={{ width: 160 }}>
                  <input type="month" value={c.mes} onChange={(e) => e.target.value && gravar(c, { mes: e.target.value })} />
                </td>
                <td>
                  <input defaultValue={c.descricao} placeholder="Ex.: folha da equipe, ferramentas, treinamentos" onBlur={(e) => e.target.value !== c.descricao && gravar(c, { descricao: e.target.value })} />
                </td>
                <td style={{ width: 150 }}>
                  <input
                    key={c.valor}
                    defaultValue={c.valor ? c.valor.toLocaleString('pt-BR') : ''}
                    inputMode="decimal"
                    aria-label="Valor"
                    style={{ textAlign: 'right' }}
                    onBlur={(e) => {
                      const v = numero(e.target.value || '0');
                      if (!Number.isNaN(v) && v !== c.valor) gravar(c, { valor: Math.max(0, v) });
                    }}
                  />
                </td>
                <td style={{ width: 44 }}>
                  <button className="btn so-icone" aria-label="Excluir lançamento" onClick={() => usuario && excluir('custosArea', c.id, usuario.id)}>
                    <Trash2 size={15} strokeWidth={1.6} />
                  </button>
                </td>
              </tr>
            ))}
            {!lancs.length && (
              <tr>
                <td colSpan={4} className="vazio">
                  Sem lançamentos em {ano}. Até lá, o ROI usa o custo orçado.
                </td>
              </tr>
            )}
          </tbody>
          {lancs.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={2} className="fraco">Total</td>
                <td className="num direita" style={{ fontWeight: 650 }}>{formatarMoeda(realizado)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

