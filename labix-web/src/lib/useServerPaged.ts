import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, unwrapPaged } from './api';

// Server-side pagination for a list endpoint. Next/Prev and page-size changes
// re-query the API with page/limit (plus any search/filter params), and the
// rendered rows come straight from that response. Resets to page 1 when the
// filters or page size change. `key` is the React Query cache prefix so
// existing invalidations (e.g. ['patients']) still match.
export function useServerPaged<T>(
  key: unknown[],
  path: string,
  params: Record<string, unknown> = {},
  initialSize = 25,
) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialSize);
  const paramsKey = JSON.stringify(params);

  useEffect(() => {
    setPage(1);
  }, [paramsKey, pageSize]);

  const query = useQuery({
    queryKey: [...key, paramsKey, page, pageSize],
    queryFn: () => unwrapPaged<T>(api.get(path, { params: { ...params, page, limit: pageSize } })),
    placeholderData: keepPreviousData,
  });

  return {
    page,
    pageSize,
    setPage,
    setPageSize,
    items: query.data?.items ?? [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
  };
}
