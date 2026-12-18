import { useState, type FormEvent } from 'react';
import vmo from '../assets/brand/vmo.png';
import { db } from '../data/db';
import { autenticar, definirSenha, normalizarLogin, sugerirLogin, temAcesso, validarSenha } from '../domain/senha';
import { useSessao } from './sessao';

/** Tela de entrada: login, troca da senha provisória e configuração do primeiro gestor. */
export function Login() {
  const { usuario, pessoas } = useSessao();
  const semAcessos = !pessoas.some(temAcesso);
  return (
    <div className="tela-login">
      <img src={vmo} alt="VMO" className="logo-login" />
      <div className="caixa-login">
        {usuario?.trocarSenha ? <TrocarSenha /> : semAcessos ? <PrimeiroAcesso /> : <Entrar />}
      </div>
    </div>
  );
}

function Entrar() {
  const { pessoas, entrar } = useSessao();
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const p = autenticar(pessoas, login, senha);
    if (!p) return setErro('Usuário ou senha incorretos.');
    await db.pessoas.update(p.id, { ultimoAcesso: new Date().toISOString() });
    entrar(p.id);
  };
  return (
    <form onSubmit={enviar}>
      <h1>Entrar</h1>
      <label className="campo">
        <span>Usuário</span>
        <input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoFocus />
      </label>
      <label className="campo">
        <span>Senha</span>
        <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" />
      </label>
      {erro && <small className="erro">{erro}</small>}
      <button className="btn prim largo" type="submit" disabled={!login || !senha}>
        Entrar
      </button>
      <p className="nota-login">Esqueceu a senha ou não tem acesso? Fale com o coordenador do VMO.</p>
    </form>
  );
}

function TrocarSenha() {
  const { usuario, sair } = useSessao();
  const [senha, setSenha] = useState('');
  const [confirma, setConfirma] = useState('');
  const [erro, setErro] = useState('');
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const problema = validarSenha(senha) ?? (senha !== confirma ? 'As senhas não conferem.' : undefined);
    if (problema) return setErro(problema);
    if (usuario) await db.pessoas.update(usuario.id, definirSenha(senha, false));
  };
  return (
    <form onSubmit={enviar}>
      <h1>Crie sua senha</h1>
      <p className="nota-login">{usuario?.nome}, a senha atual é provisória. Defina uma senha pessoal para continuar.</p>
      <CamposSenha senha={senha} confirma={confirma} setSenha={setSenha} setConfirma={setConfirma} />
      {erro && <small className="erro">{erro}</small>}
      <button className="btn prim largo" type="submit">
        Salvar e entrar
      </button>
      <button className="btn largo" type="button" onClick={sair}>
        Voltar
      </button>
    </form>
  );
}

/** Base sem nenhum acesso (primeira abertura): o gestor cria o próprio acesso. */
function PrimeiroAcesso() {
  const { pessoas, entrar } = useSessao();
  const gestores = pessoas.filter((p) => p.perfil === 'gestor' && p.ativo && !p.placeholder);
  const [gestorId, setGestorId] = useState(gestores[0]?.id ?? '');
  const gestor = gestores.find((g) => g.id === gestorId);
  const [login, setLogin] = useState(() => (gestores[0] ? sugerirLogin(gestores[0]) : ''));
  const [senha, setSenha] = useState('');
  const [confirma, setConfirma] = useState('');
  const [erro, setErro] = useState('');
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const problema = !gestor ? 'Escolha o gestor.' : !normalizarLogin(login) ? 'Informe o usuário.' : (validarSenha(senha) ?? (senha !== confirma ? 'As senhas não conferem.' : undefined));
    if (problema || !gestor) return setErro(problema ?? '');
    await db.pessoas.update(gestor.id, { login: normalizarLogin(login), ...definirSenha(senha, false), ultimoAcesso: new Date().toISOString() });
    entrar(gestor.id);
  };
  if (!gestores.length) return <p className="nota-login">Nenhum gestor ativo cadastrado nesta base.</p>;
  return (
    <form onSubmit={enviar}>
      <h1>Primeiro acesso</h1>
      <p className="nota-login">Nenhum acesso foi configurado nesta base. O gestor cria o próprio usuário e depois libera os demais em Usuários e perfis.</p>
      {gestores.length > 1 && (
        <label className="campo">
          <span>Gestor</span>
          <select
            value={gestorId}
            onChange={(e) => {
              setGestorId(e.target.value);
              const g = gestores.find((x) => x.id === e.target.value);
              if (g) setLogin(sugerirLogin(g));
            }}
          >
            {gestores.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        </label>
      )}
      {gestores.length === 1 && <p className="nota-login"><strong>{gestor?.nome}</strong> · Gestor</p>}
      <label className="campo">
        <span>Usuário</span>
        <input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" />
      </label>
      <CamposSenha senha={senha} confirma={confirma} setSenha={setSenha} setConfirma={setConfirma} />
      {erro && <small className="erro">{erro}</small>}
      <button className="btn prim largo" type="submit">
        Criar acesso e entrar
      </button>
    </form>
  );
}

export function CamposSenha(p: { senha: string; confirma: string; setSenha: (s: string) => void; setConfirma: (s: string) => void }) {
  return (
    <>
      <label className="campo">
        <span>Nova senha</span>
        <input type="password" value={p.senha} onChange={(e) => p.setSenha(e.target.value)} autoComplete="new-password" />
        <small className="ajuda">Pelo menos 8 caracteres, com letras e números.</small>
      </label>
      <label className="campo">
        <span>Repita a senha</span>
        <input type="password" value={p.confirma} onChange={(e) => p.setConfirma(e.target.value)} autoComplete="new-password" />
      </label>
    </>
  );
}
