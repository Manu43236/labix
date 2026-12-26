interface Props {
  page: number; // 1-based
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  sizes?: number[];
}

// Compact pagination bar shown at the TOP of every list, above the table and
// alongside the toolbar. Page info + size selector + prev/next. Controlled —
// the caller drives it either server-side (page/limit params) or client-side
// (via usePaged).
export function Pagination({ page, pageSize, total, onPage, onPageSize, sizes = [10, 25, 50, 100] }: Props) {
  if (total === 0) return null; // nothing to page through — keep empty states clean
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="lx-pagination">
      <div className="lx-pagination-info">
        <strong>{from}–{to}</strong> of {total}
      </div>
      <div className="lx-pagination-ctrls">
        <label className="lx-pagination-size">
          <span>Rows</span>
          <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} aria-label="Rows per page">
            {sizes.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="lx-pagination-btn"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label="Previous page"
        >
          <i className="bi bi-chevron-left" />
        </button>
        <span className="lx-pagination-page">Page {page} / {pages}</span>
        <button
          type="button"
          className="lx-pagination-btn"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          aria-label="Next page"
        >
          <i className="bi bi-chevron-right" />
        </button>
      </div>
    </div>
  );
}
