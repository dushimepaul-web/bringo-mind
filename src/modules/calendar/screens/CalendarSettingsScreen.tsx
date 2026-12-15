// Mobile - Heures de travail et chevauchements | Module Calendrier (API contrat 2.11.0, 07_planification)
// Consomme : GET/PUT /calendar/work-hours, GET /events/conflicts?view=month&date=.
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Chip, PrimaryButton } from '@/components/ui/kit';
import { Body, Page, Section, TextField, formatDateTime } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';

import { calendarApi, type ConflictDto } from '../services/calendar.service';
import { applyWorkHours } from '../store';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PRESETS: { label: string; start: string; end: string }[] = [
  { label: '8 h – 17 h', start: '08:00', end: '17:00' },
  { label: '8 h – 20 h', start: '08:00', end: '20:00' },
  { label: '9 h – 18 h', start: '09:00', end: '18:00' },
  { label: '7 h – 22 h', start: '07:00', end: '22:00' },
];

export default function CalendarSettingsScreen() {
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('20:00');
  const [month, setMonth] = useState(() => new Date());
  const [conflicts, setConflicts] = useState<ConflictDto[]>([]);
  const action = useAction();

  const load = useCallback(async () => {
    const [hours, overlaps] = await Promise.all([calendarApi.workHours(), calendarApi.conflicts(month)]);
    if (hours) {
      setStart(hours.work_start.slice(0, 5));
      setEnd(hours.work_end.slice(0, 5));
      applyWorkHours(hours);
    }
    setConflicts(overlaps ?? []);
  }, [month]);
  const query = useQuery(`calendar-settings-${month.getFullYear()}-${month.getMonth()}`, load);

  const valid = TIME.test(start) && TIME.test(end) && start < end;
  const monthLabel = month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <Page title="Heures et chevauchements" fallback="/calendar" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <QueryView query={query}>
        <Section title="Heures de travail">
          <Body muted>Les créneaux libres proposés quand deux événements se chevauchent restent dans cette plage.</Body>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PRESETS.map((preset) => (
              <Chip
                key={preset.label}
                label={preset.label}
                selected={start === preset.start && end === preset.end}
                onPress={() => {
                  setStart(preset.start);
                  setEnd(preset.end);
                }}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <TextField label="Début (HH:MM)" value={start} onChangeText={setStart} keyboardType="numbers-and-punctuation" maxLength={5} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Fin (HH:MM)" value={end} onChangeText={setEnd} keyboardType="numbers-and-punctuation" maxLength={5} />
            </View>
          </View>
          {!valid ? <Body muted>Saisissez deux heures au format HH:MM, la fin après le début.</Body> : null}
          <PrimaryButton
            label={action.busy === 'save' ? 'Enregistrement…' : 'Enregistrer'}
            icon="schedule"
            disabled={!valid || !!action.busy}
            onPress={() =>
              void action.run('save', async () => applyWorkHours(await calendarApi.saveWorkHours(start, end)), 'Heures de travail enregistrées')
            }
          />
        </Section>

        <Section title={`Chevauchements • ${monthLabel}`}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Mois précédent" icon="chevron_left" onPress={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))} />
            <Chip label="Mois suivant" icon="chevron_right" onPress={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))} />
          </View>
          {conflicts.length === 0 ? <Body muted>Aucun événement ne se chevauche ce mois-ci.</Body> : null}
          {conflicts.map((conflict, index) => (
            <SettingsRow
              key={`${conflict.first_id}-${conflict.second_id}`}
              first={index === 0}
              icon="warning"
              title={`« ${conflict.first_title} » et « ${conflict.second_title} »`}
              subtitle={`${formatDateTime(conflict.starts_at)} → ${formatDateTime(conflict.ends_at)}`}
              onPress={() => router.push({ pathname: '/calendar/detail', params: { id: conflict.first_id } })}
            />
          ))}
        </Section>
      </QueryView>
    </Page>
  );
}
