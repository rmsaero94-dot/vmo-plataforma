// Rede programa → líder → situação (SVG próprio, no modelo do HTML de simulação do VMO).
// Espessura da ligação = número de projetos; passar o mouse num líder destaca as ligações dele.
import type { Base } from '../../data/useBase';
import { nomePessoa } from '../../domain/rules';
import type { Projeto, StatusCategoria } from '../../domain/types';

const SITUACOES: [Exclude<StatusCategoria, 'cancelado'>, string, string][] = [
  ['ativo', 'Em execução', '#3FA34D'],
  ['backlog', 'Backlog', '#9AA59F'],
  ['finalizado', 'Finalizado', '#2F8F9D'],
];
const corta = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const curva = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1} C${(x1 + x2) / 2} ${y1},${(x1 + x2) / 2} ${y2},${x2} ${y2}`;

export function RedeProgramas({ base, projetos, maxLideres = 10 }: { base: Base; projetos: Projeto[]; maxLideres?: number }) {
  const itens = projetos
    .map((p) => ({ p, s: base.categoria(p) }))
    .filter((x): x is { p: Projeto; s: Exclude<StatusCategoria, 'cancelado'> } => !!x.s && x.s !== 'cancelado');
  const porLider = new Map<string, { t: number; pg: Map<string, number>; s: Map<string, number> }>();
  for (const { p, s } of itens) {
    const k = p.liderId ?? '';
    const m = porLider.get(k) ?? { t: 0, pg: new Map(), s: new Map() };
    m.t++;
    if (p.programaId) m.pg.set(p.programaId, (m.pg.get(p.programaId) ?? 0) + 1);
    m.s.set(s, (m.s.get(s) ?? 0) + 1);
    porLider.set(k, m);
  }
  const nome = (k: string) => (k ? nomePessoa(base.pessoas, k) || k : 'Sem líder');
  const todos = [...porLider.entries()].sort((a, b) => b[1].t - a[1].t || nome(a[0]).localeCompare(nome(b[0])));
  const L = todos.slice(0, maxLideres);
  if (!L.length) return <div className="vazio">Sem projetos no filtro.</div>;

  const W = 640, rh = 40, n = L.length, H = Math.max(250, n * rh + 30), y0 = (H - n * rh) / 2 + rh / 2;
  const programas = base.programas.filter((g) => itens.some((x) => x.p.programaId === g.id));
  const sits = SITUACOES.filter(([s]) => itens.some((x) => x.s === s));
  const yc = (i: number, k: number) => H / 2 + (i - (k - 1) / 2) * Math.min(70, (H - 60) / Math.max(1, k - 1));
  const yP = new Map(programas.map((g, i) => [g.id, yc(i, programas.length)]));
  const yS = new Map(sits.map(([s], i) => [s, yc(i, sits.length)]));
  const xP = 70, xL = 320, xS = 560;
  const mx = Math.max(...L.map(([, c]) => c.t));
  const esp = (v: number) => 1.2 + (v / mx) * 5;
  const corPg = new Map(base.programas.map((g) => [g.id, g.cor]));

  return (
    <div>
      <svg className="rede-nn" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Rede de projetos por programa, líder e situação">
        <text x={xP} y={14} textAnchor="middle" className="cap">PROGRAMA</text>
        <text x={xL} y={14} textAnchor="middle" className="cap">LÍDER</text>
        <text x={xS + 30} y={14} textAnchor="middle" className="cap">SITUAÇÃO</text>
        {L.map(([k, c], i) => {
          const y = y0 + i * rh;
          const resumo = sits.filter(([s]) => c.s.get(s)).map(([s, r]) => `${c.s.get(s)} ${r.toLowerCase()}`).join(', ');
          return (
            <g key={k || 'sem'} className="pn" style={{ animationDelay: `${i * 60}ms` }}>
              <title>{`${nome(k)}: ${c.t} projeto${c.t > 1 ? 's' : ''} · ${resumo}`}</title>
              {[...c.pg].filter(([g]) => yP.has(g)).map(([g, v]) => (
                <path key={g} className="e" d={curva(xP + 16, yP.get(g)!, xL - 18, y)} stroke={corPg.get(g)} strokeWidth={esp(v)} />
              ))}
              {[...c.s].filter(([s]) => yS.has(s as never)).map(([s, v]) => (
                <path key={s} className="e" d={curva(xL + 18, y, xS - 14, yS.get(s as never)!)} stroke={SITUACOES.find((x) => x[0] === s)![2]} strokeWidth={esp(v)} />
              ))}
              <circle className="nd" cx={xL} cy={y} r={15} />
              <circle className="ic" cx={xL} cy={y - 4.5} r={4.2} />
              <path className="ic" d={`M${xL - 7.5} ${y + 9}c0-5 3.4-7.6 7.5-7.6s7.5 2.6 7.5 7.6z`} />
              <circle className="bd" cx={xL + 13} cy={y - 10} r={8.5} />
              <text className="bdt" x={xL + 13} y={y - 6.8} textAnchor="middle">{c.t}</text>
              <text className="nm" x={xL - 24} y={y + 4} textAnchor="end">{corta(nome(k), 22)}</text>
            </g>
          );
        })}
        {programas.map((g) => (
          <g key={g.id} className="hub">
            <title>{g.nome}</title>
            <circle cx={xP} cy={yP.get(g.id)} r={14} style={{ fill: g.cor }} />
            <text className="nm b" x={xP - 20} y={yP.get(g.id)! + 4} textAnchor="end">{corta(g.nome.replace(/^Programa\s+/i, ''), 10)}</text>
          </g>
        ))}
        {sits.map(([s, rotulo, cor]) => {
          const t = itens.filter((x) => x.s === s).length;
          return (
            <g key={s} className="hub">
              <circle cx={xS} cy={yS.get(s)} r={12} style={{ fill: cor }} />
              <text className="nm b" x={xS + 18} y={yS.get(s)! + 1}>{rotulo}</text>
              <text className="nm s" x={xS + 18} y={yS.get(s)! + 14}>{`${t} projeto${t === 1 ? '' : 's'}`}</text>
            </g>
          );
        })}
      </svg>
      <div className="fraco" style={{ fontSize: 12, marginTop: 4 }}>
        {todos.length > maxLideres ? `${maxLideres} líderes com mais projetos de ${todos.length}. ` : ''}Espessura da ligação = número de projetos. Passe o mouse num líder para destacar.
      </div>
    </div>
  );
}
