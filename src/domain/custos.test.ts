import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capacidadeMensal, cargaEquipe, distribuirPorMes, horasPrevistas, ocupacao, resumoCusto, resumoOrcamento, soma } from './custos.ts';
import type { Pessoa, Projeto } from './types.ts';

const params = { horasSemana: 42, semanasAno: 52, semanasFerias: 4.3, feriados: 11, eficiencia: 0.8 };
const pessoa = (id: string, extra: Partial<Pessoa> = {}): Pessoa => ({ id, nome: id, perfil: 'lider', equipeVmo: true, placeholder: false, ativo: true, ...extra });
const projeto = (id: string, liderId: string, inicio: string, fim: string, horas: number): Projeto => ({
  id, codigo: id, nome: id, objetivo: '', kpisTexto: '', liderId, equipe: [], statusId: 's', aprovacao: 'aprovado', objetivoIds: [],
  inicioPlanejado: inicio, fimPlanejado: fim, horasPrevistas: horas, criadoPor: 'x', criadoEm: '', atualizadoEm: '',
});

test('capacidade mensal igual à planilha (127,4 h)', () => {
  assert.equal(Math.round(capacidadeMensal(params) * 10) / 10, 127.4);
});

test('horas do porte × fator de liderança quando o projeto não informa', () => {
  const p = { ...projeto('a', 'f', '2027-01-01', '2027-06-01', 0), horasPrevistas: undefined };
  assert.equal(horasPrevistas(p, { id: 'M', programaId: 'f', codigo: 'M', horasLider: 180 }, pessoa('f', { fatorLideranca: 1.05 })), 189);
});

test('distribuição igual por mês, inclusive meses parciais', () => {
  const d = distribuirPorMes(189, '2027-01-01', '2027-06-01');
  assert.equal(d.size, 6);
  assert.equal(d.get('2027-03'), 31.5);
});

test('ocupação do Flávio em jan/2027 bate com a planilha (92,9%)', () => {
  const f = pessoa('flavio');
  const projetos = [
    projeto('FLX-01', 'flavio', '2027-01-01', '2027-06-01', 189),
    projeto('FLX-02', 'flavio', '2027-01-01', '2027-06-01', 189),
    projeto('FLX-05', 'flavio', '2027-01-01', '2027-10-01', 262.5),
    projeto('FLX-07', 'flavio', '2027-01-01', '2027-09-30', 262.5),
    projeto('FLX-08', 'flavio', '2027-06-01', '2027-12-31', 189),
  ];
  const [c] = cargaEquipe({ pessoas: [f], projetos, portes: [], atividades: [], capacidadeMes: capacidadeMensal(params), limitePadrao: 1, limiteGestor: 1.2, ano: '2027' });
  assert.equal(Math.round(soma(c.projetos)), 1092);
  assert.equal(Math.round(ocupacao(c, '2027-01') * 1000) / 1000, 0.929);
  assert.equal(c.lista.length, 5);
});

test('outras atividades entram só nos meses do período e o gestor tem limite próprio', () => {
  const r = pessoa('r', { perfil: 'gestor' });
  const [c] = cargaEquipe({
    pessoas: [r], projetos: [], portes: [], capacidadeMes: 127.4, limitePadrao: 1, limiteGestor: 1.2, ano: '2027',
    atividades: [{ id: '1', pessoaId: 'r', nome: 'Ciclo do PE', horasMes: 15, inicio: '2027-05', fim: '2027-12' }],
  });
  assert.equal(c.outras.get('2027-04'), undefined);
  assert.equal(soma(c.outras), 120);
  assert.equal(c.limite, 1.2);
});

