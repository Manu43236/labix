import { ReactNode } from 'react';

interface Props {
  search?: string;
  onSearch?: (value: string) => void;
  placeholder?: string;
  // Filters / segmented controls rendered to the right of the search field.
  children?: ReactNode;
}

// Shared search + filter bar placed directly under the PageHeader on every list
// screen, so search/filter placement and spacing stay identical app-wide.
export function ListToolbar({ search, onSearch, placeholder, children }: Props) {
  if (onSearch === undefined && !children) return null;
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
    </div>
  );
}
