import { Circle, Diamond, Square, Triangle, type LucideIcon } from 'lucide-react';

/** Distinct colour + shape per option, so options are identifiable without relying on colour alone. */
export const OPTION_STYLES: Array<{ bg: string; text: string; ring: string; Icon: LucideIcon; letter: string }> = [
  { bg: 'bg-[#8B5CF6]', text: 'text-white', ring: 'ring-[#8B5CF6]', Icon: Triangle, letter: 'A' },
  { bg: 'bg-[#22D3EE]', text: 'text-[#0b1530]', ring: 'ring-[#22D3EE]', Icon: Diamond, letter: 'B' },
  { bg: 'bg-[#F472B6]', text: 'text-[#2a0b1d]', ring: 'ring-[#F472B6]', Icon: Circle, letter: 'C' },
  { bg: 'bg-[#FACC15]', text: 'text-[#2a2205]', ring: 'ring-[#FACC15]', Icon: Square, letter: 'D' },
];
