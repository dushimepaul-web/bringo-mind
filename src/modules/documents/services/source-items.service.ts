// API Boîte de réception universelle (contrat 2.11.0) : éléments sources (textes, documents, e-mails),
// conversions et réglages de la boîte de réception.
import { api, getAll } from '@/lib/api';

export type SourceItemDto = {
  id: string;
  source_type: string;
  origin: string;
  title: string | null;
  body_text: string | null;
  status: string;
  received_at: string;
  processing_error: string | null;
};

export type SourceItemDetailDto = SourceItemDto & {
  documents?: { id: string; original_filename: string; mime_type: string; size_bytes: number; scan_status: string }[];
};

/** Réglages de la boîte de réception (`dict` côté serveur : alias, allowed_senders…). */
export type InboxSettingsDto = { address?: string | null; account_email?: string; allowed_senders?: string[]; daily_limit?: number };

export const sourceItemsApi = {
  list: (query?: { status?: string; source_type?: string; queue?: string }) => getAll<SourceItemDto>('/source-items', query),
  create: (text: string, title?: string) =>
    api.post<SourceItemDto>('/source-items', { text, title: title ?? null, source_type: 'text' }),
  get: (id: string) => api.get<SourceItemDetailDto>(`/source-items/${id}`),
  /** DELETE : le serveur archive l'élément (il n'est pas effacé). */
  remove: (id: string) => api.delete(`/source-items/${id}`),
  /** Transforme l'élément en tâche ou en document (`ConvertIn { target, title?, due_date? }`). */
  convert: (id: string, target: 'task' | 'document', title?: string, dueDate?: string | null) =>
    api.post<Record<string, unknown>>(`/source-items/${id}/convert`, { target, title: title ?? null, due_date: dueDate ?? null }),
  discard: (id: string) => api.post<SourceItemDto>(`/source-items/${id}/discard`),

  /** Réglages : adresse de transfert (alias) et expéditeurs autorisés. */
  inboxSettings: () => api.get<InboxSettingsDto | null>('/inbox/settings'),
  saveInboxSettings: (allowedSenders: string[]) =>
    api.put<InboxSettingsDto | null>('/inbox/settings', { allowed_senders: allowedSenders }),
  inboundEmail: (body: Record<string, unknown>) => api.post('/inbound/email', body),
  inboundEmailEvent: (body: Record<string, unknown>) => api.post('/inbound/email-events', body),
};
