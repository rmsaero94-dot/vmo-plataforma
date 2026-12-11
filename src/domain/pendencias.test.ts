import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pendencias, type DadosPendencias } from './pendencias.ts';
import type { Pessoa, Projeto } from './types.ts';

const pessoa = (id: string, perfil: Pessoa['perfil']): Pessoa => ({ id, nome: id, perfil, equipeVmo: true, placeholder: false, ativo: true });
const proj = (id: string, extra: Partial<Projeto> = {}): Projeto => ({
  id, codigo: id, nome: id, objetivo: '', kpisTexto: '', liderId: 'lider', equipe: [], statusId: 's', aprovacao: 'aprovado', objetivoIds: [],
  etapaAtualId: 'D', inicioPlanejado: '2027-01-01', fimPlanejado: '2027-12-31', criadoPor: 'lider', criadoEm: '', atualizadoEm: '2027-03-01T10:00:00Z', ...extra,
});
const dados = (x: Partial<DadosPendencias>): DadosPendencias => ({
  projetos: [], categoria: () => 'ativo', etapas: [{ id: 'D', programaId: 'f', codigo: 'D', nome: 'Define', ordem: 1, decisor: '', pctHoras: 0, artefatos: [] }],
  etapasProjeto: [], tarefas: [], entregaveis: [], kpis: [], medicoes: [], inicioMedicao: () => undefined, diasSemAtualizacao: 7, ...x,
});

test('gestor vê propostas, gates para decidir e projetos parados', () => {
  const d = dados({
    projetos: [proj('A', { aprovacao: 'pendente' }), proj('B'), proj('C', { atualizadoEm: '2027-03-09T10:00:00Z' })],
    etapasProjeto: [{ id: 'e1', projetoId: 'B', etapaId: 'D', situacao: 'aguardando_aprovacao' }],
  });
  const ps = pendencias(pessoa('g', 'gestor'), d, '2027-03-10');
  assert.deepEqual(ps.map((p) => p.id), ['prop-A', 'gate-e1', 'inativo-B']);
});

test('líder vê gate vencido, tarefa atrasada e KPI sem lançamento do mês anterior', () => {
  const d = dados({
    projetos: [proj('A', { atualizadoEm: '2027-07-09T00:00:00Z' })],
    etapasProjeto: [{ id: 'e1', projetoId: 'A', etapaId: 'D', fimPlanejado: '2027-07-01', situacao: 'em_andamento' }],
    tarefas: [{ id: 't', projetoId: 'A', nome: 'Coleta', inicio: '2027-06-01', fim: '2027-07-05', progresso: 50, responsavelId: 'lider', situacao: 'em_andamento', marco: false, ordem: 1 }],
    kpis: [{ id: 'k', projetoId: 'A', codigo: 'A-K1', nome: 'Fila', unidade: 'h', sentido: 'menor', agregacao: 'media', ordem: 1, inicioMedicao: '2027-05-01' }],
    medicoes: [{ id: 'm', kpiId: 'k', mes: '2027-05', valor: 3 }],
  });
  const ps = pendencias(pessoa('lider', 'lider'), d, '2027-07-10');
  assert.deepEqual(ps.map((p) => p.id).sort(), ['gvenc-e1', 'kpi-k-2027-06', 'tar-A'].sort());
});

test('sponsor não recebe pendências', () => {
  assert.equal(pendencias(pessoa('s', 'sponsor'), dados({ projetos: [proj('A', { aprovacao: 'pendente' })] }), '2027-03-10').length, 0);
});
