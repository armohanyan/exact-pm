import type { RouteObject } from 'react-router-dom';
import { Gate } from '@/components/Gate';
import { DailyLogPage } from './DailyLogPage';

/** Routes relative to /p/:projectId */
export const projectRoutes: RouteObject[] = [
  {
    path: 'execution/daily-log',
    element: (
      <Gate module="execution" feature="actuals">
        <DailyLogPage />
      </Gate>
    ),
  },
];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
