import { useMemo } from 'react';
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
}

interface Props {
  linhas: LinhaGantt[];
  colunas?: IColumnConfig[];
  altura?: number;
  larguraGrade?: number;
  onAbrir?: (id: string) => void;
}

/** Gantt somente leitura. Edição de datas fica nas tabelas (mais simples e auditável). */
export function GanttView({ linhas, colunas, altura = 560, larguraGrade = 440, onAbrir }: Props) {
  const { tasks, taskTypes, inicio, fim } = useMemo(() => {
    const comData = linhas.filter((l) => l.inicio && l.fim);
    const ids = new Set(comData.map((l) => l.id));
    const tasks: ITask[] = comData.map((l) => ({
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
    }));
    const datas = comData.flatMap((l) => [l.inicio!, l.fim!]).sort();
    const ini = datas[0] ? deISO(datas[0]) : new Date();
    const f = datas.length ? deISO(datas[datas.length - 1]) : new Date();
    const classes = [...new Set(comData.map((l) => l.classe).filter(Boolean))] as string[];
    const taskTypes = [
      { id: 'task', label: 'Tarefa' },
      { id: 'summary', label: 'Resumo' },
      { id: 'milestone', label: 'Marco' },
      ...classes.map((c) => ({ id: c, label: c })),
    ];
    return {
      tasks,
      taskTypes,
      inicio: new Date(ini.getFullYear(), ini.getMonth() - 1, 1),
      fim: new Date(f.getFullYear(), f.getMonth() + 2, 1),
    };
  }, [linhas]);

  const cols: IColumnConfig[] = colunas ?? [
    { id: 'text', header: 'Nome', width: larguraGrade - 184 },
    { id: 'start', header: 'Início', width: 92, align: 'center', template: (_v: unknown, t: ITask) => formatarData(t.$inicio) },
    { id: 'end', header: 'Fim', width: 92, align: 'center', template: (_v: unknown, t: ITask) => formatarData(t.$fim) },
  ];

  const { tema } = useTema();
  const Tema = tema === 'escuro' ? WillowDark : Willow;
  if (!tasks.length) return <div className="vazio card">Nada com datas para exibir.</div>;

  return (
    <div className="gantt-box" style={{ height: altura }}>
      <Tema fonts={false}>
        <Gantt
          readonly
          tasks={tasks}
          taskTypes={taskTypes}
          links={[]}
          columns={cols}
          start={inicio}
          end={fim}
          gridWidth={larguraGrade}
          cellWidth={34}
          cellHeight={34}
          scaleHeight={30}
          lengthUnit="week"
          scales={[
            { unit: 'month', step: 1, format: (d: Date) => `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` },
            { unit: 'week', step: 1, format: (d: Date) => String(d.getDate()) },
          ]}
          markers={[{ start: deISO(hoje()), text: 'Hoje', css: 'hoje' }]}
          init={(api) => {
            api.on('select-task', (ev: { id: string | number }) => onAbrir?.(String(ev.id)));
          }}
        />
      </Tema>
    </div>
  );
}
