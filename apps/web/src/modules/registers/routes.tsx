import type { RouteObject } from 'react-router-dom';
import { IssuesPage } from './IssuesPage';
import { MeetingDetailPage } from './MeetingDetailPage';
import { MeetingsPage } from './MeetingsPage';
import { TasksPage } from './TasksPage';

export const projectRoutes: RouteObject[] = [
  { path: 'tasks', element: <TasksPage /> },
  { path: 'meetings', element: <MeetingsPage /> },
  { path: 'meetings/:id', element: <MeetingDetailPage /> },
  { path: 'issues', element: <IssuesPage /> },
];
export const orgRoutes: RouteObject[] = [];
