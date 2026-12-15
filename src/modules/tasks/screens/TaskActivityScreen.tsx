// Mobile - Suivi d'une tâche : rappels, répétitions et historique | Module Tâches (API contrat 2.11.0)
// Consomme : GET/POST /tasks/{id}/reminders, GET /tasks/{id}/occurrences, GET /tasks/{id}/history.
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Chip, PrimaryButton } from '@/components/ui/kit';
import { Body, InfoLine, Page, Section, formatDateTime } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { useSession } from '@/lib/session';

import { tasksApi, type TaskHistoryDto, type TaskReminderDto } from '../services/tasks.service';
import { currentTaskId, ensureTask, useTask } from '../store';

const EVENT_LABEL: Record<string, string> = {
  created: 'Créée',
  updated: 'Modifiée',
  completed: 'Terminée',
  reopened: 'Rouverte',
  archived: 'Archivée',
  unarchived: 'Désarchivée',
  deleted: 'Mise à la corbeille',
  restored: 'Restaurée',
  assigned: 'Attribuée',
  confirmed: 'Confirmée',
  rescheduled: 'Reportée',
};

const FIELD_LABEL: Record<string, string> = {
  title: 'titre',
  description: 'description',
  priority: 'priorité',
  category: 'catégorie',
  due_at: 'échéance',
  due_date: 'échéance',
  due_time: 'heure',
  status: 'statut',
  assignee_id: 'personne chargée',
  household_id: 'foyer',
  reminder_offsets: 'rappels',
};

const REMINDER_STATUS: Record<string, string> = {
  scheduled: 'Programmé',
  sent: 'Envoyé',
  failed: 'Échec',
  cancelled: 'Annulé',
  snoozed: 'Reporté',
};

const CHANNEL_LABEL = { in_app: 'Dans l’app', email: 'E-mail', web_push: 'Notification' } as const;

/** Raccourcis pour un nouveau rappel. */
const QUICK: { label: string; at: () => Date }[] = [
  { label: 'Dans 1 h', at: () => new Date(Date.now() + 60 * 60_000) },
  { label: 'Ce soir 18 h', at: () => atHour(0, 18) },
  { label: 'Demain 9 h', at: () => atHour(1, 9) },
  { label: 'Dans 3 jours 9 h', at: () => atHour(3, 9) },
];

function atHour(daysFromToday: number, hour: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  date.setHours(hour, 0, 0, 0);
  return date;
}

/** Résumé lisible d'une règle de répétition (RRULE). */
function describeRule(rule: string): string {
  const freq = /FREQ=(\w+)/.exec(rule)?.[1];
  const interval = Number(/INTERVAL=(\d+)/.exec(rule)?.[1] ?? 1);
  const unit = { DAILY: ['jour', 'jours'], WEEKLY: ['semaine', 'semaines'], MONTHLY: ['mois', 'mois'], YEARLY: ['an', 'ans'] }[freq ?? ''];
  if (!unit) return rule;
  return interval > 1 ? `Tous les ${interval} ${unit[1]}` : `Chaque ${unit[0]}`;
}

function describeChanges(entry: TaskHistoryDto): string {
  const fields = Object.keys(entry.changes ?? {}).filter((key) => FIELD_LABEL[key]);
  return fields.length ? `Champs : ${fields.map((key) => FIELD_LABEL[key]).join(', ')}` : '';
}

export default function TaskActivityScreen() {
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = currentTaskId(rawId);
  const task = useTask(id);
  const { user } = useSession();
  const [reminders, setReminders] = useState<TaskReminderDto[]>([]);
  const [occurrences, setOccurrences] = useState<string[]>([]);
  const [history, setHistory] = useState<TaskHistoryDto[]>([]);
  const [choice, setChoice] = useState<number | null>(null);
  const [email, setEmail] = useState(false);
  const action = useAction();

  const load = useCallback(async () => {
    if (!id || id.startsWith('local-')) return;
    await ensureTask(id).catch(() => undefined);
    const [rem, occ, hist] = await Promise.all([
      tasksApi.reminders(id).catch(() => []),
      tasksApi.occurrences(id).catch(() => []),
      tasksApi.history(id).catch(() => []),
    ]);
    // Les rappels annulés (après un report, une suppression…) restent en base : on ne montre que les actifs.
    setReminders((rem ?? []).filter((entry) => entry.status !== 'cancelled').sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for)));
    setOccurrences(occ ?? []);
    setHistory((hist ?? []).sort((a, b) => b.created_at.localeCompare(a.created_at)));
  }, [id]);
  const query = useQuery(`task-activity-${id}`, load);

  const actor = (actorId: string | null) => (!actorId ? 'Système' : actorId === user?.id ? 'Vous' : 'Un membre du foyer');

  return (
    <Page title={task?.title ?? 'Suivi de la tâche'} fallback="/tasks" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <QueryView query={query}>
        <Section title={`Rappels (${reminders.length})`}>
          {reminders.length === 0 ? <Body muted>Aucun rappel programmé.</Body> : null}
          {reminders.map((reminder, index) => (
            <SettingsRow
              key={reminder.id}
              first={index === 0}
              icon={reminder.sent_at ? 'notifications' : 'notifications_active'}
              title={formatDateTime(reminder.scheduled_for)}
              subtitle={[
                REMINDER_STATUS[reminder.status] ?? reminder.status,
                (reminder.channels ?? [reminder.channel]).map((channel) => CHANNEL_LABEL[channel] ?? channel).join(' + '),
                reminder.source === 'auto' ? 'automatique' : null,
                reminder.last_error ? `erreur : ${reminder.last_error}` : null,
              ]
                .filter(Boolean)
                .join(' • ')}
            />
          ))}
          <Body muted>Ajouter un rappel</Body>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {QUICK.map((entry, index) => (
              <Chip key={entry.label} label={entry.label} selected={choice === index} onPress={() => setChoice(index)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Dans l’app" selected onPress={() => undefined} />
            <Chip label="Aussi par e-mail" icon="mail" selected={email} onPress={() => setEmail((value) => !value)} />
          </View>
          <PrimaryButton
            label={action.busy === 'reminder' ? 'Ajout…' : 'Ajouter le rappel'}
            icon="add_alert"
            disabled={choice === null || !id || !!action.busy}
            onPress={() => {
              if (choice === null || !id) return;
              const at = QUICK[choice].at();
              void action.run('reminder', async () => {
                await tasksApi.addReminder(id, at, email ? ['in_app', 'email'] : ['in_app']);
                setChoice(null);
                await load();
              }, `Rappel ajouté pour ${formatDateTime(at.toISOString())}`);
            }}
          />
        </Section>

        {task?.recurrenceRule || occurrences.length ? (
          <Section title="Répétition">
            {task?.recurrenceRule ? <InfoLine label="Règle" value={describeRule(task.recurrenceRule)} /> : null}
            {occurrences.slice(0, 8).map((date, index) => (
              <InfoLine key={date} label={index === 0 ? 'Prochaines dates' : ''} value={formatDateTime(date)} />
            ))}
          </Section>
        ) : null}

        <Section title="Historique">
          {history.length === 0 ? <Body muted>Aucun changement enregistré.</Body> : null}
          {history.map((entry, index) => (
            <SettingsRow
              key={entry.id}
              first={index === 0}
              icon="history"
              title={`${EVENT_LABEL[entry.event] ?? entry.event} • ${actor(entry.actor_id)}`}
              subtitle={[formatDateTime(entry.created_at), describeChanges(entry)].filter(Boolean).join(' • ')}
            />
          ))}
        </Section>
      </QueryView>
    </Page>
  );
}
