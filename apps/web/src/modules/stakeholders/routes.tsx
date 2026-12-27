import type { RouteObject } from 'react-router-dom';
import { Gate } from '@/components/Gate';
import { StakeholdersPage } from './StakeholdersPage';

/** Routes relative to /p/:projectId */
export const projectRoutes: RouteObject[] = [
  {
    path: 'stakeholders',
    element: (
      <Gate module="stakeholders" feature="stakeholders">
        <StakeholdersPage />
      </Gate>
    ),
  },
];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
