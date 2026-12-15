// API Actions assistées par l'IA (contrat 2.11.0) : demandes d'action (e-mail, calendrier…) à approuver.
import { api } from '@/lib/api';

export type ActionStatus =
  | 'pending_approval'
  | 'expired'
  | 'approved'
  | 'rejected'
  | 'executing'
  | 'succeeded'
  | 'failed'
  | 'cancelled';

export type ActionRequestDto = {
  id: string;
  task_id: string | null;
  action_type: string;
  parameters: Record<string, unknown>;
  preview: string | null;
  status: ActionStatus;
  parameters_hash: string | null;
  category: number;
  approved_at: string | null;
  executed_at: string | null;
  result: Record<string, unknown> | null;
  error: string | null;
  created_at: string;
  expires_at: string | null;
  conversation_id: string | null;
  executable: boolean;
};

export const actionRequestsApi = {
  list: (status?: ActionStatus) => api.get<ActionRequestDto[] | null>('/action-requests', { query: { ...(status ? { status } : {}) } }),
  create: (actionType: string, parameters: Record<string, unknown>, instructions?: string) =>
    api.post<ActionRequestDto>('/action-requests', { action_type: actionType, parameters, instructions: instructions ?? null }),
  /** Corriger un brouillon avant approbation (`ActionUpdate { to?, subject?, body? }`). */
  update: (id: string, patch: { to?: string | null; subject?: string | null; body?: string | null }) =>
    api.patch<ActionRequestDto>(`/action-requests/${id}`, patch),
  /** Approuver : le serveur exige l'empreinte des paramètres vus par la personne (`ApproveIn`). */
  approve: (id: string, parametersHash: string) =>
    api.post<ActionRequestDto>(`/action-requests/${id}/approve`, { parameters_hash: parametersHash }),
  /** Action réalisée à la main par la personne (`CompletionIn { note? }`). */
  confirmDone: (id: string, note?: string) => api.post<ActionRequestDto>(`/action-requests/${id}/confirm-done`, { note: note ?? null }),
  reject: (id: string) => api.post<ActionRequestDto>(`/action-requests/${id}/reject`),
};
