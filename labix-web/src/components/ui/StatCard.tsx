interface Props {
  label: string;
  value: string | number;
  caption?: string; // small supporting line under the value
  icon?: string;
  accent?: string; // CSS color for the tinted icon square
}

export function StatCard({ label, value, caption, icon, accent }: Props) {
  return (
    <div className="lx-stat" style={accent ? ({ ['--lx-accent' as string]: accent } as React.CSSProperties) : undefined}>
      <div className="lx-stat-top">
        <span className="lx-stat-label">{label}</span>
        {icon && (
          <span className="lx-stat-ic">
            <i className={`bi ${icon}`} />
          </span>
        )}
      </div>
      <div>
        <div className="lx-stat-value">{value}</div>
        {caption && <div className="lx-stat-caption">{caption}</div>}
      </div>
    </div>
  );
}
