// Mobile - Briefing de planification | Module Tableau de bord (API contrat 2.11.0, 07_planification)
// Consomme : GET /briefings/daily?day= et GET /briefings/weekly?start=.
// Le briefing regroupe : priorités, retards, échéances, à venir, sans date, à vérifier, à déléguer, conflits.
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, Chip, PrimaryButton, Tag } from '@/components/ui/kit';
import { Body, Page, Section, formatDate } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { QueryView } from '@/components/ui/states';
import { WheelList } from '@/components/ui/wheel-list';
import { useQuery } from '@/hooks/use-query';
import { IS_DEMO } from '@/lib/config';

import { dashboardApi, type BriefingDto, type BriefingTaskDto, type SummaryPrefsDto } from '../services/dashboard.service';

type Kind = 'daily' | 'weekly';

const GROUPS: { key: keyof BriefingDto; title: string; icon: string }[] = [
  { key: 'focus', title: 'Priorités', icon: 'star' },
  { key: 'overdue', title: 'En retard', icon: 'warning' },
  { key: 'due', title: 'À faire', icon: 'today' },
  { key: 'upcoming', title: 'À venir', icon: 'upcoming' },
  { key: 'to_review', title: 'À vérifier', icon: 'rule' },
  { key: 'reschedule', title: 'À replanifier', icon: 'event_repeat' },
  { key: 'delegable', title: 'À déléguer au foyer', icon: 'group' },
  { key: 'undated', title: 'Sans date', icon: 'help' },
];

const PRIORITY: Record<BriefingTaskDto['priority'], string> = { low: 'Basse', normal: 'Normale', high: 'Haute', critical: 'Critique' };

const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const HOUR_ITEMS = Array.from({ length: 24 }, (_, hour) => ({ key: String(hour), label: `${String(hour).padStart(2, '0')}h00` }));
const DAY_ITEMS = DAY_LABELS.map((label, index) => ({ key: String(index), label }));
const pad2 = (value: number) => String(value).padStart(2, '0');

const TOTAL_LABEL: Record<string, string> = {
  focus: 'Priorités',
  overdue: 'En retard',
  due: 'À faire',
  upcoming: 'À venir',
  undated: 'Sans date',
  to_review: 'À vérifier',
  conflicts: 'Conflits',
};

