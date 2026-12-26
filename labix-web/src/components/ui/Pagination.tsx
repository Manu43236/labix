interface Props {
  page: number; // 1-based
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  sizes?: number[];
}

// Minimal pager, sized to sit inside the list toolbar: small rows-per-page
// selector + prev/next arrows + "page/total". No verbose "x–y of z" text.
export function Pagination({ page, pageSize, total, onPage, onPageSize, sizes = [10, 25, 50, 100] }: Props) {
  if (total === 0) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="lx-pager">
      <select
        className="lx-pager-size"
        value={pageSize}
        onChange={(e) => onPageSize(Number(e.target.value))}
        aria-label="Rows per page"
      >
        {sizes.map((s) => (
          <option key={s} value={s}>{s}/pg</option>
        ))}
      </select>
      <button type="button" className="lx-pager-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <i className="bi bi-chevron-left" />
      </button>
      <span className="lx-pager-pos">{page}/{pages}</span>
      <button type="button" className="lx-pager-btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
        <i className="bi bi-chevron-right" />
      </button>
    </div>
  );
}
