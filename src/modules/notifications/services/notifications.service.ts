// API Notifications (contrat 2.11.0, docs/backend/modules/06_rappels_et_notifications.md) et conversion
// vers le modèle des écrans. `NotificationOut` n'a pas de type : on déduit le lien depuis `link`.
import type { Href } from 'expo-router';

import { api, getPage } from '@/lib/api';
import { notificationRoute } from '@/lib/notification-link';

import type { AppNotification, NotificationKind } from '../store';

/** Notification telle que renvoyée par l'API (`NotificationOut`). */
export type NotificationDto = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
  category: string;
  priority: number;
};

/** Type d'une notification : catégorie du serveur (`task`, `event`, `document`, `household`…), sinon déduit du lien. */
function kindOf(dto: Pick<NotificationDto, 'category' | 'link'>): NotificationKind {
  const category = (dto.category ?? '').toLowerCase();
  if (category === 'event' || category === 'calendar') return 'event';
  if (category === 'document' || category === 'documents') return 'document';
  if (category === 'household') return 'household';
  if (category === 'task' || category === 'reminder') return 'task';
  const link = dto.link ?? '';
  if (/calendar|event/i.test(link)) return 'event';
  if (/document/i.test(link)) return 'document';
  if (/household|member|invite|foyer/i.test(link)) return 'household';
  return 'task';
}

/**
 * Écran à ouvrir. Le lien du serveur suit les routes du site (« /tasks/{id} », « /documents »,
 * « /admin/supervision »…) : on n'ouvre un détail que si le lien porte un identifiant.
 */
function hrefOf(dto: NotificationDto): Href {
  return notificationRoute(dto.link);
}

/** Envoi d'une notification sur un canal (`DeliveryOut`). */
export type DeliveryDto = {
  id: string;
  notification_id: string | null;
  reminder_id: string | null;
  channel: 'in_app' | 'email' | 'web_push';
  category: string;
  provider: string | null;
  status: string;
  attempt_number: number;
  scheduled_for: string;
  attempted_at: string | null;
  accepted_at: string | null;
  error_message: string | null;
};

/** Préférences telles que renvoyées par l'API (`PreferencesOut`). */
export type PreferencesDto = {
  channels: ('in_app' | 'email' | 'web_push')[];
  default_offsets: number[];
  same_day_reminder?: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  all_day_reminder_time: string;
  repeat_unresolved_hours: number | null;
  daily_summary: boolean;
  weekly_summary: boolean;
  escalate_critical: boolean;
  category_overrides: Record<string, unknown>;
};

export function toNotification(dto: NotificationDto): AppNotification {
  return {
    id: dto.id,
    kind: kindOf(dto),
    title: dto.title,
    body: dto.body ?? '',
    at: new Date(dto.created_at),
    read: dto.read_at !== null,
    href: hrefOf(dto),
  };
}

export const notificationsApi = {
  /** API-NOT-005 : les 100 notifications les plus récentes. */
  list: async () => (await getPage<NotificationDto>('/notifications', { limit: 100 })).items,
  /** NOT-003 : marquer une notification comme lue (pas de « non lue » côté serveur). */
  read: (id: string) => api.post(`/notifications/${id}/read`),
  /** NOT-004 : tout marquer comme lu. */
  readAll: () => api.post('/notifications/read-all'),
  /** NOT-005 : supprimer. */
  remove: (id: string) => api.delete(`/notifications/${id}`),
  /** Nombre de notifications non lues. */
  unreadCount: () => api.get<number>('/notifications/unread-count'),
  /** API-NOT-003 / 004 : préférences de notification (canaux, heures de silence, résumés…). */
  preferences: () => api.get<PreferencesDto>('/notifications/preferences'),
  savePreferences: (body: Partial<PreferencesDto>) => api.put<PreferencesDto>('/notifications/preferences', body),
  /** Historique des envois (canal, statut, erreur du fournisseur). */
  deliveries: (limit = 50) => getPage<DeliveryDto>('/notifications/deliveries', { limit }),
  /** API-NOT-020 : enregistre l'appareil pour les notifications push (jeton FCM/APNs). */
  registerPushDevice: (token: string, platform: 'android' | 'ios') =>
    api.post('/notifications/push-devices', { platform, token }),
  /** API-NOT-021 : désinscrit l'appareil (déconnexion). */
  unregisterPushDevice: () => api.delete('/notifications/push-devices'),
};