function when(task: BriefingTaskDto): string {
  if (task.due_at) {
    const date = new Date(task.due_at);
    return date.toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  return task.due_date ? formatDate(task.due_date) : 'Sans date';
}

export default function BriefingScreen() {
  const [kind, setKind] = useState<Kind>('daily');
  const [briefing, setBriefing] = useState<BriefingDto | null>(null);

  const load = useCallback(async () => {
    if (IS_DEMO) return;
    setBriefing(kind === 'daily' ? await dashboardApi.dailyBriefing() : await dashboardApi.weeklyBriefing());
  }, [kind]);
  const query = useQuery(`briefing-${kind}`, load);

  const [prefs, setPrefs] = useState<SummaryPrefsDto | null>(null);
  const [prefSheet, setPrefSheet] = useState<'hour' | 'day' | null>(null);
  const [hourDraft, setHourDraft] = useState(7);
  const [dayDraft, setDayDraft] = useState(0);

  useEffect(() => {
    if (IS_DEMO) return;
    let active = true;
    dashboardApi
      .summaryPreferences()
      .then((value) => {
        if (active && value) {
          setPrefs(value);
          setHourDraft(value.summary_hour);
          setDayDraft(value.weekly_day);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (IS_DEMO) {
    return (
      <Page title="Briefing" fallback="/dashboard">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API.</Body>
      </Page>
    );
  }

  const totals = Object.entries(briefing?.totals ?? {}).filter(([, value]) => typeof value === 'number');

  const openHour = () => {
    setHourDraft(prefs?.summary_hour ?? 7);
    setPrefSheet('hour');
  };
  const openDay = () => {
    setDayDraft(prefs?.weekly_day ?? 0);
    setPrefSheet('day');
  };
  const savePrefs = (patch: Partial<SummaryPrefsDto>) => {
    const base = prefs ?? { summary_hour: 7, weekly_day: 0 };
    const next = { ...base, ...patch };
    setPrefs(next);
    dashboardApi.updateSummaryPreferences(next).catch(() => setPrefs(prefs));
  };

  return (
    <Page title="Briefing" fallback="/dashboard" refreshing={query.refreshing} onRefresh={query.reload}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Aujourd’hui" icon="today" selected={kind === 'daily'} onPress={() => setKind('daily')} />
        <Chip label="Cette semaine" icon="date_range" selected={kind === 'weekly'} onPress={() => setKind('weekly')} />
      </View>
      <QueryView query={query}>
        {briefing ? (
          <>
            <Body muted>
              {kind === 'daily' ? `Journée du ${formatDate(briefing.date)}` : `Du ${formatDate(briefing.date)} au ${formatDate(briefing.period_end)}`} • {briefing.timezone}
            </Body>
            {totals.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {totals.map(([key, value]) => (
                  <Tag key={key} label={`${TOTAL_LABEL[key] ?? key} : ${value}`} tone={key === 'overdue' && value > 0 ? 'danger' : 'neutral'} />
                ))}
              </View>
            ) : null}

            {briefing.conflicts.length ? (
              <Section title={`Conflits d’agenda (${briefing.conflicts.length})`}>
                {briefing.conflicts.map((conflict, index) => (
                  <SettingsRow
                    key={index}
                    first={index === 0}
                    icon="sync_problem"
                    title={String(conflict.title ?? conflict.message ?? 'Chevauchement')}
                    subtitle={conflict.start ? new Date(String(conflict.start)).toLocaleString('fr-FR') : undefined}
                    onPress={() => router.push('/calendar')}
                  />
                ))}
              </Section>
            ) : null}

            {GROUPS.map(({ key, title, icon }) => {
              const tasks = briefing[key] as BriefingTaskDto[];
              if (!Array.isArray(tasks) || tasks.length === 0) return null;
              return (
                <Section key={key} title={`${title} (${tasks.length})`}>
                  {tasks.map((task, index) => (
                    <SettingsRow
                      key={task.id}
                      first={index === 0}
                      icon={icon}
                      title={task.title}
                      subtitle={`${when(task)} • ${PRIORITY[task.priority] ?? task.priority}`}
                      onPress={() => router.push({ pathname: '/tasks/detail', params: { id: task.id } })}
                    />
                  ))}
                </Section>
              );
            })}

            {GROUPS.every(({ key }) => !(briefing[key] as unknown[])?.length) && !briefing.conflicts.length ? (
              <Body muted>Rien de prévu : profitez-en, ou ajoutez une tâche.</Body>
            ) : null}
          </>
        ) : null}
      </QueryView>

      <Section title="Préférences des synthèses">
        <SettingsRow
          first
          icon="schedule"
          title="Heure de la synthèse"
          subtitle={prefs ? `${pad2(prefs.summary_hour)}h00` : 'Quotidienne'}
          onPress={openHour}
        />
        <SettingsRow
          icon="event_repeat"
          title="Jour de la synthèse"
          subtitle={prefs ? DAY_LABELS[prefs.weekly_day] : 'Hebdomadaire'}
          onPress={openDay}
        />
      </Section>

      <BottomSheet
        visible={prefSheet === 'hour'}
        title="Heure de la synthèse"
        subtitle="La synthèse quotidienne est préparée à cette heure."
        onClose={() => setPrefSheet(null)}>
        <WheelList items={HOUR_ITEMS} index={hourDraft} onChange={setHourDraft} label="Heure" size="medium" />
        <PrimaryButton
          label={`Valider ${pad2(hourDraft)}h00`}
          icon="check"
          onPress={() => {
            savePrefs({ summary_hour: hourDraft });
            setPrefSheet(null);
          }}
        />
      </BottomSheet>

      <BottomSheet
        visible={prefSheet === 'day'}
        title="Jour de la synthèse"
        subtitle="La synthèse hebdomadaire est préparée ce jour."
        onClose={() => setPrefSheet(null)}>
        <WheelList items={DAY_ITEMS} index={dayDraft} onChange={setDayDraft} label="Jour" size="medium" />
        <PrimaryButton
          label={`Valider ${DAY_LABELS[dayDraft]}`}
          icon="check"
          onPress={() => {
            savePrefs({ weekly_day: dayDraft });
            setPrefSheet(null);
          }}
        />
      </BottomSheet>
    </Page>
  );
}
