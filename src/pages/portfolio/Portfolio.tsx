import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { useBase } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { pode } from '../../domain/permissoes';
import { Carregando } from '../../ui/componentes';
import { ListaProjetos } from './ListaProjetos';

export function Portfolio() {
  const base = useBase();
  const { usuario } = useSessao();
  if (!base) return <Carregando />;
  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Portfólio</h1>
          <div className="sub">Programas, projetos e subprojetos</div>
        </div>
        <div className="acoes">
          {pode.criarProjeto(usuario) && (
            <Link className="btn prim" to="/novo">
              <Plus size={16} strokeWidth={1.8} /> Novo projeto
            </Link>
          )}
        </div>
      </div>
      <ListaProjetos base={base} />
    </>
  );
}
