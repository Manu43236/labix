import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from 'react';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  // Leading bootstrap-icons class for the header, e.g. 'bi-flask'.
  icon?: string;
  // Icon action buttons rendered in the header (e.g. edit/delete). The X close
  // button is always appended by the drawer itself.
  actions?: ReactNode;
  // Sticky footer, typically Save/Cancel. Never put a "Close" text button here.
  footer?: ReactNode;
  width?: number;
  children: ReactNode;
}

const EXIT_MS = 220;
const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

// Shared right-side navigation drawer (slide-over). Replaces Add/Edit/View
// dialogs across the app. X-only close (no "Close" text button), overlay,
// Escape to close, focus trap + restore, and full-width on small screens.
export function Drawer({ open, onClose, title, icon, actions, footer, width = 480, children }: DrawerProps) {
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);

  // Mount on open with an enter transition; delay unmount for the exit slide.
  useEffect(() => {
    if (open) {
      prevFocus.current = document.activeElement as HTMLElement | null;
      setRendered(true);
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = setTimeout(() => setRendered(false), EXIT_MS);
    return () => clearTimeout(t);
  }, [open]);

  // Focus the panel on open; restore the trigger's focus on close.
  useEffect(() => {
    if (visible) panelRef.current?.focus();
  }, [visible]);
  useEffect(() => {
    if (!rendered) prevFocus.current?.focus?.();
  }, [rendered]);

  // Lock background scroll while mounted; flag the body so print can isolate
  // the drawer contents (e.g. the report preview) from the page behind it.
  useEffect(() => {
    if (!rendered) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('lx-drawer-open');
    return () => {
      document.body.style.overflow = prev;
      document.body.classList.remove('lx-drawer-open');
    };
  }, [rendered]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const nodes = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!nodes || nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!rendered) return null;

  return (
    <div className={'lx-drawer-root' + (visible ? ' open' : '')} role="presentation">
      <div className="lx-drawer-overlay" onClick={onClose} />
      <div
        ref={panelRef}
        className="lx-drawer-panel"
        style={{ width }}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div className="lx-drawer-header">
          <h2 className="lx-drawer-title">
            {icon ? <i className={'bi ' + icon} /> : null}
            {title}
          </h2>
          <div className="lx-drawer-header-actions">
            {actions}
            <button
              type="button"
              className="lx-drawer-close"
              title="Close"
              aria-label="Close"
              onClick={onClose}
            >
              <i className="bi bi-x-lg" />
            </button>
          </div>
        </div>
        <div className="lx-drawer-body">{children}</div>
        {footer ? <div className="lx-drawer-footer">{footer}</div> : null}
      </div>
    </div>
  );
}
