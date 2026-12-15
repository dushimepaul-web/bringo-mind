// Mobile - Fiche du coffre-fort | Module Documents (API contrat 2.11.0)
// Consomme : GET /vault/{id}/history (versions + journal d'accès), PATCH /vault/{id}, DELETE /vault/{id},
// POST /vault/{id}/versions (nouvelle version à partir d'un autre document), POST /documents/{id}/links (ouvrir).
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, Chip, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Body, InfoLine, Page, Section, TextField, formatDate, formatDateTime } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { downloadAuthenticated } from '@/lib/api';
import { IS_DEMO } from '@/lib/config';

import { documentsApi } from '../services/documents.service';
import { VAULT_CATEGORIES, vaultApi, type VaultCategory, type VaultHistoryDto, type VaultRecordDto } from '../services/vault.service';
import { useDocumentsState } from '../store';
import { VAULT_LABEL, vaultLabel } from '../vault-labels';

const ACCESS_LABEL: Record<string, string> = { view: 'Consulté', download: 'Téléchargé', upload: 'Ajouté', update: 'Modifié', create: 'Créé' };

export default function VaultRecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { documents } = useDocumentsState();
  const [history, setHistory] = useState<VaultHistoryDto | null>(null);
  const [record, setRecord] = useState<VaultRecordDto | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [expires, setExpires] = useState('');
  const [category, setCategory] = useState<VaultCategory>('other');
  const [sheet, setSheet] = useState<'version' | 'delete' | null>(null);
  const [newDocument, setNewDocument] = useState<string | null>(null);
  const action = useAction();

  const fill = (value: VaultRecordDto) => {
    setRecord(value);
    setTitle(value.title);
    setNotes(value.notes ?? '');
    setExpires(value.expires_on ?? '');
    setCategory((VAULT_CATEGORIES as readonly string[]).includes(value.category) ? (value.category as VaultCategory) : 'other');
  };

  const load = useCallback(async () => {
    if (IS_DEMO || !id) return;
    const result = await vaultApi.history(id);
    setHistory(result);
    // La version la plus récente est celle dont l'identifiant correspond, sinon la plus haute.
    const current = result.versions.find((entry) => entry.id === id) ?? [...result.versions].sort((a, b) => b.version - a.version)[0];
    if (current) fill(current);
  }, [id]);
  const query = useQuery(`vault-record-${id}`, load);

  const open = (documentId: string) =>
    void action.run('open', async () => {
      const link = await documentsApi.links(documentId, 'preview');
      await WebBrowser.openBrowserAsync(link.url);
    });

  return (
    <Page title="Coffre-fort" fallback="/documents/vault" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <QueryView query={query}>
        {record ? (
          <>
            <Section title="Document">
              <InfoLine label="Catégorie" value={vaultLabel(record.category).label} />
              <InfoLine label="Version" value={String(record.version)} />
              <InfoLine label="Ajouté le" value={formatDate(record.created_at)} />
              <InfoLine label="Expire le" value={formatDate(record.expires_on)} />
              <PrimaryButton label="Ouvrir le fichier" icon="visibility" onPress={() => open(record.document_id)} />
              <SecondaryButton
                label="Télécharger"
                icon="download"
                onPress={() =>
                  void action.run('download', async () => {
                    const where = await downloadAuthenticated(`/vault/${record.id}/download`, `${record.title}.pdf`);
                    action.setMessage({ tone: 'success', text: `Fichier enregistré : ${where.split('/').pop()}` });
                  })
                }
              />
            </Section>

            <Section title="Modifier">
              <TextField label="Titre" value={title} onChangeText={setTitle} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {VAULT_CATEGORIES.map((key) => (
                  <Chip key={key} label={VAULT_LABEL[key].label} selected={category === key} onPress={() => setCategory(key)} />
                ))}
              </View>
              <TextField label="Expire le (AAAA-MM-JJ)" value={expires} onChangeText={setExpires} autoCapitalize="none" />
              <TextField label="Notes" value={notes} onChangeText={setNotes} multiline />
              <SecondaryButton
                label="Enregistrer"
                icon="save"
                onPress={() =>
                  void action.run('save', async () => {
                    fill(
                      await vaultApi.update(record.id, {
                        title: title.trim() || record.title,
                        notes,
                        category,
                        expires_on: /^\d{4}-\d{2}-\d{2}$/.test(expires) ? expires : null,
                      }),
                    );
                  }, 'Modifications enregistrées')
                }
              />
            </Section>

            <Section title={`Versions (${history?.versions.length ?? 0})`}>
              {history?.versions.map((version, index) => (
                <SettingsRow
                  key={version.id}
                  first={index === 0}
                  icon="history"
                  title={`Version ${version.version} — ${version.title}`}
                  subtitle={`${formatDate(version.created_at)}${version.expires_on ? ` • expire le ${formatDate(version.expires_on)}` : ''}`}
                  onPress={() => open(version.document_id)}
                />
              ))}
              <SecondaryButton label="Ajouter une nouvelle version" icon="upload" onPress={() => setSheet('version')} />
            </Section>

            <Section title="Journal des accès">
              {history?.access.length ? (
                history.access.slice(0, 20).map((entry, index) => (
                  <InfoLine key={`${entry.created_at}-${index}`} label={ACCESS_LABEL[entry.action] ?? entry.action} value={formatDateTime(entry.created_at)} />
                ))
              ) : (
                <Body muted>Aucun accès enregistré.</Body>
              )}
            </Section>

            <SecondaryButton label="Retirer du coffre-fort" icon="delete" danger onPress={() => setSheet('delete')} />
          </>
        ) : null}
      </QueryView>

      <BottomSheet visible={sheet === 'version'} title="Nouvelle version" subtitle="Choisissez le document qui remplace la version actuelle." onClose={() => setSheet(null)}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {documents.slice(0, 30).map((doc) => (
            <Chip key={doc.id} label={doc.title.length > 28 ? `${doc.title.slice(0, 28)}…` : doc.title} selected={newDocument === doc.id} onPress={() => setNewDocument(doc.id)} />
          ))}
        </View>
        <PrimaryButton
          label="Créer la version"
          disabled={!newDocument || !record}
          onPress={() => {
            setSheet(null);
            if (!record || !newDocument) return;
            void action.run('version', async () => {
              // La nouvelle version a son propre identifiant : on ouvre sa fiche.
              const created = await vaultApi.addVersion(record.id, newDocument, /^\d{4}-\d{2}-\d{2}$/.test(expires) ? expires : undefined);
              router.replace({ pathname: '/documents/vault-record', params: { id: created.id } });
            }, 'Nouvelle version ajoutée');
          }}
        />
      </BottomSheet>

      <BottomSheet visible={sheet === 'delete'} title="Retirer du coffre-fort ?" subtitle="Le document lui-même reste dans vos documents." onClose={() => setSheet(null)}>
        <SecondaryButton
          label="Retirer"
          danger
          onPress={() => {
            setSheet(null);
            if (!record) return;
            void action.run('delete', async () => {
              await vaultApi.remove(record.id);
              router.replace('/documents/vault');
            });
          }}
        />
        <SecondaryButton label="Annuler" onPress={() => setSheet(null)} />
      </BottomSheet>
    </Page>
  );
}
