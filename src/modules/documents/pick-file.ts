// Choix d'un fichier sur le téléphone (expo-document-picker, SDK 58).
// Installation requise une fois : `npx expo install expo-document-picker`.
import * as DocumentPicker from 'expo-document-picker';

export type PickedFile = { uri: string; name: string; mimeType: string };

/** Types acceptés par le backend pour les documents (PDF et images). */
const ACCEPTED = ['application/pdf', 'image/*'];

/** Ouvre le sélecteur ; renvoie `null` si la personne annule. */
export async function pickDocumentFile(kind: 'any' | 'image' = 'any'): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: kind === 'image' ? 'image/*' : ACCEPTED,
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType ?? (asset.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
  };
}
