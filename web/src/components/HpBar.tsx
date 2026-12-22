interface HpBarProps {
  label: string;
  hp: number;
  max: number;
  tone: 'player' | 'boss';
}

export function HpBar({ label, hp, max, tone }: HpBarProps) {
  const pct = Math.max(0, Math.min(100, (hp / max) * 100));
  const colour = tone === 'player' ? 'bg-emerald-500' : 'bg-rose-500';
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-mono text-slate-400">
          {hp}/{max}
        </span>
      </div>
      <div
        className="h-3 w-full overflow-hidden rounded-full bg-slate-800"
        role="progressbar"
        aria-valuenow={hp}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={`${label} health`}
      >
        <div className={`h-full ${colour} transition-all`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
