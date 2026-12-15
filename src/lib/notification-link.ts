// Conversion d'un lien de notification du backend (« /tasks/{id} », « /documents »…) en route de l'app.
// Partagé : la liste des notifications (module Notifications) et le tap sur une notification push l'utilisent.
import type { Href } from 'expo-router';

export function notificationRoute(link: string | null | undefined): Href {
  const parts = (link ?? '').split('?')[0].split('/').filter(Boolean);
  const [section, id] = parts;
  if (section === 'tasks') return id ? { pathname: '/tasks/detail', params: { id } } : '/tasks';
  if (section === 'calendar' || section === 'events') return id ? { pathname: '/calendar/detail', params: { id } } : '/calendar';
  if (section === 'documents') return id ? { pathname: '/documents/detail', params: { id } } : '/documents';
  if (section === 'reminders') return '/reminders';
  if (section === 'households' || section === 'household') return '/household/members';
  if (section === 'inbox') return '/documents/inbox';
  return '/notifications';
}
