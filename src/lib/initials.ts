// Initiales affichées dans l'avatar (« Nturo Methoucelas » → « NM »). Démo : « CM » (Claire Martin).
import { IS_DEMO } from '@/lib/config';

export function initialsOf(name: string | null | undefined, email?: string | null): string {
  if (IS_DEMO) return 'CM';
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (email ?? '?').slice(0, 2).toUpperCase();
}

/** Prénom pour les salutations (« Bonjour Nturo »). */
export function firstNameOf(name: string | null | undefined): string {
  if (IS_DEMO) return 'Claire';
  return (name ?? '').trim().split(/\s+/)[0] ?? '';
}
