import type { RouteObject } from 'react-router-dom';
import { Gate } from '@/components/Gate';
import { ResourcesPage } from './ResourcesPage';

/** Routes relative to /p/:projectId — tabs: resources/demand | purchasing | warehouse (alias stock) | invoices */
export const projectRoutes: RouteObject[] = [
  {
    path: 'resources/*',
    element: (
      <Gate module="resources">
        <ResourcesPage />
      </Gate>
    ),
  },
];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
