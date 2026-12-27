import type { RouteObject } from 'react-router-dom';
import { Placeholder } from '@/pages/Placeholder';

export const projectRoutes: RouteObject[] = [];
/** Organization-wide norm base (Մ-7, Ֆ-1) at /norm-base */
export const orgRoutes: RouteObject[] = [{ path: 'norm-base', element: <Placeholder title="menu.normBase" /> }];
