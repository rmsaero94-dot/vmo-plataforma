import { useMemo, useRef, useState } from 'react';
import { Download, PackageOpen, RotateCcw, Send, Sparkles, Upload } from 'lucide-react';
import { useSessao } from '../session/sessao';
import { baixarArquivo, exportarTudo, importarTudo, useTabela, validarBackup } from '../data/store';
import { exportarPacote, importarPacote, validarPacote, type PacoteProjetos } from '../data/pacote';
import { analisarPacote, type ItemPacote, type SituacaoPacote } from '../domain/pacote';
import type { Projeto } from '../domain/types';
import { carregarBaseInicial } from '../data/seed';
import { carregarDemonstracao } from '../data/demonstracao';
import { CarteiraExcel } from './CarteiraExcel';
import { pode } from '../domain/permissoes';
import { hoje } from '../domain/rules';
import type { Backup } from '../domain/types';
import { avisar, Modal } from '../ui/componentes';

export function Dados() {
  const { usuario } = useSessao();
  const arquivo = useRef<HTMLInputElement>(null);
  const [pendente, setPendente] = useState<Backup | null>(null);
  const [confirmaReset, setConfirmaReset] = useState(false);
  const [confirmaDemo, setConfirmaDemo] = useState(false);
  const [erro, setErro] = useState('');

  if (!usuario || usuario.perfil === 'sponsor') return <div className="vazio">Acesso restrito a gestor e líderes.</div>;
  const gestor = pode.gerenciarDados(usuario);

  const exportar = async () => {
    const b = await exportarTudo();
    baixarArquivo(`vmo-base-${hoje()}.json`, JSON.stringify(b, null, 1));
  };

  const ler = async (f?: File) => {
    setErro('');
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (!validarBackup(obj)) throw new Error('Arquivo não é um backup da plataforma VMO.');
      setPendente(obj);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      if (arquivo.current) arquivo.current.value = '';
    }
  };

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>{gestor ? 'Dados e pacotes' : 'Enviar e receber'}</h1>
        </div>
      </div>
      <div className="aviso">
        Na fase local, os dados ficam só neste navegador. Para juntar o trabalho, o líder envia o pacote dos seus projetos ao gestor (Teams ou pasta do VMO), e o gestor
        devolve o pacote com as aprovações.
      </div>
      {erro && <div className="aviso erro">{erro}</div>}
      <TrocaProjetos />
      {gestor && (
      <>
      <h2 style={{ margin: '26px 0 12px' }}>Carga da carteira</h2>
      <CarteiraExcel />
      <h2 style={{ margin: '26px 0 12px' }}>Base completa</h2>
      <div className="grade c4">
        <div className="card card-corpo">
          <h2>Exportar</h2>
          <p style={{ color: 'var(--grey)' }}>Cópia de segurança com toda a base, inclusive dados restritos ao gestor. Não envie aos líderes.</p>
          <button className="btn prim" onClick={exportar}>
            <Download size={15} /> Exportar base
          </button>
        </div>
        <div className="card card-corpo">
          <h2>Importar</h2>
          <p style={{ color: 'var(--grey)' }}>Substitui a base atual pelo conteúdo de um arquivo exportado.</p>
          <input ref={arquivo} type="file" accept="application/json,.json" hidden onChange={(e) => ler(e.target.files?.[0])} />
          <button className="btn" onClick={() => arquivo.current?.click()}>
            <Upload size={15} /> Escolher arquivo
          </button>
        </div>
        <div className="card card-corpo">
          <h2>Recomeçar</h2>
          <p style={{ color: 'var(--grey)' }}>Apaga a base e recarrega a carteira 2027 da planilha de capacidade.</p>
          <button className="btn perigo" onClick={() => setConfirmaReset(true)}>
            <RotateCcw size={15} /> Recarregar carteira 2027
          </button>
        </div>
        <div className="card card-corpo">
          <h2>Demonstração</h2>
          <p style={{ color: 'var(--grey)' }}>Apaga a base e carrega a carteira com dados fictícios em todas as telas (datas 8 meses para trás).</p>
          <button className="btn" onClick={() => setConfirmaDemo(true)}>
            <Sparkles size={15} /> Carregar demonstração
          </button>
        </div>
      </div>
      </>
      )}

      {pendente && (
        <Modal
          titulo="Substituir a base atual?"
          onFechar={() => setPendente(null)}
          rodape={
            <>
              <button className="btn" onClick={() => setPendente(null)}>
                Cancelar
              </button>
              <button
                className="btn prim"
                onClick={async () => {
                  if (usuario) await importarTudo(pendente, usuario.id);
                  setPendente(null);
                  avisar('Base importada');
                }}
              >
                Substituir
              </button>
            </>
          }
        >
          O arquivo foi exportado em {new Date(pendente.exportadoEm).toLocaleString('pt-BR')} e tem {pendente.dados.projetos.length} projetos. Tudo o que está hoje neste navegador será
          substituído. Exporte a base atual antes, se quiser guardar.
        </Modal>
      )}
      {confirmaDemo && (
        <Modal
          titulo="Carregar a base de demonstração?"
          onFechar={() => setConfirmaDemo(false)}
          rodape={
            <>
              <button className="btn" onClick={() => setConfirmaDemo(false)}>
                Cancelar
              </button>
              <button
                className="btn prim"
                style={{ background: '#c2412a', borderColor: '#c2412a' }}
                onClick={async () => {
                  await carregarDemonstracao();
                  setConfirmaDemo(false);
                  avisar('Demonstração carregada');
                }}
              >
                Apagar e carregar demonstração
              </button>
            </>
          }
        >
          Tudo o que está neste navegador será apagado e substituído por dados fictícios. Exporte a base antes, se quiser guardar. Para voltar, use "Recarregar carteira 2027".
        </Modal>
      )}
      {confirmaReset && (
        <Modal
          titulo="Recarregar a carteira 2027?"
          onFechar={() => setConfirmaReset(false)}
          rodape={
            <>
              <button className="btn" onClick={() => setConfirmaReset(false)}>
                Cancelar
              </button>
              <button
                className="btn prim"
                style={{ background: '#c2412a', borderColor: '#c2412a' }}
                onClick={async () => {
                  await carregarBaseInicial();
                  setConfirmaReset(false);
                  avisar('Base recarregada');
                }}
              >
                Apagar e recarregar
              </button>
            </>
          }
        >
          Todos os projetos, tarefas e cadastros alterados neste navegador serão apagados.
        </Modal>
      )}
    </>
  );
}

