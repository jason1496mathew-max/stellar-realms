interface MeterProps {
  value: number;
  max?: number;
  name: string;
  role?: 'meter' | 'progressbar';
  className?: string;
}

/** Square pixel meter: ink outline, solid fill, no rounded ends. */
export function Meter({
  value,
  max = 100,
  name,
  role = 'meter',
  className = '',
}: MeterProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      className={`h-3 border-2 border-current ${className}`}
      role={role}
      aria-label={name}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <div className="h-full bg-current" style={{ width: `${pct}%` }} />
    </div>
  );
}
