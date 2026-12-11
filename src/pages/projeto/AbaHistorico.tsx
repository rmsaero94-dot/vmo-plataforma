import type { Base } from '../../data/useBase';
import { useTabela } from '../../data/store';
import { nomePessoa } from '../../domain/rules';
import type { Auditoria } from '../../domain/types';

const ACAO: Record<Auditoria['acao'], string> = {
  criar: 'Criou',
  alterar: 'Alterou',
  excluir: 'Excluiu',
  aprovar: 'Aprovou',
  devolver: 'Devolveu',
  importar: 'Importou',
};
const TABELA: Record<string, string> = { projetos: 'ficha', etapasProjeto: 'etapa', tarefas: 'tarefa' };

export function AbaHistorico({ base, registroId }: { base: Base; registroId: string }) {
  const auditoria = useTabela<Auditoria>('auditoria') ?? [];
  const etapas = new Set(base.etapasProjeto.filter((e) => e.projetoId === registroId).map((e) => e.id));
  const linhas = auditoria
    .filter((a) => a.registroId === registroId || etapas.has(a.registroId))
    .sort((a, b) => b.em.localeCompare(a.em));
  return (
    <div className="card tabela-wrap">
      <table className="tabela">
        <thead>
          <tr>
            <th>Quando</th>
            <th>Quem</th>
            <th>O quê</th>
            <th>Detalhe</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((a) => (
            <tr key={a.id}>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{new Date(a.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td>
              <td>{nomePessoa(base.pessoas, a.pessoaId)}</td>
              <td>
                {ACAO[a.acao]} {TABELA[a.tabela] ?? a.tabela}
              </td>
              <td className="quebra" style={{ color: 'var(--grey)' }}>{a.detalhe}</td>
            </tr>
          ))}
          {!linhas.length && (
            <tr>
              <td colSpan={4} className="vazio">
                Sem registros.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
