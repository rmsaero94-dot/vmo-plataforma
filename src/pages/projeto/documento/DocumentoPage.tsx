// Documento elaborado na plataforma: preencher, salvar (cada gravação vira uma versão), ver histórico, imprimir e emitir revisão.
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, FileCheck2, History, Printer, RotateCcw, Save, X } from 'lucide-react';
import { useBase, type Base } from '../../../data/useBase';
import { useTabela } from '../../../data/store';
import { emitirRevisao, salvarDocumento } from '../../../data/documentos';
import { useSessao } from '../../../session/sessao';
import { modeloPorId, type DadosDocumento } from '../../../domain/documentos';
import { formatarData, nomePessoa } from '../../../domain/rules';
import type { Entregavel, Formulario, FormularioVersao, Projeto } from '../../../domain/types';
import { avisar, Carregando, Modal } from '../../../ui/componentes';
import { podeRegistrar } from '../AbaRegistros';
import { EditorItem, LeituraItem, LISTA_PESSOAS } from './Campos';
import logo from '../../../assets/brand/vmo.png';

const dataHora = (iso?: string) => (iso ? `${formatarData(iso.slice(0, 10))} ${iso.slice(11, 16)}` : '');

export function DocumentoPage() {
  const { id, docId } = useParams();
  const base = useBase();
  const formularios = useTabela<Formulario>('formularios');
  if (!base || !formularios) return <Carregando />;
  const projeto = base.projetos.find((p) => p.id === id);
  const f = formularios.find((x) => x.id === docId);
  if (!projeto || !f) return <div className="vazio">Documento não encontrado.</div>;
  return <Documento key={f.id} base={base} projeto={projeto} f={f} />;
}

