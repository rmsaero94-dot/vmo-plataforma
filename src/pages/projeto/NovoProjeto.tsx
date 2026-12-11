import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useBase, type Base } from '../../data/useBase';
import { useSessao } from '../../session/sessao';
import { criarProjeto, type DadosProjeto } from '../../data/acoes';
import { pode } from '../../domain/permissoes';
import { avisar, Carregando } from '../../ui/componentes';
import { FormProjeto, validarProjeto } from './FormProjeto';
import { EditorKpis } from './EditorKpis';
import type { Kpi, Pessoa } from '../../domain/types';

function inicial(base: Base, usuario: Pessoa | undefined, programaId?: string, paiId?: string): DadosProjeto {
  const pai = base.projetos.find((p) => p.id === paiId);
  const naoIniciado = base.lista('status').find((s) => s.categoria === 'ativo');
  return {
    programaId: pai?.programaId ?? programaId,
    paiId: pai?.id,
    nome: '',
    objetivo: '',
    kpisTexto: '',
    liderId: usuario?.perfil === 'lider' ? usuario.id : undefined,
    sponsorId: pai?.sponsorId,
    equipe: [],
    statusId: naoIniciado?.id ?? '',
    objetivoIds: pai?.objetivoIds ?? [],
    frenteId: pai?.frenteId,
    origemId: pai?.origemId,
    unidadeId: pai?.unidadeId,
    inicioPlanejado: pai?.inicioPlanejado,
    fimPlanejado: pai?.fimPlanejado,
  };
}

export function NovoProjeto() {
  const base = useBase();
  if (!base) return <Carregando />;
  return <NovoProjetoForm base={base} />;
}

function NovoProjetoForm({ base }: { base: Base }) {
  const { usuario } = useSessao();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const paiId = params.get('pai') ?? undefined;
  const [valor, setValor] = useState<DadosProjeto>(() => inicial(base, usuario, params.get('programa') ?? undefined, paiId));
  const [erros, setErros] = useState<ReturnType<typeof validarProjeto>>({});
  const [salvando, setSalvando] = useState(false);
  const [kpis, setKpis] = useState<Kpi[]>([]);
  const pai = base.projetos.find((p) => p.id === paiId);

  if (!pode.criarProjeto(usuario)) return <div className="vazio">Seu perfil não cria projetos.</div>;

  const salvar = async () => {
    const e = validarProjeto(valor, base);
    setErros(e);
    if (Object.keys(e).length || !usuario) return;
    setSalvando(true);
    const p = await criarProjeto(valor, usuario, kpis);
    avisar(p.aprovacao === 'pendente' ? `${p.codigo} enviado para aprovação do gestor` : `${p.codigo} criado`);
    navigate(`/projeto/${p.id}`);
  };

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>{pai ? 'Novo subprojeto' : 'Novo projeto'}</h1>
          {pai && (
            <div className="sub">
              Dentro de {pai.codigo} {pai.nome}
            </div>
          )}
        </div>
      </div>
      {usuario?.perfil === 'lider' && (
        <div className="aviso info">O projeto vai para aprovação do gestor. Depois de aprovado, você completa cronograma, custos e benefícios.</div>
      )}
      <div className="card">
        <div className="card-corpo">
          <FormProjeto base={base} valor={valor} onChange={setValor} erros={erros} podeStatus={pode.cancelarOuExcluir(usuario)} programaFixo={!!pai} />
          <div className="secao">
            <div className="rotulo" style={{ marginBottom: 10 }}>KPIs do projeto</div>
            <EditorKpis
              base={base}
              kpis={kpis}
              onSalvar={(k) => setKpis((l) => (l.some((x) => x.id === k.id) ? l.map((x) => (x.id === k.id ? k : x)) : [...l, k]))}
              onExcluir={(k) => setKpis((l) => l.filter((x) => x.id !== k.id))}
            />
          </div>
        </div>
        <div className="card-rodape">
          <button className="btn" onClick={() => navigate(-1)}>
            Cancelar
          </button>
          <button className="btn prim" onClick={salvar} disabled={salvando}>
            {usuario?.perfil === 'gestor' ? 'Criar projeto' : 'Enviar para aprovação'}
          </button>
        </div>
      </div>
    </>
  );
}
