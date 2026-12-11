import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agregar, avancoPrevisto, avancoReal, curvaS, desempenhoKpi, mesesMedicao, previsaoEtapa, resumoProjeto } from './indicadores.ts';
import type { EtapaProjeto, Kpi, Medicao, Tarefa } from './types.ts';

const tarefa = (id: string, inicio: string, fim: string, progresso: number, extra: Partial<Tarefa> = {}): Tarefa => ({
  id, projetoId: 'p', nome: id, inicio, fim, progresso, situacao: progresso === 100 ? 'concluida' : progresso ? 'em_andamento' : 'a_fazer', marco: false, ordem: 0, ...extra,
});
const kpi = (extra: Partial<Kpi>): Kpi => ({ id: 'k', projetoId: 'p', codigo: 'K1', nome: 'k', unidade: '', sentido: 'maior', agregacao: 'soma', ordem: 1, ...extra });
const med = (mes: string, valor: number, kpiId = 'k'): Medicao => ({ id: `${kpiId}-${mes}`, kpiId, mes, valor });

test('agregação de medições', () => {
  assert.equal(agregar([1, 2, 3], 'soma'), 6);
  assert.equal(agregar([1, 2, 3], 'media'), 2);
  assert.equal(agregar([1, 2, 3], 'ultimo'), 3);
  assert.equal(agregar([], 'soma'), undefined);
});

test('12 meses de medição a partir do início', () => {
  const m = mesesMedicao('2027-06-15');
  assert.equal(m.length, 12);
  assert.equal(m[0], '2027-06');
  assert.equal(m[11], '2028-05');
});

test('atingimento respeita o sentido do KPI', () => {
  // Hard saving: soma desde zero, meta 120 mil.
  const hs = desempenhoKpi(kpi({ meta: 120000 }), [med('2027-07', 30000), med('2027-08', 30000)], '2027-12');
  assert.equal(hs.realizado, 60000);
  assert.equal(hs.atingimento, 0.5);
  // Tempo de fila: menor é melhor, base 10 h, meta 6 h, média medida 8 h = 50% do caminho.
  const fila = desempenhoKpi(kpi({ sentido: 'menor', agregacao: 'media', linhaBase: 10, meta: 6 }), [med('2027-07', 9), med('2027-08', 7)], '2027-12');
  assert.equal(fila.realizado, 8);
  assert.equal(fila.atingimento, 0.5);
  // Medições futuras não entram.
  assert.equal(desempenhoKpi(kpi({ meta: 10 }), [med('2027-07', 5), med('2028-01', 5)], '2027-12').realizado, 5);
});

test('avanço físico ponderado pela duração, marcos não pesam', () => {
  const ts = [tarefa('a', '2027-01-01', '2027-01-10', 100), tarefa('b', '2027-01-11', '2027-01-30', 0), tarefa('m', '2027-01-30', '2027-01-30', 0, { marco: true })];
  assert.equal(avancoReal(ts), 10 / 30);
  assert.equal(avancoPrevisto(ts, '2027-01-10'), 10 / 30);
  assert.equal(avancoPrevisto(ts, '2027-02-01'), 1);
  assert.equal(avancoPrevisto(ts, '2026-12-01'), 0);
});

test('previsão da etapa pelo fim das tarefas', () => {
  const ep: EtapaProjeto = { id: 'e', projetoId: 'p', etapaId: 'D', fimPlanejado: '2027-01-20', situacao: 'em_andamento' };
  const ts = [tarefa('a', '2027-01-01', '2027-01-10', 100, { etapaId: 'D' }), tarefa('b', '2027-01-05', '2027-01-25', 50, { etapaId: 'D' }), tarefa('c', '2027-02-01', '2027-03-01', 0, { etapaId: 'M' })];
  const p = previsaoEtapa(ep, ts);
  assert.equal(p.tarefas, 2);
  assert.equal(p.concluidas, 1);
  assert.equal(p.fimPrevisto, '2027-01-25');
  assert.equal(p.desvioDias, 5);
});

