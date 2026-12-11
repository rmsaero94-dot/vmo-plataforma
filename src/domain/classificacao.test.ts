import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setorSugerido, unidadeSugerida, UNIDADE_LIQUIDOS } from './classificacao.ts';

test('unidade pelo sufixo do nome', () => {
  assert.equal(unidadeSugerida('Otimização da Estratégia de Manutenção - Líquidos'), UNIDADE_LIQUIDOS);
  assert.equal(unidadeSugerida('Otimização da Estratégia de Manutenção - Sólidos'), 'Ageo Novo Remanso');
  assert.equal(unidadeSugerida('Redução de Custos de Matrizes Energéticas - Líquidos e Sólidos'), 'Corporativo');
  assert.equal(unidadeSugerida('ERP back-office'), 'Corporativo');
});

test('setor por palavras do nome', () => {
  assert.equal(setorSugerido('Redução dos Custos de Manutenção (Equipamentos e Serviços) - Líquidos'), 'Manutenção e Engenharia');
  assert.equal(setorSugerido('Gestão de Materiais, Suprimentos e Contratos de Manutenção - Sólidos'), 'Suprimentos');
  assert.equal(setorSugerido('Digitalização e Integração da Jornada Aduaneira e Fiscal - Líquidos'), 'Aduaneiro e Fiscal');
  assert.equal(setorSugerido('Digitalização de Processos de Suporte (RH - Segurança)'), 'Pessoas');
  assert.equal(setorSugerido('Eficiência e Automação dos Processos Rodoviários - Líquidos'), 'Operações');
  assert.equal(setorSugerido('Jornada Data-Driven'), 'Tecnologia da Informação');
  assert.equal(setorSugerido('OBZ Contratos'), 'Financeiro e Controladoria');
});
