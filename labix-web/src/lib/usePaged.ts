import { useEffect, useMemo, useState } from 'react';

// Client-side pagination for list endpoints that return a full array (the
// workflow queues, catalog, staff, etc. — small/bounded at lab scale). Server
// paged lists (patients, invoices, visits, audit) drive the Pagination
// component directly from their query params instead.
export function usePaged<T>(rows: T[], initialSize = 25) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialSize);

  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  // Keep the page in range when the data shrinks (e.g. after a filter/search).
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);

  const pageItems = useMemo(
    () => rows.slice((page - 1) * pageSize, page * pageSize),
    [rows, page, pageSize],
  );

  const onPageSize = (size: number) => {
    setPageSize(size);
    setPage(1);
  };

  return { page, pageSize, total, pageItems, onPage: setPage, onPageSize };
}
