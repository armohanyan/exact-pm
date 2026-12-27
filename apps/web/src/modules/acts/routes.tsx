import type { RouteObject } from 'react-router-dom';
import { ActDetailPage } from './ActDetail';
import { ActsPage } from './ActsPage';

/** Routes relative to /p/:projectId */
export const projectRoutes: RouteObject[] = [
  { path: 'execution/acts', element: <ActsPage /> },
  { path: 'execution/acts/:actId', element: <ActDetailPage /> },
];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
