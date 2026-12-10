import { AnimatePresence, motion } from 'framer-motion';
import { WifiOff } from 'lucide-react';

export function ConnectionBanner({ show, text }: { show: boolean; text: string }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          className="fixed inset-x-0 top-0 z-40 flex items-center justify-center gap-2 bg-warning px-4 py-2 text-sm font-bold text-navy"
          role="status"
        >
          <WifiOff size={16} /> {text}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
