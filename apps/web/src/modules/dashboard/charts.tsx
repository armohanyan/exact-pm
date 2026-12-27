import { useTranslation } from 'react-i18next';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtMoney, fmtMonth } from '@/lib/format';

export interface CurvePoint {
  month: string;
  pv: number;
  ev: number | null;
  ac: number | null;
}

const axisMoney = (currency: string) => (v: number) => fmtMoney(v, currency, { compact: true }).replace(/\s[֏$€₽]$/, '');

export function SCurve({ data, currency, dataMonth }: { data: CurvePoint[]; currency: string; dataMonth?: string }) {
  const { t } = useTranslation('dashboard');
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="month" tickFormatter={fmtMonth} tick={{ fontSize: 11 }} minTickGap={24} />
        <YAxis tickFormatter={axisMoney(currency)} tick={{ fontSize: 11 }} width={56} />
        <Tooltip formatter={(v) => fmtMoney(Number(v), currency)} labelFormatter={(l) => fmtMonth(String(l))} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="pv" name={t('pv')} stroke="#94a3b8" strokeWidth={2} dot={false} strokeDasharray="5 4" />
        <Line type="monotone" dataKey="ev" name={t('ev')} stroke="#2549ea" strokeWidth={2.5} dot={false} connectNulls={false} />
        <Line type="monotone" dataKey="ac" name={t('ac')} stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls={false} />
        {dataMonth && null}
      </LineChart>
    </ResponsiveContainer>
  );
}

export interface CashRow {
  month: string;
  plannedIn: number;
  plannedOut: number;
  actualIn: number;
  actualOut: number;
  plannedCum: number;
  actualCum: number;
}

export function CashChart({ rows, currency }: { rows: CashRow[]; currency: string }) {
  const { t } = useTranslation('dashboard');
  const data = rows.map((r) => ({ ...r, plannedOutNeg: -r.plannedOut, actualOutNeg: -r.actualOut }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} stackOffset="sign">
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="month" tickFormatter={fmtMonth} tick={{ fontSize: 11 }} minTickGap={24} />
        <YAxis tickFormatter={axisMoney(currency)} tick={{ fontSize: 11 }} width={56} />
        <Tooltip formatter={(v) => fmtMoney(Math.abs(Number(v)), currency)} labelFormatter={(l) => fmtMonth(String(l))} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="plannedIn" name={`${t('inflow')} (${t('planned')})`} fill="#a7f3d0" />
        <Bar dataKey="plannedOutNeg" name={`${t('outflow')} (${t('planned')})`} fill="#fecdd3" />
        <Bar dataKey="actualIn" name={`${t('inflow')} (${t('actual')})`} fill="#10b981" />
        <Bar dataKey="actualOutNeg" name={`${t('outflow')} (${t('actual')})`} fill="#f43f5e" />
        <Line type="monotone" dataKey="plannedCum" name={`Σ ${t('planned')}`} stroke="#64748b" dot={false} strokeDasharray="4 3" />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
