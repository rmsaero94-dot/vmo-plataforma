// Rodar com: npm test (test runner nativo do Node, sem dependências).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { farolPorDesvio, gerarDatasEtapas, porteMaisProximo, proximoCodigo, proximoCodigoSub, somarMeses } from './rules.ts';
import type { Etapa, Porte } from './types.ts';

const etapa = (id: string, ordem: number, pctHoras = 0): Etapa => ({ id, programaId: 'f', codigo: id, nome: id, ordem, decisor: '', pctHoras, artefatos: [] });
const fluxo = ['G0', 'D', 'M', 'A', 'I', 'C', 'EST', 'COM', 'SUS'].map((c, i) => etapa(c, i + 1));
const porteM: Porte = { id: 'M', programaId: 'f', codigo: 'M', horasLider: 180, carenciaMeses: 2, divisaoPrazo: { D: 0.15, M: 0.2, A: 0.2, I: 0.3, C: 0.15 } };

test('datas dos gates do Fluxo batem com a planilha (FLX-01, porte M)', () => {
  const d = gerarDatasEtapas('2027-01-01', '2027-06-01', fluxo, porteM);
  assert.equal(d.G0.fim, '2027-01-01');
  assert.equal(d.D.fim, '2027-01-24');
  assert.equal(d.M.fim, '2027-02-23');
  assert.equal(d.A.fim, '2027-03-25');
  assert.equal(d.I.fim, '2027-05-09');
  assert.equal(d.C.fim, '2027-06-01');
  assert.equal(d.EST.fim, '2027-08-01');
});

test('datas dos gates do Fluxo batem com a planilha (FLX-05, porte G)', () => {
  const porteG: Porte = { ...porteM, id: 'G', carenciaMeses: 3, divisaoPrazo: { D: 0.1, M: 0.25, A: 0.25, I: 0.25, C: 0.15 } };
  const d = gerarDatasEtapas('2027-01-01', '2027-10-01', fluxo, porteG);
  assert.deepEqual([d.D.fim, d.M.fim, d.A.fim, d.I.fim, d.C.fim, d.EST.fim], ['2027-01-28', '2027-04-06', '2027-06-13', '2027-08-20', '2027-10-01', '2028-01-01']);
});

test('sem divisão no porte, reparte pelo % de horas e termina no fim', () => {
  const etapas = [etapa('A', 1, 0.5), etapa('B', 2, 0.5)];
  const d = gerarDatasEtapas('2027-01-01', '2027-01-11', etapas);
  assert.equal(d.A.fim, '2027-01-06');
  assert.equal(d.B.fim, '2027-01-11');
});

test('farol segue a regra dos manuais', () => {
  assert.equal(farolPorDesvio(0.05), 'verde');
  assert.equal(farolPorDesvio(0.07), 'amarelo');
  assert.equal(farolPorDesvio(0.11), 'vermelho');
  assert.equal(farolPorDesvio(0, true), 'vermelho');
});

test('códigos sequenciais por programa e subprojeto', () => {
  assert.equal(proximoCodigo('VET', ['VET-01', 'VET-06', 'FLX-20', 'VET-06.1']), 'VET-07');
  assert.equal(proximoCodigo('LAS', []), 'LAS-01');
  assert.equal(proximoCodigoSub('VET-01', ['VET-01', 'VET-01.1', 'VET-01.2', 'VET-010.5']), 'VET-01.3');
});

test('porte mais próximo das horas da planilha', () => {
  const portes = [100, 200, 300, 600].map((h, i): Porte => ({ id: String(i), programaId: 'v', codigo: ['P', 'M', 'G', 'GG'][i], horasLider: h }));
  assert.equal(porteMaisProximo(portes, 230)?.codigo, 'M');
  assert.equal(porteMaisProximo(portes, 600)?.codigo, 'GG');
});

test('somar meses respeita fim de mês', () => {
  assert.equal(somarMeses('2027-01-31', 1), '2027-02-28');
  assert.equal(somarMeses('2027-12-31', 2), '2028-02-29');
});
