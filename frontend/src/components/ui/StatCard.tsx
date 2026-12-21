import type { LucideIcon } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { AnimatedNumber } from './Motion';

interface StatCardProps {
  label: string;
  value: string | number;
  numericValue?: number;
  formatter?: (n: number) => string;
  subtext?: string;
  icon: LucideIcon;
  tone?: 'green' | 'amber' | 'red' | 'blue' | 'slate';
  delay?: number;
}

const TONE_CLASSES: Record<NonNullable<StatCardProps['tone']>, string> = {
  green: 'bg-[#A6D957]/25 text-[#17251D]',
  amber: 'bg-amber-50 text-[#D97706] ring-1 ring-amber-200/70',
  red: 'bg-red-50 text-[#DC2626] ring-1 ring-red-200/70',
  blue: 'bg-[#F4F7F2] text-[#17251D] ring-1 ring-[#E5EBE3]',
  slate: 'bg-[#F4F7F2] text-[#68756B] ring-1 ring-[#E5EBE3]',
};

export function StatCard({
  label,
  value,
  numericValue,
  formatter,
  subtext,
  icon: Icon,
  tone = 'slate',
  delay = 0,
}: StatCardProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay, ease: [0.22, 1, 0.36, 1] }}
      className="card p-5 transition hover:border-[#CFD9CC]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68756B]">
            {label}
          </p>
          <p className="mt-2 truncate font-display text-2xl font-bold tracking-tight text-[#17251D] tabular-nums">
            {typeof numericValue === 'number' ? (
              <AnimatedNumber value={numericValue} formatter={formatter} />
            ) : (
              value
            )}
          </p>
          {subtext && <p className="mt-1 text-xs text-[#68756B]">{subtext}</p>}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE_CLASSES[tone]}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </motion.div>
  );
}
