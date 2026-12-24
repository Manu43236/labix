interface Props {
  icon?: string;
  title: string;
  hint?: string;
}

export function EmptyState({ icon = 'bi-inbox', title, hint }: Props) {
  return (
    <div className="lx-empty lx-card lx-card-pad">
      <i className={`bi ${icon}`} />
      <div style={{ fontWeight: 700, color: 'var(--lx-navy)' }}>{title}</div>
      {hint && <div style={{ fontSize: 'var(--lx-text-sm)', marginTop: 4 }}>{hint}</div>}
    </div>
  );
}
