import { supabaseAdmin } from '../config/supabase.js';

/**
 * Triggers Postgres status synchronization for one gym (or all gyms if omitted).
 * Keeps active / expiring_soon / expired statuses accurate even between scheduled sweeps.
 */
export async function syncGymStatuses(gymId?: string): Promise<void> {
  const { error } = await supabaseAdmin.rpc('sync_membership_statuses', {
    p_gym_id: gymId ?? null,
  });
  if (error) {
    console.error('Failed to sync membership statuses:', error.message);
  }
}

let sweepTimer: NodeJS.Timeout | null = null;

export function startExpirySweep(intervalMinutes: number): void {
  if (sweepTimer) return;
  const intervalMs = Math.max(intervalMinutes, 5) * 60 * 1000;

  // Run once shortly after boot (non-blocking)
  setTimeout(() => {
    void syncGymStatuses();
  }, 2000);

  sweepTimer = setInterval(() => {
    void syncGymStatuses();
  }, intervalMs);

  sweepTimer.unref();
}

export function stopExpirySweep(): void {
  if (sweepTimer) {
    clearInterval(sweepTimer);
    sweepTimer = null;
  }
}
