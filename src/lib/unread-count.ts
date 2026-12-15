// Nombre de notifications non lues, partagé par l'en-tête des écrans (src/components/app-header)
// et le module Notifications (qui le met à jour après lecture). Démo : 3 non lues.
import { useEffect, useSyncExternalStore } from 'react';

import { api } from '@/lib/api/client';
import { IS_DEMO } from '@/lib/config';
import { sessionStore } from '@/lib/session/session-store';

let count = IS_DEMO ? 3 : 0;
let lastFetch = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setUnreadCount(value: number) {
  if (value === count) return;
  count = Math.max(0, value);
  emit();
}

/** Recharge le compteur (au plus une fois toutes les 30 s, sauf `force`). */
export async function refreshUnreadCount(force = false): Promise<void> {
  if (IS_DEMO || !sessionStore.getAccessToken()) return;
  if (!force && Date.now() - lastFetch < 30_000) return;
  lastFetch = Date.now();
  try {
    const value = await api.get<number>('/notifications/unread-count');
    if (typeof value === 'number') setUnreadCount(value);
  } catch {
    // Hors ligne : on garde le dernier compteur.
  }
}

sessionStore.subscribe((session) => {
  if (!session) setUnreadCount(0);
});

export function useUnreadCount(): number {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => count,
    () => count,
  );
  useEffect(() => {
    void refreshUnreadCount();
  }, []);
  return value;
}
