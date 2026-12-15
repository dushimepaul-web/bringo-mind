// API Documents (contrat 2.11.0, docs/backend/modules/03_documents.md) et conversion
// vers le modèle des écrans. L'envoi de fichiers passe par uploadDocument (src/lib/api).
import { Platform } from 'react-native';

import { absoluteUrl, api, getAll, uploadDocument } from '@/lib/api';

import type { DocCategory, DocItem } from '../types';

/** Document tel que renvoyé par l'API (`DocumentOut`). */
export type DocumentDto = {
  id: string;
  title: string | null;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  status: 'uploaded' | 'processing' | 'ready' | 'archived' | 'quarantined' | 'failed_unreadable' | 'awaiting_ai_consent' | 'deleted';
  version: number;
  current_version: number;
  is_sensitive: boolean;
  ai_allowed: boolean;
  document_type: string | null;
  category_id: string | null;
  household_id: string | null;
  source_item_id: string | null;
  expiry_date: string | null;
  retention_until: string | null;
  archived_at: string | null;
  created_at: string;
  summary: string | null;
  tags: string[];
};

export type DocumentCategoryDto = { id: string; name: string };

/** Document en corbeille (`TrashOut`). */
export type TrashDto = DocumentDto & { deleted_at: string; restorable_until?: string | null };

/** État de l'analyse / OCR (`ProcessingOut`). */
export type ProcessingDto = { status: string; retry_count: number; next_retry_at: string | null; error_code: string | null };

/** Version d'un fichier (`VersionOut`). */
export type VersionDto = { version_number: number; file_name: string; mime_type: string; size_bytes: number; created_at: string };

/** Lien signé de courte durée (`LinkOut`). */
export type LinkDto = { url: string; expires_in: number };

export function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

const CATEGORY_NAME: Record<DocCategory, string> = {
  identity: 'identité',
  housing: 'logement',
  health: 'santé',
  taxes: 'impôts',
  bills: 'facture',
};

/** Famille visuelle (couleur, icône) d'une catégorie du serveur, d'après son nom. */
export function familyOf(name: string | undefined): DocCategory {
  const lower = (name ?? '').toLowerCase();
  return (Object.keys(CATEGORY_NAME) as DocCategory[]).find((key) => lower.includes(CATEGORY_NAME[key])) ?? 'bills';
}

function categoryOf(categoryId: string | null, categories: DocumentCategoryDto[]): DocCategory {
  const found = categories.find((entry) => entry.id === categoryId);
  return found ? familyOf(found.name) : 'bills';
}

export function toDocument(dto: DocumentDto, categories: DocumentCategoryDto[] = []): DocItem {
  const status =
    dto.status === 'processing'
      ? 'Analyse en cours…'
      : dto.status === 'failed_unreadable'
        ? 'Analyse impossible'
        : dto.status === 'awaiting_ai_consent'
          ? 'Consentement IA requis'
          : dto.status === 'quarantined'
            ? 'En quarantaine'
            : undefined;
  return {
    id: dto.id,
    title: dto.title ?? dto.original_filename,
    fileType: dto.mime_type.includes('pdf') ? 'PDF' : 'Image',
    size: formatSize(dto.size_bytes),
    category: categoryOf(dto.category_id, categories),
    scope: dto.household_id ? 'household' : 'personal',
    addedAt: new Date(dto.created_at),
    // Le serveur n'indique pas qui a ajouté le document : rien d'inventé.
    addedBy: '',
    status,
    ...(dto.expiry_date ? { due: { date: new Date(dto.expiry_date), label: 'Expire le' } } : {}),
    version: dto.version,
    categoryId: dto.category_id,
    categoryName: categories.find((entry) => entry.id === dto.category_id)?.name ?? 'Non classé',
    fileName: dto.original_filename,
    sizeBytes: dto.size_bytes,
    sensitive: dto.is_sensitive,
  };
}

