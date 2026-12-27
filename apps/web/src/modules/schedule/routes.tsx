import type { RouteObject } from 'react-router-dom';
import { Gate } from '@/components/Gate';
import { SchedulePage } from './SchedulePage';

/** Routes relative to /p/:projectId */
export const projectRoutes: RouteObject[] = [
  {
    path: 'schedule',
    element: (
      <Gate module="schedule">
        <SchedulePage />
      </Gate>
    ),
  },
];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
