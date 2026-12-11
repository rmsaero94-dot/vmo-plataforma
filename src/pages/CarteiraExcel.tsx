import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { db } from '../data/db';
import { importarCarteira } from '../data/acoes';
import { useSessao } from '../session/sessao';
import { COLUNAS_CARTEIRA, interpretarCarteira, linhaDaCarteira, type CtxCarteira, type ResultadoCarteira } from '../domain/carteiraExcel';
import { hoje } from '../domain/rules';
import type { ColunaExcel } from '../ui/excel';
import { avisar, Modal } from '../ui/componentes';
import { baixarExcel, lerAba } from '../ui/excel';

const TIPOS: Partial<Record<(typeof COLUNAS_CARTEIRA)[number], ColunaExcel>> = {
  'Código': { titulo: 'Código', largura: 11 },
  'Nome do projeto': { titulo: 'Nome do projeto', largura: 44 },
  'Programa': { titulo: 'Programa', largura: 12 },
  'Situação': { titulo: 'Situação', largura: 15 },
  'Objetivos estratégicos': { titulo: 'Objetivos estratégicos', largura: 16 },
  'Porte': { titulo: 'Porte', largura: 8 },
  'Início planejado': { titulo: 'Início planejado', tipo: 'data' },
  'Fim planejado': { titulo: 'Fim planejado', tipo: 'data' },
  'Horas previstas do líder': { titulo: 'Horas previstas do líder', tipo: 'num' },
  'Orçamento direto (R$)': { titulo: 'Orçamento direto (R$)', tipo: 'moeda' },
  'Objetivo do projeto': { titulo: 'Objetivo do projeto', largura: 50 },
  'KPIs': { titulo: 'KPIs', largura: 50 },
  'Projeto pai': { titulo: 'Projeto pai', largura: 11 },
};

async function contexto(): Promise<CtxCarteira> {
  const [projetos, programas, portes, lookups, pessoas] = await Promise.all([db.projetos.toArray(), db.programas.toArray(), db.portes.toArray(), db.lookups.toArray(), db.pessoas.toArray()]);
  return { projetos, programas, portes, lookups, pessoas: pessoas.filter((p) => p.ativo) };
}

