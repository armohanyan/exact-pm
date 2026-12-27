import { createContext, useContext, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import type { Approval, Feature, Module, Role, Side } from '@exact/shared';
import { useApi } from '@/lib/hooks';
import { ErrorBox, Loading } from '@/components/ui';

export interface ProjectSettings {
  materialFactor: number;
  overheadPct: number;
  profitPct: number;
  contingencyPct: number;
  vatPct: number;
  paymentDelayDays: number;
  retentionPct: number;
  advanceRecoveryPct: number;
  varianceThresholdPct: number;
  autoWriteOff: boolean;
  workdays: number[];
  holidays: string[];
}
export interface Project {
  id: string;
  orgId: string;
  programId: string | null;
  code: string;
  name: string;
  kind: 'construction' | 'development';
  buildingType: string | null;
  address: string | null;
  region: string | null;
  description: string | null;
  currency: string;
  plannedStart: string;
  plannedFinish: string;
  statusDate: string | null;
  status: string;
  settings: ProjectSettings;
}
export interface Access {
  roles: Role[];
  side: Side;
  partyId: string | null;
  approvals: Approval[];
  prices: { contract: boolean; cost: boolean };
  modules: Record<Module, 'none' | 'view' | 'edit'>;
  features: Record<Feature, boolean>;
}
export interface ProjectInfo {
  project: Project;
  org: { id: string; name: string; plan: number };
  access: Access;
}

export interface ProjectCtx extends ProjectInfo {
  /** API path prefix for this project: `/projects/<id>` */
  base: string;
  can: (m: Module, level?: 'view' | 'edit') => boolean;
  has: (f: Feature) => boolean;
  canApprove: (a: Approval) => boolean;
  /** The data date used by computations (status date or today). */
  dataDate: string;
}

const Ctx = createContext<ProjectCtx | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const { projectId } = useParams();
  const q = useApi<ProjectInfo>(projectId ? `/projects/${projectId}` : null);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <div className="p-6"><ErrorBox error={q.error} /></div>;
  const info = q.data;
  const value: ProjectCtx = {
    ...info,
    base: `/projects/${info.project.id}`,
    can: (m, level = 'view') => (level === 'edit' ? info.access.modules[m] === 'edit' : info.access.modules[m] !== 'none'),
    has: (f) => !!info.access.features[f],
    canApprove: (a) => info.access.approvals.includes(a),
    dataDate: info.project.statusDate ?? new Date().toISOString().slice(0, 10),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProject(): ProjectCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useProject outside ProjectProvider');
  return c;
}
