import { test } from 'node:test';
import assert from 'node:assert/strict';
import { camposAlterados, fotografarProposta } from './proposta.ts';
import type { Kpi, Projeto } from './types.ts';

const p = { id: 'p1', codigo: 'X', nome: 'Projeto', objetivo: 'Reduzir', kpisTexto: '', equipe: [{ id: 'a', pessoaId: 'u1' }], statusId: 's', aprovacao: 'devolvido', objetivoIds: ['o1', 'o2'], criadoPor: 'u', criadoEm: '', atualizadoEm: '' } as Projeto;
const k = { id: 'k1', projetoId: 'p1', codigo: 'X-K1', nome: 'Tempo', unidade: 'h', sentido: 'menor', agregacao: 'media', meta: 10, ordem: 1 } as Kpi;

test('sem mudança: nada destacado (ordem e ids da equipe não contam)', () => {
  const foto = fotografarProposta(p, [k], '2026-12-18');
  const igual = { ...p, objetivoIds: ['o2', 'o1'], equipe: [{ id: 'outro', pessoaId: 'u1' }], observacoes: '' };
  assert.deepEqual(camposAlterados(foto, igual, [k]), []);
});

test('destaca campos e KPIs alterados', () => {
  const foto = fotografarProposta(p, [k], '2026-12-18');
  const novo = { ...p, objetivo: 'Reduzir 20%', fimPlanejado: '2027-06-30' };
  assert.deepEqual(camposAlterados(foto, novo, [{ ...k, meta: 8 }]), ['objetivo', 'fimPlanejado', 'kpis']);
});
