// API Revue des extractions (contrat 2.11.0, docs/backend/modules/04_intelligence_documentaire.md).
// Une extraction est ce que Kora a repéré dans un élément de la boîte de réception :
// champs (nom → valeur) et tâches proposées. L'utilisateur corrige, puis confirme ou rejette.
import { api } from '@/lib/api';

export type ReviewStatus = 'pending' | 'confirmed' | 'rejected' | 'not_required';

export type ExtractionField = { name: string; value: string | null };

export type ProposedTask = {
  title: string;
  description?: string | null;
  category?: string | null;
  priority?: string | null;
  due_date?: string | null;
  due_time?: string | null;
  [key: string]: unknown;
};

/** Extraction telle que renvoyée par l'API (`ExtractionOut`). */
export type ExtractionDto = {
  id: string;
  source_item_id: string;
  document_id: string | null;
  provider: string;
  model: string | null;
  document_type: string | null;
  issuer: string | null;
  fields: ExtractionField[];
  proposed_tasks: ProposedTask[];
  confidence: number | null;
  review_status: ReviewStatus;
  reviewed_at: string | null;
  created_at: string;
  requires_review?: boolean;
};

export const extractionsApi = {
  /** API-EXT-001 : extractions d'un élément de la boîte de réception, les plus récentes d'abord. */
  list: (sourceItemId: string) =>
    api.get<ExtractionDto[] | null>('/extractions', { query: { source_item_id: sourceItemId } }),

  /** API-EXT-002 : détail d'une extraction. */
  get: (id: string) => api.get<ExtractionDto>(`/extractions/${id}`),

  /** API-EXT-003 : correction d'un champ extrait (avant la décision). */
  correctField: (id: string, name: string, value: string | null) =>
    api.patch<ExtractionDto>(`/extractions/${id}/fields`, { name, value }),

  /** API-EXT-004 : confirmation (création des tâches retenues). Idempotency-Key conseillée. */
  confirm: (id: string, tasks: ProposedTask[], idempotencyKey: string) =>
    api.post<unknown>(`/extractions/${id}/confirm`, { tasks }, { idempotencyKey }),

  /** API-EXT-005 : rejet (aucune tâche créée). */
  reject: (id: string) => api.post(`/extractions/${id}/reject`),
};
