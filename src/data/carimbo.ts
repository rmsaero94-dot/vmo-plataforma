// Carimbo de alteração: toda gravação em tabelas do projeto recebe alteradoEm (data/hora ISO).
// É o que permite mesclar pacotes por registro. Carga inicial, migrações, backup e importação de pacote
// gravam sem carimbo novo (mantêm o que veio), para não parecer que algo foi editado.
import type { DBCore, Middleware } from 'dexie';

export const TABELAS_CARIMBADAS = new Set(['projetos', 'etapasProjeto', 'tarefas', 'kpis', 'medicoes', 'entregaveis', 'revisoes', 'apontamentos', 'custos', 'registros', 'statusSemanais', 'riscos', 'formularios', 'formulariosHist']);

let desligado = 0;
/** Executa gravações mantendo os carimbos que os registros já trazem. */
export async function semCarimbo<T>(fn: () => Promise<T>): Promise<T> {
  desligado++;
  try {
    return await fn();
  } finally {
    desligado--;
  }
}

/** No projeto, mudar só atualizadoEm (efeito de mexer em tarefa, KPI etc.) não conta como edição do projeto. */
function soContabil(antes: Record<string, unknown>, depois: Record<string, unknown>) {
  const chaves = new Set([...Object.keys(antes), ...Object.keys(depois)]);
  chaves.delete('atualizadoEm');
  chaves.delete('alteradoEm');
  return [...chaves].every((k) => JSON.stringify(antes[k]) === JSON.stringify(depois[k]));
}

export const middlewareCarimbo: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'carimbo',
  create: (down) => ({
    ...down,
    table: (nome) => {
      const t = down.table(nome);
      if (!TABELAS_CARIMBADAS.has(nome)) return t;
      return {
        ...t,
        mutate: async (req) => {
          const trans = req.trans as unknown as IDBTransaction;
          if (desligado || trans.mode === 'versionchange' || (req.type !== 'put' && req.type !== 'add')) return t.mutate(req);
          const agora = new Date().toISOString();
          let values = req.values as Record<string, unknown>[];
          if (nome === 'projetos') {
            const antes = (await t.getMany({ trans: req.trans, keys: values.map((v) => v.id) })) as (Record<string, unknown> | undefined)[];
            values = values.map((v, i) => (antes[i] && soContabil(antes[i]!, v) ? { ...v, alteradoEm: antes[i]!.alteradoEm } : { ...v, alteradoEm: agora }));
          } else values = values.map((v) => ({ ...v, alteradoEm: agora }));
          return t.mutate({ ...req, values } as typeof req);
        },
      };
    },
  }),
};
