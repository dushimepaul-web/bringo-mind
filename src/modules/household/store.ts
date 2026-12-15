// Mémoire partagée par les écrans du module Foyer.
// Mode « demo » : données de démonstration. Mode « api » : mise à jour optimiste puis requête.
import { useSyncExternalStore } from 'react';

import { userMessage } from '@/lib/api';
import { IS_DEMO } from '@/lib/config';
import { Tint } from '@/constants/design';
import { addDays } from '@/lib/demo-dates';

import { DEMO_ACTIVITY, DEMO_HOUSEHOLD, DEMO_INVITATIONS, DEMO_MEMBERS } from './data';
import { householdApi, toActivity, toInvitation } from './services/household.service';
import type { Activity, HouseholdRole, Invitation, Member, SharedDoc, SharedEvent, SharedTask } from './types';

type Snapshot = {
  /** Le foyer est optionnel : false = mode personnel uniquement. */
  hasHousehold: boolean;
  /** Identifiant du foyer actif (mode « api »). */
  id: string | null;
  version: number;
  name: string;
  createdAt: Date;
  /** false pour un foyer réel (mode « api ») : rien n'est prérempli. */
  demoContent: boolean;
  members: Member[];
  invitations: Invitation[];
  activity: Activity[];
  /** Mode « api » : tâches, événements et documents réellement partagés avec le foyer. */
  sharedTasks: SharedTask[];
  sharedEvents: SharedEvent[];
  sharedDocs: SharedDoc[];
  /** true après le premier chargement (mode « api ») : évite d'afficher « pas de foyer » trop tôt. */
  loaded: boolean;
  koraDismissed: boolean;
  flash: { text: string; undo?: () => void } | null;
};

const DEMO_STATE: Snapshot = {
  hasHousehold: true,
  id: null,
  version: 1,
  name: DEMO_HOUSEHOLD.name,
  createdAt: DEMO_HOUSEHOLD.createdAt,
  demoContent: true,
  members: DEMO_MEMBERS,
  invitations: DEMO_INVITATIONS,
  activity: DEMO_ACTIVITY,
  sharedTasks: [],
  sharedEvents: [],
  sharedDocs: [],
  loaded: true,
  koraDismissed: false,
  flash: null,
};

/** Mode « api » : rien de prérempli ; les suggestions de Kora attendent l'IA (koraDismissed). */
const API_STATE: Snapshot = {
  hasHousehold: false,
  id: null,
  version: 1,
  name: '',
  createdAt: new Date(),
  demoContent: false,
  members: [],
  invitations: [],
  activity: [],
  sharedTasks: [],
  sharedEvents: [],
  sharedDocs: [],
  loaded: false,
  koraDismissed: true,
  flash: null,
};

let state: Snapshot = IS_DEMO ? DEMO_STATE : API_STATE;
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

/** Démo : ajoute une ligne d'activité locale. Mode « api » : l'activité vient du serveur (rechargée ensuite). */
function log(entry: Omit<Activity, 'id' | 'at' | 'who'>) {
  if (!IS_DEMO) return state.activity;
  const item: Activity = { ...entry, id: `a-${Date.now().toString(36)}`, who: 'claire', at: new Date() };
  return [item, ...state.activity];
}

/** Mode « api » : envoie la requête ; en cas d'échec, annule la modification locale. */
function remote<T>(call: () => Promise<T>, onSuccess: (result: T) => void, rollback?: () => void) {
  if (IS_DEMO) return;
  call()
    .then(onSuccess)
    .catch((error: unknown) => {
      rollback?.();
      emit({ flash: { text: userMessage(error) } });
    });
}

export function useHouseholdState(): Snapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useMe(): Member | undefined {
  return useHouseholdState().members.find((member) => member.you);
}

