import React from 'react';

const CHUNK_RELOAD_KEY = 'fitflow_chunk_reload_attempted';

function isChunkLoadError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message || '';
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk') ||
    msg.includes('Loading CSS chunk')
  );
}

/**
 * Wraps React.lazy so a stale chunk failure after a new deployment reloads the page once
 * instead of leaving the user on a blank screen.
 */
export function lazyWithReload<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      const mod = await importer();
      try {
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch {
        // Ignore storage restrictions
      }
      return mod;
    } catch (err) {
      if (isChunkLoadError(err)) {
        try {
          if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
            sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        } catch {
          // Fall through and rethrow if sessionStorage is unavailable
        }
      }
      throw err;
    }
  });
}
