import { useState } from 'react';
import { db } from '../data/db';
import { definirSenha, hashSenha, validarSenha } from '../domain/senha';
import { avisar, Modal } from '../ui/componentes';
import { CamposSenha } from './Login';
import { useSessao } from './sessao';

/** Troca da própria senha (pede a senha atual). */
export function MinhaSenha({ onFechar }: { onFechar: () => void }) {
  const { usuario } = useSessao();
  const [atual, setAtual] = useState('');
  const [senha, setSenha] = useState('');
  const [confirma, setConfirma] = useState('');
  const [erro, setErro] = useState('');
  const salvar = async () => {
    if (!usuario) return;
    if (hashSenha(atual, usuario.senhaSal ?? '') !== usuario.senhaHash) return setErro('Senha atual incorreta.');
    const problema = validarSenha(senha) ?? (senha !== confirma ? 'As senhas não conferem.' : undefined);
    if (problema) return setErro(problema);
    await db.pessoas.update(usuario.id, definirSenha(senha, false));
    avisar('Senha alterada');
    onFechar();
  };
  return (
    <Modal
      titulo="Trocar senha"
      onFechar={onFechar}
      rodape={
        <>
          <button className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn prim" onClick={salvar}>
            Salvar
          </button>
        </>
      }
    >
      <div className="form">
        <label className="campo w12">
          <span>Senha atual</span>
          <input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} autoComplete="current-password" autoFocus />
        </label>
        <div className="w12" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <CamposSenha senha={senha} confirma={confirma} setSenha={setSenha} setConfirma={setConfirma} />
        </div>
        {erro && <small className="erro w12">{erro}</small>}
      </div>
    </Modal>
  );
}
