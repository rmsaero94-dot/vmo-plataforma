import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import type { Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { importarTarefas } from '../../data/acoes';
import { COLUNAS_CRONOGRAMA, interpretarCronograma, type ResultadoImportacao } from '../../domain/cronogramaExcel';
import { formatarData, nomePessoa } from '../../domain/rules';
import type { Projeto, Tarefa } from '../../domain/types';
import { avisar, Modal } from '../../ui/componentes';
import { baixarExcel, lerAba } from '../../ui/excel';

/** Baixar o cronograma no modelo Excel (com as tarefas atuais) e importar de volta. */
export function ExcelCronograma({ base, projeto, tarefas, podeEditar }: { base: Base; projeto: Projeto; tarefas: Tarefa[]; podeEditar: boolean }) {
  const { usuario } = useSessao();
  const arquivo = useRef<HTMLInputElement>(null);
  const [resultado, setResultado] = useState<ResultadoImportacao>();
  const [substituir, setSubstituir] = useState(true);
  const [gravando, setGravando] = useState(false);
  const etapas = base.etapasDe(projeto);
  const pessoas = base.pessoas.filter((p) => p.ativo && p.perfil !== 'sponsor');

  const baixar = async () => {
    const cod = (id?: string) => etapas.find((e) => e.etapaId === id)?.etapa.codigo ?? '';
    const exemplo = !tarefas.length;
    const linhas = exemplo
      ? etapas.slice(0, 2).map((e) => [e.etapa.codigo, `Exemplo: atividade da etapa ${e.etapa.nome}`, nomePessoa(base.pessoas, projeto.liderId), e.inicioPlanejado, e.fimPlanejado, undefined, undefined, 'Não'])
      : tarefas.filter((t) => t.situacao !== 'cancelada').map((t) => [cod(t.etapaId), t.nome, nomePessoa(base.pessoas, t.responsavelId), t.inicio, t.fim, t.inicioReal, t.fimReal ?? (t.situacao === 'concluida' ? t.concluidaEm : undefined), t.marco ? 'Sim' : 'Não']);
    try {
      await baixarExcel(`Cronograma ${projeto.codigo}`, [
        {
          nome: 'Cronograma',
          colunas: COLUNAS_CRONOGRAMA.map((titulo) => ({
            titulo,
            tipo: /^(Início|Fim) /.test(titulo) ? ('data' as const) : undefined,
            largura: titulo === 'Tarefa' ? 50 : titulo === 'Responsável' ? 22 : titulo === 'Etapa' ? 8 : 13,
          })),
          linhas,
        },
        {
          nome: 'Instruções',
          colunas: [{ titulo: 'Como preencher', largura: 60 }, { titulo: 'Valores aceitos', largura: 60 }],
          linhas: [
            ['Etapa', etapas.map((e) => `${e.etapa.codigo} (${e.etapa.nome})`).join(', ')],
            ['Tarefa', 'Obrigatória. Linhas sem tarefa são ignoradas.'],
            ['Responsável', pessoas.map((p) => p.nome).join(', ')],
            ['Início e Fim planejados', 'Obrigatórios. Datas dd/mm/aaaa. Marco pode deixar o Fim vazio.'],
            ['Início e Fim reais', 'Preencha quando acontecer. Fim real marca a tarefa como concluída. Real depois do planejado = Atrasada.'],
            ['Marco', 'Sim ou Não'],
            ['Importar', 'Na aba Cronograma, "Importar Excel": acrescentar às tarefas atuais ou substituir todas.'],
          ],
        },
      ], { titulo: `Cronograma ${projeto.codigo} · ${projeto.nome}`, subtitulo: 'preencha abaixo dos títulos verdes, sem alterá-los' });
    } catch (e) {
      avisar(`Não foi possível gerar o Excel: ${(e as Error).message}`);
    }
  };

  const ler = async (f?: File) => {
    if (!f) return;
    try {
      const linhas = await lerAba(f, 'Cronograma');
      setResultado(
        interpretarCronograma(linhas, {
          etapas: etapas.map((e) => ({ id: e.etapaId, codigo: e.etapa.codigo, nome: e.etapa.nome })),
          pessoas: base.pessoas.filter((p) => p.ativo),
        }),
      );
      setSubstituir(true);
    } catch (e) {
      avisar(`Arquivo não reconhecido como Excel (.xlsx): ${(e as Error).message}`);
    } finally {
      if (arquivo.current) arquivo.current.value = '';
    }
  };

  const confirmar = async () => {
    if (!usuario || !resultado?.tarefas.length) return;
    setGravando(true);
    try {
      await importarTarefas(projeto.id, resultado.tarefas, substituir, usuario.id);
      avisar(`${resultado.tarefas.length} tarefas importadas.`);
      setResultado(undefined);
    } finally {
      setGravando(false);
    }
  };

  return (
    <>
      <button className="btn" onClick={baixar} title="Baixa as tarefas atuais no modelo; edite e importe de volta">
        <Download size={15} /> {tarefas.length ? 'Exportar Excel' : 'Baixar modelo Excel'}
      </button>
      {podeEditar && (
        <>
          <button className="btn" onClick={() => arquivo.current?.click()}>
            <Upload size={15} /> Importar Excel
          </button>
          <input ref={arquivo} type="file" accept=".xlsx" hidden aria-label="Arquivo do cronograma" onChange={(e) => ler(e.target.files?.[0])} />
        </>
      )}
      {resultado && (
        <Modal
          titulo="Importar cronograma"
          onFechar={() => setResultado(undefined)}
          rodape={
            <>
              <button className="btn" onClick={() => setResultado(undefined)}>
                Cancelar
              </button>
              <button className="btn prim" disabled={!resultado.tarefas.length || gravando} onClick={confirmar}>
                Importar {resultado.tarefas.length} tarefa(s)
              </button>
            </>
          }
        >
          <p style={{ marginTop: 0 }}>
            <b>{resultado.tarefas.length}</b> tarefa(s) prontas para importar
            {resultado.erros.length ? `, ${resultado.erros.length} linha(s) com erro serão ignoradas` : ''}.
          </p>
          {[...resultado.erros.map((m) => ['erro', m]), ...resultado.avisos.map((m) => ['aviso', m])].length > 0 && (
            <ul className="lista-importacao">
              {resultado.erros.map((m) => (
                <li key={m} className="erro">{m}</li>
              ))}
              {resultado.avisos.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          {resultado.tarefas.length > 0 && (
            <>
              <div className="tabela-wrap" style={{ maxHeight: 220, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 8, margin: '10px 0' }}>
                <table className="tabela">
                  <tbody>
                    {resultado.tarefas.slice(0, 50).map((t) => (
                      <tr key={t.linha}>
                        <td className="codigo">{etapas.find((e) => e.etapaId === t.etapaId)?.etapa.codigo ?? '—'}</td>
                        <td className="quebra">{t.nome}</td>
                        <td className="num">
                          {formatarData(t.inicio)} a {formatarData(t.fim)}
                        </td>
                        <td className="num">{t.fimReal ? `concluída ${formatarData(t.fimReal)}` : t.inicioReal ? `iniciada ${formatarData(t.inicioReal)}` : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <fieldset className="opcoes-importacao">
                <legend>As {tarefas.length} tarefas atuais</legend>
                <label>
                  <input type="radio" checked={substituir} onChange={() => setSubstituir(true)} /> Substituir todas pelas do arquivo
                </label>
                <label>
                  <input type="radio" checked={!substituir} onChange={() => setSubstituir(false)} /> Manter e acrescentar as do arquivo
                </label>
              </fieldset>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
