import { useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { useSessao } from '../session/sessao';
import { baixarArquivo, exportarTudo, importarTudo, validarBackup } from '../data/store';
import { carregarBaseInicial } from '../data/seed';
import { pode } from '../domain/permissoes';
import { hoje } from '../domain/rules';
import type { Backup } from '../domain/types';
import { avisar, Modal } from '../ui/componentes';

export function Dados() {
  const { usuario } = useSessao();
  const arquivo = useRef<HTMLInputElement>(null);
  const [pendente, setPendente] = useState<Backup | null>(null);
  const [confirmaReset, setConfirmaReset] = useState(false);
  const [erro, setErro] = useState('');

  if (!pode.gerenciarDados(usuario)) return <div className="vazio">Acesso restrito ao gestor.</div>;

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
          <h1>Dados</h1>
          <div className="sub">Cópia de segurança da base local</div>
        </div>
      </div>
      <div className="aviso">
        Na fase local, os dados ficam só neste navegador. Exporte uma cópia ao fim de cada dia e guarde na pasta do VMO.
      </div>
      {erro && <div className="aviso erro">{erro}</div>}
      <div className="grade c3">
        <div className="card card-corpo">
          <h2>Exportar</h2>
          <p style={{ color: 'var(--grey)' }}>Gera um arquivo JSON com toda a base, inclusive dados restritos ao gestor.</p>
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
      </div>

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
