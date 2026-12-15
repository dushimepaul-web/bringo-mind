// API Assistant intelligent (contrat 2.11.0) : conversations, messages, pièces jointes, historique, usage.
import { Platform } from 'react-native';

import { api, getAll, getPage } from '@/lib/api';

export type ConversationDto = {
  id: string;
  title: string;
  last_message_at: string;
  archived_at: string | null;
  created_at: string;
};

export type MessageDto = {
  id: string;
  role: string;
  kind: string;
  content: string;
  created_at: string;
  choices: Record<string, unknown>[];
  actions: Record<string, unknown>[];
  attachments: Record<string, unknown>[];
  needs_verification: boolean;
};

export type ConversationDetail = ConversationDto & { messages: MessageDto[]; active_run: unknown | null };

export type PostedOut = { conversation_id: string; message_id: string; run_id: string | null };

export type HistoryDto = {
  id: string;
  conversation_id: string | null;
  created_at: string;
  intent: string | null;
  result: string | null;
  error_code: string | null;
  status: 'queued' | 'running' | 'retrying' | 'awaiting_clarification' | 'completed' | 'failed' | 'expired' | 'cancelled';
  actions: { id: string; action_type: string; status: string; preview: string | null; executed_at: string | null }[];
  tools: { tool_name: string; status: string; error_code: string | null }[];
};

export type AssistantUsageDto = { used: number; limit: number; period: string };

/** Pièce jointe d'un message (`AttachmentOut`). */
export type AttachmentDto = {
  id: string;
  conversation_id: string | null;
  message_id: string | null;
  file_name: string;
  mime_type: string;
  file_size: number;
  processing_status: string;
  error_code: string | null;
  page_count: number | null;
  created_at: string;
};

export const assistantApi = {
  list: (status?: 'active' | 'archived' | 'deleted') =>
    getAll<ConversationDto>('/assistant/conversations', { ...(status ? { status } : {}) }),
  create: (content: string, attachmentIds?: string[]) =>
    api.post<PostedOut>('/assistant/conversations', { content, ...(attachmentIds?.length ? { attachment_ids: attachmentIds } : {}) }),
  get: (id: string) => api.get<ConversationDetail>(`/assistant/conversations/${id}`),
  rename: (id: string, title: string) => api.patch<ConversationDto>(`/assistant/conversations/${id}`, { title }),
  send: (id: string, content: string, attachmentIds?: string[]) =>
    api.post<PostedOut>(`/assistant/conversations/${id}/messages`, { content, ...(attachmentIds?.length ? { attachment_ids: attachmentIds } : {}) }),
  remove: (id: string) => api.delete(`/assistant/conversations/${id}`),
  archive: (id: string) => api.post(`/assistant/conversations/${id}/archive`),
  unarchive: (id: string) => api.post(`/assistant/conversations/${id}/unarchive`),
  /** API-AST-007 : restaurer une conversation supprimée (30 jours). */
  restore: (id: string) => api.post<ConversationDto>(`/assistant/conversations/${id}/restore`),
  deleteMessage: (conversationId: string, messageId: string) =>
    api.delete(`/assistant/conversations/${conversationId}/messages/${messageId}`),
  /** Journal des demandes traitées par Kora (paginé, `HistoryOut`). */
  history: (limit = 50) => getPage<HistoryDto>('/assistant/history', { limit }),
  /** Quota de messages de la période (`UsageOut { used, limit, period }`). */
  usage: () => api.get<AssistantUsageDto>('/assistant/usage'),

  /** API-AST-011 : téléverser un fichier (multipart), ensuite joint à un message via `attachment_ids`. */
  uploadAttachment: async (file: { uri: string; name: string; mimeType: string }) => {
    const form = new FormData();
    if (Platform.OS === 'web') {
      const blob = await (await fetch(file.uri)).blob();
      form.append('file', blob, file.name);
    } else {
      form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
    }
    return api.upload<AttachmentDto>('/assistant/attachments', form);
  },

  /** API-AST-012 : téléchargement authentifié du fichier d'origine (réponse hors enveloppe). */
  attachmentDownloadPath: (id: string) => `/assistant/attachments/${id}/download`,

  /** API-AST-013 : suppression d'une pièce jointe. */
  removeAttachment: (id: string) => api.delete(`/assistant/attachments/${id}`),
};
