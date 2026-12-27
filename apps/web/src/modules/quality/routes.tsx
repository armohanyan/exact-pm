import type { RouteObject } from 'react-router-dom';
import { Placeholder } from '@/pages/Placeholder';

/** Routes relative to /p/:projectId */
export const projectRoutes: RouteObject[] = [{ path: 'execution/checklists', element: <Placeholder title="menu.checklists" /> }];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
