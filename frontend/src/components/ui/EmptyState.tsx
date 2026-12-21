import type { LucideIcon } from 'lucide-react';
import React from 'react';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CFD9CC] bg-white px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F4F7F2] text-[#17251D]">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3.5 font-display text-sm font-bold text-[#17251D]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#68756B]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