/** Carteira em Excel: exportar (com os projetos ou em branco), preencher e importar de volta. Só o gestor. */
export function CarteiraExcel() {
  const { usuario } = useSessao();
  const arquivo = useRef<HTMLInputElement>(null);
  const [resultado, setResultado] = useState<ResultadoCarteira>();
  const [gravando, setGravando] = useState(false);

  const baixar = async (emBranco: boolean) => {
    const ctx = await contexto();
    const projetos = emBranco ? [] : (await db.projetos.toArray()).sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
    const kpis = await db.kpis.toArray();
    const linhas = projetos.map((p) => linhaDaCarteira(p, ctx, kpis.filter((k) => k.projetoId === p.id).sort((a, b) => a.ordem - b.ordem).map((k) => k.nome)));
    const ativos = (kind: string) => ctx.lookups.filter((l) => l.kind === kind && l.ativo).sort((a, b) => a.ordem - b.ordem);
    const listas: [string, string[]][] = [
      ['Programa', ctx.programas.map((p) => p.nome)],
      ['Situação', ativos('status').map((l) => l.nome)],
      ['Porte', [...new Set(ctx.portes.map((p) => p.codigo))]],
      ['Pessoas', ctx.pessoas.map((p) => p.nome).sort()],
      ['Unidade', ativos('unidade').map((l) => l.nome)],
      ['Setor', ativos('setor').map((l) => l.nome)],
      ['Frente', ativos('frente').map((l) => l.nome)],
      ['Origem', ativos('origem').map((l) => l.nome)],
      ['Objetivos', ativos('objetivo').map((l) => (l.codigo ? `${l.codigo} · ${l.nome}` : l.nome))],
    ];
    const max = Math.max(...listas.map(([, v]) => v.length));
    const instrucoes = [
      ['Uma linha por projeto. Só "Nome do projeto" é obrigatório para projeto novo.'],
      ['Código vazio = projeto novo (a plataforma gera o código pelo programa). Código existente = atualiza aquele projeto.'],
      ['Célula vazia mantém o valor atual do projeto; para mudar, escreva o novo valor.'],
      ['Programa vazio = ideia do backlog. Use os nomes da aba Listas (Programa, Situação, Unidade, Setor, Frente, Origem, Porte).'],
      ['Objetivos estratégicos: códigos separados por ponto e vírgula (ex.: OE2; OE6).'],
      ['KPIs: separados por ponto e vírgula. Em projeto que já tem KPIs, a coluna só atualiza o texto; os KPIs estruturados ficam como estão.'],
      ['Líder e sponsor que não existirem no cadastro serão cadastrados (líder entra na equipe VMO).'],
      ['Datas em dd/mm/aaaa. Mudar datas, porte ou programa recalcula as etapas, desde que nenhuma etapa tenha começado.'],
      ['Projeto pai: código do projeto ao qual o subprojeto pertence.'],
      ['Não renomeie a aba "Carteira" nem a linha de títulos.'],
    ];
    await baixarExcel(
      `vmo-carteira-${emBranco ? 'modelo' : hoje()}.xlsx`,
      [
        { nome: 'Carteira', colunas: COLUNAS_CARTEIRA.map((c) => TIPOS[c] ?? { titulo: c, largura: 20 }), linhas },
        { nome: 'Listas', colunas: listas.map(([t]) => ({ titulo: t, largura: t === 'Objetivos' ? 60 : 24 })), linhas: Array.from({ length: max }, (_, i) => listas.map(([, v]) => v[i])) },
        { nome: 'Instruções', colunas: [{ titulo: 'Como preencher', largura: 120 }], linhas: instrucoes },
      ],
      { titulo: emBranco ? 'Modelo de carga da carteira' : 'Carteira de projetos', subtitulo: `gerado em ${new Date().toLocaleDateString('pt-BR')}` },
    );
  };

  const ler = async (f?: File) => {
    if (!f) return;
    try {
      const linhas = await lerAba(f, 'Carteira');
      setResultado(interpretarCarteira(linhas, await contexto()));
    } catch (e) {
      avisar(`Arquivo não reconhecido como Excel (.xlsx): ${(e as Error).message}`);
    } finally {
      if (arquivo.current) arquivo.current.value = '';
    }
  };

  const confirmar = async () => {
    if (!usuario || !resultado?.projetos.length) return;
    setGravando(true);
    try {
      const r = await importarCarteira(resultado, usuario);
      avisar(`${r.criados} projeto(s) criado(s), ${r.atualizados} atualizado(s)${r.iguais ? `, ${r.iguais} sem mudança` : ''}${r.pessoas ? `, ${r.pessoas} pessoa(s) cadastrada(s)` : ''}.${r.etapasMantidas.length ? ` Etapas mantidas (já começaram): ${r.etapasMantidas.join(', ')}.` : ''}`);
      setResultado(undefined);
    } finally {
      setGravando(false);
    }
  };

  const novos = resultado?.projetos.filter((p) => !p.id).length ?? 0;
  const alterados = (resultado?.projetos.length ?? 0) - novos;
  return (
    <div className="card card-corpo">
      <h2>Carteira em Excel</h2>
      <p style={{ color: 'var(--grey)' }}>Modelo para cadastrar ou atualizar projetos em lote: exporte, preencha no Excel e importe de volta.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn prim" onClick={() => baixar(false)} title="Planilha com todos os projetos atuais">
          <Download size={15} /> Exportar carteira
        </button>
        <button className="btn" onClick={() => baixar(true)} title="Planilha vazia, com as listas válidas">
          <FileSpreadsheet size={15} /> Modelo em branco
        </button>
        <button className="btn" onClick={() => arquivo.current?.click()}>
          <Upload size={15} /> Importar
        </button>
        <input ref={arquivo} type="file" accept=".xlsx" hidden aria-label="Planilha da carteira" onChange={(e) => ler(e.target.files?.[0])} />
      </div>
      {resultado && (
        <Modal
          titulo="Importar carteira"
          onFechar={() => setResultado(undefined)}
          rodape={
            <>
              <button className="btn" onClick={() => setResultado(undefined)}>
                Cancelar
              </button>
              <button className="btn prim" disabled={!resultado.projetos.length || gravando} onClick={confirmar}>
                Importar {resultado.projetos.length} projeto(s)
              </button>
            </>
          }
        >
          <p style={{ marginTop: 0 }}>
            <b>{novos}</b> projeto(s) novo(s) e <b>{alterados}</b> atualização(ões)
            {resultado.pessoasNovas.length ? `; ${resultado.pessoasNovas.length} pessoa(s) serão cadastradas (${resultado.pessoasNovas.map((p) => p.nome).join(', ')})` : ''}
            {resultado.erros.length ? `. ${resultado.erros.length} linha(s) com erro serão ignoradas` : ''}.
          </p>
          {resultado.erros.length + resultado.avisos.length > 0 && (
            <ul className="lista-importacao">
              {resultado.erros.map((m) => (
                <li key={m} className="erro">{m}</li>
              ))}
              {resultado.avisos.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </div>
  );
}
