import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import logo from '../../assets/brand/vmo.png';
import type { Base } from '../../data/useBase';
import { formatarData, nomePessoa } from '../../domain/rules';
import type { Projeto, Registro } from '../../domain/types';

/**
 * Folha de impressão da ata/nota (vira PDF pelo "Salvar como PDF" do navegador).
 * Fica fora do #root enquanto imprime; o resto da tela some na impressão.
 */
export function AtaPdf({ base, projeto, registro, onFim }: { base: Base; projeto: Projeto; registro: Registro; onFim: () => void }) {
  const fimRef = useRef(onFim);
  fimRef.current = onFim;
  useEffect(() => {
    document.body.classList.add('imprimir-folha');
    const titulo = document.title;
    document.title = `${projeto.codigo} ${registro.tipo === 'ata' ? 'Ata' : 'Nota'} ${registro.data} ${registro.titulo}`.replace(/[\\/:*?"<>|]/g, '');
    const fim = () => fimRef.current();
    window.addEventListener('afterprint', fim);
    const t = setTimeout(() => window.print(), 150);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', fim);
      document.body.classList.remove('imprimir-folha');
      document.title = titulo;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registro.id]);

  const ata = registro.tipo === 'ata';
  const programa = base.programa(projeto.programaId);
  const encaminhamentos = (registro.encaminhamentos ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
  const participantes = (registro.participantes ?? '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);
  const ficha: [string, string][] = [
    ['Projeto', `${projeto.codigo} · ${projeto.nome}`],
    ['Programa', programa?.nome ?? '—'],
    ['Líder', nomePessoa(base.pessoas, projeto.liderId) || '—'],
    ['Data', formatarData(registro.data)],
    ['Registrado por', nomePessoa(base.pessoas, registro.autorId) || '—'],
    ['Sponsor', nomePessoa(base.pessoas, projeto.sponsorId) || '—'],
  ];

  return createPortal(
    <div className="folha-avulsa">
      <header className="doc-cabecalho">
        <img src={logo} alt="VMO" />
        <div>
          <b>{ata ? 'Ata de reunião' : 'Nota do projeto'}</b>
          <span>AGEO Terminais · Excelência de Negócios</span>
        </div>
      </header>
      <h1 className="folha-titulo">{registro.titulo || 'Sem título'}</h1>
      <dl className="doc-ficha">
        {ficha.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {participantes.length > 0 && (
        <section className="doc-secao">
          <h2>Participantes</h2>
          <p className="doc-texto">{participantes.join(' · ')}</p>
        </section>
      )}
      <section className="doc-secao">
        <h2>{ata ? 'Pauta e discussão' : 'Nota'}</h2>
        <p className="doc-texto">{registro.conteudo || '—'}</p>
      </section>
      {registro.decisoes && (
        <section className="doc-secao">
          <h2>Decisões</h2>
          <p className="doc-texto">{registro.decisoes}</p>
        </section>
      )}
      {encaminhamentos.length > 0 && (
        <section className="doc-secao">
          <h2>Encaminhamentos</h2>
          <table className="doc-tabela-leitura">
            <colgroup>
              <col style={{ width: 40 }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>#</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              {encaminhamentos.map((e, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{e}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {ata && participantes.length > 0 && (
        <div className="doc-assinaturas">
          {participantes.slice(0, 8).map((p) => (
            <div key={p}>
              <span />
              {p}
            </div>
          ))}
        </div>
      )}
      <footer className="folha-rodape">Gerado em {new Date().toLocaleString('pt-BR')} · Plataforma VMO</footer>
    </div>,
    document.body,
  );
}
