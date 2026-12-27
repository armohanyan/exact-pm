import type { RouteObject } from 'react-router-dom';
import { Placeholder } from '@/pages/Placeholder';

export const projectRoutes: RouteObject[] = [
  { path: 'tasks', element: <Placeholder title="menu.tasks" /> },
  { path: 'meetings', element: <Placeholder title="menu.meetings" /> },
  { path: 'issues', element: <Placeholder title="menu.issues" /> },
];
export const orgRoutes: RouteObject[] = [];
