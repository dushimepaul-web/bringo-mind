// Mobile - Exports, vues enregistrées et envois planifiés | Module Analyses (API contrat 2.11.0)
// Consomme : GET/POST /reports/exports, GET /reports/exports/{id}, GET /reports/exports/{id}/download,
// GET/POST/PATCH/DELETE /reports/saved-views, GET/POST/PATCH/DELETE /reports/schedules.
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Chip, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Body, Page, Section, TextField, formatDateTime } from '@/components/ui/page';
import { SettingsRow, ToggleSwitch } from '@/components/ui/settings';
import { QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { downloadAuthenticated } from '@/lib/api';
import { IS_DEMO } from '@/lib/config';

import {
  reportsApi,
  type ExportDto,
  type ReportArea,
  type ReportFormat,
  type SavedViewDto,
  type ScheduleDto,
  type ScheduleFrequency,
} from '../services/reports.service';

const AREAS: { key: ReportArea; label: string }[] = [
  { key: 'summary', label: 'Synthèse' },
  { key: 'tasks', label: 'Tâches' },
  { key: 'planning', label: 'Planning' },
  { key: 'reminders', label: 'Rappels' },
  { key: 'household', label: 'Foyer' },
  { key: 'inbox-ocr', label: 'Boîte et OCR' },
  { key: 'vault', label: 'Coffre-fort' },
  { key: 'ai-actions', label: 'Actions IA' },
  { key: 'subscriptions', label: 'Abonnement' },
];
const areaLabel = (key: string) => AREAS.find((entry) => entry.key === key)?.label ?? key;

const EXPORT_STATUS: Record<ExportDto['status'], string> = { pending: 'En préparation', ready: 'Prêt', failed: 'Échec', expired: 'Expiré' };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function ReportsManageScreen() {
  const [area, setArea] = useState<ReportArea>('summary');
  const [format, setFormat] = useState<ReportFormat>('pdf');
  const [frequency, setFrequency] = useState<ScheduleFrequency>('weekly');
  const [viewName, setViewName] = useState('');
  const [exportsList, setExports] = useState<ExportDto[]>([]);
  const [views, setViews] = useState<SavedViewDto[]>([]);
  const [schedules, setSchedules] = useState<ScheduleDto[]>([]);
  const action = useAction();

  const load = useCallback(async () => {
    if (IS_DEMO) return;
    const [e, v, s] = await Promise.all([reportsApi.exports(), reportsApi.savedViews(), reportsApi.schedules()]);
    setExports(e ?? []);
    setViews(v ?? []);
    setSchedules(s ?? []);
  }, []);
  const query = useQuery('reports-manage', load);

  const upsertExport = (dto: ExportDto) => setExports((list) => [dto, ...list.filter((entry) => entry.id !== dto.id)]);

  /** Crée l'export puis suit son état quelques secondes (1, 2, 4, 8 s). */
  const createExport = () =>
    void action.run('export', async () => {
      let dto = await reportsApi.createExport({ report: area, format });
      upsertExport(dto);
      for (const delay of [1000, 2000, 4000, 8000]) {
        if (dto.status !== 'pending') break;
        await wait(delay);
        dto = await reportsApi.exportStatus(dto.id);
        upsertExport(dto);
      }
    }, 'Export demandé : il apparaît ci-dessous dès qu’il est prêt');

  const download = (dto: ExportDto) =>
    void action.run(`dl-${dto.id}`, async () => {
      const where = await downloadAuthenticated(reportsApi.exportDownloadPath(dto.id), dto.filename ?? `rapport-${dto.report}.${dto.format}`);
      action.setMessage({ tone: 'success', text: `Fichier enregistré : ${where}` });
    });

  if (IS_DEMO) {
    return (
      <Page title="Exports et rapports" fallback="/insights">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API.</Body>
      </Page>
    );
  }

  return (
    <Page title="Exports et rapports" fallback="/insights" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <Section title="Rapport">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {AREAS.map((entry) => (
            <Chip key={entry.key} label={entry.label} selected={area === entry.key} onPress={() => setArea(entry.key)} />
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="PDF" selected={format === 'pdf'} onPress={() => setFormat('pdf')} />
          <Chip label="CSV" selected={format === 'csv'} onPress={() => setFormat('csv')} />
        </View>
        <PrimaryButton label={action.busy === 'export' ? 'Préparation…' : 'Exporter maintenant'} icon="file_download" disabled={!!action.busy} onPress={createExport} />
      </Section>

      <QueryView query={query}>
        <Section title={`Exports (${exportsList.length})`}>
          {exportsList.length === 0 ? <Body muted>Aucun export pour l’instant.</Body> : null}
          {exportsList.map((dto, index) => (
            <SettingsRow
              key={dto.id}
              first={index === 0}
              icon={dto.format === 'pdf' ? 'picture_as_pdf' : 'table'}
              title={`${areaLabel(dto.report)} (${dto.format.toUpperCase()})`}
              subtitle={`${EXPORT_STATUS[dto.status]} • ${formatDateTime(dto.created_at)}${dto.error ? ` • ${dto.error}` : ''}`}
              onPress={
                dto.status === 'ready'
                  ? () => download(dto)
                  : dto.status === 'pending'
                    ? () => void action.run(`st-${dto.id}`, async () => upsertExport(await reportsApi.exportStatus(dto.id)))
                    : undefined
              }
            />
          ))}
        </Section>

        <Section title="Envois planifiés par e-mail">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Chaque semaine" selected={frequency === 'weekly'} onPress={() => setFrequency('weekly')} />
            <Chip label="Chaque mois" selected={frequency === 'monthly'} onPress={() => setFrequency('monthly')} />
          </View>
          <SecondaryButton
            label={`Planifier « ${areaLabel(area)} » (${format.toUpperCase()})`}
            icon="schedule_send"
            onPress={() =>
              void action.run('schedule', async () => {
                const dto = await reportsApi.createSchedule({ report: area, frequency, format });
                setSchedules((list) => [dto, ...list]);
              }, 'Envoi planifié')
            }
          />
          {schedules.map((schedule, index) => (
            <View key={schedule.id} style={{ gap: 6 }}>
              <SettingsRow
                first={index === 0}
                icon="event_repeat"
                title={`${areaLabel(schedule.report)} • ${schedule.frequency === 'weekly' ? 'hebdomadaire' : 'mensuel'} • ${schedule.format.toUpperCase()}`}
                subtitle={`Prochain envoi ${formatDateTime(schedule.next_run_at)}${schedule.last_error ? ` • erreur : ${schedule.last_error}` : ''}`}
                right={
                  <ToggleSwitch
                    label="Actif"
                    value={schedule.active}
                    onValueChange={(active) =>
                      void action.run(`sch-${schedule.id}`, async () => {
                        const dto = await reportsApi.updateSchedule(schedule.id, { active });
                        setSchedules((list) => list.map((entry) => (entry.id === dto.id ? dto : entry)));
                      })
                    }
                  />
                }
              />
              <SecondaryButton
                label="Supprimer cet envoi"
                danger
                onPress={() =>
                  void action.run(`del-sch-${schedule.id}`, async () => {
                    await reportsApi.deleteSchedule(schedule.id);
                    setSchedules((list) => list.filter((entry) => entry.id !== schedule.id));
                  }, 'Envoi supprimé')
                }
              />
            </View>
          ))}
        </Section>

        <Section title="Vues enregistrées">
          <TextField label="Nom de la vue" value={viewName} onChangeText={setViewName} placeholder={`Ex. ${areaLabel(area)} du mois`} />
          <SecondaryButton
            label={`Enregistrer la vue « ${areaLabel(area)} »`}
            icon="bookmark_add"
            disabled={!viewName.trim()}
            onPress={() =>
              void action.run('view', async () => {
                const dto = await reportsApi.createSavedView({ name: viewName.trim(), report: area, filters: {} });
                setViews((list) => [dto, ...list]);
                setViewName('');
              }, 'Vue enregistrée')
            }
          />
          {views.map((view, index) => (
            <SettingsRow
              key={view.id}
              first={index === 0}
              icon="bookmark"
              title={view.name}
              subtitle={`${areaLabel(view.report)} • modifiée ${formatDateTime(view.updated_at)}`}
              right={
                <SecondaryButton
                  label="Supprimer"
                  danger
                  onPress={() =>
                    void action.run(`del-view-${view.id}`, async () => {
                      await reportsApi.deleteSavedView(view.id);
                      setViews((list) => list.filter((entry) => entry.id !== view.id));
                    }, 'Vue supprimée')
                  }
                />
              }
              onPress={() => setArea((AREAS.find((entry) => entry.key === view.report)?.key ?? 'summary') as ReportArea)}
            />
          ))}
        </Section>
      </QueryView>
    </Page>
  );
}
