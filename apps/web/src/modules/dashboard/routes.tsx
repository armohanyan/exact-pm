import type { RouteObject } from 'react-router-dom';
import { DashboardPage } from './DashboardPage';

export const projectRoutes: RouteObject[] = [{ index: true, element: <DashboardPage /> }];
export const orgRoutes: RouteObject[] = [];