function Documento({ base, projeto, f }: { base: Base; projeto: Projeto; f: Formulario }) {
  const { usuario } = useSessao();
  const modelo = modeloPorId(f.modeloId);
  const entregaveis = useTabela<Entregavel>('entregaveis') ?? [];
  const historico = (useTabela<FormularioVersao>('formulariosHist') ?? []).filter((h) => h.formularioId === f.id).sort((a, b) => b.versao - a.versao);
  const entregavel = entregaveis.find((e) => e.id === f.entregavelId);
  const podeEditar = podeRegistrar(usuario, projeto);
  const [dados, setDados] = useState<DadosDocumento>(() => f.dados as DadosDocumento);
  const [sujo, setSujo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [comentario, setComentario] = useState('');
  const [verHistorico, setVerHistorico] = useState(false);
  const [vendo, setVendo] = useState<FormularioVersao>();
  const [emitindo, setEmitindo] = useState(false);
  const [descRev, setDescRev] = useState('');

  // Avisa ao fechar a aba com alterações não salvas.
  useEffect(() => {
    if (!sujo) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [sujo]);

  const pessoas = useMemo(() => base.pessoas.filter((p) => p.ativo).map((p) => p.nome), [base.pessoas]);
  if (!modelo) return <div className="vazio">Modelo de documento desconhecido.</div>;

  const mudar = (campo: string, valor: DadosDocumento[string]) => {
    setDados((d) => ({ ...d, [campo]: valor }));
    setSujo(true);
  };

  const salvarAgora = async () => {
    if (!usuario) return;
    setGravando(true);
    try {
      const r = await salvarDocumento(f, dados, usuario, comentario);
      setSujo(false);
      setComentario('');
      avisar(r.alterados.length ? `Versão ${r.versao} salva: ${r.alterados.length} campo(s) alterado(s)` : `Versão ${r.versao} salva`);
    } catch (e) {
      avisar(`Não foi possível salvar: ${(e as Error).message}`);
    } finally {
      setGravando(false);
    }
  };

  const emitir = async () => {
    if (!usuario) return;
    try {
      const n = await emitirRevisao(f, usuario, descRev);
      setEmitindo(false);
      setDescRev('');
      avisar(`Rev. ${String(n).padStart(2, '0')} emitida no entregável`);
    } catch (e) {
      avisar((e as Error).message);
    }
  };

  const imprimir = () => window.print();
  const leitura = vendo ? (vendo.dados as DadosDocumento) : dados;
  const versaoImpressa = vendo?.versao ?? f.versao;
  const programa = base.programa(projeto.programaId);
  const cabecalho: [string, string][] = [
    ['Projeto', `${projeto.codigo} · ${projeto.nome}`],
    ['Programa', programa?.nome ?? '—'],
    ['Líder', nomePessoa(base.pessoas, projeto.liderId) || '—'],
    ['Sponsor', nomePessoa(base.pessoas, projeto.sponsorId) || '—'],
    ['Versão', versaoImpressa ? `${versaoImpressa}${sujo && !vendo ? ' (com alterações não salvas)' : ''}` : 'rascunho'],
    ['Atualizado', vendo ? `${dataHora(vendo.em)} · ${nomePessoa(base.pessoas, vendo.autorId)}` : f.atualizadoEm ? `${dataHora(f.atualizadoEm)} · ${nomePessoa(base.pessoas, f.atualizadoPor)}` : '—'],
  ];

  return (
    <div className="pagina documento">
      <datalist id={LISTA_PESSOAS}>
        {pessoas.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      <div className="doc-barra nao-imprimir">
        <Link className="btn" to={`/projeto/${projeto.id}?aba=registros&ver=documentos`} onClick={(e) => sujo && !confirm('Sair sem salvar as alterações?') && e.preventDefault()}>
          <ArrowLeft size={15} /> {projeto.codigo}
        </Link>
        <h1>{modelo.nome}</h1>
        {entregavel && entregavel.nome !== modelo.nome && <span className="tag">{entregavel.nome}</span>}
        <span className="doc-barra-acoes">
          {sujo && <span className="tag alerta">Alterações não salvas</span>}
          <button className={`btn ${verHistorico ? 'ativo' : ''}`} onClick={() => setVerHistorico((v) => !v)}>
            <History size={15} /> Histórico ({historico.length})
          </button>
          <button className="btn" onClick={imprimir}>
            <Printer size={15} /> Imprimir
          </button>
          {podeEditar && entregavel && (
            <button className="btn" disabled={sujo || !f.versao} title={sujo ? 'Salve antes de emitir' : !f.versao ? 'Salve a primeira versão' : 'Registrar como revisão oficial do entregável'} onClick={() => setEmitindo(true)}>
              <FileCheck2 size={15} /> Emitir revisão
            </button>
          )}
          {podeEditar && !vendo && (
            <button className="btn prim" disabled={!sujo || gravando} onClick={salvarAgora}>
              <Save size={15} /> {gravando ? 'Salvando…' : 'Salvar'}
            </button>
          )}
        </span>
      </div>

      <div className={`doc-corpo ${verHistorico ? 'com-historico' : ''}`}>
        <div>
          {vendo && (
            <div className="doc-faixa-versao nao-imprimir">
              Vendo a versão {vendo.versao} de {dataHora(vendo.em)}, por {nomePessoa(base.pessoas, vendo.autorId)}.
              {podeEditar && (
                <button
                  className="btn peq"
                  onClick={() => {
                    setDados(vendo.dados as DadosDocumento);
                    setSujo(true);
                    setVendo(undefined);
                    avisar('Versão trazida para edição. Salve para gravar.');
                  }}
                >
                  <RotateCcw size={14} /> Restaurar esta versão
                </button>
              )}
              <button className="btn peq" onClick={() => setVendo(undefined)}>
                <X size={14} /> Voltar à atual
              </button>
            </div>
          )}

          {/* Folha: cabeçalho do documento, igual na tela e na impressão */}
          <div className="card doc-folha">
            <header className="doc-cabecalho">
              <img src={logo} alt="VMO" />
              <div>
                <b>{modelo.nome}</b>
                <span>AGEO Terminais · Excelência de Negócios</span>
              </div>
            </header>
            <dl className="doc-ficha">
              {cabecalho.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>

            {/* Edição (tela) */}
            {!vendo && podeEditar && (
              <div className="doc-edicao nao-imprimir">
                {modelo.secoes.map((s) => (
                  <section key={s.titulo} className="doc-secao">
                    <h2>{s.titulo}</h2>
                    <div className="doc-grade">
                      {s.itens.map((it) => (
                        <EditorItem key={it.id} item={it} dados={dados} onChange={mudar} />
                      ))}
                    </div>
                  </section>
                ))}
                <label className="doc-campo w12 doc-comentario">
                  <span className="doc-rotulo">Comentário desta versão (opcional)</span>
                  <input value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Ex.: ajustes após reunião com o sponsor" />
                </label>
              </div>
            )}

            {/* Leitura: impressão, versão anterior ou quem só consulta */}
            <div className={`doc-leitura ${!vendo && podeEditar ? 'so-impressao' : ''}`}>
              {modelo.secoes.map((s) => (
                <section key={s.titulo} className="doc-secao">
                  <h2>{s.titulo}</h2>
                  <div className="doc-grade">
                    {s.itens.map((it) => (
                      <LeituraItem key={it.id} item={it} dados={leitura} />
                    ))}
                  </div>
                </section>
              ))}
              {modelo.assinaturas && (
                <div className="doc-assinaturas">
                  {modelo.assinaturas.map((a) => (
                    <div key={a}>
                      <span />
                      {a}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {verHistorico && (
          <aside className="card doc-historico nao-imprimir">
            <div className="card-topo">
              <h2>Histórico de mudanças</h2>
            </div>
            <ol>
              {historico.map((h) => (
                <li key={h.id} className={vendo?.id === h.id ? 'ativa' : ''}>
                  <button onClick={() => setVendo(h)}>
                    <b>
                      Versão {h.versao}
                      {h.revisao !== undefined && <span className="tag ok"> Rev. {String(h.revisao).padStart(2, '0')}</span>}
                    </b>
                    <span>
                      {dataHora(h.em)} · {nomePessoa(base.pessoas, h.autorId)}
                    </span>
                    {h.comentario && <em>{h.comentario}</em>}
                    <small>{h.alterados.length ? `Alterou: ${h.alterados.join(', ')}` : 'Sem alteração de conteúdo'}</small>
                  </button>
                </li>
              ))}
              {!historico.length && <li className="fraco">Nenhuma versão salva ainda.</li>}
            </ol>
          </aside>
        )}
      </div>

      {emitindo && (
        <Modal
          titulo="Emitir revisão do entregável"
          onFechar={() => setEmitindo(false)}
          rodape={
            <>
              <button className="btn" onClick={() => setEmitindo(false)}>
                Cancelar
              </button>
              <button className="btn prim" onClick={emitir}>
                Emitir revisão
              </button>
            </>
          }
        >
          <p>
            A versão {f.versao} vira a próxima revisão oficial de “{entregavel?.nome}”, que conta na conferência do gate. O entregável passa a “Entregue”.
          </p>
          <label className="campo w12">
            <span>Descrição (opcional)</span>
            <input value={descRev} onChange={(e) => setDescRev(e.target.value)} placeholder="Ex.: versão aprovada pelo sponsor" />
          </label>
        </Modal>
      )}
    </div>
  );
}
