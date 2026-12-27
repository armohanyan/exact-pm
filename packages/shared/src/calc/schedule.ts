import { addDays, diffDays } from './calendar';

export interface SchedBar {
  id: string;
  start: string | null;
  finish: string | null;
}
export interface Dep {
  fromId: string; // predecessor
  toId: string; // successor (finish-to-start)
  lagDays?: number;
}

/** Detects whether adding from→to creates a cycle. */
export function wouldCycle(deps: Dep[], fromId: string, toId: string): boolean {
  if (fromId === toId) return true;
  const out = new Map<string, string[]>();
  for (const d of deps) out.set(d.fromId, [...(out.get(d.fromId) ?? []), d.toId]);
  const stack = [toId];
  const seen = new Set<string>();
  while (stack.length) {
    const n = stack.pop()!;
    if (n === fromId) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...(out.get(n) ?? []));
  }
  return false;
}

/**
 * Critical path (Ժ-6). Dependencies are optional; bars keep their own dates (Ժ-2: the user enters start & finish),
 * so we compute total float from the entered dates and links: float = latest allowed finish − finish.
 * Bars with zero (or negative) float on a chain reaching the project finish are critical.
 */
export function criticalPath(bars: SchedBar[], deps: Dep[]) {
  const dated = bars.filter((b) => b.start && b.finish) as { id: string; start: string; finish: string }[];
  const byId = new Map(dated.map((b) => [b.id, b]));
  if (dated.length === 0 || deps.length === 0) return { critical: new Set<string>(), float: new Map<string, number>(), projectFinish: null as string | null };
  const projectFinish = dated.reduce((m, b) => (b.finish > m ? b.finish : m), dated[0].finish);
  const succ = new Map<string, Dep[]>();
  for (const d of deps) if (byId.has(d.fromId) && byId.has(d.toId)) succ.set(d.fromId, [...(succ.get(d.fromId) ?? []), d]);
  const lateFinish = new Map<string, string>();
  const visiting = new Set<string>();
  const lf = (id: string): string => {
    if (lateFinish.has(id)) return lateFinish.get(id)!;
    if (visiting.has(id)) return projectFinish; // defensive — cycles are rejected at input
    visiting.add(id);
    let v = projectFinish;
    for (const d of succ.get(id) ?? []) {
      const s = byId.get(d.toId)!;
      const succLateStart = addDays(lf(d.toId), -diffDays(s.finish, s.start));
      const cand = addDays(succLateStart, -1 - (d.lagDays ?? 0));
      if (cand < v) v = cand;
    }
    visiting.delete(id);
    lateFinish.set(id, v);
    return v;
  };
  const float = new Map<string, number>();
  const linked = new Set(deps.flatMap((d) => [d.fromId, d.toId]));
  const critical = new Set<string>();
  for (const b of dated) {
    const f = diffDays(lf(b.id), b.finish);
    float.set(b.id, f);
    if (f <= 0 && (linked.has(b.id) || b.finish === projectFinish)) critical.add(b.id);
  }
  return { critical, float, projectFinish };
}

/** Checks that a successor does not start before its predecessor finishes. Returns violated links. */
export function linkViolations(bars: SchedBar[], deps: Dep[]) {
  const byId = new Map(bars.map((b) => [b.id, b]));
  return deps.filter((d) => {
    const a = byId.get(d.fromId);
    const b = byId.get(d.toId);
    return a?.finish && b?.start && b.start <= addDays(a.finish, d.lagDays ?? 0);
  });
}
