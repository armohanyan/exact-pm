import type { RouteObject } from 'react-router-dom';
import { FinancePage } from './FinancePage';

/** Routes relative to /p/:projectId — tabs: finance/estimate, finance/contracts, finance/payments, finance/cashflow */
export const projectRoutes: RouteObject[] = [{ path: 'finance/*', element: <FinancePage /> }];
/** Routes at organization level (outside a project), if any. */
export const orgRoutes: RouteObject[] = [];
