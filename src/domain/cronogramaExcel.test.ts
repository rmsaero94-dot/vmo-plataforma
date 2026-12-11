import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarCronograma, lerData, lerPercentual } from './cronogramaExcel.ts';

const ctx = {
  etapas: [
    { id: 'e-d', codigo: 'D', nome: 'Define' },
    { id: 'e-m', codigo: 'M', nome: 'Measure' },
  ],
  pessoas: [
    { id: 'p1', nome: 'Flávio Souza' },
    { id: 'p2', nome: 'Camila Rocha' },
  ],
};

test('datas em vários formatos', () => {
  assert.equal(lerData(new Date(Date.UTC(2027, 0, 15))), '2027-01-15');
  assert.equal(lerData('15/01/2027'), '2027-01-15');
  assert.equal(lerData('2027-01-15'), '2027-01-15');
  assert.equal(lerData(46402), '2027-01-15'); // série do Excel
  assert.equal(lerData('31/02/2027'), undefined);
  assert.equal(lerData('amanhã'), undefined);
});

test('percentual como fração, número ou texto', () => {
  assert.equal(lerPercentual(0.5), 50);
  assert.equal(lerPercentual(1), 100);
  assert.equal(lerPercentual(40), 40);
  assert.equal(lerPercentual('30%'), 30);
  assert.equal(lerPercentual(''), 0);
  assert.equal(lerPercentual('abc'), undefined);
});

test('interpreta linhas, casa etapa e responsável, e aponta erros', () => {
  const r = interpretarCronograma(
    [
      ['Cronograma do projeto'],
      ['Etapa', 'Tarefa', 'Responsável', 'Início', 'Fim', '% concluído', 'Marco'],
      ['D', 'Project Charter', 'flavio souza', '04/01/2027', '15/01/2027', 1, ''],
      ['m', 'Coleta de dados', 'Camila', new Date(Date.UTC(2027, 0, 18)), new Date(Date.UTC(2027, 1, 5)), 0.25, ''],
      ['X', 'Gate D', 'Fulano', '15/01/2027', '', '', 'sim'],
      ['', '', '', '', '', '', ''],
      ['D', 'Sem data', '', '', '', '', ''],
      ['D', 'Invertida', '', '10/01/2027', '05/01/2027', '', ''],
    ],
    ctx,
  );
  assert.equal(r.tarefas.length, 3);
  assert.deepEqual(
    r.tarefas.map((t) => [t.nome, t.etapaId, t.responsavelId, t.inicio, t.fim, t.inicioReal, t.fimReal, t.marco]),
    [
      ['Project Charter', 'e-d', 'p1', '2027-01-04', '2027-01-15', '2027-01-04', '2027-01-15', false],
      ['Coleta de dados', 'e-m', 'p2', '2027-01-18', '2027-02-05', '2027-01-18', undefined, false],
      ['Gate D', undefined, undefined, '2027-01-15', '2027-01-15', undefined, undefined, true],
    ],
  );
  assert.equal(r.erros.length, 2);
  assert.match(r.erros[0], /Linha 7/);
  assert.equal(r.avisos.length, 2);
});

test('modelo novo com datas planejadas e reais', () => {
  const r = interpretarCronograma(
    [
      ['Etapa', 'Tarefa', 'Responsável', 'Início planejado', 'Fim planejado', 'Início real', 'Fim real', 'Marco'],
      ['D', 'Charter', '', '04/01/2027', '15/01/2027', '06/01/2027', '20/01/2027', ''],
      ['D', 'SIPOC', '', '04/01/2027', '15/01/2027', '05/01/2027', '', ''],
      ['D', 'Ruim', '', '04/01/2027', '15/01/2027', '10/01/2027', '08/01/2027', ''],
      ['D', 'Data torta', '', '04/01/2027', '15/01/2027', 'ontem', '', ''],
    ],
    ctx,
  );
  assert.deepEqual(r.tarefas.map((t) => [t.nome, t.inicioReal, t.fimReal]), [
    ['Charter', '2027-01-06', '2027-01-20'],
    ['SIPOC', '2027-01-05', undefined],
  ]);
  assert.equal(r.erros.length, 2);
});

test('arquivo sem cabeçalho', () => {
  const r = interpretarCronograma([['a', 'b']], ctx);
  assert.equal(r.tarefas.length, 0);
  assert.match(r.erros[0], /Tarefa/);
});
