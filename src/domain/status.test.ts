import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criticidade, diasSemStatus, rascunhoStatus, ultimoStatus, vencidos } from './status.ts';
import type { PontoAtencao, StatusSemanal } from './types.ts';

const ponto = (x: Partial<PontoAtencao>): PontoAtencao => ({ id: 'p', projetoId: 'x', tipo: 'risco', titulo: 't', situacao: 'aberto', escalonar: false, criadoEm: '', ...x });

test('criticidade por tipo', () => {
  assert.equal(criticidade(ponto({ probabilidade: 3, impacto: 2 }), '2027-01-10'), 'alta');
  assert.equal(criticidade(ponto({ probabilidade: 1, impacto: 3 }), '2027-01-10'), 'media');
  assert.equal(criticidade(ponto({ probabilidade: 1, impacto: 2 }), '2027-01-10'), 'baixa');
  assert.equal(criticidade(ponto({ tipo: 'issue', impacto: 3 }), '2027-01-10'), 'alta');
  assert.equal(criticidade(ponto({ tipo: 'decisao', prazo: '2027-01-05' }), '2027-01-10'), 'alta');
  assert.equal(criticidade(ponto({ tipo: 'decisao', prazo: '2027-01-15' }), '2027-01-10'), 'media');
  assert.equal(criticidade(ponto({ probabilidade: 1, impacto: 1, escalonar: true }), '2027-01-10'), 'alta');
});

test('vencidos ignora fechados', () => {
  const ps = [ponto({ id: 'a', prazo: '2027-01-01' }), ponto({ id: 'b', prazo: '2027-01-01', situacao: 'fechado' }), ponto({ id: 'c', prazo: '2027-02-01' })];
  assert.deepEqual(vencidos(ps, '2027-01-10').map((p) => p.id), ['a']);
});

const st = (id: string, data: string, proximos = ''): StatusSemanal => ({ id, projetoId: 'x', data, farol: 'verde', avanco: 0, realizado: '', proximos, autorId: 'u' });

test('último status e dias sem status', () => {
  const lista = [st('a', '2027-01-04'), st('b', '2027-01-11'), st('c', '2027-01-08')];
  assert.equal(ultimoStatus(lista)?.id, 'b');
  assert.equal(diasSemStatus(lista, '2027-01-01', '2027-01-20'), 9);
  assert.equal(diasSemStatus([], '2027-01-01', '2027-01-20'), 19);
  assert.equal(diasSemStatus([], '2027-02-01', '2027-01-20'), 0);
});

test('rascunho leva os próximos passos para realizado', () => {
  const r = rascunhoStatus({ ...st('a', '2027-01-04', 'Fazer medição'), atencao: 'Fornecedor' }, { id: 'n', projetoId: 'x', data: '2027-01-11', farol: 'amarelo', avanco: 0.2, autorId: 'u' });
  assert.equal(r.realizado, 'Fazer medição');
  assert.equal(r.proximos, '');
  assert.equal(r.atencao, 'Fornecedor');
  assert.equal(r.farol, 'amarelo');
});
