// Mobile - Revue des extractions | Module Documents (API contrat 2.11.0, 04_intelligence_documentaire)
// Consomme : GET /extractions?source_item_id=, GET /extractions/{id}, PATCH /extractions/{id}/fields,
// POST /extractions/{id}/confirm (création des tâches) et POST /extractions/{id}/reject.
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Body, InfoLine, Page, Section, TextField, formatDateTime } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { EmptyState, QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { IS_DEMO } from '@/lib/config';
import { newId } from '@/lib/id';

import { extractionsApi, type ExtractionDto } from '../services/extractions.service';

const STATUS_LABEL: Record<string, string> = {
  pending: 'À vérifier',
  confirmed: 'Confirmée',
  rejected: 'Rejetée',
  not_required: 'Sans objet',
};

export default function ExtractionReviewScreen() {
  const { source_item_id: sourceItemId } = useLocalSearchParams<{ source_item_id?: string }>();
  const [extractions, setExtractions] = useState<ExtractionDto[]>([]);
  const [open, setOpen] = useState<ExtractionDto | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const action = useAction();

  const load = useCallback(async () => {
    if (IS_DEMO || !sourceItemId) return;
    setExtractions((await extractionsApi.list(sourceItemId)) ?? []);
  }, [sourceItemId]);
  const query = useQuery(`extractions-${sourceItemId ?? ''}`, load);

  if (IS_DEMO) {
    return (
      <Page title="Revue des extractions" fallback="/documents">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API.</Body>
      </Page>
    );
  }

  const openExtraction = (id: string) =>
    void action.run('open', async () => {
      const extraction = await extractionsApi.get(id);
      setOpen(extraction);
      setFields(Object.fromEntries(extraction.fields.map((field) => [field.name, field.value ?? ''])));
      setChanged(new Set());
    });

  const saveCorrections = (extraction: ExtractionDto) =>
    void action.run('fields', async () => {
      for (const name of changed) {
        await extractionsApi.correctField(extraction.id, name, fields[name] ?? null);
      }
      setChanged(new Set());
    }, 'Valeurs corrigées');

  const confirm = (extraction: ExtractionDto) => {
    setOpen(null);
    const tasks = extraction.proposed_tasks.map((task) => ({ title: String(task.title ?? '').trim() })).filter((task) => task.title);
    void action.run('confirm', async () => {
      await extractionsApi.confirm(extraction.id, tasks, newId());
      await query.reload();
    }, 'Extraction confirmée : tâches créées');
  };

  const reject = (extraction: ExtractionDto) => {
    setOpen(null);
    void action.run('reject', async () => {
      await extractionsApi.reject(extraction.id);
      await query.reload();
    }, 'Extraction rejetée');
  };

  return (
    <Page
      title="Revue des extractions"
      fallback="/documents"
      message={action.message}
      refreshing={query.refreshing}
      onRefresh={query.reload}>
      <QueryView query={query}>
        {extractions.length === 0 ? (
          <EmptyState icon="fact_check" title="Rien à revoir" text="Les informations repérées par Kora dans cet élément apparaissent ici." />
        ) : (
          <Section title={`${extractions.length} extraction${extractions.length > 1 ? 's' : ''}`}>
            {extractions.map((extraction, index) => (
              <SettingsRow
                key={extraction.id}
                first={index === 0}
                icon="auto_awesome"
                title={extraction.document_type ?? extraction.issuer ?? 'Extraction'}
                subtitle={`${STATUS_LABEL[extraction.review_status] ?? extraction.review_status} • ${
                  extraction.confidence != null ? `fiabilité ${Math.round(extraction.confidence * 100)} %` : 'fiabilité inconnue'
                }`}
                onPress={() => openExtraction(extraction.id)}
              />
            ))}
          </Section>
        )}
      </QueryView>

      <BottomSheet
        visible={!!open}
        title={open?.document_type ?? 'Extraction'}
        subtitle={open ? `${STATUS_LABEL[open.review_status] ?? open.review_status} • ${formatDateTime(open.created_at)}` : undefined}
        onClose={() => setOpen(null)}>
        {open ? (
          <View style={{ gap: 12 }}>
            {open.issuer ? <InfoLine label="Émetteur" value={open.issuer} /> : null}
            {open.confidence != null ? <InfoLine label="Fiabilité" value={`${Math.round(open.confidence * 100)} %`} /> : null}
            {open.fields.length ? (
              <View style={{ gap: 8 }}>
                <Body muted>Informations repérées — corrigez avant de confirmer.</Body>
                {open.fields.map((field) => (
                  <TextField
                    key={field.name}
                    label={field.name}
                    value={fields[field.name] ?? ''}
                    onChangeText={(value) => {
                      setFields((current) => ({ ...current, [field.name]: value }));
                      setChanged((current) => new Set(current).add(field.name));
                    }}
                    autoCapitalize="none"
                  />
                ))}
              </View>
            ) : null}
            {open.proposed_tasks.length ? (
              <View style={{ gap: 6 }}>
                <Body muted>{`${open.proposed_tasks.length} tâche${open.proposed_tasks.length > 1 ? 's' : ''} proposée${open.proposed_tasks.length > 1 ? 's' : ''}`}</Body>
                {open.proposed_tasks.map((task, index) => (
                  <Body key={index}>• {task.title}</Body>
                ))}
              </View>
            ) : null}
            {open.review_status === 'pending' ? (
              <>
                {changed.size > 0 ? (
                  <SecondaryButton label="Enregistrer les corrections" icon="save" disabled={!!action.busy} onPress={() => saveCorrections(open)} />
                ) : null}
                {open.proposed_tasks.length ? (
                  <PrimaryButton
                    label="Confirmer et créer les tâches"
                    icon="task_alt"
                    disabled={!!action.busy}
                    onPress={() => confirm(open)}
                  />
                ) : (
                  <Body muted>Aucune tâche proposée : vous pouvez rejeter l’extraction.</Body>
                )}
                <SecondaryButton label="Rejeter" icon="block" disabled={!!action.busy} onPress={() => reject(open)} />
              </>
            ) : null}
          </View>
        ) : null}
      </BottomSheet>
    </Page>
  );
}