const SITUACAO: Record<SituacaoPacote, [string, string]> = {
  novo: ['Novo aqui', 'ok'],
  mais_recente: ['Alterado lá por último', 'ok'],
  mais_antigo: ['Alterado aqui por último', ''],
  igual: ['Igual ao daqui', ''],
};

/** Pacote de projetos: o líder envia os seus; o gestor recebe, aprova e devolve. Importar mescla só os projetos marcados. */
function TrocaProjetos() {
  const { usuario } = useSessao();
  const projetos = useTabela<Projeto>('projetos');
  const pessoas = useTabela<{ id: string; nome: string; perfil: string; ativo: boolean }>('pessoas');
  const gestor = pode.gerenciarDados(usuario);
  const [liderId, setLiderId] = useState('');
  const [marcados, setMarcados] = useState<Set<string> | null>(null);
  const [recebido, setRecebido] = useState<{ pacote: PacoteProjetos; itens: ItemPacote[]; escolhidos: Set<string> } | null>(null);
  const [gravando, setGravando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  // Projetos que a pessoa pode enviar: o líder, os seus (liderados, de equipe ou propostos); o gestor, todos (filtro por líder).
  const meus = useMemo(() => {
    if (!projetos || !usuario) return [];
    const raiz = projetos.filter((p) => !p.paiId);
    const doLider = gestor
      ? raiz.filter((p) => !liderId || p.liderId === liderId)
      : raiz.filter((p) => p.liderId === usuario.id || p.criadoPor === usuario.id || p.equipe.some((m) => m.pessoaId === usuario.id));
    return doLider.sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
  }, [projetos, usuario, gestor, liderId]);
  if (!usuario || !projetos) return null;
  const selecao = marcados ?? new Set(meus.filter((p) => gestor || p.liderId === usuario.id || p.criadoPor === usuario.id).map((p) => p.id));
  const alternar = (id: string) => {
    const n = new Set(selecao);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setMarcados(n);
  };

  const enviar = async () => {
    const ids = meus.filter((p) => selecao.has(p.id)).map((p) => p.id);
    if (!ids.length) return avisar('Marque ao menos um projeto.');
    const pacote = await exportarPacote(ids, usuario);
    const nome = usuario.nome.split(' ')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    baixarArquivo(`vmo-pacote-${nome}-${hoje()}.json`, JSON.stringify(pacote));
    avisar(`Pacote gerado com ${pacote.dados.projetos.length} projeto(s).`);
  };

  const ler = async (f?: File) => {
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (validarBackup(obj)) throw new Error('Este arquivo é a base completa. Para ela, use "Importar" em Base completa (só o gestor).');
      if (!validarPacote(obj)) throw new Error('Arquivo não é um pacote de projetos da plataforma VMO.');
      const itens = analisarPacote(projetos, obj.dados.projetos.filter((p) => !p.paiId || !obj.dados.projetos.some((x) => x.id === p.paiId)));
      setRecebido({ pacote: obj, itens, escolhidos: new Set(itens.filter((i) => i.sugerido).map((i) => i.id)) });
    } catch (e) {
      avisar((e as Error).message);
    } finally {
      if (arquivo.current) arquivo.current.value = '';
    }
  };

  const importar = async () => {
    if (!recebido) return;
    setGravando(true);
    try {
      const r = await importarPacote(recebido.pacote, [...recebido.escolhidos], usuario.id);
      const mudou = r.novos + r.atualizados + r.removidos;
      avisar(
        mudou
          ? `${r.projetos.length} projeto(s) combinados: ${r.novos} registro(s) novo(s), ${r.atualizados} atualizado(s), ${r.removidos} excluído(s).`
          : `${r.projetos.length} projeto(s) conferidos: nada novo no pacote.`,
      );
      setRecebido(null);
    } finally {
      setGravando(false);
    }
  };

  const lideres = (pessoas ?? []).filter((p) => p.ativo && p.perfil !== 'sponsor').sort((a, b) => a.nome.localeCompare(b.nome));

  return (
    <div className="grade c2">
      <div className="card">
        <div className="card-topo">
          <h2>Enviar projetos</h2>
          {gestor && (
            <select aria-label="Líder" value={liderId} onChange={(e) => (setLiderId(e.target.value), setMarcados(null))} style={{ marginLeft: 'auto', maxWidth: 220 }}>
              <option value="">Todos os líderes</option>
              {lideres.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="card-corpo" style={{ display: 'grid', gap: 12 }}>
          <div className="lista-marcar">
            {meus.map((p) => (
              <label key={p.id}>
                <input type="checkbox" checked={selecao.has(p.id)} onChange={() => alternar(p.id)} />
                <span className="codigo">{p.codigo}</span> <span>{p.nome}</span>
              </label>
            ))}
            {!meus.length && <div className="vazio">Nenhum projeto seu nesta base.</div>}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn prim" onClick={enviar} disabled={!selecao.size}>
              <Send size={15} /> Gerar pacote ({[...selecao].filter((id) => meus.some((p) => p.id === id)).length})
            </button>
            <span className="fraco" style={{ fontSize: 12 }}>Leva tarefas, KPIs, entregáveis com arquivos, horas, custos e atas. Subprojetos vão junto. Não leva valores de HH.</span>
          </div>
        </div>
      </div>
      <div className="card">
        <div className="card-topo">
          <h2>Receber pacote</h2>
        </div>
        <div className="card-corpo" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <p style={{ color: 'var(--grey)', margin: 0 }}>
            Combina com os daqui os projetos marcados, registro a registro: o que foi alterado por último vale, o que é novo dos dois lados fica e o que foi excluído de um lado sai do outro.
          </p>
          <input ref={arquivo} type="file" accept="application/json,.json" hidden aria-label="Arquivo do pacote" onChange={(e) => ler(e.target.files?.[0])} />
          <div>
            <button className="btn" onClick={() => arquivo.current?.click()}>
              <PackageOpen size={15} /> Escolher pacote
            </button>
          </div>
        </div>
      </div>

      {recebido && (
        <Modal
          titulo={`Pacote de ${recebido.pacote.exportadoPor.nome}`}
          onFechar={() => setRecebido(null)}
          rodape={
            <>
              <button className="btn" onClick={() => setRecebido(null)}>
                Cancelar
              </button>
              <button className="btn prim" disabled={!recebido.escolhidos.size || gravando} onClick={importar}>
                Combinar {recebido.escolhidos.size} projeto(s)
              </button>
            </>
          }
        >
          <p style={{ marginTop: 0 }}>Gerado em {new Date(recebido.pacote.exportadoEm).toLocaleString('pt-BR')}. Nos projetos marcados, o que é novo de cada lado fica. Se o mesmo item (tarefa, KPI, entregável, hora, custo, ata) mudou nos dois computadores, vale a alteração mais recente.</p>
          <div className="lista-marcar">
            {recebido.itens.map((i) => (
              <label key={i.id}>
                <input
                  type="checkbox"
                  checked={recebido.escolhidos.has(i.id)}
                  onChange={() => {
                    const n = new Set(recebido.escolhidos);
                    if (n.has(i.id)) n.delete(i.id);
                    else n.add(i.id);
                    setRecebido({ ...recebido, escolhidos: n });
                  }}
                />
                <span className="codigo">{i.codigo}</span>
                <span style={{ flex: 1 }}>{i.nome}</span>
                <span className={`tag ${SITUACAO[i.situacao][1]}`}>{SITUACAO[i.situacao][0]}</span>
                {i.codigoEmUso && <span className="tag alerta" title="Já existe outro projeto com este código aqui">Recebe novo código</span>}
              </label>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
