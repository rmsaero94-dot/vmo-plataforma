import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contagemVazia, excluidosDesde, mesclarRegistros } from './mesclar.ts';

const r = (id: string, alteradoEm?: string, nome = id) => ({ id, alteradoEm, nome });

test('mais recente vence; novos dos dois lados ficam', () => {
  const conta = contagemVazia();
  const { gravar, remover } = mesclarRegistros(
    [r('a', '2026-12-10', 'a-local'), r('b', '2026-12-12', 'b-local'), r('c', '2026-12-10')],
    [r('a', '2026-12-11', 'a-remoto'), r('b', '2026-12-11', 'b-remoto'), r('d', '2026-12-11')],
    new Set(),
    new Set(),
    conta,
  );
  assert.deepEqual(gravar.map((x) => x.nome), ['a-remoto', 'd']);
  assert.deepEqual(remover, []);
  assert.deepEqual(conta, { novos: 1, atualizados: 1, removidos: 0 });
});

test('exclusões dos dois lados são respeitadas', () => {
  const conta = contagemVazia();
  const { gravar, remover } = mesclarRegistros([r('a', '1'), r('b', '1')], [r('c', '1')], new Set(['a']), new Set(['c']), conta);
  assert.deepEqual(remover, ['a']);
  assert.deepEqual(gravar, []);
  assert.equal(conta.removidos, 1);
});

test('sem carimbo (versão antiga): fica o daqui', () => {
  const { gravar } = mesclarRegistros([r('a', undefined, 'local')], [r('a', undefined, 'remoto')], new Set(), new Set());
  assert.deepEqual(gravar, []);
});

test('excluídos desde a última troca acumulam', () => {
  assert.deepEqual(excluidosDesde(undefined, ['a']), []);
  assert.deepEqual(excluidosDesde({ ids: ['a', 'b', 'c'], excluidos: ['x'] }, ['a', 'd']).sort(), ['b', 'c', 'x']);
  // Recriado com o mesmo id (ex.: medição do mês) deixa de contar como excluído.
  assert.deepEqual(excluidosDesde({ ids: ['a'], excluidos: ['m'] }, ['a', 'm']), []);
});
