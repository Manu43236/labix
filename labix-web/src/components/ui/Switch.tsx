import { ReactNode } from 'react';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
  id?: string;
}

// Inline toggle switch with an optional label. Stops click propagation so it is
// safe to drop inside a clickable table row.
export function Switch({ checked, onChange, label, disabled, id }: SwitchProps) {
  return (
    <label className="form-check form-switch lx-switch" onClick={(e) => e.stopPropagation()}>
      <input
        type="checkbox"
        role="switch"
        id={id}
        className="form-check-input"
        checked={!!checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label != null && <span className="lx-switch-label">{label}</span>}
    </label>
  );
}
