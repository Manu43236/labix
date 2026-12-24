import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Dropdown } from 'react-bootstrap';
import { useAuth } from '../../auth/AuthContext';
import { navForRole } from './nav';
import { titleCase } from '../../lib/fmt';

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  if (!user) return null;

  const items = navForRole(user.role);
  const sections = [...new Set(items.map((i) => i.section))];

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="lx-shell">
      {open && (
        <div
          className="lx-show-mobile"
          onClick={() => setOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 1040 }}
        />
      )}
      <aside className={`lx-sidebar ${open ? 'open' : ''}`}>
        <div className="lx-sidebar-brand">
          <img src="/labix_logo.png" alt="LABIX" />
        </div>
        <nav className="lx-nav">
          {sections.map((section) => (
            <div key={section}>
              <div className="lx-nav-section">{section}</div>
              {items
                .filter((i) => i.section === section)
                .map((i) => (
                  <NavLink
                    key={i.to}
                    to={i.to}
                    end={i.to === '/'}
                    className={({ isActive }) => `lx-nav-link ${isActive ? 'active' : ''}`}
                    onClick={() => setOpen(false)}
                  >
                    <i className={`bi ${i.icon}`} />
                    {i.label}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
      </aside>

      <div className="lx-main">
        <header className="lx-topbar">
          <button
            className="btn btn-sm btn-outline-secondary lx-show-mobile"
            onClick={() => setOpen((o) => !o)}
            aria-label="Toggle menu"
          >
            <i className="bi bi-list" />
          </button>
          <div className="flex-grow-1">
            {user.tenantName && (
              <span style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>
                {user.tenantName}
                <span className="lx-badge lx-badge-teal ms-2">{user.tenantCode}</span>
              </span>
            )}
            {user.role === 'SUPER_ADMIN' && (
              <span style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>
                Platform Console <span className="lx-badge lx-badge-teal ms-2">Super Admin</span>
              </span>
            )}
          </div>
          <Dropdown align="end">
            <Dropdown.Toggle
              variant="light"
              className="d-flex align-items-center gap-2 border"
              style={{ borderRadius: 999 }}
            >
              <span
                className="d-inline-flex align-items-center justify-content-center"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  background: 'var(--lx-teal)',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: 13,
                }}
              >
                {initials}
              </span>
              <span className="lx-hide-mobile" style={{ fontSize: 'var(--lx-text-sm)', fontWeight: 600 }}>
                {user.name}
              </span>
            </Dropdown.Toggle>
            <Dropdown.Menu>
              <Dropdown.Header>
                {user.name}
                <div style={{ fontWeight: 400, color: 'var(--lx-text-muted)' }}>{titleCase(user.role)}</div>
              </Dropdown.Header>
              <Dropdown.Divider />
              <Dropdown.Item
                onClick={() => {
                  const dest = user.role === 'SUPER_ADMIN' ? '/super-admin/login' : '/login';
                  logout();
                  navigate(dest);
                }}
              >
                <i className="bi bi-box-arrow-right me-2" />
                Sign out
              </Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown>
        </header>
        <main className="lx-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
