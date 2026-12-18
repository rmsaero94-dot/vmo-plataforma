import { createHashRouter, RouterProvider } from 'react-router';
import { Tarefas } from './pages/Tarefas';
import { DocumentoPage } from './pages/projeto/documento/DocumentoPage';
import { SessaoProvider } from './session/sessao';
import { TemaProvider } from './session/tema';
import { Dashboard } from './pages/Dashboard';
import { Layout } from './ui/Layout';
import { ErroTela } from './ui/ErroTela';
import { MinhaMesa } from './pages/MinhaMesa';
import { Portfolio } from './pages/portfolio/Portfolio';
import { Programa } from './pages/portfolio/Programa';
import { ProjetoPage } from './pages/projeto/ProjetoPage';
import { NovoProjeto } from './pages/projeto/NovoProjeto';
import { Aprovacoes } from './pages/Aprovacoes';
import { Cadastros } from './pages/Cadastros';
import { Dados } from './pages/Dados';
import { Capacidade } from './pages/Capacidade';
import { Relatorios } from './pages/relatorios/Relatorios';
import { Usuarios } from './pages/Usuarios';

// Hash router: funciona aberto de qualquer pasta ou servidor estático, sem configuração.
const router = createHashRouter([
  {
    element: <Layout />,
    errorElement: <ErroTela />,
    children: [
      { index: true, element: <MinhaMesa /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'portfolio', element: <Portfolio /> },
      { path: 'programa/:id', element: <Programa /> },
      { path: 'projeto/:id', element: <ProjetoPage /> },
      { path: 'projeto/:id/documento/:docId', element: <DocumentoPage /> },
      { path: 'novo', element: <NovoProjeto /> },
      { path: 'relatorios', element: <Relatorios /> },
      { path: 'tarefas', element: <Tarefas /> },
      { path: 'aprovacoes', element: <Aprovacoes /> },
      { path: 'capacidade', element: <Capacidade /> },
      { path: 'usuarios', element: <Usuarios /> },
      { path: 'cadastros', element: <Cadastros /> },
      { path: 'dados', element: <Dados /> },
      { path: '*', element: <div className="vazio">Página não encontrada.</div> },
    ],
  },
]);

export default function App() {
  return (
    <TemaProvider>
      <SessaoProvider>
        <RouterProvider router={router} />
      </SessaoProvider>
    </TemaProvider>
  );
}
