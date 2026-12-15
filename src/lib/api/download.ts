/**
 * Téléchargement authentifié d'un fichier renvoyé hors enveloppe (export de rapport, etc.).
 * - Web : récupère le fichier avec le jeton puis déclenche le téléchargement du navigateur.
 * - iOS / Android : enregistre le fichier dans le dossier Documents de l'app (expo-file-system, SDK 58).
 * Renvoie l'emplacement du fichier (URI locale) ou le nom téléchargé sur le web.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { API_BASE_URL } from '@/lib/config';
import { sessionStore } from '@/lib/session/session-store';

import { refreshSession } from './client';
import { NetworkError } from './errors';

function authHeaders(): Record<string, string> {
  const token = sessionStore.getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function downloadAuthenticated(path: string, fileName: string): Promise<string> {
  const url = `${API_BASE_URL}${path}`;

  if (Platform.OS === 'web') {
    let response = await fetch(url, { headers: authHeaders(), credentials: 'include' });
    if (response.status === 401 && (await refreshSession()) === 'ok') {
      response = await fetch(url, { headers: authHeaders(), credentials: 'include' });
    }
    if (!response.ok) throw new NetworkError();
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return fileName;
  }

  const folder = new Directory(Paths.document, 'telechargements');
  folder.create({ idempotent: true });
  // Le jeton d'accès dure 15 min : on le renouvelle d'abord pour éviter un 401 au milieu du transfert.
  await refreshSession();
  const file = await File.downloadFileAsync(url, folder, { headers: authHeaders(), idempotent: true });
  return file.uri;
}
