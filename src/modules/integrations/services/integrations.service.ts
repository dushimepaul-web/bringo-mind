// API Intégrations (contrat 2.11.0) : comptes e-mail (gmail/outlook) et calendriers externes.
import { api } from '@/lib/api';

export type MailAccountDto = {
  id: string;
  provider: 'gmail' | 'outlook';
  status: string;
  last_synced_at: string | null;
  account_email: string | null;
  can_send: boolean;
};

export type MailMessageDto = {
  id: string;
  account_id: string;
  sender: string | null;
  subject: string | null;
  received_at: string;
  snippet: string | null;
  summary: string | null;
  category_id: string | null;
  importance: string | null;
  proposals: Record<string, unknown>[];
  labels?: unknown[];
  excluded: boolean;
  archived_at: string | null;
};

export type CalendarLinkDto = {
  id: string;
  provider: string;
  status: string;
  last_synced_at: string | null;
  last_error: string | null;
  account_email: string | null;
};

export const mailApi = {
  /** URL d'autorisation OAuth ; `send` demande aussi le droit d'envoyer des e-mails. */
  authorize: (provider: 'gmail' | 'outlook', send = false) => api.get<{ url: string }>(`/mail/${provider}/authorize`, { query: { send } }),
  accounts: () => api.get<MailAccountDto[]>('/mail/accounts'),
  removeAccount: (id: string) => api.delete(`/mail/accounts/${id}`),
  sync: (id: string) => api.post(`/mail/accounts/${id}/sync`),
  messages: (query?: { q?: string; account_id?: string; archived?: boolean; page?: number; page_size?: number }) =>
    api.get<{ items: MailMessageDto[]; total: number }>('/mail/messages', { query }),
  message: (id: string) => api.get<MailMessageDto>(`/mail/messages/${id}`),
  /** Archiver / désarchiver (`FlagIn { value }`). */
  archive: (id: string, value = true) => api.post<MailMessageDto>(`/mail/messages/${id}/archive`, { value }),
  /** Exclure de l'analyse par l'IA (`FlagIn { value }`). */
  exclude: (id: string, value = true) => api.post<MailMessageDto>(`/mail/messages/${id}/exclude`, { value }),
  removeMessage: (id: string) => api.delete(`/mail/messages/${id}`, { query: { confirm: true } }),
  /** Brouillon de réponse : crée une action à approuver (jamais envoyée sans accord). */
  sendDraft: (accountId: string, to: string, subject: string, body: string, messageId?: string) =>
    api.post<{ id: string; status: string }>('/mail/drafts', { account_id: accountId, to, subject, body, message_id: messageId ?? null }),
  acceptProposal: (
    messageId: string,
    index: number,
    proposal: { title?: string | null; date?: string | null; time?: string | null; duration_minutes?: number | null; calendar_link_id?: string | null } = {},
  ) => api.post<Record<string, unknown>>(`/mail/messages/${messageId}/proposals/${index}/accept`, proposal),
  rejectProposal: (messageId: string, index: number) =>
    api.post(`/mail/messages/${messageId}/proposals/${index}/reject`),
};

export const calendarLinksApi = {
  authorize: (provider: string) => api.get<{ url: string }>(`/calendars/${provider}/authorize`),
  /** Fournisseurs configurés sur le serveur (`ProvidersOut { google, microsoft }`). */
  providers: () => api.get<{ google: boolean; microsoft: boolean }>('/calendars/providers'),
  list: () => api.get<CalendarLinkDto[]>('/calendars'),
  remove: (linkId: string) => api.delete(`/calendars/${linkId}`),
  sources: (linkId: string) => api.get<{ id: string; name: string; is_primary: boolean; selected: boolean }[]>(`/calendars/${linkId}/sources`),
  select: (linkId: string, calendarId: string, selected: boolean) =>
    api.put(`/calendars/${linkId}/sources/${calendarId}`, { selected }),
  sync: (linkId: string) => api.post(`/calendars/${linkId}/sync`),
};