export const documentsApi = {
  /** DOC-003 : documents visibles, du plus récent au plus ancien. */
  list: () => getAll<DocumentDto>('/documents', { sort: 'created_at', limit: 100 }),

  /** DOC-004 : détail d'un document. */
  get: (id: string) => api.get<DocumentDto>(`/documents/${id}`),

  /** DOC-005 : modifier les métadonnées (titre, catégorie, tags…). */
  update: (id: string, version: number, patch: { title?: string; category_id?: string | null; household_id?: string | null; tags?: string[] }) =>
    api.patch<DocumentDto>(`/documents/${id}`, { ...patch, version }),

  /** Archiver / désarchiver / restaurer (corbeille). */
  archive: (id: string) => api.post<DocumentDto>(`/documents/${id}/archive`),
  unarchive: (id: string) => api.post<DocumentDto>(`/documents/${id}/unarchive`),
  restore: (id: string) => api.post<DocumentDto>(`/documents/${id}/restore`),

  /** Suppression (définitive, `confirm=true` court-circuite la corbeille). */
  remove: (id: string, confirm = true) => api.delete(`/documents/${id}`, { query: { confirm } }),
  trash: () => getAll<TrashDto>('/documents/trash'),
  /** Documents archivés (masqués de la liste principale). */
  // `archived=true` renvoie aussi les documents actifs (vérifié en direct) : on garde ceux qui ont `archived_at`.
  archived: async () =>
    (await getAll<DocumentDto>('/documents', { archived: true, sort: 'created_at', limit: 100 })).filter((doc) => !!doc.archived_at),

  /** Envoi d'un nouveau document (trois temps : init → PUT signé → confirm). */
  upload: (file: { uri: string; name: string; mimeType: string; extra?: Record<string, unknown> }) => uploadDocument(file),

  /** DOC-001 bis : dépôt direct multipart en une requête (petits fichiers). Réponse : { document, duplicate }. */
  directUpload: async (file: { uri: string; name: string; mimeType: string; analyze?: boolean }) => {
    const form = new FormData();
    if (Platform.OS === 'web') {
      const blob = await (await fetch(file.uri)).blob();
      form.append('file', blob, file.name);
    } else {
      form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
    }
    form.append('analyze', String(file.analyze ?? true));
    return api.upload<{ document: { id: string }; duplicate: boolean }>('/documents', form);
  },

  /** DOC-004 bis : confirmation d'identité avant l'accès à un document sensible. */
  reauthenticate: (password: string) => api.post('/documents/reauthenticate', { password }),

  /** Analyse et OCR. */
  reprocess: (id: string) => api.post<DocumentDto>(`/documents/${id}/reprocess`),
  processing: (id: string) => api.get<ProcessingDto | null>(`/documents/${id}/processing`),
  summary: (id: string) => api.post<DocumentDto>(`/documents/${id}/summary`),

  /** Consentement à l'analyse par l'IA. */
  setAiConsent: (id: string, allowed: boolean) => api.post<DocumentDto>(`/documents/${id}/ai-consent`, { allowed }),

  /** Échéance de conservation. */
  setExpiry: (id: string, expiryDate: string | null) => api.put<DocumentDto>(`/documents/${id}/expiry`, { expiry_date: expiryDate }),

  /** Lien temporaire signé pour voir ou télécharger le fichier (DOC-LINK, `LinkIn { purpose }`). */
  links: async (id: string, purpose: 'preview' | 'download' = 'preview', version?: number): Promise<LinkDto> => {
    const link = await api.post<LinkDto>(`/documents/${id}/links`, { purpose, version: version ?? null });
    return { ...link, url: absoluteUrl(link.url) };
  },

  /** Versions. */
  versions: (id: string) => api.get<VersionDto[] | null>(`/documents/${id}/versions`),
  deleteVersion: (id: string, number: number) => api.delete(`/documents/${id}/versions/${number}`),
  restoreVersion: (id: string, number: number) => api.post(`/documents/${id}/versions/${number}/restore`),

  /** Téléchargement direct du fichier (réponse hors enveloppe : voir downloadAuthenticated). */
  downloadPath: (id: string) => `/documents/${id}/download`,

  /** Catégories (liste, création, renommage, suppression) et étiquettes disponibles. */
  categories: () => api.get<DocumentCategoryDto[]>('/document-categories'),
  createCategory: (name: string) => api.post<DocumentCategoryDto>('/document-categories', { name }),
  renameCategory: (id: string, name: string) => api.patch<DocumentCategoryDto>(`/document-categories/${id}`, { name }),
  deleteCategory: (id: string) => api.delete(`/document-categories/${id}`),

  /** Foyer actif de la personne (pour partager un document), ou null. */
  household: async (): Promise<{ id: string; name: string } | null> => {
    const households = await getAll<{ id: string; name: string }>('/households');
    return households[0] ? { id: households[0].id, name: households[0].name } : null;
  },
  tags: () => api.get<string[]>('/document-tags'),
};

/** Retrouve l'identifiant d'une catégorie à partir de son nom affiché. */
export function categoryIdOf(category: DocCategory, categories: DocumentCategoryDto[]): string | null {
  const key = CATEGORY_NAME[category];
  return categories.find((entry) => entry.name.toLowerCase().includes(key))?.id ?? null;
}
