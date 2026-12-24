import React from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { captureFrontendException } from '../../lib/observability';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    captureFrontendException(error, {
      source: 'ErrorBoundary',
      componentStack: info.componentStack || undefined,
    });
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleGoHome = (): void => {
    this.setState({ hasError: false });
    window.location.assign('/');
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F2] px-4 py-12">
          <div className="card w-full max-w-md p-6 text-center sm:p-8" role="alert">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-[#DC2626]">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-xl font-bold text-[#17251D]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#68756B]">
              An unexpected display error occurred. Your gym data and payments remain safe. Try
              reloading the page.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button type="button" onClick={this.handleReload} className="btn-primary">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Reload Page
              </button>
              <button type="button" onClick={this.handleGoHome} className="btn-secondary">
                <Home className="h-4 w-4" aria-hidden="true" /> Go Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
