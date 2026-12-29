interface HpBarProps {
  label: string;
  hp: number;
  max: number;
  tone: 'player' | 'boss';
}

export function HpBar({ label, hp, max, tone }: HpBarProps) {
  const pct = Math.max(0, Math.min(100, (hp / max) * 100));
  const fill = tone === 'player' ? 'bg-ink' : 'bg-smoke';
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="font-bold uppercase tracking-wide">{label}</span>
        <span className="font-mono">
          {hp}/{max}
        </span>
      </div>
      <div
        className="h-3 w-full border-2 border-ink bg-paper"
        role="progressbar"
        aria-valuenow={hp}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={`${label} health`}
      >
        <div className={`h-full ${fill} transition-all`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
