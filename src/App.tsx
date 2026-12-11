import { createHashRouter, RouterProvider } from 'react-router';
import { SessaoProvider } from './session/sessao';
import { TemaProvider } from './session/tema';
import { Dashboard } from './pages/Dashboard';
import { Layout } from './ui/Layout';
import { MinhaMesa } from './pages/MinhaMesa';
import { Portfolio } from './pages/portfolio/Portfolio';
import { Programa } from './pages/portfolio/Programa';
import { ProjetoPage } from './pages/projeto/ProjetoPage';
import { NovoProjeto } from './pages/projeto/NovoProjeto';
import { Aprovacoes } from './pages/Aprovacoes';
import { Cadastros } from './pages/Cadastros';
import { Dados } from './pages/Dados';

// Hash router: funciona aberto de qualquer pasta ou servidor estático, sem configuração.
const router = createHashRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <MinhaMesa /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'portfolio', element: <Portfolio /> },
      { path: 'programa/:id', element: <Programa /> },
      { path: 'projeto/:id', element: <ProjetoPage /> },
      { path: 'novo', element: <NovoProjeto /> },
      { path: 'aprovacoes', element: <Aprovacoes /> },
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
