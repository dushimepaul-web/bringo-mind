# BRINGO MIND — TÂCHES BACKEND RESTANTES POUR LE MOBILE

> Contrat : 2.11.0 (`docs/backend/openapi.json`). Vérifié le 7 décembre 2026.
> **Ce document ne liste que ce qu'il reste à faire côté backend pour être consommé par le mobile.**
> Ce qui est déjà en place n'y figure pas.

---

## Priorité 1 — Avatar (à développer, rien n'existe)

Le mobile ne peut pas envoyer de photo : aucune route, aucun champ, aucun modèle.

| # | À faire | Détail |
|---|---|---|
| 1 | `PUT /api/v1/accounts/me/avatar` | `multipart/form-data`, champ `file` ; JPEG/PNG/WebP ≤ 5 Mo ; redimensionner côté serveur (512×512). Réponse : `result = { avatar_url }`. |
| 2 | `DELETE /api/v1/accounts/me/avatar` | Supprime la photo (retour aux initiales). |
| 3 | Ajouter `avatar_url: string \| null` dans `UserOut` | Renvoyé automatiquement par `/auth/login`, `/auth/refresh`, `/accounts/me`. |
| 4 | Modèle + stockage | Champ avatar sur `User`/`UserProfile`, stockage privé, URL signée courte. Purger à la suppression du compte. |

Erreurs attendues : 401, 413, 415, 422.

---

## Priorité 2 — Push (configurer, le code existe déjà)

Les routes `POST`/`DELETE /notifications/push-devices` existent et l'envoi FCM est codé. Il manque **la configuration** : sans elle, l'appareil s'enregistre mais aucun envoi réel n'a lieu.

| # | À faire | Détail |
|---|---|---|
| 1 | Configurer FCM | Renseigner `FCM_PROJECT_ID` et `FCM_SERVICE_ACCOUNT_FILE`, activer le fournisseur `fcm` (Android + iOS). |
| 2 | Vérifier le payload | Inclure `title`, `body` et `data.link` (ex. `/tasks/{id}`) pour la navigation au tap. |
| 3 | Cycle de vie des jetons | Sur `NotRegistered` / `InvalidRegistration`, supprimer le jeton de `push_devices`. |
| 4 | Multi-appareils | Autoriser plusieurs lignes `push_devices` par utilisateur (déjà prévu). |

Note : `DELETE /notifications/push-devices` exige un corps `{ "token": "<jeton>" }` (le mobile doit l'envoyer ; correctif côté mobile).

---

## Priorité 3 — Fournisseurs à activer (sinon 503 ou repli)

| Fournisseur | Variable / clé | Fonctions mobiles débloquées |
|---|---|---|
| `anthropic` | `ANTHROPIC_API_KEY` | Assistant, actions à valider, résumé/extraction documents, planification IA |
| `stt_openai` | clés STT | Notes et commandes vocales |
| `google_cloud` | clés OCR | OCR des documents scannés |
| `google_mail` + OAuth Microsoft | identifiants OAuth | Messagerie + calendrier Outlook |
| `deepl` | clé Deepl | `POST /localization/translate` |
| `frankfurter` | — | `GET /localization/convert` |
| SMTP | config SMTP | Inscription, vérification, mot de passe oublié, invitations |
| Cloudflare Turnstile | `TURNSTILE_SECRET_KEY` | Anti-robot register / resend / forgot-password |
| ClamAV | `CLAMAV_HOST` | Analyse antivirus des fichiers |
| Stripe | clés Stripe | Checkout, portail, factures |

---

## Priorité 4 — Drapeaux de fonctionnalité à activer

| Drapeau | Routes bloquées aujourd'hui (403) |
|---|---|
| `voice.enabled` | `/voice/notes`, `/voice/commands`, `/voice/speech` |
| `email.sync.enabled` | `/mail/*` |
| `billing.enabled` | `/subscriptions/checkout`, `/me/change`, `/me/resume` |
| `calendar.external.enabled` | `/calendars/*`, événements externes |

---

## Priorité 5 — Configuration à fournir au mobile

| # | Élément | Pour |
|---|---|---|
| 1 | `google-services.json` (Android) + `GoogleService-Info.plist` (iOS) | Jeton FCM du projet Firebase commun |
| 2 | `/.well-known/apple-app-site-association` + `/.well-known/assetlinks.json` sur `app.bringomind.com` | Ouvrir les liens e-mail dans l'app |
| 3 | Compte de test avec fonctions activées (`GET /feature-flags`) | Recette mobile |
| 4 | Confirmer l'existence d'un serveur de recette distinct de la production | Tests |

---

## Ordre recommandé

1. Configurer FCM (débloque les push réels).
2. Développer l'avatar (débloque la photo de profil).
3. Activer les fournisseurs et drapeaux.
4. Fournir les fichiers Firebase + liens profonds + compte de test.
