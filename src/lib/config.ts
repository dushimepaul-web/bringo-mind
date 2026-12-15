/**
 * Configuration réseau.
 *
 * EXPO_PUBLIC_API_URL contient l'hôte de l'API, SANS le préfixe de version
 * (ex. https://api.exemple.com). Le préfixe /api/v1 est ajouté ici, une seule fois.
 * Ne jamais placer de secret dans une variable EXPO_PUBLIC_* : elle est embarquée dans l'app.
 */
import { Platform } from 'react-native';

const rawApiUrl = process.env.EXPO_PUBLIC_API_URL ?? '';

export const API_URL = rawApiUrl.replace(/\/+$/, '');

export const API_VERSION_PREFIX = '/api/v1';

// Web : l'API est servie sur la même origine que l'application (proxy Metro en développement,
// déploiement same-origin en production) → base relative, sans CORS ni cookie cross-site.
// Natif : origine absolue EXPO_PUBLIC_API_URL ; le cookie est conservé par le magasin natif.
export const API_BASE_URL =
  Platform.OS === 'web' ? API_VERSION_PREFIX : API_URL ? `${API_URL}${API_VERSION_PREFIX}` : '';

/** Délai maximal d'une requête avant abandon. */
export const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Source des données :
 * - « api » (par défaut dès qu'une URL d'API est configurée) : vraie API ;
 * - « demo » : données de démonstration en mémoire, aucune requête réseau (à demander explicitement).
 * Les écrans ne changent pas : seuls les services des modules lisent ce réglage.
 */
const requestedMode = process.env.EXPO_PUBLIC_DATA_MODE;

export const DATA_MODE: 'demo' | 'api' =
  requestedMode === 'demo' ? 'demo' : API_BASE_URL ? 'api' : 'demo';

export const IS_DEMO = DATA_MODE === 'demo';
