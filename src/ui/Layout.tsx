import { useTabela } from '../data/store';
import { PARAM_DEMO } from '../data/demonstracao';
import type { Parametro } from '../domain/types';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { ListChecks, ArrowLeftRight, BarChart3, PanelLeftClose, PanelLeftOpen, CheckSquare, Gauge, Database, FileText, FolderKanban, Home, KeyRound, LogOut, Menu, UserCog, Monitor, Moon, SlidersHorizontal, Sun, X } from 'lucide-react';
import vmo from '../assets/brand/vmo.png';
import { useSessao } from '../session/sessao';
import { useTema, type PreferenciaTema } from '../session/tema';
import { useBase } from '../data/useBase';
import { useIndicadores } from '../data/useIndicadores';
import { usePendencias } from '../data/usePendencias';
import { Sino } from './Sino';
import { pode } from '../domain/permissoes';
import { iniciais, Toaster } from './componentes';
import { MinhaSenha } from '../session/MinhaSenha';

const PERFIL: Record<string, string> = { gestor: 'Gestor', lider: 'Líder', sponsor: 'Sponsor' };
const ic = { size: 17, strokeWidth: 1.6 };
const TEMAS: [PreferenciaTema, typeof Sun, string][] = [
  ['claro', Sun, 'Tema claro'],
  ['escuro', Moon, 'Tema escuro'],
  ['auto', Monitor, 'Automático (segue o sistema)'],
];

export function Layout() {
  const demo = (useTabela<Parametro>('parametros') ?? []).some((p) => p.chave === PARAM_DEMO && Number(p.valor) === 1);
  const { usuario, sair } = useSessao();
  const [trocandoSenha, setTrocandoSenha] = useState(false);
  const { preferencia, mudar } = useTema();
  const base = useBase();
  const ind = useIndicadores(base);
  const pend = usePendencias(base, ind, usuario);
  const local = useLocation();
  const [menuAberto, setMenuAberto] = useState(false);
  // No computador o menu lateral pode ficar recolhido (só ícones); a escolha fica salva.
  const [recolhido, setRecolhido] = useState(() => {
    const salvo = localStorage.getItem('vmo.menuRecolhido');
    // Sem escolha salva: em telas até 1440 px (notebooks de 15") começa recolhido para dar espaço ao conteúdo.
    return salvo === null ? window.innerWidth <= 1440 : salvo === '1';
  });
  const alternarRecolhido = () => {
    localStorage.setItem('vmo.menuRecolhido', recolhido ? '0' : '1');
    setRecolhido(!recolhido);
  };
  const aguardando =
    (base?.projetos.filter((p) => p.aprovacao === 'pendente').length ?? 0) +
    (base?.etapasProjeto.filter((e) => e.situacao === 'aguardando_aprovacao').length ?? 0);

  // Fecha o menu (celular/tablet) ao navegar.
  useEffect(() => {
    setMenuAberto(false);
  }, [local.pathname]);

  return (
    <div className={`shell ${menuAberto ? 'menu-aberto' : ''} ${recolhido ? 'recolhido' : ''}`}>
      <div className="fundo-menu" onClick={() => setMenuAberto(false)} />
      <aside className="side">
        <div className="marca">
          <img src={vmo} alt="VMO" />
        </div>
        <nav className="nav">
          <NavLink to="/" end title="Minha mesa">
            <Home {...ic} /> <span className="txt-nav">Minha mesa</span>
          </NavLink>
          <NavLink to="/dashboard" title="Dashboard">
            <BarChart3 {...ic} /> <span className="txt-nav">Dashboard</span>
          </NavLink>
          <NavLink to="/portfolio" title="Portfólio">
            <FolderKanban {...ic} /> <span className="txt-nav">Portfólio</span>
          </NavLink>
          <NavLink to="/tarefas" title="Tarefas">
            <ListChecks {...ic} /> <span className="txt-nav">Tarefas</span>
          </NavLink>
          <NavLink to="/relatorios" title="Relatórios">
            <FileText {...ic} /> <span className="txt-nav">Relatórios</span>
          </NavLink>
          {usuario?.perfil === 'lider' && (
            <NavLink to="/dados" title="Enviar e receber">
              <ArrowLeftRight {...ic} /> <span className="txt-nav">Enviar e receber</span>
            </NavLink>
          )}
          <div className="nav-titulo">Programas</div>
          {base?.programas.filter((p) => p.ativo).map((p) => (
            <NavLink key={p.id} to={`/programa/${p.id}`} title={p.nome}>
              <span className="ponto" style={{ background: p.cor }} /> <span className="txt-nav">{p.nome}</span>
            </NavLink>
          ))}
          {pode.aprovar(usuario) && (
            <>
              <div className="nav-titulo">Gestão</div>
              <NavLink to="/aprovacoes" title="Aprovações">
                <CheckSquare {...ic} /> <span className="txt-nav">Aprovações</span>
                {aguardando > 0 && <span className="badge">{aguardando}</span>}
              </NavLink>
              <NavLink to="/capacidade" title="Capacidade e custos">
                <Gauge {...ic} /> <span className="txt-nav">Capacidade e custos</span>
              </NavLink>
              <NavLink to="/usuarios" title="Usuários e perfis">
                <UserCog {...ic} /> <span className="txt-nav">Usuários e perfis</span>
              </NavLink>
              <NavLink to="/cadastros" title="Cadastros">
                <SlidersHorizontal {...ic} /> <span className="txt-nav">Cadastros</span>
              </NavLink>
              <NavLink to="/dados" title="Dados e pacotes">
                <Database {...ic} /> <span className="txt-nav">Dados e pacotes</span>
              </NavLink>
            </>
          )}
        </nav>
        <div className="rodape">
          <span className="ponto-vivo" /> <span className="txt-nav">Modo local</span>
        </div>
      </aside>
      <div className="main">
        <header className="topo">
          <button className="btn so-icone menu-btn" aria-label={menuAberto ? 'Fechar menu' : 'Abrir menu'} onClick={() => setMenuAberto(!menuAberto)}>
            {menuAberto ? <X size={18} /> : <Menu size={18} />}
          </button>
          <button className="btn so-icone recolher-btn" aria-label={recolhido ? 'Expandir menu lateral' : 'Recolher menu lateral'} title={recolhido ? 'Expandir menu' : 'Recolher menu'} onClick={alternarRecolhido}>
            {recolhido ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          {demo && (
            <span className="tag alerta" title="Dados fictícios para conhecer as telas. Para voltar à carteira real: Dados e pacotes › Recarregar carteira 2027.">
              Demonstração · dados fictícios
            </span>
          )}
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
              <span className="nome-usuario">
                {usuario?.nome}
                <small>{PERFIL[usuario?.perfil ?? '']}</small>
              </span>
              <button className="btn so-icone" title="Trocar senha" aria-label="Trocar senha" onClick={() => setTrocandoSenha(true)}>
                <KeyRound size={16} strokeWidth={1.7} />
              </button>
              <button className="btn so-icone" title="Sair" aria-label="Sair" onClick={sair}>
                <LogOut size={16} strokeWidth={1.7} />
              </button>
            </div>
          </div>
        </header>
        <main className="conteudo">
          <div className="pagina">
            <Outlet />
          </div>
        </main>
      </div>
      {trocandoSenha && <MinhaSenha onFechar={() => setTrocandoSenha(false)} />}
      <Toaster />
    </div>
  );
}