export const householdActions = {
  setRole(id: string, role: HouseholdRole) {
    const before = state.members.find((member) => member.id === id);
    if (!before) return;
    emit({ members: state.members.map((member) => (member.id === id ? { ...member, role } : member)) });
    if (state.id) remote(() => householdApi.setMemberRole(state.id!, id, role), () => undefined, () => updateMember(id, before));
  },
  removeMember(id: string): () => void {
    const index = state.members.findIndex((member) => member.id === id);
    const member = state.members[index];
    emit({ members: state.members.filter((entry) => entry.id !== id) });
    const putBack = () => {
      if (!member || state.members.some((entry) => entry.id === id)) return;
      const copy = [...state.members];
      copy.splice(index, 0, member);
      emit({ members: copy });
    };
    if (state.id) remote(() => householdApi.removeMember(state.id!, id), () => undefined, putBack);
    return putBack;
  },
  invite(email: string, role: Invitation['role']) {
    const localId = `inv-${Date.now().toString(36)}`;
    const invitation: Invitation = {
      id: localId,
      email: email.trim().toLowerCase(),
      role,
      sentAt: new Date(),
      expiresAt: addDays(new Date(), 7),
    };
    emit({
      invitations: [invitation, ...state.invitations],
      activity: log({ kind: 'member', verb: 'a invité', target: invitation.email, href: '/household/members' }),
    });
    if (state.id) {
      remote(
        () => householdApi.invite(state.id!, email, role === 'admin' ? 'admin' : 'member'),
        (dto) => {
          emit({ invitations: state.invitations.map((entry) => (entry.id === localId ? toInvitation(dto) : entry)) });
          void refreshActivity();
        },
        () => emit({ invitations: state.invitations.filter((entry) => entry.id !== localId) }),
      );
    }
  },
  resendInvitation(id: string) {
    emit({
      invitations: state.invitations.map((entry) => (entry.id === id ? { ...entry, sentAt: new Date(), expiresAt: addDays(new Date(), 7) } : entry)),
    });
    if (state.id) remote(() => householdApi.resendInvitation(state.id!, id), () => void syncHousehold().catch(() => undefined));
  },
  cancelInvitation(id: string): () => void {
    const index = state.invitations.findIndex((entry) => entry.id === id);
    const invitation = state.invitations[index];
    emit({ invitations: state.invitations.filter((entry) => entry.id !== id) });
    const putBack = () => {
      if (!invitation || state.invitations.some((entry) => entry.id === id)) return;
      const copy = [...state.invitations];
      copy.splice(index, 0, invitation);
      emit({ invitations: copy });
    };
    if (state.id) remote(() => householdApi.cancelInvitation(state.id!, id), () => undefined, putBack);
    return putBack;
  },
  /** Le nouveau propriétaire prend la main, l'ancien devient admin. */
  transferOwnership(toId: string) {
    const before = state.members;
    emit({
      members: state.members.map((member) =>
        member.id === toId ? { ...member, role: 'owner' } : member.role === 'owner' ? { ...member, role: 'admin' } : member,
      ),
    });
    if (state.id)
      remote(
        () => householdApi.transfer(state.id!, toId, state.version),
        () => void syncHousehold().catch(() => undefined),
        () => emit({ members: before }),
      );
  },
  createHousehold(name: string, inviteEmail?: string) {
    if (!IS_DEMO) {
      // Mode « api » : le foyer, ses membres et l'activité viennent de la réponse du serveur.
      emit({ hasHousehold: true, loaded: true, name: name.trim(), createdAt: new Date(), members: [], invitations: [], activity: [] });
      remote(
        () => householdApi.create(name.trim()),
        (dto) => {
          emit({ id: dto.id, version: dto.version, name: dto.name, createdAt: new Date(dto.created_at) });
          void syncHousehold()
            .catch(() => undefined)
            .then(() => {
              if (inviteEmail) householdActions.invite(inviteEmail, 'admin');
            });
        },
        () => emit({ hasHousehold: false, id: null }),
      );
      return;
    }
    const me = DEMO_MEMBERS.find((member) => member.you) ?? DEMO_MEMBERS[0];
    emit({
      hasHousehold: true,
      name: name.trim(),
      createdAt: new Date(),
      demoContent: false,
      members: [{ ...me, role: 'owner', color: Tint.primary }],
      invitations: [],
      activity: [],
      koraDismissed: true,
    });
    if (!IS_DEMO) {
      remote(
        () => householdApi.create(name.trim()),
        (dto) => {
          emit({ id: dto.id, version: dto.version, name: dto.name, createdAt: new Date(dto.created_at) });
          if (inviteEmail) householdActions.invite(inviteEmail, 'admin');
        },
        () => emit({ hasHousehold: false, id: null }),
      );
    } else if (inviteEmail) {
      householdActions.invite(inviteEmail, 'admin');
    }
  },
  /** Démo : rejoindre le foyer de Thomas après une invitation. */
  joinDemoHousehold() {
    emit({
      hasHousehold: true,
      id: null,
      name: DEMO_HOUSEHOLD.name,
      createdAt: DEMO_HOUSEHOLD.createdAt,
      members: DEMO_MEMBERS,
      invitations: DEMO_INVITATIONS,
      activity: DEMO_ACTIVITY,
      koraDismissed: false,
    });
  },
  /** Démo : voir l'application sans foyer (mode personnel). */
  previewWithoutHousehold() {
    emit({ hasHousehold: false });
  },
  /** Quitter le foyer (membre, pas propriétaire) : DELETE de son propre membre, puis rechargement. */
  async leave() {
    const me = state.members.find((member) => member.you);
    if (!state.id || !me) return;
    await householdApi.removeMember(state.id, me.id);
    await syncHousehold();
  },
  /** Renommer le foyer (PATCH avec la version). Lève l'erreur pour l'écran. */
  async rename(name: string) {
    if (!state.id) return;
    const dto = await householdApi.update(state.id, state.version, { name: name.trim() });
    emit({ name: dto.name, version: dto.version });
    void refreshActivity();
  },
  dismissKora() {
    emit({ koraDismissed: true });
  },
  setFlash(flash: Snapshot['flash']) {
    emit({ flash });
  },
};

function updateMember(id: string, patch: Partial<Member>) {
  emit({ members: state.members.map((member) => (member.id === id ? { ...member, ...patch } : member)) });
}

/** Charge le foyer depuis l'API (mode « api ») ; ne fait rien en démo. */
export async function syncHousehold(): Promise<void> {
  if (IS_DEMO) return;
  const result = await householdApi.load();
  if (!result) {
    emit({ ...API_STATE, loaded: true, flash: state.flash });
    return;
  }
  const id = result.household.id;
  const [activity, shared] = await Promise.all([
    householdApi.activity(id).catch(() => []),
    householdApi.shared(id, result.members),
  ]);
  emit({
    hasHousehold: true,
    loaded: true,
    id,
    version: result.household.version,
    name: result.household.name,
    createdAt: new Date(result.household.created_at),
    demoContent: false,
    members: result.members,
    invitations: result.invitations.filter((entry) => entry.expiresAt.getTime() > Date.now()),
    activity: (activity ?? []).map(toActivity),
    sharedTasks: shared.tasks,
    sharedEvents: shared.events,
    sharedDocs: shared.docs,
  });
}

/** Recharge seulement l'activité (après une action). */
async function refreshActivity(): Promise<void> {
  if (IS_DEMO || !state.id) return;
  const items = await householdApi.activity(state.id).catch(() => null);
  if (items) emit({ activity: items.map(toActivity) });
}
