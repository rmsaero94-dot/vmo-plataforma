import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ajustarPorPredecessoras, aplicarDatasReais, criaCiclo, desvioBaseline, inicioMinimo, statusTarefa, violaDependencia } from './tarefas.ts';
import type { Tarefa } from './types.ts';

const t = (x: Partial<Tarefa>): Tarefa => ({ id: 't', projetoId: 'p', nome: 'n', inicio: '2027-01-10', fim: '2027-01-20', progresso: 0, situacao: 'a_fazer', marco: false, ordem: 1, ...x });

test('status pelas datas reais x planejadas', () => {
  assert.equal(statusTarefa(t({}), '2027-01-05'), 'nao_iniciada');
  assert.equal(statusTarefa(t({}), '2027-01-12'), 'atrasada'); // devia ter começado
  assert.equal(statusTarefa(t({ inicioReal: '2027-01-10' }), '2027-01-12'), 'em_andamento');
  assert.equal(statusTarefa(t({ inicioReal: '2027-01-11' }), '2027-01-12'), 'atrasada'); // começou depois
  assert.equal(statusTarefa(t({ inicioReal: '2027-01-10' }), '2027-01-21'), 'atrasada'); // passou do fim
  assert.equal(statusTarefa(t({ inicioReal: '2027-01-10', fimReal: '2027-01-20' }), '2027-02-01'), 'concluida');
  assert.equal(statusTarefa(t({ inicioReal: '2027-01-10', fimReal: '2027-01-22' }), '2027-02-01'), 'concluida_atraso');
  assert.equal(statusTarefa(t({ situacao: 'cancelada' }), '2027-02-01'), 'cancelada');
  // Base antiga: concluída sem fimReal usa a data de conclusão.
  assert.equal(statusTarefa(t({ situacao: 'concluida', concluidaEm: '2027-01-15' }), '2027-02-01'), 'concluida');
});

test('datas reais definem situação e %', () => {
  const c = aplicarDatasReais(t({ inicioReal: '2027-01-10', fimReal: '2027-01-18' }));
  assert.deepEqual([c.situacao, c.progresso, c.concluidaEm], ['concluida', 100, '2027-01-18']);
  const a = aplicarDatasReais(t({ inicioReal: '2027-01-10', progresso: 100, situacao: 'concluida', concluidaEm: 'x' }));
  assert.deepEqual([a.situacao, a.progresso, a.concluidaEm], ['em_andamento', 0, undefined]);
  assert.equal(aplicarDatasReais(t({})).situacao, 'a_fazer');
});

test('dependências término-início, ciclo e desvio da baseline', () => {
  const a = t({ id: 'a', inicio: '2027-01-01', fim: '2027-01-10' });
  const b = t({ id: 'b', inicio: '2027-01-05', fim: '2027-01-08', predecessoras: ['a'] });
  const c = t({ id: 'c', inicio: '2027-01-20', fim: '2027-01-25', predecessoras: ['b'] });
  const todas = [a, b, c];
  assert.equal(inicioMinimo(b, todas), '2027-01-11');
  assert.equal(violaDependencia(b, todas), true);
  assert.equal(violaDependencia(c, todas), false);
  const ajustada = ajustarPorPredecessoras(b, todas);
  assert.deepEqual([ajustada.inicio, ajustada.fim], ['2027-01-11', '2027-01-14']);
  assert.equal(criaCiclo('a', 'c', todas), true);
  assert.equal(criaCiclo('c', 'a', todas), false);
  assert.equal(desvioBaseline({ ...c, baseFim: '2027-01-20' }), 5);
  assert.equal(desvioBaseline(c), undefined);
});
