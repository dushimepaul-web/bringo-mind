// Retours tactiles (expo-haptics), respectant la préférence « vibrations » de l'utilisateur.
// Partagé : les écrans et composants l'utilisent sans connaître la préférence. Choix gardé sur l'appareil.
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

const KEY = 'bm.haptics';

let enabled = true;
const listeners = new Set<() => void>();

// Reprend le dernier choix enregistré sur l'appareil.
SecureStore.getItemAsync(KEY)
  .then((saved) => {
    if (saved !== null && (saved === '0' || saved === '1') && (saved === '0') !== enabled) {
      enabled = saved === '1';
      emit();
    }
  })
  .catch(() => undefined);

function emit() {
  for (const listener of listeners) listener();
}

/** Active ou désactive les vibrations (réglage « vibrations » du profil). */
export function setHapticsEnabled(next: boolean) {
  if (next === enabled) return;
  enabled = next;
  emit();
  SecureStore.setItemAsync(KEY, next ? '1' : '0').catch(() => undefined);
}

export function isHapticsEnabled(): boolean {
  return enabled;
}

export function subscribeHaptics(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useHapticsEnabled(): boolean {
  return useSyncExternalStore(subscribeHaptics, isHapticsEnabled, isHapticsEnabled);
}

/** Impact léger (appui, sélection). */
export function hapticLight() {
  if (!enabled) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

/** Impact moyen (action importante). */
export function hapticMedium() {
  if (!enabled) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
}

/** Confirmation d'une opération réussie. */
export function hapticSuccess() {
  if (!enabled) return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}

/** Erreur importante. */
export function hapticError() {
  if (!enabled) return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
}

/** Changement de sélection (segment, bascule). */
export function hapticSelection() {
  if (!enabled) return;
  void Haptics.selectionAsync().catch(() => undefined);
}
