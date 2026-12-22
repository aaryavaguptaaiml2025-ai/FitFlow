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
  tone?: 'green' | 'amber' | 'red' | 'blue' | 'violet' | 'slate';
  delay?: number;
}

const CARD_TONE_CLASSES: Record<
  NonNullable<StatCardProps['tone']>,
  { card: string; chip: string; label: string }
> = {
  green: {
    card: 'border-tone-green-border bg-gradient-to-br from-white via-white to-tone-green-bg',
    chip: 'bg-tone-green-chip text-tone-green-text ring-1 ring-tone-green-border',
    label: 'text-tone-green-text',
  },
  amber: {
    card: 'border-tone-amber-border bg-gradient-to-br from-white via-white to-tone-amber-bg',
    chip: 'bg-tone-amber-chip text-tone-amber-text ring-1 ring-tone-amber-border',
    label: 'text-tone-amber-text',
  },
  red: {
    card: 'border-tone-red-border bg-gradient-to-br from-white via-white to-tone-red-bg',
    chip: 'bg-tone-red-chip text-tone-red-text ring-1 ring-tone-red-border',
    label: 'text-tone-red-text',
  },
  blue: {
    card: 'border-tone-blue-border bg-gradient-to-br from-white via-white to-tone-blue-bg',
    chip: 'bg-tone-blue-chip text-tone-blue-text ring-1 ring-tone-blue-border',
    label: 'text-tone-blue-text',
  },
  violet: {
    card: 'border-tone-violet-border bg-gradient-to-br from-white via-white to-tone-violet-bg',
    chip: 'bg-tone-violet-chip text-tone-violet-text ring-1 ring-tone-violet-border',
    label: 'text-tone-violet-text',
  },
  slate: {
    card: 'border-tone-slate-border bg-gradient-to-br from-white via-white to-tone-slate-bg',
    chip: 'bg-tone-slate-chip text-primary ring-1 ring-tone-slate-border',
    label: 'text-muted',
  },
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
  const styles = CARD_TONE_CLASSES[tone];

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay, ease: [0.22, 1, 0.36, 1] }}
      className={`rounded-2xl border p-5 shadow-card transition hover:brightness-[0.99] ${styles.card}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-[11px] font-bold uppercase tracking-wider ${styles.label}`}>
            {label}
          </p>
          <p className="mt-2 truncate font-display text-2xl font-bold tracking-tight text-primary tabular-nums">
            {typeof numericValue === 'number' ? (
              <AnimatedNumber value={numericValue} formatter={formatter} />
            ) : (
              value
            )}
          </p>
          {subtext && <p className="mt-1 text-xs text-muted">{subtext}</p>}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${styles.chip}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </motion.div>
  );
}
