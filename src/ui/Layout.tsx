import { NavLink, Outlet } from 'react-router';
import { CheckSquare, Database, FolderKanban, Home, SlidersHorizontal } from 'lucide-react';
import vmo from '../assets/brand/vmo.png';
import { useSessao } from '../session/sessao';
import { useBase } from '../data/useBase';
import { pode } from '../domain/permissoes';
import { iniciais, Toaster } from './componentes';

const PERFIL: Record<string, string> = { gestor: 'Gestor', lider: 'Líder', sponsor: 'Sponsor' };
const ic = { size: 17, strokeWidth: 1.6 };

export function Layout() {
  const { usuario, pessoas, trocarUsuario } = useSessao();
  const base = useBase();
  const aguardando = base?.projetos.filter((p) => p.aprovacao === 'pendente').length ?? 0;

  return (
    <div className="shell">
      <aside className="side">
        <div className="marca">
          <img src={vmo} alt="VMO" />
        </div>
        <nav className="nav">
          <NavLink to="/" end>
            <Home {...ic} /> Minha mesa
          </NavLink>
          <NavLink to="/portfolio">
            <FolderKanban {...ic} /> Portfólio
          </NavLink>
          <div className="nav-titulo">Programas</div>
          {base?.programas.filter((p) => p.ativo).map((p) => (
            <NavLink key={p.id} to={`/programa/${p.id}`}>
              <span className="ponto" style={{ background: p.cor }} /> {p.nome}
            </NavLink>
          ))}
          {pode.aprovar(usuario) && (
            <>
              <div className="nav-titulo">Gestão</div>
              <NavLink to="/aprovacoes">
                <CheckSquare {...ic} /> Aprovações
                {aguardando > 0 && <span className="badge">{aguardando}</span>}
              </NavLink>
              <NavLink to="/cadastros">
                <SlidersHorizontal {...ic} /> Cadastros
              </NavLink>
              <NavLink to="/dados">
                <Database {...ic} /> Dados
              </NavLink>
            </>
          )}
        </nav>
        <div className="rodape">Modo local</div>
      </aside>
      <div className="main">
        <header className="topo">
          <div className="direita">
            <div className="usuario">
              <span className="avatar">{iniciais(usuario?.nome)}</span>
              <select
                aria-label="Usuário"
                value={usuario?.id ?? ''}
                onChange={(e) => trocarUsuario(e.target.value)}
              >
                {pessoas
                  .filter((p) => p.ativo)
                  .sort((a, b) => a.perfil.localeCompare(b.perfil) || a.nome.localeCompare(b.nome))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome} · {PERFIL[p.perfil]}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </header>
        <main className="conteudo">
          <Outlet />
        </main>
      </div>
      <Toaster />
    </div>
  );
}
