// API Foyer (contrat 2.11.0, docs/backend/modules/08_foyer.md) et conversion vers le modèle des écrans.
import { api, getAll } from '@/lib/api';
import { sessionStore } from '@/lib/session';
import { Tint } from '@/constants/design';

import type { Activity, HouseholdRole, Invitation, Member, SharedDoc, SharedEvent, SharedTask } from '../types';

export type HouseholdDto = {
  id: string;
  name: string;
  owner_id: string;
  created_at: string;
  currency: string | null;
  time_zone: string;
  role: 'owner' | 'admin' | 'member' | 'viewer' | null;
  version: number;
};

/** Membre tel que renvoyé par l'API (`MemberOut`). */
export type MemberDto = {
  user_id: string;
  full_name: string;
  email: string | null;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  joined_at: string;
};

export type InvitationDto = {
  id: string;
  email: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  expires_at: string;
  accepted_at: string | null;
  token: string | null;
};

const COLORS = [Tint.primary, Tint.navy, '#d97706', '#7c3aed', '#db2777'];

function toLocalRole(role: MemberDto['role']): HouseholdRole {
  if (role === 'viewer') return 'member';
  return role;
}

export function toMember(dto: MemberDto, index: number): Member {
  return {
    id: dto.user_id,
    name: dto.full_name,
    email: dto.email ?? '',
    role: toLocalRole(dto.role),
    color: COLORS[index % COLORS.length],
    you: dto.user_id === sessionStore.getUser()?.id,
  };
}

export function toInvitation(dto: InvitationDto): Invitation {
  const role: Invitation['role'] = dto.role === 'member' || dto.role === 'admin' ? dto.role : 'admin';
  return {
    id: dto.id,
    email: dto.email,
    role,
    sentAt: new Date(),
    expiresAt: new Date(dto.expires_at),
  };
}

/** Aperçu d'une invitation avant de l'accepter (`InvitationPreviewOut`). */
export type InvitationPreviewDto = {
  household_name: string;
  invited_by: string | null;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  expires_at: string;
};

/** Activité du foyer (`ActivityOut`). */
export type ActivityDto = {
  kind: string;
  action: string;
  actor_name: string | null;
  is_me: boolean;
  at: string;
  target_id: string | null;
  target_title: string | null;
  role: string | null;
  fields: string[] | null;
};

type SharedTaskDto = { id: string; title: string; status: string; assignee_id: string | null; due_at: string | null; due_date?: string | null; due_all_day: boolean; archived_at?: string | null };
type SharedEventDto = { id: string; title: string; starts_at: string; ends_at: string; all_day: boolean; location: string | null };
type SharedDocDto = { id: string; title: string | null; original_filename: string; mime_type: string; household_id: string | null; created_at: string };

const VERBS: Record<string, string> = {
  created: 'a créé',
  updated: 'a modifié',
  completed: 'a terminé',
  reopened: 'a rouvert',
  deleted: 'a supprimé',
  archived: 'a archivé',
  cancelled: 'a annulé',
  assigned: 'a attribué',
  shared: 'a partagé',
  unshared: 'a retiré du foyer',
  invited: 'a invité',
  joined: 'a rejoint le foyer',
  left: 'a quitté le foyer',
  removed: 'a retiré',
  role_changed: 'a changé le rôle de',
  transferred: 'a transféré la propriété à',
  renamed: 'a renommé le foyer en',
  settings_updated: 'a modifié',
  accepted: 'a accepté l’invitation',
  declined: 'a refusé l’invitation',
};

const KINDS = new Set(['task', 'event', 'document', 'member', 'household']);

export function toActivity(dto: ActivityDto, index: number): Activity {
  const kind = (KINDS.has(dto.kind) ? dto.kind : 'household') as Activity['kind'];
  // Le serveur préfixe parfois l'action par le type (« event_created », « member_joined ») : on garde le verbe.
  const action = dto.action.startsWith(`${dto.kind}_`) ? dto.action.slice(dto.kind.length + 1) : dto.action;
  const target =
    dto.target_title ?? (kind === 'household' ? (action === 'created' || action === 'settings_updated' ? 'le foyer' : '') : kind === 'task' ? 'une tâche' : kind === 'event' ? 'un événement' : kind === 'document' ? 'un document' : '');
  const href: Activity['href'] =
    kind === 'task' && dto.target_id
      ? { pathname: '/tasks/detail', params: { id: dto.target_id } }
      : kind === 'event' && dto.target_id
        ? { pathname: '/calendar/detail', params: { id: dto.target_id } }
        : kind === 'document' && dto.target_id
          ? { pathname: '/documents/detail', params: { id: dto.target_id } }
          : kind === 'member'
            ? '/household/members'
            : undefined;
  return {
    id: `${dto.at}-${index}`,
    who: dto.is_me ? 'me' : (dto.actor_name ?? 'membre'),
    whoName: dto.is_me ? 'Vous' : (dto.actor_name ?? 'Un membre'),
    isMe: dto.is_me,
    kind,
    verb: VERBS[action] ?? action.replace(/_/g, ' '),
    target,
    at: new Date(dto.at),
    href,
  };
}

/** « 2026-11-15 » → Date locale à midi. */
function fromDateOnly(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0);
}

