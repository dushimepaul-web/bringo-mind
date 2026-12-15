// Prise de photo et choix d'image (expo-image-picker). Partagé : documents (scan) et profil.
// Renvoie le même format que le choix de fichier ({ uri, name, mimeType }), null si la personne annule.
import * as ImagePicker from 'expo-image-picker';

export type PickedImage = { uri: string; name: string; mimeType: string };

function toName(uri: string): string {
  const base = uri.split('/').pop() || 'image.jpg';
  return base.includes('.') ? base : `${base}.jpg`;
}

function toImage(asset: ImagePicker.ImagePickerAsset): PickedImage {
  return {
    uri: asset.uri,
    name: asset.fileName ?? toName(asset.uri),
    mimeType: asset.mimeType ?? (asset.uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'),
  };
}

/** Demande l'autorisation caméra ; renvoie false si refusée. */
export async function requestCameraPermission(): Promise<boolean> {
  const status = await ImagePicker.requestCameraPermissionsAsync();
  return status.granted;
}

/** Demande l'autorisation galerie ; renvoie false si refusée. */
export async function requestMediaLibraryPermission(): Promise<boolean> {
  const status = await ImagePicker.requestMediaLibraryPermissionsAsync();
  return status.granted;
}

/** Prend une photo avec l'appareil photo. Renvoie null si la personne annule ou refuse. */
export async function takePhoto(): Promise<PickedImage | null> {
  const granted = await requestCameraPermission();
  if (!granted) return null;
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (result.canceled || !result.assets?.length) return null;
  return toImage(result.assets[0]);
}

/** Choisit une image dans la galerie. Renvoie null si la personne annule ou refuse. */
export async function pickImage(): Promise<PickedImage | null> {
  const granted = await requestMediaLibraryPermission();
  if (!granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (result.canceled || !result.assets?.length) return null;
  return toImage(result.assets[0]);
}
