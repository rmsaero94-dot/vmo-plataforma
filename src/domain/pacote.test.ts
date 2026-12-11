import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analisarPacote, comSubprojetos } from './pacote.ts';

test('compara pacote com a base local', () => {
  const locais = [
    { id: 'a', codigo: 'FLX-01', atualizadoEm: '2026-12-10T10:00:00Z' },
    { id: 'b', codigo: 'FLX-02', atualizadoEm: '2026-12-10T10:00:00Z' },
    { id: 'c', codigo: 'FLX-03', atualizadoEm: '2026-12-10T10:00:00Z' },
  ];
  const r = analisarPacote(locais, [
    { id: 'a', codigo: 'FLX-01', nome: 'A', atualizadoEm: '2026-12-11T09:00:00Z' },
    { id: 'b', codigo: 'FLX-02', nome: 'B', atualizadoEm: '2026-12-09T09:00:00Z' },
    { id: 'c', codigo: 'FLX-03', nome: 'C', atualizadoEm: '2026-12-10T10:00:00Z' },
    { id: 'd', codigo: 'FLX-03', nome: 'D', atualizadoEm: '2026-12-11T09:00:00Z' },
  ]);
  assert.deepEqual(r.map((i) => [i.situacao, i.sugerido, i.codigoEmUso]), [
    ['mais_recente', true, false],
    ['mais_antigo', false, false],
    ['igual', false, false],
    ['novo', true, true],
  ]);
});

test('subprojetos entram junto', () => {
  const todos = [{ id: 'a' }, { id: 'b', paiId: 'a' }, { id: 'c', paiId: 'b' }, { id: 'd' }];
  assert.deepEqual(comSubprojetos(['a'], todos).sort(), ['a', 'b', 'c']);
});
