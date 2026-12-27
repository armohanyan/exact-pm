import type { RouteObject } from 'react-router-dom';
import { Gate } from '@/components/Gate';
import { GovernancePage } from './GovernancePage';

/** Routes relative to /p/:projectId. Module/feature checks are done per tab (drawings are open to site staff, Վ-7). */
export const projectRoutes: RouteObject[] = [
  {
    path: 'governance/*',
    element: (
      <Gate>
        <GovernancePage />
      </Gate>
    ),
  },
];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
