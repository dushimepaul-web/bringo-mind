// Mobile - Analyse, versions et partage d'un document | Module Documents (API contrat 2.11.0)
// Consomme : GET /documents/{id}, GET /processing, POST /reprocess, POST /summary, POST /ai-consent,
// PUT /expiry, POST /links, GET /versions, POST /versions/{n}/restore, DELETE /versions/{n}, POST /vault.
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Body, InfoLine, Page, Section, TextField, formatDate, formatDateTime } from '@/components/ui/page';
import { SettingsRow, ToggleSwitch } from '@/components/ui/settings';
import { QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { IS_DEMO } from '@/lib/config';

import { documentsApi, formatSize, type DocumentDto, type ProcessingDto, type VersionDto } from '../services/documents.service';
import { vaultApi } from '../services/vault.service';
import { documentActions } from '../store';

const STATUS_LABEL: Record<string, string> = {
  uploaded: 'Reçu',
  processing: 'Analyse en cours',
  ready: 'Prêt',
  archived: 'Archivé',
  quarantined: 'En quarantaine',
  failed_unreadable: 'Illisible',
  awaiting_ai_consent: 'En attente de votre accord pour l’IA',
  deleted: 'Supprimé',
};

/** AAAA-MM-JJ valide ? */
const isIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export default function DocumentToolsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [doc, setDoc] = useState<DocumentDto | null>(null);
  const [processing, setProcessing] = useState<ProcessingDto | null>(null);
  const [versions, setVersions] = useState<VersionDto[]>([]);
  const [expiry, setExpiry] = useState('');
  const action = useAction();

  const load = useCallback(async () => {
    if (IS_DEMO || !id) return;
    const [dto, proc, vers] = await Promise.all([
      documentsApi.get(id),
      documentsApi.processing(id).catch(() => null),
      documentsApi.versions(id).catch(() => []),
    ]);
    setDoc(dto);
    setProcessing(proc);
    setVersions(vers ?? []);
    setExpiry(dto.expiry_date ?? '');
  }, [id]);
  const query = useQuery(`document-tools-${id}`, load);

  /** Met à jour l'écran et la liste après une réponse `DocumentOut`. */
  const apply = (dto: DocumentDto | undefined) => {
    if (!dto) return;
    setDoc(dto);
    documentActions.applyRemote(dto);
  };

  const openLink = async (purpose: 'preview' | 'download', version?: number) => {
    if (!id) return;
    const link = await action.run(`link-${purpose}-${version ?? ''}`, () => documentsApi.links(id, purpose, version));
    if (link?.url) await WebBrowser.openBrowserAsync(link.url);
  };

  if (IS_DEMO) {
    return (
      <Page title="Analyse et versions" fallback="/documents">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API (EXPO_PUBLIC_DATA_MODE=api).</Body>
      </Page>
    );
  }

  return (
    <Page title="Analyse et versions" fallback="/documents" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <QueryView query={query}>
        {doc ? (
          <>
            <Section title="Fichier">
              <InfoLine label="Nom" value={doc.title ?? doc.original_filename} />
              <InfoLine label="Taille" value={formatSize(doc.size_bytes)} />
              <InfoLine label="Version actuelle" value={String(doc.current_version)} />
              <InfoLine label="État" value={STATUS_LABEL[doc.status] ?? doc.status} />
              <View style={{ gap: 8 }}>
                <PrimaryButton label="Voir le fichier" icon="visibility" disabled={!!action.busy} onPress={() => void openLink('preview')} />
                <SecondaryButton label="Télécharger" icon="download" onPress={() => void openLink('download')} />
              </View>
            </Section>

            <Section title="Analyse et lecture (OCR)">
              <InfoLine label="Statut" value={processing?.status ?? '—'} />
              <InfoLine label="Tentatives" value={String(processing?.retry_count ?? 0)} />
              {processing?.error_code ? <InfoLine label="Erreur" value={processing.error_code} /> : null}
              {processing?.next_retry_at ? <InfoLine label="Prochain essai" value={formatDateTime(processing.next_retry_at)} /> : null}
              <SecondaryButton
                label={action.busy === 'reprocess' ? 'Relance…' : 'Relancer l’analyse'}
                icon="refresh"
                onPress={() =>
                  void action.run('reprocess', async () => {
                    apply(await documentsApi.reprocess(doc.id));
                    setProcessing(await documentsApi.processing(doc.id).catch(() => null));
                  }, 'Analyse relancée')
                }
              />
            </Section>

            <Section title="Résumé par l’IA">
              <Body muted={!doc.summary}>{doc.summary ?? 'Pas encore de résumé.'}</Body>
              <SecondaryButton
                label={action.busy === 'summary' ? 'Rédaction…' : doc.summary ? 'Refaire le résumé' : 'Résumer le document'}
                icon="auto_awesome"
                onPress={() => void action.run('summary', async () => apply(await documentsApi.summary(doc.id)), 'Résumé prêt')}
              />
            </Section>

            <Section title="Confidentialité">
              <SettingsRow
                first
                icon="smart_toy"
                title="Autoriser l’analyse par l’IA"
                subtitle={doc.is_sensitive ? 'Document marqué sensible' : 'Lecture, résumé et extraction'}
                right={
                  <ToggleSwitch
                    label="Autoriser l’analyse par l’IA"
                    value={doc.ai_allowed}
                    disabled={!!action.busy}
                    onValueChange={(allowed) =>
                      void action.run('consent', async () => apply(await documentsApi.setAiConsent(doc.id, allowed)), allowed ? 'Analyse autorisée' : 'Analyse désactivée')
                    }
                  />
                }
              />
            </Section>

            <Section title="Échéance">
              <TextField label="Date d’expiration (AAAA-MM-JJ)" value={expiry} onChangeText={setExpiry} placeholder="2027-06-30" autoCapitalize="none" keyboardType="numbers-and-punctuation" />
              <View style={{ gap: 8 }}>
                <PrimaryButton
                  label="Enregistrer l’échéance"
                  icon="event"
                  disabled={!!action.busy || (expiry !== '' && !isIsoDate(expiry))}
                  onPress={() => void action.run('expiry', async () => apply(await documentsApi.setExpiry(doc.id, expiry || null)), 'Échéance enregistrée')}
                />
                {doc.expiry_date ? (
                  <SecondaryButton
                    label="Retirer l’échéance"
                    onPress={() => void action.run('expiry', async () => { setExpiry(''); apply(await documentsApi.setExpiry(doc.id, null)); }, 'Échéance retirée')}
                  />
                ) : null}
              </View>
            </Section>

            <Section title={`Versions (${versions.length})`}>
              {versions.length === 0 ? <Body muted>Une seule version pour l’instant.</Body> : null}
              {versions.map((version, index) => {
                const current = version.version_number === doc.current_version;
                return (
                  <View key={version.version_number} style={{ gap: 8 }}>
                    <SettingsRow
                      first={index === 0}
                      icon={current ? 'check_circle' : 'history'}
                      title={`Version ${version.version_number}${current ? ' (actuelle)' : ''}`}
                      subtitle={`${version.file_name} • ${formatSize(version.size_bytes)} • ${formatDate(version.created_at)}`}
                      onPress={() => void openLink('preview', version.version_number)}
                    />
                    {!current ? (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <SecondaryButton
                          style={{ flex: 1 }}
                          label="Restaurer"
                          onPress={() =>
                            void action.run(`restore-${version.version_number}`, async () => {
                              await documentsApi.restoreVersion(doc.id, version.version_number);
                              await load();
                            }, `Version ${version.version_number} restaurée`)
                          }
                        />
                        <SecondaryButton
                          style={{ flex: 1 }}
                          danger
                          label="Supprimer"
                          onPress={() =>
                            void action.run(`delete-${version.version_number}`, async () => {
                              await documentsApi.deleteVersion(doc.id, version.version_number);
                              setVersions((list) => list.filter((entry) => entry.version_number !== version.version_number));
                            }, 'Version supprimée')
                          }
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </Section>

            <Section title="Coffre-fort">
              <Body muted>Rangez ce document dans le coffre-fort pour suivre sa validité et garder l’historique des accès.</Body>
              <SecondaryButton
                label="Ajouter au coffre-fort"
                icon="lock"
                onPress={() =>
                  void action.run('vault', async () => {
                    const record = await vaultApi.create(doc.id, doc.title ?? doc.original_filename);
                    router.push({ pathname: '/documents/vault-record', params: { id: record.id } });
                  })
                }
              />
            </Section>
          </>
        ) : null}
      </QueryView>
    </Page>
  );
}
