interface Props {
  label: string;
  value: string | number;
  icon?: string;
  accent?: string; // CSS color for the left bar + icon
}

export function StatCard({ label, value, icon, accent }: Props) {
  return (
    <div className="lx-stat" style={accent ? ({ ['--lx-accent' as string]: accent } as React.CSSProperties) : undefined}>
      <div className="lx-stat-label">{label}</div>
      <div className="lx-stat-value">{value}</div>
      {icon && <i className={`bi ${icon} lx-stat-icon`} />}
    </div>
  );
}
