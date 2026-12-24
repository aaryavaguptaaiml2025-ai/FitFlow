import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';

export function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F4F7F2] px-4 py-12">
      <div className="card w-full max-w-md p-6 text-center sm:p-8">
        <div className="mb-5 flex justify-center">
          <FitFlowLogo variant="wordmark" size="md" />
        </div>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E5EBE3]/70 text-[#17251D]">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="mt-4 text-xs font-bold uppercase tracking-widest text-[#68756B]">
          Error 404
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#17251D]">
          Page not found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#68756B]">
          The link you followed may be outdated or mistyped. Check the URL or head back to fitflow.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link to="/" className="btn-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Home
          </Link>
          <Link to="/login" className="btn-secondary">
            Owner Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
