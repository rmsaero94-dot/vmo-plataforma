import { useState } from 'react';
import { useSessao } from '../session/sessao';
import { salvar } from '../data/store';
import { pode } from '../domain/permissoes';
import { formatarData } from '../domain/rules';
import { definirSenha, normalizarLogin, sugerirLogin, temAcesso, validarSenha } from '../domain/senha';
import type { Perfil, Pessoa } from '../domain/types';
import { avisar, Modal } from '../ui/componentes';

const PERFIS: [Perfil, string][] = [
  ['gestor', 'Gestor'],
  ['lider', 'Líder'],
  ['sponsor', 'Sponsor'],
];

/** O que cada perfil pode fazer (as regras estão em domain/permissoes.ts e valem em todas as telas). */
const MATRIZ: [string, boolean, boolean, boolean][] = [
  ['Ver dashboard, portfólio, programas, projetos e relatórios', true, true, true],
  ['Propor projeto (entra como pendente de aprovação)', true, true, false],
  ['Aprovar propostas e gates, registrar decisões do Comitê', true, false, false],
  ['Editar projeto que lidera: etapas, tarefas, entregáveis, KPIs, status e riscos', true, true, false],
  ['Lançar horas próprias e custos diretos do projeto', true, true, false],
  ['Ver HH, custo da área, capacidade, ROI da área e performance', true, false, false],
  ['Comprovar benefício, rebaseline, cancelar e excluir projeto', true, false, false],
  ['Cadastros, usuários e perfis, dados e pacotes', true, false, false],
  ['Enviar e receber pacote do próprio projeto', true, true, false],
];

const senhaSugerida = () => `vmo${Math.random().toString(36).slice(2, 6)}${Math.floor(1000 + Math.random() * 9000)}`;

