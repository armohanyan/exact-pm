import type { RouteObject } from 'react-router-dom';
import { Gate } from '@/components/Gate';
import { RisksPage } from './RisksPage';

/** Routes relative to /p/:projectId */
export const projectRoutes: RouteObject[] = [
  {
    path: 'risks',
    element: (
      <Gate module="risks" feature="risks">
        <RisksPage />
      </Gate>
    ),
  },
];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