export function toSharedTask(dto: SharedTaskDto): SharedTask | null {
  const hasTime = Boolean(dto.due_at) && !dto.due_all_day;
  const due = hasTime && dto.due_at ? new Date(dto.due_at) : dto.due_date ? fromDateOnly(dto.due_date) : dto.due_at ? new Date(dto.due_at) : null;
  if (!due || dto.archived_at || dto.status === 'cancelled') return null;
  return {
    id: dto.id,
    title: dto.title,
    due,
    hasTime,
    assignee: dto.assignee_id ?? '',
    people: dto.assignee_id ? [dto.assignee_id] : [],
    done: dto.status === 'completed',
  };
}

export const householdApi = {
  /** Activité récente du foyer (tâches, événements, documents, membres). */
  activity: (householdId: string) => api.get<ActivityDto[] | null>(`/households/${householdId}/activity`),

  /** Tâches du foyer, événements à venir (60 jours) et documents partagés avec le foyer. */
  shared: async (householdId: string, members: Member[]) => {
    const now = new Date();
    const later = new Date(now.getTime() + 60 * 86400000);
    const [tasks, events, docs] = await Promise.all([
      getAll<SharedTaskDto>(`/households/${householdId}/tasks`).catch(() => []),
      api
        .get<SharedEventDto[] | null>(`/households/${householdId}/events`, { query: { start: now.toISOString(), end: later.toISOString() } })
        .catch(() => []),
      getAll<SharedDocDto>('/documents', { sort: 'created_at', limit: 100 }).catch(() => []),
    ]);
    const everyone = members.map((member) => member.id);
    return {
      tasks: tasks.map(toSharedTask).filter((task): task is SharedTask => task !== null),
      events: (events ?? []).map(
        (event): SharedEvent => ({
          id: event.id,
          title: event.title,
          start: new Date(event.starts_at),
          end: new Date(event.ends_at),
          allDay: event.all_day,
          location: event.location ?? '',
          who: 'Tout le foyer',
          people: everyone,
        }),
      ),
      docs: docs
        .filter((doc) => doc.household_id === householdId)
        .map(
          (doc): SharedDoc => ({
            id: doc.id,
            title: doc.title ?? doc.original_filename,
            meta: `${doc.mime_type.includes('pdf') ? 'PDF' : 'Image'} • partagé le ${new Date(doc.created_at).toLocaleDateString('fr-FR')}`,
            icon: doc.mime_type.includes('pdf') ? 'description' : 'image',
          }),
        ),
    };
  },

  /** HH-001 : foyers visibles (le premier est le foyer actif). */
  list: () => getAll<HouseholdDto>('/households'),

  /** HH-002 puis HH-006 et HH-008 pour le premier foyer actif. */
  load: async () => {
    const households = await getAll<HouseholdDto>('/households');
    const household = households[0];
    if (!household) return null;
    const [members, invitations] = await Promise.all([
      getAll<MemberDto>(`/households/${household.id}/members`),
      getAll<InvitationDto>(`/households/${household.id}/invitations`).then((items) => items.filter((item) => !item.accepted_at))
        // Un simple membre peut ne pas avoir le droit de voir les invitations (403) : on continue sans.
        .catch(() => [] as InvitationDto[]),
    ]);
    return {
      household,
      members: members.map(toMember),
      invitations: invitations.map(toInvitation),
    };
  },

  /** HH-003 : créer un foyer. */
  create: (name: string, timeZone?: string) => api.post<HouseholdDto>('/households', { name, time_zone: timeZone ?? null }),

  /** HH-005 : renommer / modifier le foyer. */
  update: (id: string, version: number, patch: { name?: string; time_zone?: string }) =>
    api.patch<HouseholdDto>(`/households/${id}`, { ...patch, version }),

  /** HH-007 : inviter un membre. */
  invite: (householdId: string, email: string, role: 'admin' | 'member' = 'member') =>
    api.post<InvitationDto>(`/households/${householdId}/invitations`, { email, role }),

  /** HH-009 : annuler une invitation. */
  cancelInvitation: (householdId: string, invitationId: string) =>
    api.delete(`/households/${householdId}/invitations/${invitationId}`),

  /** HH-010 : renvoyer une invitation. */
  resendInvitation: (householdId: string, invitationId: string) =>
    api.post(`/households/${householdId}/invitations/${invitationId}/resend`),

  /** HH-012 : retirer un membre. */
  removeMember: (householdId: string, memberId: string) => api.delete(`/households/${householdId}/members/${memberId}`),

  /** HH-013 : changer le rôle d'un membre. */
  setMemberRole: (householdId: string, memberId: string, role: HouseholdRole) =>
    api.patch(`/households/${householdId}/members/${memberId}`, { role: role === 'child' ? 'viewer' : role }),

  /** HH-014 : transférer la propriété. */
  transfer: (householdId: string, newOwnerId: string, version: number) =>
    api.post(`/households/${householdId}/transfer`, { new_owner_id: newOwnerId, version }),

  /** Accepter / refuser une invitation (lien reçu par e-mail). */
  previewInvitation: (token: string) => api.get<InvitationPreviewDto>('/households/invitations/preview', { query: { token } }),
  acceptInvitation: (token: string) => api.post<HouseholdDto>('/households/invitations/accept', { token }),
  declineInvitation: (token: string) => api.post('/households/invitations/decline', { token }),
};
