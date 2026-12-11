import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLUNAS_CARTEIRA, interpretarCarteira, type CtxCarteira } from './carteiraExcel.ts';

const ctx: CtxCarteira = {
  projetos: [{ id: 'p1', codigo: 'FLX-01', nome: 'Antigo', programaId: 'prog-fluxo', inicioPlanejado: '2027-01-01', fimPlanejado: '2027-06-01', porteId: 'porte-flx-M' }],
  programas: [{ id: 'prog-fluxo', nome: 'Fluxo', prefixo: 'FLX' }],
  portes: [{ id: 'porte-flx-M', programaId: 'prog-fluxo', codigo: 'M' }, { id: 'porte-flx-G', programaId: 'prog-fluxo', codigo: 'G' }],
  lookups: [
    { id: 's1', kind: 'status', nome: 'Backlog', categoria: 'backlog', ordem: 1, ativo: true },
    { id: 's2', kind: 'status', nome: 'Não iniciado', categoria: 'ativo', ordem: 2, ativo: true },
    { id: 'o1', kind: 'objetivo', codigo: 'OE1', nome: 'Crescer', ordem: 1, ativo: true },
    { id: 'o6', kind: 'objetivo', codigo: 'OE6', nome: 'Simplificar', ordem: 6, ativo: true },
  ],
  pessoas: [{ id: 'pes-a', nome: 'Flávio Augusto' }],
};
const cab = [...COLUNAS_CARTEIRA];
const linha = (v: Partial<Record<(typeof COLUNAS_CARTEIRA)[number], unknown>>) => cab.map((c) => v[c] ?? null);

test('cria projeto novo, cadastra pessoas e lê objetivos e datas', () => {
  const r = interpretarCarteira([['VMO'], [], cab, linha({ 'Nome do projeto': 'Novo', Programa: 'fluxo', Líder: 'flavio augusto', Sponsor: 'Diretor X', 'Objetivos estratégicos': 'OE1; OE6', 'Início planejado': '01/02/2027', 'Fim planejado': new Date(Date.UTC(2027, 5, 30)), Porte: 'G', KPIs: 'A; B' })], ctx);
  assert.deepEqual(r.erros, []);
  const p = r.projetos[0];
  assert.equal(p.id, undefined);
  assert.equal(p.campos.programaId, 'prog-fluxo');
  assert.equal(p.campos.liderId, 'pes-a');
  assert.equal(p.sponsorNovo, 'Diretor X');
  assert.deepEqual(r.pessoasNovas, [{ nome: 'Diretor X', perfil: 'sponsor' }]);
  assert.deepEqual(p.campos.objetivoIds, ['o1', 'o6']);
  assert.equal(p.campos.inicioPlanejado, '2027-02-01');
  assert.equal(p.campos.fimPlanejado, '2027-06-30');
  assert.equal(p.campos.porteId, 'porte-flx-G');
  assert.equal(p.campos.statusId, 's2');
  assert.deepEqual(p.kpis, ['A', 'B']);
});

test('atualiza pelo código só o que foi preenchido e detecta mudança de plano', () => {
  const r = interpretarCarteira([cab, linha({ Código: 'FLX-01', 'Fim planejado': '2027-07-01' })], ctx);
  const p = r.projetos[0];
  assert.equal(p.id, 'p1');
  assert.deepEqual(Object.keys(p.campos), ['fimPlanejado']);
  assert.equal(p.mudouPlano, true);
  const r2 = interpretarCarteira([cab, linha({ Código: 'FLX-01', 'Nome do projeto': 'Renomeado' })], ctx);
  assert.equal(r2.projetos[0].mudouPlano, false);
});

test('sem programa vai para o backlog; erros de datas e códigos repetidos', () => {
  const r = interpretarCarteira([cab, linha({ 'Nome do projeto': 'Ideia' }), linha({ 'Nome do projeto': 'X', 'Início planejado': '2027-05-01', 'Fim planejado': '2027-01-01' }), linha({ Código: 'NOVO-1', 'Nome do projeto': 'Y' }), linha({ Código: 'NOVO-1', 'Nome do projeto': 'Z' })], ctx);
  assert.equal(r.projetos[0].campos.statusId, 's1');
  assert.equal(r.projetos.length, 2);
  assert.equal(r.erros.length, 2);
});

test('sem cabeçalho dá erro claro', () => {
  assert.match(interpretarCarteira([['a', 'b']], ctx).erros[0], /Nome do projeto/);
});
