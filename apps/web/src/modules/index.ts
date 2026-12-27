/** Module registry: every module contributes routes and an i18n namespace. */
import type { RouteObject } from 'react-router-dom';
import * as dashboard from './dashboard/routes';
import * as scope from './scope/routes';
import * as finance from './finance/routes';
import * as acts from './acts/routes';
import * as normbase from './normbase/routes';
import * as schedule from './schedule/routes';
import * as resources from './resources/routes';
import * as dailylog from './dailylog/routes';
import * as quality from './quality/routes';
import * as registers from './registers/routes';
import * as governance from './governance/routes';
import * as risks from './risks/routes';
import * as stakeholders from './stakeholders/routes';
import * as settings from './settings/routes';
import dashboardI18n from './dashboard/i18n';
import scopeI18n from './scope/i18n';
import financeI18n from './finance/i18n';
import actsI18n from './acts/i18n';
import normbaseI18n from './normbase/i18n';
import scheduleI18n from './schedule/i18n';
import resourcesI18n from './resources/i18n';
import dailylogI18n from './dailylog/i18n';
import qualityI18n from './quality/i18n';
import registersI18n from './registers/i18n';
import governanceI18n from './governance/i18n';
import risksI18n from './risks/i18n';
import stakeholdersI18n from './stakeholders/i18n';
import settingsI18n from './settings/i18n';

const all = [dashboard, scope, finance, acts, normbase, schedule, resources, dailylog, quality, registers, governance, risks, stakeholders, settings];
export const projectRoutes: RouteObject[] = all.flatMap((m) => m.projectRoutes);
export const orgRoutes: RouteObject[] = all.flatMap((m) => m.orgRoutes);

export const moduleI18n: Record<string, { hy: object; ru: object; en: object }> = {
  dashboard: dashboardI18n,
  scope: scopeI18n,
  finance: financeI18n,
  acts: actsI18n,
  normbase: normbaseI18n,
  schedule: scheduleI18n,
  resources: resourcesI18n,
  dailylog: dailylogI18n,
  quality: qualityI18n,
  registers: registersI18n,
  governance: governanceI18n,
  risks: risksI18n,
  stakeholders: stakeholdersI18n,
  settings: settingsI18n,
};
