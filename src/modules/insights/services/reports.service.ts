// API Reporting / Analyses (contrat 2.11.0) : rapports métier, exports, vues enregistrées, planifications.
import { api } from '@/lib/api';

export type ReportArea = 'summary' | 'tasks' | 'planning' | 'reminders' | 'inbox-ocr' | 'household' | 'subscriptions' | 'vault' | 'ai-actions';

export type ReportFormat = 'csv' | 'pdf';
export type ScheduleFrequency = 'weekly' | 'monthly';

export type ExportDto = {
  id: string;
  report: string;
  format: ReportFormat;
  status: 'pending' | 'ready' | 'failed' | 'expired';
  filename: string | null;
  size_bytes: number | null;
  expires_at: string | null;
  error: string | null;
  created_at: string;
};

export type SavedViewDto = { id: string; name: string; report: string; filters: Record<string, unknown>; updated_at: string };

export type ScheduleDto = {
  id: string;
  report: string;
  frequency: ScheduleFrequency;
  format: ReportFormat;
  filters: Record<string, unknown>;
  active: boolean;
  next_run_at: string;
  last_sent_at: string | null;
  last_error: string | null;
};

export const reportsApi = {
  /** Rapport principal (kpis, graphiques, ventilations). */
  report: (area: ReportArea, query?: Record<string, string | number | boolean | null | undefined>) =>
    api.get<Record<string, unknown>>(`/reports/${area}`, { query }),

  /** Détail (lignes) d'un rapport. */
  details: (area: ReportArea, query?: Record<string, string | number | boolean | null | undefined>) =>
    api.get<Record<string, unknown>>(`/reports/${area}/details`, { query }),

  /** Exports CSV / PDF (traitement asynchrone : pending → ready). */
  exports: () => api.get<ExportDto[] | null>('/reports/exports'),
  createExport: (body: { report: ReportArea; format: ReportFormat; filters?: Record<string, unknown> }) =>
    api.post<ExportDto>('/reports/exports', body),
  exportStatus: (id: string) => api.get<ExportDto>(`/reports/exports/${id}`),
  /** URL de téléchargement (réponse directe, hors enveloppe : à ouvrir avec le jeton). */
  exportDownloadPath: (id: string) => `/reports/exports/${id}/download`,

  savedViews: () => api.get<SavedViewDto[] | null>('/reports/saved-views'),
  createSavedView: (body: { name: string; report: ReportArea; filters?: Record<string, unknown> }) =>
    api.post<SavedViewDto>('/reports/saved-views', body),
  updateSavedView: (id: string, body: { name?: string; filters?: Record<string, unknown> }) =>
    api.patch<SavedViewDto>(`/reports/saved-views/${id}`, body),
  deleteSavedView: (id: string) => api.delete(`/reports/saved-views/${id}`),

  schedules: () => api.get<ScheduleDto[] | null>('/reports/schedules'),
  createSchedule: (body: { report: ReportArea; frequency: ScheduleFrequency; format?: ReportFormat; filters?: Record<string, unknown> }) =>
    api.post<ScheduleDto>('/reports/schedules', body),
  updateSchedule: (id: string, body: { active?: boolean; format?: ReportFormat; frequency?: ScheduleFrequency }) =>
    api.patch<ScheduleDto>(`/reports/schedules/${id}`, body),
  deleteSchedule: (id: string) => api.delete(`/reports/schedules/${id}`),
};
