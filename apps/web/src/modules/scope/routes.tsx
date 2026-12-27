import type { RouteObject } from 'react-router-dom';
import { ScopePage } from './ScopePage';

/** Routes relative to /p/:projectId */
export const projectRoutes: RouteObject[] = [{ path: 'scope', element: <ScopePage /> }];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
