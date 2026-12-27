import type { RouteObject } from 'react-router-dom';
import { ChecklistFillPage } from './ChecklistFillPage';
import { ChecklistsPage } from './ChecklistsPage';
import { TemplatesPage } from './TemplatesPage';

/** Routes relative to /p/:projectId */
export const projectRoutes: RouteObject[] = [
  { path: 'execution/checklists', element: <ChecklistsPage /> },
  { path: 'execution/checklists/:id', element: <ChecklistFillPage /> },
];
/** Routes at organization level (outside a project). */
export const orgRoutes: RouteObject[] = [{ path: 'checklist-templates', element: <TemplatesPage /> }];
