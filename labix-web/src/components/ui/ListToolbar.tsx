import { ReactNode } from 'react';

interface Props {
  search?: string;
  onSearch?: (value: string) => void;
  placeholder?: string;
  // Filters / segmented controls rendered next to the search field.
  children?: ReactNode;
  // Pagination control, merged into the toolbar row on the far right.
  pagination?: ReactNode;
}

// Shared search + filter bar placed directly under the PageHeader on every list
// screen. Pagination lives on the same row (far right) so it stays compact.
export function ListToolbar({ search, onSearch, placeholder, children, pagination }: Props) {
  if (onSearch === undefined && !children && !pagination) return null;
  return (
    <div className="lx-list-toolbar">
      {onSearch !== undefined && (
        <input
          className="form-control lx-list-search"
          placeholder={placeholder ?? 'Search…'}
          value={search ?? ''}
          onChange={(e) => onSearch(e.target.value)}
        />
      )}
      {children && <div className="lx-list-filters">{children}</div>}
      {pagination && <div className="lx-list-pager">{pagination}</div>}
    </div>
  );
}
