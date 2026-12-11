import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { BarChart3, CheckSquare, Gauge, Database, FileText, FolderKanban, Home, Menu, Monitor, Moon, SlidersHorizontal, Sun, X } from 'lucide-react';
import vmo from '../assets/brand/vmo.png';
import { useSessao } from '../session/sessao';
import { useTema, type PreferenciaTema } from '../session/tema';
import { useBase } from '../data/useBase';
import { useIndicadores } from '../data/useIndicadores';
import { usePendencias } from '../data/usePendencias';
import { Sino } from './Sino';
import { pode } from '../domain/permissoes';
import { iniciais, Toaster } from './componentes';

const PERFIL: Record<string, string> = { gestor: 'Gestor', lider: 'Líder', sponsor: 'Sponsor' };
const ic = { size: 17, strokeWidth: 1.6 };
const TEMAS: [PreferenciaTema, typeof Sun, string][] = [
  ['claro', Sun, 'Tema claro'],
  ['escuro', Moon, 'Tema escuro'],
  ['auto', Monitor, 'Automático (segue o sistema)'],
];

export function Layout() {
  const { usuario, pessoas, trocarUsuario } = useSessao();
  const { preferencia, mudar } = useTema();
  const base = useBase();
  const ind = useIndicadores(base);
  const pend = usePendencias(base, ind, usuario);
  const local = useLocation();
  const [menuAberto, setMenuAberto] = useState(false);
  const aguardando =
    (base?.projetos.filter((p) => p.aprovacao === 'pendente').length ?? 0) +
    (base?.etapasProjeto.filter((e) => e.situacao === 'aguardando_aprovacao').length ?? 0);

  // Fecha o menu (celular/tablet) ao navegar.
  useEffect(() => {
    setMenuAberto(false);
  }, [local.pathname]);

  return (
    <div className={`shell ${menuAberto ? 'menu-aberto' : ''}`}>
      <div className="fundo-menu" onClick={() => setMenuAberto(false)} />
      <aside className="side">
        <div className="marca">
          <img src={vmo} alt="VMO" />
        </div>
        <nav className="nav">
          <NavLink to="/" end>
            <Home {...ic} /> Minha mesa
          </NavLink>
          <NavLink to="/dashboard">
            <BarChart3 {...ic} /> Dashboard
          </NavLink>
          <NavLink to="/portfolio">
            <FolderKanban {...ic} /> Portfólio
          </NavLink>
          <NavLink to="/relatorios">
            <FileText {...ic} /> Relatórios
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
              <NavLink to="/capacidade">
                <Gauge {...ic} /> Capacidade e custos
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
        <div className="rodape">
          <span className="ponto-vivo" /> Modo local
        </div>
      </aside>
      <div className="main">
        <header className="topo">
          <button className="btn so-icone menu-btn" aria-label={menuAberto ? 'Fechar menu' : 'Abrir menu'} onClick={() => setMenuAberto(!menuAberto)}>
            {menuAberto ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="direita">
            <div className="segmentado" role="radiogroup" aria-label="Tema">
              {TEMAS.map(([id, Icone, rotulo]) => (
                <button key={id} className={preferencia === id ? 'ativa' : ''} title={rotulo} aria-label={rotulo} aria-checked={preferencia === id} role="radio" onClick={() => mudar(id)}>
                  <Icone size={15} strokeWidth={1.8} />
                </button>
              ))}
            </div>
            <Sino itens={pend} />
            <div className="usuario">
              <span className="avatar">{iniciais(usuario?.nome)}</span>
              <select aria-label="Usuário" value={usuario?.id ?? ''} onChange={(e) => trocarUsuario(e.target.value)}>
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
          <div className="pagina">
            <Outlet />
          </div>
        </main>
      </div>
      <Toaster />
    </div>
  );
}
