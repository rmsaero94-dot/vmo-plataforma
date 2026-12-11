import { useMemo, useState } from 'react';
import { Gantt, Willow, WillowDark, type IColumnConfig, type ITask } from '@svar-ui/react-gantt';
import { useTema } from '../session/tema';
import '@svar-ui/react-gantt/all.css';
import { deISO, formatarData, hoje, somarDias } from '../domain/rules';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export interface LinhaGantt {
  id: string;
  texto: string;
  inicio?: string;
  fim?: string;
  paiId?: string;
  progresso?: number;
  tipo?: 'task' | 'summary' | 'milestone';
  classe?: string;
  detalhe?: string;
  /** Baseline (aparece como barra fina abaixo da atual quando o Gantt mostra baseline). */
  baseInicio?: string;
  baseFim?: string;
}

/** Dependência término-início entre duas linhas. */
export interface LigacaoGantt {
  de: string;
  para: string;
}

type Escala = 'semana' | 'mes' | 'ano';
const ESCALAS: [Escala, string][] = [
  ['semana', 'Semanal'],
  ['mes', 'Mensal'],
  ['ano', 'Anual'],
];
const mesAno = (d: Date) => `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
const dia = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
/** Cada visão: unidade da célula, largura e as duas linhas do cabeçalho de tempo. */
const CONFIG: Record<Escala, { unidade: 'day' | 'week' | 'month'; largura: number; escalas: { unit: string; step: number; format: (d: Date) => string }[] }> = {
  semana: { unidade: 'day', largura: 26, escalas: [{ unit: 'week', step: 1, format: (d) => `Semana de ${dia(d)}` }, { unit: 'day', step: 1, format: (d) => String(d.getDate()) }] },
  mes: { unidade: 'week', largura: 34, escalas: [{ unit: 'month', step: 1, format: mesAno }, { unit: 'week', step: 1, format: (d) => String(d.getDate()) }] },
  ano: { unidade: 'month', largura: 44, escalas: [{ unit: 'year', step: 1, format: (d) => String(d.getFullYear()) }, { unit: 'month', step: 1, format: (d) => MESES[d.getMonth()] }] },
};
const CHAVE_ESCALA = 'vmo.gantt.escala';

interface Props {
  linhas: LinhaGantt[];
  colunas?: IColumnConfig[];
  altura?: number;
  larguraGrade?: number;
  onAbrir?: (id: string) => void;
  ligacoes?: LigacaoGantt[];
  /** Mostra a baseline das linhas que têm baseInicio/baseFim. */
  baseline?: boolean;
}

/** Gantt somente leitura. Edição de datas fica nas tabelas (mais simples e auditável). */
export function GanttView({ linhas, colunas, altura = 560, larguraGrade = 440, onAbrir, ligacoes = [], baseline = false }: Props) {
  const { tasks, taskTypes, inicio, fim, links } = useMemo(() => {
    const comData = linhas.filter((l) => l.inicio && l.fim);
    const ids = new Set(comData.map((l) => l.id));
    // A versão livre do SVAR não desenha baseline; em "baseline x atual" cada tarefa ganha uma linha cinza logo abaixo.
    const temBase = (l: LinhaGantt) => baseline && !!l.baseInicio && !!l.baseFim && (l.tipo ?? 'task') !== 'summary';
    const tasks: ITask[] = comData.flatMap((l) => [{
      id: l.id,
      text: l.texto,
      start: deISO(l.inicio!),
      // O Gantt trata o fim como exclusivo; somamos um dia para a barra cobrir a data final.
      end: deISO(somarDias(l.fim! < l.inicio! ? l.inicio! : l.fim!, 1)),
      progress: l.progresso ?? 0,
      parent: l.paiId && ids.has(l.paiId) ? l.paiId : 0,
      // Tipos extras viram classe CSS da barra (cor por programa/situação).
      type: l.classe && (l.tipo ?? 'task') === 'task' ? l.classe : (l.tipo ?? 'task'),
      open: true,
      details: l.detalhe,
      $inicio: l.inicio,
      $fim: l.fim,
    } as ITask, ...(temBase(l) ? [{
      id: `${l.id}__base`,
      text: 'Baseline',
      start: deISO(l.baseInicio!),
      end: deISO(somarDias(l.baseFim! < l.baseInicio! ? l.baseInicio! : l.baseFim!, 1)),
      progress: 0,
      parent: l.paiId && ids.has(l.paiId) ? l.paiId : 0,
      type: (l.tipo ?? 'task') === 'milestone' ? 'milestone' : 'p-base',
      $inicio: l.baseInicio,
      $fim: l.baseFim,
      $base: true,
    } as ITask] : [])]);
    const datas = comData.flatMap((l) => [l.inicio!, l.fim!, ...(baseline && l.baseInicio && l.baseFim ? [l.baseInicio, l.baseFim] : [])]).sort();
    const ini = datas[0] ? deISO(datas[0]) : new Date();
    const f = datas.length ? deISO(datas[datas.length - 1]) : new Date();
    const classes = [...new Set(comData.map((l) => l.classe).filter(Boolean))] as string[];
    const taskTypes = [
      { id: 'task', label: 'Tarefa' },
      { id: 'summary', label: 'Resumo' },
      { id: 'milestone', label: 'Marco' },
      ...classes.map((c) => ({ id: c, label: c })),
      { id: 'p-base', label: 'Baseline' },
    ];
    const links = ligacoes.filter((x) => ids.has(x.de) && ids.has(x.para)).map((x, i) => ({ id: i + 1, source: x.de, target: x.para, type: 'e2s' as const }));
    return { tasks, taskTypes, inicio: ini, fim: f, links };
  }, [linhas, ligacoes, baseline]);

  const cols: IColumnConfig[] = colunas ?? [
    { id: 'text', header: 'Nome', width: larguraGrade - 184 },
    { id: 'start', header: 'Início', width: 92, align: 'center', template: (_v: unknown, t: ITask) => formatarData(t.$inicio) },
    { id: 'end', header: 'Fim', width: 92, align: 'center', template: (_v: unknown, t: ITask) => formatarData(t.$fim) },
  ];

  const { tema } = useTema();
  const [escala, setEscalaEstado] = useState<Escala>(() => (localStorage.getItem(CHAVE_ESCALA) as Escala) || 'mes');
  const setEscala = (e: Escala) => (localStorage.setItem(CHAVE_ESCALA, e), setEscalaEstado(e));
  const cfg = CONFIG[escala];
  // Régua por visão: anual = janeiro a dezembro dos anos com dados; mensal = do mês do início ao mês seguinte ao fim;
  // semanal = uma semana de folga em cada ponta.
  const [ini, fimEscala] =
    escala === 'ano'
      ? [new Date(inicio.getFullYear(), 0, 1), new Date(fim.getFullYear() + 1, 0, 1)]
      : escala === 'mes'
        ? [new Date(inicio.getFullYear(), inicio.getMonth(), 1), new Date(fim.getFullYear(), fim.getMonth() + 2, 1)]
        : [new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() - 7), new Date(fim.getFullYear(), fim.getMonth(), fim.getDate() + 8)];
  const Tema = tema === 'escuro' ? WillowDark : Willow;
  if (!tasks.length) return <div className="vazio card">Nada com datas para exibir.</div>;

  return (
    <div className="gantt-wrap">
    <div className="segmentado gantt-escala" role="radiogroup" aria-label="Escala do Gantt">
      {ESCALAS.map(([e, r]) => (
        <button key={e} role="radio" aria-checked={escala === e} className={escala === e ? 'ativa' : ''} onClick={() => setEscala(e)}>
          {r}
        </button>
      ))}
    </div>
    <div className="gantt-box" style={{ height: altura }}>
      <Tema fonts={false}>
        <Gantt
          readonly
          tasks={tasks}
          taskTypes={taskTypes}
          links={links}
          cellHeight={34}
          columns={cols}
          key={escala}
          autoScale={false}
          start={ini}
          end={fimEscala}
          gridWidth={larguraGrade}
          cellWidth={cfg.largura}
          scaleHeight={30}
          lengthUnit={cfg.unidade}
          scales={cfg.escalas}
          markers={[{ start: deISO(hoje()), text: 'Hoje', css: 'hoje' }]}
          init={(api) => {
            api.on('select-task', (ev: { id: string | number }) => onAbrir?.(String(ev.id).replace(/__base$/, '')));
          }}
        />
      </Tema>
    </div>
    </div>
  );
}
