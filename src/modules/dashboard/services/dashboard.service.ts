// API Tableau de bord et briefings de planification (contrat 2.11.0).
import { api } from '@/lib/api';

export type DashboardDto = {
  date: string;
  timezone: string;
  preferences: Record<string, unknown>;
  sections: Record<string, { status: string; data: Record<string, unknown> }>;
};

/** Tâche telle que renvoyée dans un briefing (`TaskOut`, champs utiles à l'affichage). */
export type BriefingTaskDto = {
  id: string;
  title: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  due_at: string | null;
  due_date?: string | null;
  due_time?: string | null;
  status: string;
};

/** Briefing de planification (`BriefingOut`). */
export type BriefingDto = {
  date: string;
  period_end: string;
  timezone: string;
  focus: BriefingTaskDto[];
  overdue: BriefingTaskDto[];
  due: BriefingTaskDto[];
  upcoming: BriefingTaskDto[];
  undated: BriefingTaskDto[];
  to_review: BriefingTaskDto[];
  delegable: BriefingTaskDto[];
  reschedule: BriefingTaskDto[];
  conflicts: Record<string, unknown>[];
  totals: Record<string, number>;
};

/** Préférences des synthèses (API-PLN-031/032) : heure quotidienne et jour hebdomadaire. */
export type SummaryPrefsDto = {
  /** Heure de la synthèse quotidienne (0–23). */
  summary_hour: number;
  /** Jour de la synthèse hebdomadaire (0 = lundi … 6 = dimanche). */
  weekly_day: number;
};

export const dashboardApi = {
  /** Tableau de bord du jour. */
  get: () => api.get<DashboardDto>('/dashboard'),
  /** Briefing quotidien (`day` = AAAA-MM-JJ, défaut aujourd'hui) et hebdomadaire (`start` = lundi). */
  dailyBriefing: (day?: string) => api.get<BriefingDto>('/briefings/daily', { query: { day } }),
  weeklyBriefing: (start?: string) => api.get<BriefingDto>('/briefings/weekly', { query: { start } }),
  /** Préférences des synthèses (heure quotidienne, jour hebdomadaire). */
  summaryPreferences: () => api.get<SummaryPrefsDto | null>('/planning/summary-preferences'),
  updateSummaryPreferences: (prefs: SummaryPrefsDto) => api.put<SummaryPrefsDto>('/planning/summary-preferences', prefs),
};
