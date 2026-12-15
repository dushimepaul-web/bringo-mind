// Biométrie de l'appareil (expo-local-authentication) : Face ID, empreinte ou code du téléphone.
// Partagé : l'écran de verrouillage et le module Profil l'utilisent.
// Aucune donnée biométrique n'est stockée ni envoyée : l'app reçoit seulement « reconnu / non reconnu ».
import * as LocalAuthentication from 'expo-local-authentication';

export type BiometricKind = 'face' | 'fingerprint' | 'none';

export type BiometricSupport = {
  /** Le téléphone possède un capteur biométrique. */
  available: boolean;
  /** Au moins une empreinte / un visage est enregistré. */
  enrolled: boolean;
  kind: BiometricKind;
  /** Libellé lisible (« Face ID », « empreinte digitale »…). */
  label: string;
};

let cached: BiometricSupport | null = null;

/** Détecte (et met en cache) les capacités biométriques de l'appareil. */
export async function detectBiometricSupport(): Promise<BiometricSupport> {
  if (cached) return cached;
  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const fingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    const kind: BiometricKind = face ? 'face' : fingerprint ? 'fingerprint' : 'none';
    cached = {
      available: hasHardware,
      enrolled: isEnrolled,
      kind,
      label: face ? 'Face ID' : fingerprint ? 'empreinte digitale' : 'biométrie',
    };
  } catch {
    cached = { available: false, enrolled: false, kind: 'none', label: 'biométrie' };
  }
  return cached;
}

/**
 * Demande la reconnaissance biométrique.
 * - `fallbackToPasscode` : autorise le code du téléphone comme secours (sinon biométrie uniquement).
 * Renvoie true si la personne est reconnue (ou si le code de secours est saisi).
 */
export async function authenticateBiometric(prompt: string, fallbackToPasscode: boolean): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: prompt,
      cancelLabel: 'Annuler',
      disableDeviceFallback: !fallbackToPasscode,
    });
    return result.success;
  } catch {
    return false;
  }
}
