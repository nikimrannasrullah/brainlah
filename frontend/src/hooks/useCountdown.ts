import { useEffect, useState, type MutableRefObject } from 'react';

/** Milliseconds remaining until a server timestamp, corrected for clock offset. */
export function useCountdown(target: number | null | undefined, offsetRef: MutableRefObject<number>) {
  const calc = () => (target ? Math.max(0, target - (Date.now() + offsetRef.current)) : 0);
  const [remaining, setRemaining] = useState(calc);
  useEffect(() => {
    setRemaining(calc());
    if (!target) return;
    const id = setInterval(() => setRemaining(calc()), 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return remaining;
}
