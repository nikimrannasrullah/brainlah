export function Spinner({ className = '' }: { className?: string }) {
  return (
    <div
      className={`h-8 w-8 animate-spin rounded-full border-[3px] border-violet/30 border-t-violet ${className}`}
      role="status"
      aria-label="Loading"
    />
  );
}
