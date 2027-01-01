import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { api, clearToken, getToken, setToken, unwrap } from '../lib/api';
import type { AuthUser, Role } from '../domain/types';

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  loginAdmin: (email: string, password: string) => Promise<AuthUser>;
  loginLab: (tenantCode: string, mobile: string, pin: string) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

interface LoginResult {
  token: string;
  user: AuthUser;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Restore session from a stored token on first load.
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    unwrap<AuthUser>(api.get('/auth/me'))
      .then(setUser)
      .catch(() => clearToken())
      .finally(() => setLoading(false));
  }, []);

  const loginAdmin = async (email: string, password: string) => {
    const r = await unwrap<LoginResult>(api.post('/auth/login/admin', { email, password }));
    setToken(r.token);
    setUser(r.user);
    return r.user;
  };

  const loginLab = async (tenantCode: string, mobile: string, pin: string) => {
    const r = await unwrap<LoginResult>(api.post('/auth/login', { tenantCode, mobile, pin }));
    setToken(r.token);
    setUser(r.user);
    return r.user;
  };

  const logout = () => {
    clearToken();
    setUser(null);
  };

  const value = useMemo(
    () => ({ user, loading, loginAdmin, loginLab, logout }),
    [user, loading],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export const isSuperAdmin = (role?: Role) => role === 'SUPER_ADMIN';

// Who may cancel tests/invoices. Mirrors the API @Roles on InvoicesController —
// Lab Technicians (and Collectors/Pathologists) cannot cancel.
export const canCancel = (role?: Role) =>
  role === 'ADMIN' || role === 'MANAGER' || role === 'RECEPTIONIST';

// Who may SEND a report to the patient. Mirrors the API SEND_ROLES on
// ReportsController — Technicians are view-only (they enter values but never
// share results) and Collectors see no reports at all.
export const canSendReport = (role?: Role) =>
  role === 'ADMIN' || role === 'MANAGER' || role === 'RECEPTIONIST' || role === 'PATHOLOGIST';
