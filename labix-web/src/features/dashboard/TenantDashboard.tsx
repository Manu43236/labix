import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, unwrap } from '../../lib/api';
import { rupees } from '../../lib/fmt';
import type { Dashboard, DashboardCard, InvoiceStatus, Role, WorkflowStatus } from '../../domain/types';
import { useAuth } from '../../auth/AuthContext';
import { navForRole } from '../../components/layout/nav';
import { StatCard } from '../../components/ui/StatCard';
import { Loader } from '../../components/ui/Loader';
import { EmptyState } from '../../components/ui/EmptyState';
import { CameForTestModal } from '../invoices/CameForTestModal';

const BILLING_ROLES: Role[] = ['ADMIN', 'MANAGER', 'RECEPTIONIST'];

// Workflow stages as kanban columns — short labels, no rotation, no overlap.
const PIPELINE: Array<{ key: WorkflowStatus; label: string; color: string }> = [
  { key: 'PENDING', label: 'Pending', color: '#94a3b8' },
  { key: 'COLLECTED', label: 'Collected', color: '#38b2c9' },
  { key: 'RECEIVED', label: 'Received', color: '#0ea5b7' },
  { key: 'IN_PROGRESS', label: 'In Progress', color: '#d08700' },
  { key: 'RESULTED', label: 'Resulted', color: '#0f766e' },
  { key: 'VERIFIED', label: 'Verified', color: '#16a34a' },
];

const INVOICE_STATUS: Array<{ key: InvoiceStatus; label: string; badge: string }> = [
  { key: 'PAID', label: 'Paid', badge: 'lx-badge-success' },
  { key: 'PARTIAL', label: 'Partial', badge: 'lx-badge-info' },
  { key: 'UNPAID', label: 'Unpaid', badge: 'lx-badge-warning' },
  { key: 'CANCELLED', label: 'Cancelled', badge: 'lx-badge-muted' },
];

// App-launcher tiles. Only those whose route the role can reach are shown.
type Tile = { to: string; label: string; icon: string; accent: string; hint: (d: Dashboard) => string };
const TILES: Tile[] = [
  { to: '/patients', label: 'Patients', icon: 'bi-people', accent: 'var(--lx-cyan)', hint: (d) => `${d.kpis?.patients ?? 0} registered` },
  { to: '/invoices', label: 'Invoices', icon: 'bi-receipt', accent: 'var(--lx-indigo)', hint: (d) => `${d.kpis?.invoices ?? 0} total` },
  { to: '/lab-work', label: 'Lab Work', icon: 'bi-diagram-3', accent: 'var(--lx-teal)', hint: (d) => `${d.pipeline.PENDING} to collect · ${d.pipeline.RESULTED} to verify` },
  { to: '/catalog', label: 'Catalog', icon: 'bi-list-check', accent: 'var(--lx-teal)', hint: () => 'Manage tests' },
  { to: '/staff', label: 'Staff', icon: 'bi-person-badge', accent: 'var(--lx-cyan)', hint: () => 'Team & roles' },
];

type Activity = { icon: string; color: string; body: React.ReactNode; time: string };

function buildActivity(d: Dashboard): Activity[] {
  const items: Activity[] = [];
  const kpis = d.kpis;
  if (kpis && kpis.todayInvoices > 0)
    items.push({
      icon: 'bi-receipt',
      color: 'var(--lx-indigo)',
      body: <><strong>{kpis.todayInvoices}</strong> invoice{kpis.todayInvoices > 1 ? 's' : ''} registered</>,
      time: `${rupees(kpis.todayCollected)} collected today`,
    });
  if (d.pipeline.PENDING > 0)
    items.push({ icon: 'bi-droplet-half', color: 'var(--lx-cyan)', body: <><strong>{d.pipeline.PENDING}</strong> sample{d.pipeline.PENDING > 1 ? 's' : ''} awaiting collection</>, time: 'Collection queue' });
  if (d.pipeline.RESULTED > 0)
    items.push({ icon: 'bi-clipboard-pulse', color: 'var(--lx-warning)', body: <><strong>{d.pipeline.RESULTED}</strong> result{d.pipeline.RESULTED > 1 ? 's' : ''} awaiting verification</>, time: 'Pathologist review' });
  if (d.pipeline.VERIFIED > 0)
    items.push({ icon: 'bi-patch-check', color: 'var(--lx-success)', body: <><strong>{d.pipeline.VERIFIED}</strong> test{d.pipeline.VERIFIED > 1 ? 's' : ''} verified</>, time: 'Ready to report' });
  if (d.invoiceStatus && d.invoiceStatus.UNPAID > 0)
    items.push({ icon: 'bi-hourglass-split', color: 'var(--lx-warning)', body: <><strong>{d.invoiceStatus.UNPAID}</strong> unpaid invoice{d.invoiceStatus.UNPAID > 1 ? 's' : ''}</>, time: `${rupees(kpis?.outstanding ?? 0)} outstanding` });
  return items;
}

