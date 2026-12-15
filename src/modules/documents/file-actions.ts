// Partager et télécharger un document (mode « api »).
// Partager : lien signé de courte durée (POST /documents/{id}/links) envoyé à la feuille de partage du téléphone.
// Télécharger : GET /documents/{id}/download avec le jeton (fichier enregistré sur le téléphone).
import { Share } from 'react-native';

import { downloadAuthenticated, userMessage } from '@/lib/api';

import { documentsApi } from './services/documents.service';
import type { DocItem } from './types';

/** Renvoie le message à afficher (réussite ou erreur). */
export async function shareDocument(doc: DocItem): Promise<string | null> {
  try {
    const link = await documentsApi.links(doc.id, 'download');
    const minutes = Math.max(1, Math.round(link.expires_in / 60));
    await Share.share({ title: doc.title, message: `${doc.title} : ${link.url}`, url: link.url });
    return `Lien valable ${minutes} min`;
  } catch (error) {
    return userMessage(error);
  }
}

export async function downloadDocument(doc: DocItem): Promise<string> {
  try {
    const where = await downloadAuthenticated(documentsApi.downloadPath(doc.id), doc.fileName ?? doc.title);
    return `Document enregistré : ${where.split('/').pop()}`;
  } catch (error) {
    return userMessage(error);
  }
}
