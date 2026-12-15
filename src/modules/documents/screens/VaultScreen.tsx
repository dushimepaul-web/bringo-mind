// Mobile - Coffre-fort documentaire | Module Documents (API contrat 2.11.0)
// Consomme : GET /vault (catégorie, échéance, recherche), POST /vault (depuis un document existant).
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { BottomSheet, Chip, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Body, Page, Section, TextField, formatDate } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { EmptyState, QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { IS_DEMO } from '@/lib/config';

import { VAULT_CATEGORIES, vaultApi, type VaultCategory, type VaultRecordDto } from '../services/vault.service';
import { useDocumentsState } from '../store';
import { VAULT_LABEL, vaultLabel } from '../vault-labels';

export default function VaultScreen() {
  const { documents } = useDocumentsState();
  const [records, setRecords] = useState<VaultRecordDto[]>([]);
  const [category, setCategory] = useState<VaultCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [newCategory, setNewCategory] = useState<VaultCategory>('other');
  const [expires, setExpires] = useState('');
  const action = useAction();

  const load = useCallback(async () => {
    if (IS_DEMO) return;
    setRecords(
      (await vaultApi.list({ ...(category !== 'all' ? { category } : {}), ...(search.trim() ? { search: search.trim() } : {}) })) ?? [],
    );
  }, [category, search]);
  const query = useQuery(`vault-${category}-${search}`, load);

  // Date limite « expire bientôt » (30 jours), calculée une fois à l'ouverture de l'écran.
  const [soon] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));

  if (IS_DEMO) {
    return (
      <Page title="Coffre-fort" fallback="/documents">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API.</Body>
      </Page>
    );
  }

  return (
    <Page
      title="Coffre-fort"
      fallback="/documents"
      message={action.message}
      refreshing={query.refreshing}
      onRefresh={query.reload}
      footer={<PrimaryButton label="Ajouter un document au coffre" icon="add" onPress={() => setAdding(true)} />}>
      <TextField label="Rechercher" value={search} onChangeText={setSearch} placeholder="Titre ou note" returnKeyType="search" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="Tout" selected={category === 'all'} onPress={() => setCategory('all')} />
        {VAULT_CATEGORIES.map((key) => (
          <Chip key={key} label={VAULT_LABEL[key].label} icon={VAULT_LABEL[key].icon} selected={category === key} onPress={() => setCategory(key)} />
        ))}
      </ScrollView>
      <QueryView query={query}>
        {records.length === 0 ? (
          <EmptyState icon="lock" title="Coffre-fort vide" text="Rangez ici vos garanties, contrats et papiers importants pour suivre leur validité." actionLabel="Ajouter" onAction={() => setAdding(true)} />
        ) : (
          <Section title={`${records.length} élément${records.length > 1 ? 's' : ''}`}>
            {records.map((record, index) => {
              const expiring = record.expires_on && record.expires_on <= soon;
              return (
                <SettingsRow
                  key={record.id}
                  first={index === 0}
                  icon={vaultLabel(record.category).icon}
                  title={record.title}
                  subtitle={`${vaultLabel(record.category).label}${record.expires_on ? ` • ${expiring ? '⚠️ expire' : 'expire'} le ${formatDate(record.expires_on)}` : ''} • v${record.version}`}
                  onPress={() => router.push({ pathname: '/documents/vault-record', params: { id: record.id } })}
                />
              );
            })}
          </Section>
        )}
      </QueryView>

      <BottomSheet visible={adding} title="Ajouter au coffre-fort" subtitle="Choisissez un document déjà envoyé." onClose={() => setAdding(false)}>
        <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
          {documents.length === 0 ? <Body muted>Envoyez d’abord un document depuis l’écran Documents.</Body> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {documents.slice(0, 30).map((doc) => (
              <Chip
                key={doc.id}
                label={doc.title.length > 28 ? `${doc.title.slice(0, 28)}…` : doc.title}
                selected={documentId === doc.id}
                onPress={() => {
                  setDocumentId(doc.id);
                  if (!title) setTitle(doc.title);
                }}
              />
            ))}
          </View>
          <TextField label="Titre" value={title} onChangeText={setTitle} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {VAULT_CATEGORIES.map((key) => (
              <Chip key={key} label={VAULT_LABEL[key].label} selected={newCategory === key} onPress={() => setNewCategory(key)} />
            ))}
          </View>
          <TextField label="Expire le (AAAA-MM-JJ, facultatif)" value={expires} onChangeText={setExpires} autoCapitalize="none" />
          <PrimaryButton
            label="Ranger dans le coffre"
            icon="lock"
            disabled={!documentId || !title.trim() || !!action.busy}
            onPress={() =>
              void action.run('create', async () => {
                const record = await vaultApi.create(documentId!, title.trim(), undefined, newCategory);
                const withExpiry = /^\d{4}-\d{2}-\d{2}$/.test(expires) ? await vaultApi.update(record.id, { expires_on: expires }) : record;
                setRecords((list) => [withExpiry, ...list]);
                setAdding(false);
                setDocumentId(null);
                setTitle('');
                setExpires('');
              }, 'Rangé dans le coffre-fort')
            }
          />
          <SecondaryButton label="Annuler" onPress={() => setAdding(false)} />
        </ScrollView>
      </BottomSheet>
    </Page>
  );
}