// Compact, finance-free dashboard for Receptionist / Collector / Technician /
// Pathologist — role-specific operational counts plus the sample pipeline. No
// revenue is shown (and none is sent by the API for these roles).
function RoleDashboard({ data }: { data: Dashboard }) {
  const { user } = useAuth();
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const pipeline = PIPELINE.map((p) => ({ ...p, value: data.pipeline[p.key] ?? 0 }));
  const accents = ['var(--lx-teal)', 'var(--lx-cyan)', 'var(--lx-warning)', 'var(--lx-indigo)'];
  return (
    <>
      <div className="lx-ctrl">
        <div>
          <p className="lx-ctrl-crumb"><i className="bi bi-grid-1x2" /> {user?.tenantName ?? 'LABIX'} <i className="bi bi-chevron-right" /> Dashboard</p>
          <h1 className="lx-ctrl-title">Dashboard</h1>
          <p className="lx-ctrl-sub">{today}</p>
        </div>
      </div>
      <div className="row g-3">
        {data.cards.map((c: DashboardCard, i) => (
          <div key={c.key} className="col-6 col-lg-3">
            <StatCard label={c.label} value={c.money ? rupees(c.value) : c.value} accent={accents[i % accents.length]} icon="bi-clipboard-data" />
          </div>
        ))}
      </div>
      <div className="lx-card lx-card-pad">
        <div className="lx-chart-head">
          <div>
            <h3 className="lx-chart-title">Sample pipeline</h3>
            <p className="lx-chart-sub">Tests by workflow stage</p>
          </div>
          <span className="lx-badge lx-badge-muted">{pipeline.reduce((s, p) => s + p.value, 0)} tests</span>
        </div>
        <div className="lx-kanban">
          {pipeline.map((p) => (
            <div key={p.key} className="lx-kan-col">
              <div className="lx-kan-bar" style={{ ['--lx-kan' as string]: p.color } as React.CSSProperties} />
              <div className="lx-kan-head">
                <span className="lx-kan-name">{p.label}</span>
                <span className="lx-kan-count">{p.value}</span>
              </div>
              {p.value > 0 ? <div className="lx-kan-card">{p.value} sample{p.value > 1 ? 's' : ''}</div> : <div className="lx-kan-empty">No samples</div>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function TenantDashboard() {
  const { user } = useAuth();
  const [showCameForTest, setShowCameForTest] = useState(false);
  const canBill = BILLING_ROLES.includes((user?.role ?? '') as Role);
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => unwrap<Dashboard>(api.get('/analytics/dashboard')),
  });

  if (isLoading || !data) return <Loader full />;

  // Non-finance roles get a compact, revenue-free dashboard.
  if (!data.finance) return <RoleDashboard data={data} />;

  const kpis = data.kpis!;
  const invoiceStatus = data.invoiceStatus ?? ({} as Record<InvoiceStatus, number>);
  const revenueTrend = data.revenueTrend ?? [];

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const reachable = new Set(navForRole((user?.role ?? 'RECEPTIONIST') as Role).map((n) => n.to));
  const tiles = TILES.filter((t) => reachable.has(t.to));

  const pipeline = PIPELINE.map((p) => ({ ...p, value: data.pipeline[p.key] ?? 0 }));
  const revMax = Math.max(1, ...revenueTrend.map((d) => d.amount));
  const revTotal = revenueTrend.reduce((sum, d) => sum + d.amount, 0);
  const activity = buildActivity(data);

  return (
    <>
      {/* Control panel */}
      <div className="lx-ctrl">
        <div>
          <p className="lx-ctrl-crumb">
            <i className="bi bi-grid-1x2" /> {user?.tenantName ?? 'LABIX'} <i className="bi bi-chevron-right" /> Dashboard
          </p>
          <h1 className="lx-ctrl-title">Dashboard</h1>
          <p className="lx-ctrl-sub">{today}</p>
        </div>
        {canBill && (
          <div className="lx-ctrl-actions">
            <button type="button" className="btn lx-btn-cta lx-ctrl-cta" onClick={() => setShowCameForTest(true)}>
              <i className="bi bi-clipboard2-pulse" /> Came for Test
            </button>
          </div>
        )}
      </div>
      {canBill && <CameForTestModal show={showCameForTest} onClose={() => setShowCameForTest(false)} />}

      {/* KPI row — compact, equal height, single-line labels */}
      <div className="row g-3">
        <div className="col-6 col-lg-3">
          <StatCard label="Collected" value={rupees(kpis.todayCollected)} caption="Today" icon="bi-cash-coin" accent="var(--lx-green)" />
        </div>
        <div className="col-6 col-lg-3">
          <StatCard label="Outstanding" value={rupees(kpis.outstanding)} caption="Unpaid balance" icon="bi-hourglass-split" accent="var(--lx-warning)" />
        </div>
        <div className="col-6 col-lg-3">
          <StatCard label="Patients" value={kpis.patients} caption="Registered" icon="bi-people" accent="var(--lx-cyan)" />
        </div>
        <div className="col-6 col-lg-3">
          <StatCard label="Invoices" value={kpis.invoices} caption="All time" icon="bi-receipt" accent="var(--lx-indigo)" />
        </div>
      </div>

      {/* Module launcher */}
      {tiles.length > 0 && (
        <section>
          <div className="lx-sec-head">
            <h2 className="lx-sec-title">Quick actions</h2>
            <p className="lx-sec-sub">Jump into a workspace</p>
          </div>
          <div className="lx-launch">
            {tiles.map((t) => (
              <Link key={t.to} to={t.to} className="lx-tile" style={{ ['--lx-accent' as string]: t.accent } as React.CSSProperties}>
                <span className="lx-tile-ic"><i className={`bi ${t.icon}`} /></span>
                <span className="lx-tile-label">{t.label}</span>
                <span className="lx-tile-hint">{t.hint(data)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Sample pipeline kanban */}
      <div className="lx-card lx-card-pad">
        <div className="lx-chart-head">
          <div>
            <h3 className="lx-chart-title">Sample pipeline</h3>
            <p className="lx-chart-sub">Tests by workflow stage</p>
          </div>
          <span className="lx-badge lx-badge-muted">{pipeline.reduce((s, p) => s + p.value, 0)} tests</span>
        </div>
        <div className="lx-kanban">
          {pipeline.map((p) => (
            <div key={p.key} className="lx-kan-col">
              <div className="lx-kan-bar" style={{ ['--lx-kan' as string]: p.color } as React.CSSProperties} />
              <div className="lx-kan-head">
                <span className="lx-kan-name">{p.label}</span>
                <span className="lx-kan-count">{p.value}</span>
              </div>
              {p.value > 0 ? (
                <div className="lx-kan-card">{p.value} sample{p.value > 1 ? 's' : ''}</div>
              ) : (
                <div className="lx-kan-empty">No samples</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Billing + revenue */}
      <div className="row g-3">
        <div className="col-12 col-lg-5">
          <div className="lx-card lx-card-pad h-100">
            <div className="lx-chart-head">
              <div>
                <h3 className="lx-chart-title">Billing</h3>
                <p className="lx-chart-sub">Invoices by payment status</p>
              </div>
              <span className="lx-badge lx-badge-indigo">{rupees(kpis.collected)} collected</span>
            </div>
            {INVOICE_STATUS.map((s) => (
              <div key={s.key} className="lx-sumrow">
                <span className="lx-sumrow-l">
                  <span className={`lx-badge ${s.badge}`}>{s.label}</span>
                </span>
                <span className="lx-sumrow-val">{invoiceStatus[s.key] ?? 0}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="col-12 col-lg-7">
          <div className="lx-card lx-card-pad h-100">
            <div className="lx-chart-head">
              <div>
                <h3 className="lx-chart-title">Revenue</h3>
                <p className="lx-chart-sub">Collected over the last 14 days</p>
              </div>
              <span className="lx-badge lx-badge-indigo">{rupees(revTotal)}</span>
            </div>
            {revTotal > 0 ? (
              <div className="lx-revlist">
                {revenueTrend.map((d) => (
                  <div key={d.date} className="lx-revrow">
                    <span className="lx-revrow-date">
                      {new Date(d.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                    </span>
                    <span className="lx-revrow-track">
                      <span className="lx-revrow-fill" style={{ width: `${(d.amount / revMax) * 100}%` }} />
                    </span>
                    <span className="lx-revrow-amt">{d.amount > 0 ? rupees(d.amount) : '—'}</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon="bi-graph-up" title="No revenue yet" hint="Collections from the last 14 days will appear here." />
            )}
          </div>
        </div>
      </div>

      {/* Recent activity (chatter) */}
      <div className="lx-card lx-card-pad">
        <div className="lx-chart-head">
          <div>
            <h3 className="lx-chart-title">Recent activity</h3>
            <p className="lx-chart-sub">What needs attention</p>
          </div>
        </div>
        {activity.length > 0 ? (
          <div className="lx-timeline">
            {activity.map((a, i) => (
              <div key={i} className="lx-tl-item">
                <span className="lx-tl-dot" style={{ ['--lx-tl' as string]: a.color } as React.CSSProperties}>
                  <i className={`bi ${a.icon}`} />
                </span>
                <div>
                  <div className="lx-tl-body">{a.body}</div>
                  <div className="lx-tl-time">{a.time}</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon="bi-inbox" title="All clear" hint="No pending samples, verifications or unpaid invoices right now." />
        )}
      </div>
    </>
  );
}
