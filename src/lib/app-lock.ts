// Verrouillage de l'app par Face ID / empreinte (réglé dans Mon profil → Déverrouillage biométrique).
// Partagé : le module Profil configure ce verrou, l'écran de verrouillage le lit (et appelle la biométrie réelle).
// Le choix (activé / délai) est gardé sur l'appareil ; aucune donnée biométrique n'est stockée.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

export type LockDelay = 'now' | '1min' | '5min';

const DELAY_MS: Record<LockDelay, number> = { now: 0, '1min': 60_000, '5min': 300_000 };

const KEY = 'bm.applock';

type State = {
  enabled: boolean;
  delay: LockDelay;
  /** Verrouillé au démarrage à froid si la biométrie est activée. */
  locked: boolean;
  backgroundAt: number | null;
};

// Désactivé par défaut ; le dernier choix est repris au démarrage.
let state: State = { enabled: false, delay: '1min', locked: false, backgroundAt: null };
const listeners = new Set<() => void>();

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function persist() {
  SecureStore.setItemAsync(KEY, JSON.stringify({ enabled: state.enabled, delay: state.delay })).catch(() => undefined);
}

// Reprend le dernier choix enregistré sur l'appareil (et verrouille au démarrage si activé).
SecureStore.getItemAsync(KEY)
  .then((saved) => {
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved) as { enabled?: boolean; delay?: LockDelay };
      const delay: LockDelay = parsed.delay === 'now' || parsed.delay === '5min' ? parsed.delay : '1min';
      emit({ enabled: Boolean(parsed.enabled), delay, locked: Boolean(parsed.enabled) });
    } catch {
      // Choix illisible : on garde les valeurs par défaut.
    }
  })
  .catch(() => undefined);

export function useAppLock(): State {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export const appLock = {
  subscribe(listener: () => void) {
    return subscribe(listener);
  },
  configure(next: { enabled?: boolean; delay?: LockDelay }) {
    emit({ ...next, ...(next.enabled === false ? { locked: false } : {}) });
    persist();
  },
  /** Réglage actuel (activé / délai), pour initialiser l'écran Profil. */
  getConfig(): { enabled: boolean; delay: LockDelay } {
    return { enabled: state.enabled, delay: state.delay };
  },
  /** L'app passe en arrière-plan. */
  wentBackground() {
    emit({ backgroundAt: Date.now() });
  },
  /** L'app revient au premier plan : verrouille si le délai choisi est dépassé. */
  cameBack() {
    if (!state.enabled || state.backgroundAt === null) return;
    const away = Date.now() - state.backgroundAt;
    emit({ backgroundAt: null, ...(away >= DELAY_MS[state.delay] ? { locked: true } : {}) });
  },
  lockNow(): boolean {
    if (!state.enabled) return false;
    emit({ locked: true });
    return true;
  },
  unlock() {
    emit({ locked: false });
  },
};
