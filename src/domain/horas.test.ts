import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ehHora, formatarHoras, lerValorKpi, textoValorKpi } from './horas.ts';

test('formata horas em 00:00', () => {
  assert.equal(formatarHoras(1.5), '01:30');
  assert.equal(formatarHoras(0), '00:00');
  assert.equal(formatarHoras(125.25), '125:15');
  assert.equal(formatarHoras(2.9999), '03:00');
  assert.equal(formatarHoras(-0.75), '-00:45');
});

test('lê 00:00 e números', () => {
  assert.equal(lerValorKpi('01:30', 'h'), 1.5);
  assert.equal(lerValorKpi('1,5', 'h'), 1.5);
  assert.equal(lerValorKpi('1.234,5', 'R$'), 1234.5);
  assert.equal(lerValorKpi('', 'h'), undefined);
  assert.ok(Number.isNaN(lerValorKpi('01:30', 'R$')!));
  assert.equal(textoValorKpi(0.25, 'horas'), '00:15');
  assert.ok(ehHora('H') && !ehHora('h/mês'));
});
