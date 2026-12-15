// Mémoire partagée par les écrans du module Documents.
// Mode « demo » : données de démonstration. Mode « api » : mise à jour optimiste puis requête.
import { useSyncExternalStore } from 'react';

import { userMessage } from '@/lib/api';
import { IS_DEMO } from '@/lib/config';

import { DEMO_DOCUMENTS, scannedDocument } from './data';
import { categoryIdOf, documentsApi, familyOf, toDocument, type DocumentCategoryDto, type DocumentDto } from './services/documents.service';
import type { DocCategory, DocItem, DocScope } from './types';

type Snapshot = {
  documents: DocItem[];
  flash: { text: string; undo?: () => void } | null;
  /** Mode « api » : catégories réelles du serveur. */
  categories: DocumentCategoryDto[];
  /** Mode « api » : foyer actif (partage des documents), ou null sans foyer. */
  household: { id: string; name: string } | null;
};

// Mode « api » : liste vide jusqu'à la réponse du serveur (jamais de documents de démonstration).
let state: Snapshot = { documents: IS_DEMO ? DEMO_DOCUMENTS : [], flash: null, categories: [], household: null };
let categories: DocumentCategoryDto[] = [];
const listeners = new Set<() => void>();

function emit(next: Partial<Snapshot>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => state;

function update(id: string, patch: Partial<DocItem>) {
  emit({ documents: state.documents.map((doc) => (doc.id === id ? { ...doc, ...patch } : doc)) });
}

function replace(localId: string, dto: DocumentDto) {
  emit({ documents: state.documents.map((doc) => (doc.id === localId ? toDocument(dto, categories) : doc)) });
}

/** Mode « api » : envoie la requête ; en cas d'échec, annule la modification locale. */
function remote<T>(call: () => Promise<T>, onSuccess: (result: T) => void, rollback: () => void) {
  if (IS_DEMO) return;
  call()
    .then(onSuccess)
    .catch((error: unknown) => {
      rollback();
      emit({ flash: { text: userMessage(error) } });
    });
}

export function useDocumentsState(): Snapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useDocument(id: string | undefined): DocItem | undefined {
  const { documents } = useDocumentsState();
  // Sans identifiant (lien générique), on ouvre le document à vérifier.
  return documents.find((doc) => doc.id === (id ?? (IS_DEMO ? 'engie' : '')));
}

export const documentActions = {
  rename(id: string, title: string) {
    const before = state.documents.find((doc) => doc.id === id);
    if (!before) return;
    update(id, { title: title.trim() });
    remote(() => documentsApi.update(id, before.version ?? 1, { title: title.trim() }), (dto) => replace(id, dto), () => update(id, before));
  },
  move(id: string, category: DocCategory) {
    const before = state.documents.find((doc) => doc.id === id);
    if (!before) return;
    update(id, { category });
    remote(
      () => documentsApi.update(id, before.version ?? 1, { category_id: categoryIdOf(category, categories) }),
      (dto) => replace(id, dto),
      () => update(id, before),
    );
  },
  /** Mode « api » : range le document dans une catégorie du serveur (null = sans catégorie). */
  moveTo(id: string, categoryId: string | null) {
    const before = state.documents.find((doc) => doc.id === id);
    if (!before) return;
    const found = state.categories.find((entry) => entry.id === categoryId);
    update(id, { categoryId, categoryName: found?.name ?? 'Non classé', category: familyOf(found?.name) });
    remote(() => documentsApi.update(id, before.version ?? 1, { category_id: categoryId }), (dto) => replace(id, dto), () => update(id, before));
  },
  /** Personnel ↔ partagé avec le foyer (mode « api » : PATCH household_id). */
  setScope(id: string, scope: DocScope): () => void {
    const before = state.documents.find((doc) => doc.id === id);
    if (!before) return () => undefined;
    update(id, { scope });
    const send = (target: DocScope) => {
      const current = state.documents.find((doc) => doc.id === id);
      remote(
        () => documentsApi.update(id, current?.version ?? before.version ?? 1, { household_id: target === 'household' ? (state.household?.id ?? null) : null }),
        (dto) => replace(id, dto),
        () => update(id, { scope: before.scope }),
      );
    };
    send(scope);
    return () => {
      update(id, { scope: before.scope });
      send(before.scope);
    };
  },
  /** Archiver un document (POST /archive : masqué de la liste, conservé ; ≠ corbeille). */
  archive(id: string): () => void {
    const before = state.documents.find((doc) => doc.id === id);
    if (!before) return () => undefined;
    emit({ documents: state.documents.filter((entry) => entry.id !== id) });
    const putBack = () => {
      if (state.documents.some((entry) => entry.id === id)) return;
      emit({ documents: [before, ...state.documents] });
    };
    remote(() => documentsApi.archive(id), () => undefined, putBack);
    return putBack;
  },
  confirmReview(id: string) {
    update(id, { review: false });
  },
  saveFields(id: string, values: Record<string, string>) {
    const doc = state.documents.find((entry) => entry.id === id);
    if (!doc?.extracted) return;
    update(id, {
      review: false,
      extracted: doc.extracted.map((field) => (values[field.key] != null ? { ...field, value: values[field.key] } : field)),
    });
  },
  remove(id: string): () => void {
    const index = state.documents.findIndex((doc) => doc.id === id);
    const doc = state.documents[index];
    emit({ documents: state.documents.filter((entry) => entry.id !== id) });
    const putBack = () => {
      if (!doc || state.documents.some((entry) => entry.id === id)) return;
      const copy = [...state.documents];
      copy.splice(index, 0, doc);
      emit({ documents: copy });
    };
    remote(() => documentsApi.remove(id), () => undefined, putBack);
    return putBack;
  },
  /**
   * Envoie un fichier choisi sur le téléphone (DOC-001 → PUT signé → confirm), puis l'ajoute en tête.
   * Démo : ajoute la quittance de démonstration. Renvoie l'identifiant du document créé.
   */
  async upload(file: { uri: string; name: string; mimeType: string }): Promise<string> {
    if (IS_DEMO) return documentActions.scan();
    const { documentId } = await documentsApi.upload(file);
    const dto = await documentsApi.get(documentId);
    emit({ documents: [toDocument(dto, categories), ...state.documents.filter((doc) => doc.id !== documentId)] });
    return documentId;
  },
  /** Remplace un document après une action serveur (analyse, consentement IA, échéance…). */
  applyRemote(dto: DocumentDto) {
    if (state.documents.some((doc) => doc.id === dto.id)) replace(dto.id, dto);
    else emit({ documents: [toDocument(dto, categories), ...state.documents] });
  },
  /** Retire un document de la liste locale (passé en corbeille ou supprimé ailleurs). */
  forget(id: string) {
    emit({ documents: state.documents.filter((doc) => doc.id !== id) });
  },
  /** Démo : un scan ajoute une quittance à vérifier. */
  scan(): string {
    const doc = scannedDocument();
    emit({ documents: [doc, ...state.documents] });
    return doc.id;
  },
  setFlash(flash: Snapshot['flash']) {
    emit({ flash });
  },
};

/** Charge les documents, les catégories et le foyer depuis l'API (mode « api ») ; ne fait rien en démo. */
export async function syncDocuments(): Promise<void> {
  if (IS_DEMO) return;
  const [items, cats, household] = await Promise.all([
    documentsApi.list(),
    documentsApi.categories(),
    documentsApi.household().catch(() => null),
  ]);
  categories = cats ?? [];
  emit({ documents: items.map((dto) => toDocument(dto, categories)), categories, household });
}

/** Mode « api » : charge un document absent de la liste (lien direct). Ne lève pas d'erreur. */
export async function ensureDocument(id: string): Promise<void> {
  if (IS_DEMO || state.documents.some((doc) => doc.id === id)) return;
  try {
    if (!categories.length) {
      categories = (await documentsApi.categories()) ?? [];
      emit({ categories });
    }
    documentActions.applyRemote(await documentsApi.get(id));
  } catch {
    // Introuvable ou hors ligne : l'écran affiche « Document introuvable ».
  }
}

/** Recalcule le nom de catégorie affiché sur chaque document (après renommage ou suppression). */
function relabel() {
  emit({
    categories,
    documents: state.documents.map((doc) => {
      const found = categories.find((entry) => entry.id === doc.categoryId);
      return found ? { ...doc, categoryName: found.name, category: familyOf(found.name) } : { ...doc, categoryId: null, categoryName: 'Non classé' };
    }),
  });
}

/** Gestion des catégories du serveur (écran « Gérer les catégories »). Lèvent l'erreur pour l'écran. */
export const categoryActions = {
  async create(name: string) {
    const dto = await documentsApi.createCategory(name.trim());
    categories = [...categories, dto];
    relabel();
  },
  async rename(id: string, name: string) {
    const dto = await documentsApi.renameCategory(id, name.trim());
    categories = categories.map((entry) => (entry.id === id ? dto : entry));
    relabel();
  },
  async remove(id: string) {
    await documentsApi.deleteCategory(id);
    categories = categories.filter((entry) => entry.id !== id);
    relabel();
  },
};
