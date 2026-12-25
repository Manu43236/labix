import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, unwrap } from '../../lib/api';
import { rupees } from '../../lib/fmt';
import type { Dashboard } from '../../domain/types';
import { useAuth } from '../../auth/AuthContext';
import { StatCard } from '../../components/ui/StatCard';
import { Loader } from '../../components/ui/Loader';
import { CameForTestModal } from '../invoices/CameForTestModal';

const BILLING_ROLES = ['ADMIN', 'MANAGER', 'RECEPTIONIST'];

const PIPELINE_ORDER = ['PENDING', 'COLLECTED', 'RECEIVED', 'IN_PROGRESS', 'RESULTED', 'VERIFIED'] as const;
const PIPELINE_COLORS: Record<string, string> = {
  PENDING: '#94a3b8',
  COLLECTED: '#38b2c9',
  RECEIVED: '#38b2c9',
  IN_PROGRESS: '#d08700',
  RESULTED: '#0f766e',
  VERIFIED: '#16a34a',
};

export function TenantDashboard() {
  const { user } = useAuth();
  const [showCameForTest, setShowCameForTest] = useState(false);
  const canBill = BILLING_ROLES.includes(user?.role ?? '');
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => unwrap<Dashboard>(api.get('/analytics/dashboard')),
  });

  if (isLoading || !data) return <Loader full />;

  const trend = data.revenueTrend.map((d) => ({
    date: new Date(d.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    amount: d.amount / 100,
  }));
  const pipeline = PIPELINE_ORDER.map((k) => ({ name: k.replace('_', ' '), key: k, value: data.pipeline[k] }));

  const firstName = (user?.name ?? '').split(' ')[0] || 'there';
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <>
      <div className="lx-hero">
        <div className="lx-hero-text">
          <p className="lx-hero-eyebrow">{user?.tenantName ?? 'Dashboard'} · {today}</p>
          <h1 className="lx-hero-title">Welcome back, {firstName}</h1>
          <p className="lx-hero-sub">Here's how your lab is doing today.</p>
        </div>
        {canBill && (
          <button type="button" className="btn lx-btn-cta lx-hero-cta" onClick={() => setShowCameForTest(true)}>
            <i className="bi bi-clipboard2-pulse" />
            <span className="cta-label">
              Came for Test
              <small>Register &amp; bill a walk-in</small>
            </span>
          </button>
        )}
      </div>
      {canBill && <CameForTestModal show={showCameForTest} onClose={() => setShowCameForTest(false)} />}

      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <StatCard label="Collected Today" value={rupees(data.kpis.todayCollected)} icon="bi-cash-coin" accent="var(--lx-green)" />
        </div>
        <div className="col-6 col-lg-3">
          <StatCard label="Outstanding" value={rupees(data.kpis.outstanding)} icon="bi-hourglass-split" accent="var(--lx-warning)" />
        </div>
        <div className="col-6 col-lg-3">
          <StatCard label="Patients" value={data.kpis.patients} icon="bi-people" accent="var(--lx-cyan)" />
        </div>
        <div className="col-6 col-lg-3">
          <StatCard label="Invoices" value={data.kpis.invoices} icon="bi-receipt" accent="var(--lx-teal)" />
        </div>
      </div>

      <div className="row g-3">
        <div className="col-12 col-lg-7">
          <div className="lx-card lx-card-pad h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <strong style={{ color: 'var(--lx-navy)' }}>Revenue — last 14 days</strong>
              <span className="lx-badge lx-badge-teal">Collected {rupees(data.kpis.collected)}</span>
            </div>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={trend} margin={{ left: -18, right: 6, top: 6 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0f766e" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#0f766e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f4" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64788a' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64788a' }} tickLine={false} axisLine={false} width={48} />
                <Tooltip
                  formatter={(v: number) => [`₹${v.toLocaleString('en-IN')}`, 'Collected']}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e3e9ec', fontSize: 13 }}
                />
                <Area type="monotone" dataKey="amount" stroke="#0f766e" strokeWidth={2.5} fill="url(#rev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="col-12 col-lg-5">
          <div className="lx-card lx-card-pad h-100">
            <strong style={{ color: 'var(--lx-navy)' }}>Sample Pipeline</strong>
            <p className="lx-page-sub mb-3">Tests by workflow stage</p>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={pipeline} margin={{ left: -18, right: 6, top: 6 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f4" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64788a' }} tickLine={false} axisLine={false} interval={0} angle={-18} textAnchor="end" height={48} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64788a' }} tickLine={false} axisLine={false} width={28} />
                <Tooltip cursor={{ fill: '#f4f7f8' }} contentStyle={{ borderRadius: 10, border: '1px solid #e3e9ec', fontSize: 13 }} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {pipeline.map((p) => (
                    <Cell key={p.key} fill={PIPELINE_COLORS[p.key]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </>
  );
}
