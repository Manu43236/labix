// Consistent response envelope (see common/patterns.md API Response Format).
export interface ApiMeta {
  total: number;
  page: number;
  limit: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: string | null;
  meta?: ApiMeta;
}

export function ok<T>(data: T, meta?: ApiMeta): ApiResponse<T> {
  return { success: true, data, error: null, ...(meta ? { meta } : {}) };
}

export function paginated<T>(items: T[], total: number, page: number, limit: number): ApiResponse<T[]> {
  return { success: true, data: items, error: null, meta: { total, page, limit } };
}
