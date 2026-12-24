import axios, { AxiosError } from 'axios';

const TOKEN_KEY = 'labix.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On 401, drop the session so the app routes back to login.
api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    if (error.response?.status === 401 && getToken()) {
      clearToken();
      const onLogin = location.pathname === '/login' || location.pathname === '/super-admin/login';
      if (!onLogin) {
        // Return to the matching login; platform pages head to the hidden route.
        const platform = location.pathname.startsWith('/tenants') || location.pathname.startsWith('/library');
        location.href = platform ? '/super-admin/login' : '/login';
      }
    }
    return Promise.reject(error);
  },
);

// Unwrap the ApiResponse envelope { success, data, error, meta }.
export async function unwrap<T>(p: Promise<{ data: { data: T; meta?: unknown } }>): Promise<T> {
  const res = await p;
  return res.data.data;
}

export async function unwrapPaged<T>(
  p: Promise<{ data: { data: T[]; meta?: { total: number; page: number; limit: number } } }>,
): Promise<{ items: T[]; total: number; page: number; limit: number }> {
  const res = await p;
  const meta = res.data.meta ?? { total: res.data.data.length, page: 1, limit: res.data.data.length };
  return { items: res.data.data, ...meta };
}

// Normalise an axios error into a human string for the UI.
export function errMessage(e: unknown): string {
  const ax = e as AxiosError<{ error?: string }>;
  return ax.response?.data?.error ?? ax.message ?? 'Something went wrong';
}
