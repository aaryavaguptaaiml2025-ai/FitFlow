import { FITFLOW_THEME } from '../../styles/theme';

interface FitFlowLogoProps {
  variant?: 'wordmark' | 'compact' | 'tagline';
  size?: 'sm' | 'md' | 'lg';
  theme?: 'light' | 'dark';
  className?: string;
}

const SIZE_MAP = {
  sm: { fontSize: 'text-xl', dot: 'h-[5px] w-[5px] top-[3px]', compactBox: 'h-8 w-8 text-base' },
  md: { fontSize: 'text-2xl', dot: 'h-[6px] w-[6px] top-[3.5px]', compactBox: 'h-9 w-9 text-lg' },
  lg: { fontSize: 'text-3xl', dot: 'h-[7px] w-[7px] top-[4.5px]', compactBox: 'h-11 w-11 text-xl' },
};

/**
 * Pure typography-first wordmark for fitflow:
 * Lowercase rounded geometric sans-serif in deep forest green (#17251D)
 * (or crisp white in dark mode) with a lime-green (#A6D957) accent on the dot of the letter "i".
 */
export function FitFlowLogo({
  variant = 'wordmark',
  size = 'md',
  theme = 'light',
  className = '',
}: FitFlowLogoProps) {
  const s = SIZE_MAP[size];
  const isDark = theme === 'dark';

  if (variant === 'compact') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl border font-display font-extrabold tracking-tighter shadow-sm select-none ${
          isDark
            ? 'border-white/15 bg-[#17251D] text-white'
            : 'border-[#E5EBE3] bg-white text-[#17251D]'
        } ${s.compactBox} ${className}`}
        aria-label="fitflow"
      >
        <span>f</span>
        <span className="relative inline-block leading-none">
          <span
            className="inline-block"
            style={{ color: isDark ? '#FFFFFF' : FITFLOW_THEME.colors.primary }}
          >
            ı
          </span>
          <span
            className="absolute left-1/2 -translate-x-1/2 rounded-full"
            style={{
              width: '4.5px',
              height: '4.5px',
              top: '1px',
              backgroundColor: FITFLOW_THEME.colors.accent,
            }}
          />
        </span>
      </span>
    );
  }

  return (
    <span className={`inline-flex flex-col select-none ${className}`}>
      <span
        className={`inline-flex items-baseline font-display font-extrabold tracking-[-0.04em] leading-none ${
          isDark ? 'text-white' : 'text-[#17251D]'
        } ${s.fontSize}`}
        aria-label="fitflow"
      >
        <span>f</span>
        <span className="relative inline-block">
          {/* Dotless i stem so the custom lime dot sits cleanly without overlapping */}
          <span>ı</span>
          <span
            className={`absolute left-1/2 -translate-x-1/2 rounded-full ${s.dot}`}
            style={{ backgroundColor: FITFLOW_THEME.colors.accent }}
            aria-hidden="true"
          />
        </span>
        <span>tflow</span>
      </span>
      {variant === 'tagline' && (
        <span
          className={`mt-1 text-[11px] font-medium tracking-normal ${
            isDark ? 'text-white/60' : 'text-[#68756B]'
          }`}
        >
          {FITFLOW_THEME.brand.primaryTagline}
        </span>
      )}
    </span>
  );
}
