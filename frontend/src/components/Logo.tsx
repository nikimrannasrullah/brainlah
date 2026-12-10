import { motion } from 'framer-motion';

/** BrainLah wordmark: "Brain" in white, "Lah" in the brand gradient, with a cyan dot. */
export function Logo({ size = 'md', animate = false }: { size?: 'sm' | 'md' | 'lg' | 'xl'; animate?: boolean }) {
  const cls = {
    sm: 'text-2xl',
    md: 'text-4xl',
    lg: 'text-6xl',
    xl: 'text-7xl md:text-8xl',
  }[size];
  return (
    <motion.div
      initial={animate ? { opacity: 0, y: -10, scale: 0.96 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className={`inline-flex items-baseline font-black tracking-tight select-none ${cls}`}
      style={{ fontFamily: 'var(--font-display)' }}
      aria-label="BrainLah"
    >
      <span className="text-ink">Brain</span>
      <span className="text-gradient">Lah</span>
      <span className="ml-1 inline-block h-[0.22em] w-[0.22em] rounded-full bg-cyan shadow-[0_0_16px_rgba(34,211,238,0.8)]" />
    </motion.div>
  );
}
