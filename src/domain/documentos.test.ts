import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dadosIniciais, type Linha, type Matriz, camposAlterados, modeloDoEntregavel, modeloPorId, nivelCodigo, nivelRisco, rpn, totalMatriz } from './documentos.ts';

test('reconhece entregáveis dos manuais', () => {
  const casos: [string, string | undefined][] = [
    ['Project Charter (Termo de Abertura)', 'charter'],
    ['Termo de abertura da onda', 'charter'],
    ['EAP / WBS', 'eap'],
    ['Dicionário da EAP', 'dicionario'],
    ['Matriz RACI e alçadas', 'raci'],
    ['Registro de riscos', 'riscos'],
    ['Change log (controle de mudanças)', 'changelog'],
    ['Termo de encerramento da onda', 'encerramento'],
    ['5W2H', '5w2h'],
    ['Arquitetura de processos (cadeia de valor e SIPOC)', 'sipoc'],
    ['Ishikawa', 'ishikawa'],
    ['Termo de entrega e one-pager', 'entrega'],
    ['FMEA', 'fmea'],
    ['Matriz causa x efeito', 'ce'],
    ['Plano de comunicação da onda', 'comunicacao'],
    ['Pareto', undefined],
  ];
  for (const [nome, id] of casos) assert.equal(modeloDoEntregavel(nome)?.id, id, nome);
});

test('cálculos de FMEA, risco e matriz', () => {
  assert.equal(rpn({ s: '8', o: '3', d: '5' }), 120);
  assert.equal(rpn({ s: '8', o: '3' }), undefined);
  assert.equal(nivelRisco({ p: '4', i: '4' }), '16 · Alto');
  assert.equal(nivelRisco({ p: '2', i: '3' }), '6 · Médio');
  const m = { colunas: [{ id: 'y1', nome: 'Y1', peso: '10' }, { id: 'y2', nome: 'Y2', peso: '5' }], linhas: [{ id: 'x1', nome: 'X1', v: { y1: '9', y2: '3' } }] };
  assert.equal(totalMatriz(m, 'x1'), 105);
  assert.equal(nivelCodigo('1.2.3'), 2);
  assert.equal(nivelCodigo('1'), 0);
});

test('campos alterados entre versões', () => {
  const m = modeloPorId('charter')!;
  assert.deepEqual(camposAlterados(m, { objetivo: 'a' }, { objetivo: 'b', escopo: '' }), ['Objetivo (SMART)']);
  assert.deepEqual(camposAlterados(m, { marcos: [] }, { marcos: [{ marco: 'x' }] }), ['Marcos']);
});

test('preenchimento inicial usa o que o projeto já tem', () => {
  const c = { objetivo: 'Reduzir custo', lider: 'Ana', sponsor: 'Bia', etapas: [{ codigo: 'D', nome: 'Define', fim: '2027-01-20' }], equipe: [{ nome: 'Caio', papel: 'Time' }], kpis: [{ nome: 'Custo', unidade: 'R$', linhaBase: '100', meta: '80' }], riscos: [{ titulo: 'Atraso', p: 3 as const, i: 2 as const }] };
  const ch = dadosIniciais('charter', c);
  assert.equal(ch.objetivo, 'Reduzir custo');
  assert.equal((ch.marcos as Linha[])[0].data, '2027-01-20');
  assert.deepEqual((ch.equipe as Linha[]).map((x) => x.nome), ['Bia', 'Ana', 'Caio']);
  assert.deepEqual((dadosIniciais('riscos', c).riscos as Linha[])[0].p, '5');
  assert.equal((dadosIniciais('raci', c).matriz as Matriz).colunas.length, 3);
  assert.equal((dadosIniciais('fmea', c).linhas as Linha[]).length, 1);
  assert.equal((dadosIniciais('dicionario', { ...c, eap: [{ codigo: '1.1', nome: 'X' }] }).pacotes as Linha[])[0].codigo, '1.1');
});
