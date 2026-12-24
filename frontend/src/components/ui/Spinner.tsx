import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

export function Spinner({ label = 'Loading...' }: { label?: string }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm font-medium text-[#68756B]"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2.5">
        <Loader2 className="h-5 w-5 animate-spin text-[#17251D]" aria-hidden="true" />
        <span>{label}</span>
      </div>
      {slow && (
        <p className="max-w-xs text-xs text-[#68756B]">
          Taking a little longer than usual — the server may be waking up. Thanks for your patience.
        </p>
      )}
    </div>
  );
}