export function Usuarios() {
  const { usuario, pessoas } = useSessao();
  const [definindo, setDefinindo] = useState<Pessoa | null>(null);
  const [bloqueando, setBloqueando] = useState<Pessoa | null>(null);
  if (!pode.editarCadastros(usuario) || !usuario) return <div className="vazio">Acesso restrito ao gestor.</div>;

  const lista = pessoas.filter((p) => p.ativo && !p.placeholder).sort((a, b) => a.perfil.localeCompare(b.perfil) || a.nome.localeCompare(b.nome));
  const gestoresComAcesso = pessoas.filter((p) => p.perfil === 'gestor' && temAcesso(p));
  const situacao = (p: Pessoa) => (!temAcesso(p) ? 'Sem acesso' : p.trocarSenha ? 'Senha provisória' : 'Liberado');

  const mudarPerfil = (p: Pessoa, perfil: Perfil) => {
    if (p.perfil === 'gestor' && perfil !== 'gestor' && gestoresComAcesso.length <= 1 && temAcesso(p))
      return avisar('Mantenha pelo menos um gestor com acesso.');
    salvar('pessoas', { ...p, perfil }, usuario.id, 'alterar', `Perfil: ${PERFIS.find(([id]) => id === perfil)?.[1]}`);
  };

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Usuários e perfis</h1>
        </div>
      </div>
      <div className="card tabela-wrap">
        <table className="tabela">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Perfil</th>
              <th>Usuário</th>
              <th>Acesso</th>
              <th>Último acesso</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id}>
                <td>{p.nome}</td>
                <td>
                  <select aria-label={`Perfil de ${p.nome}`} value={p.perfil} onChange={(e) => mudarPerfil(p, e.target.value as Perfil)}>
                    {PERFIS.map(([id, nome]) => (
                      <option key={id} value={id}>
                        {nome}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="codigo">{p.login ?? '—'}</td>
                <td>
                  <span className={`tag ${!temAcesso(p) ? '' : p.trocarSenha ? 'alerta' : 'ok'}`}>{situacao(p)}</span>
                </td>
                <td className="num">{p.ultimoAcesso ? formatarData(p.ultimoAcesso) : '—'}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button className="btn peq" onClick={() => setDefinindo(p)}>
                    {temAcesso(p) ? 'Redefinir senha' : 'Liberar acesso'}
                  </button>{' '}
                  {temAcesso(p) && p.id !== usuario.id && (
                    <button className="btn peq perigo" onClick={() => setBloqueando(p)}>
                      Bloquear
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="nota-login" style={{ margin: '10px 0 24px' }}>
        Pessoas e vagas são cadastradas em Cadastros › Pessoas. Inativar a pessoa também bloqueia o acesso.
      </p>

      <div className="card tabela-wrap">
        <div className="card-topo">
          <h2>O que cada perfil pode fazer</h2>
        </div>
        <table className="tabela">
          <thead>
            <tr>
              <th>Permissão</th>
              {PERFIS.map(([id, nome]) => (
                <th key={id} style={{ textAlign: 'center' }}>
                  {nome}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MATRIZ.map(([texto, ...v]) => (
              <tr key={texto}>
                <td className="quebra">{texto}</td>
                {v.map((ok, i) => (
                  <td key={i} style={{ textAlign: 'center' }}>
                    {ok ? '✓' : '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {definindo && <DefinirSenha pessoa={definindo} pessoas={pessoas} autorId={usuario.id} onFechar={() => setDefinindo(null)} />}
      {bloqueando && (
        <Modal
          titulo={`Bloquear acesso de ${bloqueando.nome}?`}
          onFechar={() => setBloqueando(null)}
          rodape={
            <>
              <button className="btn" onClick={() => setBloqueando(null)}>
                Cancelar
              </button>
              <button
                className="btn perigo-cheio"
                onClick={async () => {
                  const { senhaHash: _h, senhaSal: _s, trocarSenha: _t, ...resto } = bloqueando;
                  await salvar('pessoas', resto, usuario.id, 'alterar', 'Acesso bloqueado');
                  avisar('Acesso bloqueado');
                  setBloqueando(null);
                }}
              >
                Bloquear acesso
              </button>
            </>
          }
        >
          A pessoa sai da plataforma na hora e não entra mais até você liberar de novo. Projetos, horas e histórico continuam.
        </Modal>
      )}
    </>
  );
}

function DefinirSenha({ pessoa, pessoas, autorId, onFechar }: { pessoa: Pessoa; pessoas: Pessoa[]; autorId: string; onFechar: () => void }) {
  const [login, setLogin] = useState(pessoa.login ?? sugerirLogin(pessoa));
  const [senha, setSenha] = useState(senhaSugerida);
  const [erro, setErro] = useState('');
  const confirmar = async () => {
    const l = normalizarLogin(login);
    const problema = !l
      ? 'Informe o usuário.'
      : pessoas.some((x) => x.id !== pessoa.id && normalizarLogin(x.login) === l)
        ? 'Este usuário já está em uso.'
        : validarSenha(senha);
    if (problema) return setErro(problema);
    await salvar('pessoas', { ...pessoa, login: l, ...definirSenha(senha, true) }, autorId, 'alterar', 'Senha provisória definida');
    avisar(`Acesso de ${pessoa.nome} liberado`);
    onFechar();
  };
  return (
    <Modal
      titulo={`Acesso de ${pessoa.nome}`}
      onFechar={onFechar}
      rodape={
        <>
          <button className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn prim" onClick={confirmar}>
            Salvar
          </button>
        </>
      }
    >
      <div className="form">
        <label className="campo w6">
          <span>Usuário</span>
          <input value={login} onChange={(e) => setLogin(e.target.value)} />
        </label>
        <label className="campo w6">
          <span>Senha provisória</span>
          <input value={senha} onChange={(e) => setSenha(e.target.value)} />
        </label>
        {erro && <small className="erro w12">{erro}</small>}
        <p className="nota-login w12">Passe usuário e senha à pessoa. No primeiro acesso, ela cria a senha pessoal; a provisória deixa de valer.</p>
      </div>
    </Modal>
  );
}
