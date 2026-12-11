import { lazy, Suspense, type ComponentProps } from 'react';
import { Carregando } from './componentes';

// O Gantt é a parte mais pesada; só carrega quando alguém abre a visão.
const GanttView = lazy(() => import('./GanttView').then((m) => ({ default: m.GanttView })));

export function Gantt(props: ComponentProps<typeof GanttView>) {
  return (
    <Suspense fallback={<Carregando />}>
      <GanttView {...props} />
    </Suspense>
  );
}
