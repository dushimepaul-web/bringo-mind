// Notifications push (expo-notifications) : autorisations, jeton natif (FCM/APNs) et gestion des taps.
// Partagé : le module Notifications l'utilise pour l'enregistrement de l'appareil et la navigation.
import * as Notifications from 'expo-notifications';

/** Affiche les notifications reçues pendant que l'app est au premier plan. */
export function configurePushHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Demande (si besoin) l'autorisation de recevoir des notifications. Renvoie true si accordée. */
export async function requestPushPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/**
 * Jeton natif de l'appareil (FCM sur Android, APNs sur iOS) attendu par le backend
 * (`POST /notifications/push-devices`). Renvoie null si indisponible (web, simulateur).
 */
export async function getDevicePushToken(): Promise<string | null> {
  try {
    const token = await Notifications.getDevicePushTokenAsync();
    return token.data;
  } catch {
    return null;
  }
}

/** Écoute les taps sur une notification ; renvoie la fonction de désabonnement. */
export function onPushTap(handler: (link: string | null) => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as { link?: string | null } | undefined;
    handler(data?.link ?? null);
  });
  return () => subscription.remove();
}
