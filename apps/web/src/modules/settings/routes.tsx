import type { RouteObject } from 'react-router-dom';
import { SettingsPage } from './SettingsPage';

export const projectRoutes: RouteObject[] = [{ path: 'settings', element: <SettingsPage /> }];
export const orgRoutes: RouteObject[] = [];
