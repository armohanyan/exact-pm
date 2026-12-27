/**
 * Risk helpers (Ռս-1 … Ռս-5): impact level for the 5×5 heat map, risk reserve (money and days), top risks for the
 * portfolio screen, and AI suggestions (Claude when ANTHROPIC_API_KEY is set, otherwise the built-in library).
 */
import Anthropic from '@anthropic-ai/sdk';
import { and, eq, inArray } from 'drizzle-orm';
import { round2 } from '@exact/shared';
import { db } from '../db/client';
import { projects, risks, users, workPackages } from '../db/schema';
import { env } from '../env';
import type { ProjectRow } from './access';
import { matchLibrary } from './riskLibrary';

export type RiskRow = typeof risks.$inferSelect;
export const ACTIVE_RISK_STATUSES = ['open', 'mitigating'];

/** 1..5 impact level from money and days (the higher of the two scales). */
export function impactLevel(money: number, days: number): number {
  const m = money <= 0 ? 1 : money < 2_000_000 ? 1 : money < 10_000_000 ? 2 : money < 30_000_000 ? 3 : money < 80_000_000 ? 4 : 5;
  const d = days <= 0 ? 1 : days < 5 ? 1 : days < 10 ? 2 : days < 20 ? 3 : days < 40 ? 4 : 5;
  return Math.max(m, d);
}

export const riskScore = (r: Pick<RiskRow, 'probability' | 'impactMoney' | 'impactDays'>) => r.probability * impactLevel(Number(r.impactMoney), r.impactDays);

/** Ռս-4 → Finance & Schedule: reserve = Σ probability/5 × impact over active risks. */
export function riskReserve(rows: Pick<RiskRow, 'probability' | 'impactMoney' | 'impactDays' | 'status'>[]) {
  const act = rows.filter((r) => ACTIVE_RISK_STATUSES.includes(r.status));
  return {
    money: round2(act.reduce((a, r) => a + (r.probability / 5) * Number(r.impactMoney), 0)),
    days: Math.round(act.reduce((a, r) => a + (r.probability / 5) * r.impactDays, 0)),
    count: act.length,
  };
}

/** Top-n active risks by score (probability × impact level), then exposure — for the portfolio screen. */
export async function topRisks(projectId: string, n = 5) {
  const rows = await db
    .select({ risk: risks, ownerName: users.name })
    .from(risks)
    .leftJoin(users, eq(users.id, risks.ownerId))
    .where(and(eq(risks.projectId, projectId), inArray(risks.status, ACTIVE_RISK_STATUSES)));
  return rows
    .map((r) => ({ ...r.risk, ownerName: r.ownerName, impactLevel: impactLevel(Number(r.risk.impactMoney), r.risk.impactDays), score: riskScore(r.risk), exposure: round2((r.risk.probability / 5) * Number(r.risk.impactMoney)) }))
    .sort((a, b) => b.score - a.score || b.exposure - a.exposure)
    .slice(0, n);
}

export interface RiskSuggestion {
  title: string;
  description: string;
  category: string;
  probability: number;
  impactMoney: number;
  impactDays: number;
  responseType: 'avoid' | 'mitigate' | 'transfer' | 'accept';
  response: string;
}

const suggestionSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['risks'],
  properties: {
    risks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'description', 'category', 'probability', 'impactMoney', 'impactDays', 'responseType', 'response'],
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          category: { type: 'string' },
          probability: { type: 'integer' },
          impactMoney: { type: 'number' },
          impactDays: { type: 'integer' },
          responseType: { type: 'string', enum: ['avoid', 'mitigate', 'transfer', 'accept'] },
          response: { type: 'string' },
        },
      },
    },
  },
} as const;

/** Ռս-2: ask Claude for risks matching the project kind, building type, region and packages. */
async function suggestWithClaude(p: ProjectRow, packages: string[], budget: number, existing: string[]): Promise<RiskSuggestion[]> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const prompt = [
    'You are a construction risk manager in Armenia. Suggest 6-8 specific risks for this project that are not already in the register.',
    `Project kind: ${p.kind}`,
    `Building type: ${p.buildingType ?? '-'}`,
    `Region: ${p.region ?? '-'}; address: ${p.address ?? '-'}`,
    `Planned: ${p.plannedStart} … ${p.plannedFinish}; currency ${p.currency}; approximate contract budget ${Math.round(budget)} ${p.currency}`,
    `Work packages: ${packages.join('; ')}`,
    `Already in the register: ${existing.join('; ') || 'none'}`,
    'Write title, description and response in Armenian. probability is 1-5; impactMoney is in the project currency; impactDays is the schedule delay in calendar days.',
  ].join('\n');
  const res = await client.messages.create({
    model: env.ANTHROPIC_MODEL,
    max_tokens: 8000,
    messages: [{ role: 'user', content: prompt }],
    output_config: { format: { type: 'json_schema', schema: suggestionSchema as unknown as Record<string, unknown> } },
  });
  if (res.stop_reason === 'refusal') throw new Error('refusal');
  const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const parsed = JSON.parse(text) as { risks: RiskSuggestion[] };
  return parsed.risks.map((r) => ({ ...r, probability: Math.min(5, Math.max(1, Math.round(r.probability))), impactMoney: Math.max(0, r.impactMoney), impactDays: Math.max(0, Math.round(r.impactDays)) }));
}

/**
 * Ռս-2/Ռս-3: produce suggestions — Claude if configured (falls back to the library on any error), else the rules library.
 * The caller stores them as `proposed`; they enter the register only after a human approves.
 */
export async function suggestRisks(projectId: string, budget: number, existingTitles: string[]): Promise<{ source: 'ai' | 'rules'; items: RiskSuggestion[] }> {
  const [p] = await db.select().from(projects).where(eq(projects.id, projectId));
  const pk = await db.select({ code: workPackages.code, name: workPackages.name }).from(workPackages).where(eq(workPackages.projectId, projectId));
  const packages = pk.map((x) => `${x.code} ${x.name}`);
  if (env.ANTHROPIC_API_KEY) {
    try {
      return { source: 'ai', items: await suggestWithClaude(p, packages, budget, existingTitles) };
    } catch {
      /* fall through to the library */
    }
  }
  const text = [p.kind, p.buildingType, p.region, p.address, p.description, p.name, p.currency, ...packages].filter(Boolean).join(' ');
  const base = budget > 0 ? budget : 500_000_000;
  const items = matchLibrary(text, 12).map((r) => ({
    title: r.title,
    description: r.description,
    category: r.category,
    probability: r.probability,
    impactMoney: Math.round((base * r.impactPct) / 10000) * 10000,
    impactDays: r.impactDays,
    responseType: r.responseType,
    response: r.response,
  }));
  return { source: 'rules', items };
}
