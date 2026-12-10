/** Circular countdown. Colour shifts from cyan to yellow to red as time runs out. */
export function CountdownRing({ remainingMs, totalMs, size = 120 }: { remainingMs: number; totalMs: number; size?: number }) {
  const stroke = Math.max(6, size / 14);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 0;
  const secs = Math.ceil(remainingMs / 1000);
  const color = frac > 0.5 ? '#22D3EE' : frac > 0.2 ? '#FACC15' : '#F87171';
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} aria-label={`${secs} seconds left`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 0.1s linear, stroke 0.3s' }}
        />
      </svg>
      <span className="tabular absolute font-black" style={{ fontSize: size * 0.36, color }}>
        {secs}
      </span>
    </div>
  );
}

/** Thin horizontal timer bar for phones. */
export function TimerBar({ remainingMs, totalMs }: { remainingMs: number; totalMs: number }) {
  const frac = totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 0;
  const color = frac > 0.5 ? 'bg-cyan' : frac > 0.2 ? 'bg-warning' : 'bg-error';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${frac * 100}%`, transition: 'width 0.1s linear' }} />
    </div>
  );
}
