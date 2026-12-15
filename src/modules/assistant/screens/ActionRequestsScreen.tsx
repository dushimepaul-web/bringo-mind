// Mobile - Actions proposées par Kora | Module Assistant (API contrat 2.11.0, 12_actions_assistees)
// Consomme : GET /action-requests?status=, PATCH /action-requests/{id} (corriger un brouillon),
// POST /approve { parameters_hash }, POST /reject, POST /confirm-done { note }.
// Règle : Kora propose, la personne décide. Rien n'est exécuté sans approbation explicite.
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, Chip, PrimaryButton, SecondaryButton, Tag } from '@/components/ui/kit';
import { Body, InfoLine, Page, Section, TextField, formatDateTime } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { EmptyState, QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { IS_DEMO } from '@/lib/config';

import { actionRequestsApi, type ActionRequestDto, type ActionStatus } from '../services/action-requests.service';

const TYPE_LABEL: Record<string, { label: string; icon: string }> = {
  draft_reply: { label: 'Réponse à un e-mail', icon: 'reply' },
  email_draft: { label: 'Brouillon d’e-mail', icon: 'mail' },
  appointment_request: { label: 'Demande de rendez-vous', icon: 'event_available' },
  calendar_event: { label: 'Événement', icon: 'event' },
  event_update: { label: 'Modifier un événement', icon: 'edit_calendar' },
  event_cancel: { label: 'Annuler un événement', icon: 'event_busy' },
  form_preparation: { label: 'Préparer un formulaire', icon: 'assignment' },
  payment_instruction: { label: 'Instruction de paiement', icon: 'payments' },
  cancellation_inquiry: { label: 'Demande de résiliation', icon: 'cancel' },
  renewal_inquiry: { label: 'Demande de renouvellement', icon: 'autorenew' },
  booking_request: { label: 'Réservation', icon: 'book_online' },
  task_create: { label: 'Créer une tâche', icon: 'add_task' },
  task_update: { label: 'Modifier une tâche', icon: 'edit_note' },
  task_complete: { label: 'Terminer une tâche', icon: 'task_alt' },
};

const STATUS_LABEL: Record<ActionStatus, string> = {
  pending_approval: 'À valider',
  approved: 'Approuvée',
  executing: 'En cours',
  succeeded: 'Réalisée',
  failed: 'Échec',
  rejected: 'Refusée',
  expired: 'Expirée',
  cancelled: 'Annulée',
};

const FILTERS: { key: ActionStatus | 'all'; label: string }[] = [
  { key: 'pending_approval', label: 'À valider' },
  { key: 'approved', label: 'Approuvées' },
  { key: 'succeeded', label: 'Réalisées' },
  { key: 'all', label: 'Toutes' },
];

const typeOf = (type: string) => TYPE_LABEL[type] ?? { label: type, icon: 'bolt' };

/** Paramètres lisibles (destinataire, objet, date…) pour que la personne sache ce qu'elle approuve. */
function readableParameters(parameters: Record<string, unknown>): [string, string][] {
  return Object.entries(parameters)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .slice(0, 8)
    .map(([key, value]) => [key.replace(/_/g, ' '), typeof value === 'object' ? JSON.stringify(value) : String(value)]);
}

export default function ActionRequestsScreen() {
  const [filter, setFilter] = useState<ActionStatus | 'all'>('pending_approval');
  const [items, setItems] = useState<ActionRequestDto[]>([]);
  const [open, setOpen] = useState<ActionRequestDto | null>(null);
  const [edit, setEdit] = useState({ to: '', subject: '', body: '' });
  const [note, setNote] = useState('');
  const action = useAction();

  const load = useCallback(async () => {
    if (IS_DEMO) return;
    setItems((await actionRequestsApi.list(filter === 'all' ? undefined : filter)) ?? []);
  }, [filter]);
  const query = useQuery(`action-requests-${filter}`, load);

  const show = (item: ActionRequestDto) => {
    const p = item.parameters ?? {};
    setEdit({ to: String(p.to ?? ''), subject: String(p.subject ?? ''), body: String(p.body ?? '') });
    setNote('');
    setOpen(item);
  };

  /** Met à jour la ligne ; la retire si elle ne correspond plus au filtre. */
  const apply = (dto: ActionRequestDto) => {
    setItems((list) => (filter === 'all' || dto.status === filter ? list.map((entry) => (entry.id === dto.id ? dto : entry)) : list.filter((entry) => entry.id !== dto.id)));
    setOpen(null);
  };

  const isDraft = (item: ActionRequestDto) => ['draft_reply', 'email_draft'].includes(item.action_type);

  if (IS_DEMO) {
    return (
      <Page title="Actions à valider" fallback="/assistant">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API.</Body>
      </Page>
    );
  }

  return (
    <Page title="Actions à valider" fallback="/assistant" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <Body muted>Kora prépare, vous décidez : aucune action n’est exécutée sans votre accord.</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {FILTERS.map((entry) => (
          <Chip key={entry.key} label={entry.label} selected={filter === entry.key} onPress={() => setFilter(entry.key)} />
        ))}
      </View>
      <QueryView query={query}>
        {items.length === 0 ? (
          <EmptyState icon="fact_check" title="Rien ici" text="Les propositions de Kora (e-mails, rendez-vous, tâches…) apparaissent ici." />
        ) : (
          <Section title={`${items.length} action${items.length > 1 ? 's' : ''}`}>
            {items.map((item, index) => (
              <SettingsRow
                key={item.id}
                first={index === 0}
                icon={typeOf(item.action_type).icon}
                title={item.preview ?? typeOf(item.action_type).label}
                subtitle={`${typeOf(item.action_type).label} • ${STATUS_LABEL[item.status] ?? item.status} • ${formatDateTime(item.created_at)}`}
                onPress={() => show(item)}
              />
            ))}
          </Section>
        )}
      </QueryView>

      <BottomSheet visible={!!open} title={open ? typeOf(open.action_type).label : ''} subtitle={open?.preview ?? undefined} onClose={() => setOpen(null)}>
        {open ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Tag label={STATUS_LABEL[open.status] ?? open.status} tone={open.status === 'succeeded' ? 'success' : open.status === 'failed' ? 'danger' : 'teal'} />
              {open.expires_at ? <Tag icon="schedule" label={`Expire ${formatDateTime(open.expires_at)}`} /> : null}
              {open.executable === false ? <Tag icon="back_hand" label="À faire vous-même" /> : null}
            </View>
            {readableParameters(open.parameters ?? {}).map(([label, value]) => (
              <InfoLine key={label} label={label} value={value.length > 80 ? `${value.slice(0, 80)}…` : value} />
            ))}
            {open.error ? <Body muted>Erreur : {open.error}</Body> : null}

            {open.status === 'pending_approval' ? (
              <>
                {isDraft(open) ? (
                  <>
                    <TextField label="Destinataire" value={edit.to} onChangeText={(to) => setEdit((v) => ({ ...v, to }))} autoCapitalize="none" keyboardType="email-address" />
                    <TextField label="Objet" value={edit.subject} onChangeText={(subject) => setEdit((v) => ({ ...v, subject }))} />
                    <TextField label="Message" value={edit.body} onChangeText={(body) => setEdit((v) => ({ ...v, body }))} multiline />
                    <SecondaryButton
                      label="Enregistrer les corrections"
                      icon="save"
                      onPress={() => void action.run('edit', async () => setOpen(await actionRequestsApi.update(open.id, edit)), 'Brouillon corrigé : relisez avant d’approuver')}
                    />
                  </>
                ) : null}
                <PrimaryButton
                  label={open.executable === false ? 'Approuver (je le ferai moi-même)' : 'Approuver et exécuter'}
                  icon="check"
                  disabled={!open.parameters_hash || !!action.busy}
                  onPress={() => void action.run('approve', async () => apply(await actionRequestsApi.approve(open.id, open.parameters_hash!)), 'Action approuvée')}
                />
                <SecondaryButton label="Refuser" icon="close" danger onPress={() => void action.run('reject', async () => apply(await actionRequestsApi.reject(open.id)), 'Action refusée')} />
              </>
            ) : null}

            {open.status === 'approved' && open.executable === false ? (
              <>
                <TextField label="Note (facultatif)" value={note} onChangeText={setNote} placeholder="Ex. Appel passé, rendez-vous pris" />
                <PrimaryButton label="J’ai fait cette action" icon="task_alt" onPress={() => void action.run('done', async () => apply(await actionRequestsApi.confirmDone(open.id, note.trim() || undefined)), 'Merci, action marquée comme faite')} />
              </>
            ) : null}
            <SecondaryButton label="Fermer" onPress={() => setOpen(null)} />
          </View>
        ) : null}
      </BottomSheet>
    </Page>
  );
}
