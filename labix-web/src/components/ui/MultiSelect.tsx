import { KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { SelectOption } from './SearchableSelect';

interface Props {
  value: string[];
  onChange: (value: string[]) => void;
  options: SelectOption[];
  // Trigger label when nothing is selected (means "all").
  allLabel?: string;
  // Noun used for the "N selected" label when several are ticked.
  noun?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

// Searchable multi-select dropdown. Same look as SearchableSelect but ticks
// stay open while you select, with a search filter and a clear action. One
// shared control so every multi-value filter in the app behaves the same.
export function MultiSelect({
  value,
  onChange,
  options,
  allLabel = 'All',
  noun = 'selected',
  disabled,
  id,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedSet = useMemo(() => new Set(value), [value]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const label = useMemo(() => {
    if (value.length === 0) return allLabel;
    if (value.length === 1) return options.find((o) => o.value === value[0])?.label ?? value[0];
    return `${value.length} ${noun}`;
  }, [value, options, allLabel, noun]);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  // Reset + focus the filter each time it opens.
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const t = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [open]);

  const toggle = (v: string) => {
    onChange(selectedSet.has(v) ? value.filter((x) => x !== v) : [...value, v]);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (filtered[active]) toggle(filtered[active].value);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className={'lx-combo' + (className ? ' ' + className : '')} ref={rootRef}>
      <button
        type="button"
        id={id}
        className="lx-combo-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        <span className={value.length ? 'lx-combo-value' : 'lx-combo-placeholder'}>{label}</span>
        <i className="bi bi-chevron-down lx-combo-caret" />
      </button>
      {open && (
        <div className="lx-combo-pop" onClick={(e) => e.stopPropagation()}>
          <input
            ref={inputRef}
            className="lx-combo-search"
            placeholder="Type to filter…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <ul className="lx-combo-list" role="listbox" aria-multiselectable="true">
            {filtered.length === 0 ? (
              <li className="lx-combo-empty">No matches</li>
            ) : (
              filtered.map((o, idx) => {
                const checked = selectedSet.has(o.value);
                return (
                  <li
                    key={o.value}
                    role="option"
                    aria-selected={checked}
                    className={'lx-combo-option lx-combo-check' + (idx === active ? ' active' : '')}
                    onMouseEnter={() => setActive(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      toggle(o.value);
                    }}
                  >
                    <span className={'lx-check-box' + (checked ? ' checked' : '')}>
                      {checked && <i className="bi bi-check" />}
                    </span>
                    {o.label}
                  </li>
                );
              })
            )}
          </ul>
          {value.length > 0 && (
            <button type="button" className="lx-combo-clear" onMouseDown={(e) => { e.preventDefault(); onChange([]); }}>
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}