test('curva S termina em 100% previsto e usa a data de conclusão no realizado', () => {
  const ts = [tarefa('a', '2027-01-01', '2027-01-14', 100, { concluidaEm: '2027-01-12' }), tarefa('b', '2027-01-15', '2027-01-28', 0)];
  const c = curvaS(ts, '2027-01-20');
  assert.equal(c.at(-1)?.previsto, 1);
  assert.equal(c.find((p) => p.data === '2027-01-15')?.realizado, 0.5);
  assert.equal(c.find((p) => p.data === '2027-01-08')?.realizado, 0);
  assert.equal(c.find((p) => p.data === '2027-01-29' || p.data === '2027-01-28')?.realizado, undefined);
});

test('resumo do projeto separa benefício financeiro e hard saving', () => {
  const tipos = [{ id: 'hs', financeiro: true, contaRoi: true }, { id: 'ce', financeiro: true }, { id: 'op' }];
  const r = resumoProjeto(
    {
      etapas: [
        { id: '1', projetoId: 'p', etapaId: 'D', fimPlanejado: '2027-01-20', fimReal: '2027-01-18', situacao: 'aprovada' },
        { id: '2', projetoId: 'p', etapaId: 'M', fimPlanejado: '2027-02-10', situacao: 'em_andamento' },
        { id: '3', projetoId: 'p', etapaId: 'A', fimPlanejado: '2027-04-10', situacao: 'nao_iniciada' },
      ],
      tarefas: [tarefa('a', '2027-01-01', '2027-01-10', 100), tarefa('b', '2027-01-11', '2027-02-01', 20)],
      kpis: [kpi({ id: 'k1', tipoId: 'hs', meta: 100 }), kpi({ id: 'k2', tipoId: 'ce', meta: 50 }), kpi({ id: 'k3', tipoId: 'op', agregacao: 'ultimo', linhaBase: 0, meta: 10 })],
      medicoes: [med('2027-02', 40, 'k1'), med('2027-02', 10, 'k2'), med('2027-02', 5, 'k3')],
      entregaveis: [{ etapaId: 'D', situacao: 'aprovado' }, { etapaId: 'M', situacao: 'pendente' }],
      tiposKpi: tipos,
    },
    '2027-03-01',
  );
  assert.equal(r.gatesAprovados, 1);
  assert.equal(r.gatesDevidos, 2);
  assert.equal(r.gatesNoPrazo, 1);
  assert.equal(r.tarefasAtrasadas, 1);
  assert.equal(r.beneficioRealizado, 50);
  assert.equal(r.beneficioMeta, 150);
  assert.equal(r.hardSaving, 40);
  assert.equal(r.entregaveisProntos, 1);
});

test('faixas mínimo, meta e superação respeitam o sentido', () => {
  // Menor é melhor, sem linha de base: passar da meta é vermelho (antes ficava verde).
  const k = kpi({ sentido: 'menor', agregacao: 'media', meta: 6, minimo: 8, superacao: 5 });
  assert.equal(desempenhoKpi(k, [med('2027-07', 4.5)], '2027-12').faixa, 'superou');
  assert.equal(desempenhoKpi(k, [med('2027-07', 6)], '2027-12').faixa, 'meta');
  assert.equal(desempenhoKpi(k, [med('2027-07', 7)], '2027-12').faixa, 'minimo');
  const pior = desempenhoKpi(k, [med('2027-07', 9)], '2027-12');
  assert.equal(pior.faixa, 'abaixo');
  assert.ok(pior.atingimento! < 1);
  // Sem mínimo: qualquer valor pior que a meta é vermelho.
  assert.equal(desempenhoKpi(kpi({ sentido: 'menor', agregacao: 'media', meta: 6 }), [med('2027-07', 6.5)], '2027-12').faixa, 'abaixo');
  // Maior é melhor.
  const m = kpi({ sentido: 'maior', agregacao: 'ultimo', linhaBase: 50, minimo: 60, meta: 70, superacao: 80 });
  assert.equal(desempenhoKpi(m, [med('2027-07', 81)], '2027-12').faixa, 'superou');
  assert.equal(desempenhoKpi(m, [med('2027-07', 55)], '2027-12').faixa, 'abaixo');
  // Soma: compara com a meta proporcional aos meses medidos (2 de 12 meses de 120 mil = 20 mil).
  assert.equal(desempenhoKpi(kpi({ meta: 120000 }), [med('2027-07', 10000), med('2027-08', 11000)], '2027-12').faixa, 'meta');
  assert.equal(desempenhoKpi(kpi({ meta: 120000 }), [med('2027-07', 5000), med('2027-08', 5000)], '2027-12').faixa, 'abaixo');
});