test('aderência a custo: consumo à frente do prazo acende o farol', () => {
  const p = { ...projeto('a', 'l', '2027-01-01', '2027-12-31', 200), orcamentoDireto: 10000 };
  const base = { projeto: p, horasPrevistas: 200, valorHora: () => 80, valorHoraLider: 75, ref: '2027-07-02' };
  const ok = resumoCusto({ ...base, apontamentos: [{ id: '1', projetoId: 'a', pessoaId: 'l', data: '2027-03-01', horas: 100 }], custos: [] });
  assert.equal(ok.farol, 'verde');
  assert.equal(ok.hhRealizado, 8000);
  assert.equal(ok.hhPrevisto, 15000);
  const ruim = resumoCusto({ ...base, apontamentos: [], custos: [{ id: '1', projetoId: 'a', data: '2027-03-01', descricao: 'x', valor: 8000 }] });
  assert.equal(ruim.farol, 'vermelho');
  const ajuda = resumoCusto({
    ...base,
    apontamentos: [
      { id: '1', projetoId: 'a', pessoaId: 'l', data: '2027-03-01', horas: 10 },
      { id: '2', projetoId: 'a', pessoaId: 'outro', data: '2027-03-02', horas: 4 },
    ],
    custos: [],
  });
  assert.equal(ajuda.horasApontadas, 10);
  assert.equal(ajuda.horasSuporte, 4);
  assert.equal(ajuda.hhRealizado, ajuda.hhLider + ajuda.hhSuporte);
  const sem = resumoCusto({ ...base, apontamentos: [], custos: [] });
  assert.equal(sem.farol, 'cinza');
});

test('denominador do ROI: realizado do ano ou orçado proporcional', async () => {
  const { custoAreaRoi } = await import('./custos.ts');
  assert.equal(custoAreaRoi([], '2027', 1_200_000, '2027-03-15'), 300_000);
  assert.equal(custoAreaRoi([], '2027', 1_200_000, '2026-12-11'), 0);
  assert.equal(custoAreaRoi([{ id: '1', mes: '2027-01', descricao: '', valor: 90_000 }, { id: '2', mes: '2026-12', descricao: '', valor: 5 }], '2027', 1_200_000, '2027-03-15'), 90_000);
});

test('orçamento mensal CAPEX/OPEX, comprometido, EAC e curva S de custo', () => {
  const p = { ...projeto('P', 'a', '2027-01-01', '2027-03-31', 100), orcamentoMensal: [{ mes: '2027-01', capex: 1000, opex: 500 }, { mes: '2027-02', capex: 0, opex: 500 }, { mes: '2027-03', capex: 0, opex: 500 }] };
  const custos = [
    { id: '1', projetoId: 'P', data: '2027-01-10', descricao: '', valor: 1200, natureza: 'capex' as const },
    { id: '2', projetoId: 'P', data: '2027-02-05', descricao: '', valor: 400 },
    { id: '3', projetoId: 'P', data: '2027-02-20', descricao: '', valor: 300, situacao: 'comprometido' as const },
  ];
  const r = resumoOrcamento(p, custos, '2027-02-28');
  assert.deepEqual([r.bac, r.capexOrcado, r.opexOrcado], [2500, 1000, 1500]);
  assert.deepEqual([r.realizado, r.comprometido, r.capexReal, r.opexReal], [1600, 300, 1200, 400]);
  assert.deepEqual([r.etc, r.eac, r.vac], [600, 2500, 0]);
  assert.deepEqual(r.curva.orcado, [1500, 2000, 2500]);
  assert.deepEqual(r.curva.realizado, [1200, 1600, null]);
  assert.deepEqual(r.curva.comprometido, [1200, 1900, null]);
  const comEtc = resumoOrcamento({ ...p, etcDireto: 1000 }, custos, '2027-02-28');
  assert.deepEqual([comEtc.eac, comEtc.vac], [2900, -400]);
  // Sem orçamento mensal: total distribuído no prazo.
  assert.equal(resumoOrcamento({ ...p, orcamentoMensal: undefined, orcamentoDireto: 3000 }, [], '2027-01-01').curva.orcado.at(-1), 3000);
});
