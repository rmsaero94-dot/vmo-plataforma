import { useState } from 'react';
import { useBase } from '../data/useBase';
import { useIndicadores } from '../data/useIndicadores';
import { Carregando } from '../ui/componentes';
import { Carteira } from './dashboard/Carteira';
import { Analitico } from './dashboard/Analitico';

export function Dashboard() {
  const base = useBase();
  const ind = useIndicadores(base);
  const [visao, setVisao] = useState<'executivo' | 'analitico'>('executivo');
  const [f, setF] = useState({ programa: '', unidade: '', frente: '', objetivo: '' });
  if (!base || !ind) return <Carregando />;

  const projetos = base.projetos.filter(
    (p) =>
      (!f.programa || p.programaId === f.programa) &&
      (!f.unidade || p.unidadeId === f.unidade) &&
      (!f.frente || p.frenteId === f.frente) &&
      (!f.objetivo || p.objetivoIds.includes(f.objetivo)),
  );
  const filtro = (campo: keyof typeof f, rotulo: string, opcoes: { id: string; nome: string }[]) => (
    <select value={f[campo]} onChange={(e) => setF({ ...f, [campo]: e.target.value })} aria-label={rotulo}>
      <option value="">{rotulo}: todos</option>
      {opcoes.map((o) => (
        <option key={o.id} value={o.id}>
          {o.nome}
        </option>
      ))}
    </select>
  );

  return (
    <>
      <div className="cabecalho">
        <div>
          <div className="sobre">Excelência de Negócios · VMO</div>
          <h1>Dashboard</h1>
          <div className="sub">Visão consolidada dos programas Vetor, Fluxo e Lastro</div>
        </div>
        <div className="acoes">
          <div className="segmentado">
            <button className={visao === 'executivo' ? 'ativa' : ''} onClick={() => setVisao('executivo')}>
              Executivo
            </button>
            <button className={visao === 'analitico' ? 'ativa' : ''} onClick={() => setVisao('analitico')}>
              Analítico
            </button>
          </div>
        </div>
      </div>
      <div className="filtros" style={{ marginBottom: 16 }}>
        {filtro('programa', 'Programa', base.programas)}
        {filtro('unidade', 'Unidade', base.lista('unidade'))}
        {filtro('frente', 'Frente', base.lista('frente'))}
        {filtro('objetivo', 'Objetivo', base.lista('objetivo').map((o) => ({ id: o.id, nome: o.codigo ? `${o.codigo} · ${o.nome}` : o.nome })))}
        {Object.values(f).some(Boolean) && (
          <button className="btn-link" onClick={() => setF({ programa: '', unidade: '', frente: '', objetivo: '' })}>
            Limpar filtros
          </button>
        )}
      </div>
      {visao === 'executivo' ? (
        <Carteira base={base} ind={ind} projetos={projetos} programa={base.programa(f.programa)} />
      ) : (
        <Analitico base={base} ind={ind} projetos={projetos} />
      )}
    </>
  );
}
