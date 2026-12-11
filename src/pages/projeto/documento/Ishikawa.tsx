// Diagrama de Ishikawa (espinha de peixe) em SVG: 3 categorias em cima, 3 embaixo, efeito à direita.
import { CATEGORIAS_6M } from '../../../domain/documentos';

const linhas = (t?: string) => String(t ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
const corta = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function DiagramaIshikawa({ efeito, causas }: { efeito?: string; causas: Record<string, string> }) {
  const W = 1000, H = 420, yEixo = H / 2, xCab = 830;
  const xs = [220, 460, 700];
  return (
    <svg className="ishikawa" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Diagrama de Ishikawa">
      <line x1={40} y1={yEixo} x2={xCab} y2={yEixo} className="espinha" />
      <polygon points={`${xCab},${yEixo - 8} ${xCab + 14},${yEixo} ${xCab},${yEixo + 8}`} className="ponta" />
      <rect x={xCab + 18} y={yEixo - 50} width={W - xCab - 22} height={100} rx={10} className="cabeca" />
      <foreignObject x={xCab + 24} y={yEixo - 46} width={W - xCab - 34} height={92}>
        <div className="ishikawa-efeito">{efeito || 'Efeito'}</div>
      </foreignObject>
      {CATEGORIAS_6M.map((cat, i) => {
        const cima = i < 3;
        const x = xs[i % 3];
        const yTopo = cima ? 40 : H - 40;
        const itens = linhas(causas[cat]).slice(0, 6);
        return (
          <g key={cat}>
            <line x1={x} y1={yTopo} x2={x + 110} y2={yEixo} className="osso" />
            <text x={x} y={cima ? yTopo - 12 : yTopo + 22} textAnchor="middle" className="categoria">{cat}</text>
            {itens.map((c, j) => {
              const t = (j + 1) / (itens.length + 1);
              const yy = yTopo + (yEixo - yTopo) * t;
              const xx = x + 110 * t;
              return (
                <g key={j}>
                  <line x1={xx - 70} y1={yy} x2={xx} y2={yy} className="causa-linha" />
                  <text x={xx - 74} y={yy + 4} textAnchor="end" className="causa">{corta(c, 24)}</text>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
