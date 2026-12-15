// Mobile - Corbeille des documents | Module Documents (API contrat 2.11.0)
// Consomme : GET /documents/trash, POST /documents/{id}/restore.
// Pas de suppression définitive côté API : le serveur purge les documents 30 jours après leur suppression.
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, Chip, SecondaryButton } from '@/components/ui/kit';
import { Body, Page, Section, formatDate } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { EmptyState, QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { IS_DEMO } from '@/lib/config';

import { documentsApi, formatSize, type DocumentDto, type TrashDto } from '../services/documents.service';
import { documentActions } from '../store';

export default function DocumentTrashScreen() {
  const [tab, setTab] = useState<'trash' | 'archived'>('trash');
  const [items, setItems] = useState<TrashDto[]>([]);
  const [archived, setArchived] = useState<DocumentDto[]>([]);
  const [selected, setSelected] = useState<TrashDto | null>(null);
  const action = useAction();

  const load = useCallback(async () => {
    if (IS_DEMO) return;
    const [trash, arch] = await Promise.all([documentsApi.trash(), documentsApi.archived()]);
    setItems(trash);
    setArchived(arch);
  }, []);
  const query = useQuery('documents-trash', load);

  const drop = (id: string) => setItems((list) => list.filter((entry) => entry.id !== id));

  return (
    <Page title="Corbeille et archives" fallback="/documents" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Corbeille" icon="delete" count={items.length} selected={tab === 'trash'} onPress={() => setTab('trash')} />
        <Chip label="Archivés" icon="archive" count={archived.length} selected={tab === 'archived'} onPress={() => setTab('archived')} />
      </View>
      <Body muted>
        {tab === 'trash'
          ? 'Les documents supprimés restent ici 30 jours, puis le serveur les efface définitivement.'
          : 'Les documents archivés sont masqués de la liste, mais conservés.'}
      </Body>
      <QueryView query={query}>
        {tab === 'archived' ? (
          archived.length === 0 ? (
            <EmptyState icon="archive" title="Aucun document archivé" text="Archivez un document depuis son menu pour l’y retrouver ici." />
          ) : (
            <Section title={`${archived.length} document${archived.length > 1 ? 's' : ''}`}>
              {archived.map((doc, index) => (
                <SettingsRow
                  key={doc.id}
                  first={index === 0}
                  icon={doc.mime_type.includes('pdf') ? 'picture_as_pdf' : 'image'}
                  title={doc.title ?? doc.original_filename}
                  subtitle={`${formatSize(doc.size_bytes)} • archivé le ${formatDate(doc.archived_at)}`}
                  right={
                    <SecondaryButton
                      label="Désarchiver"
                      icon="unarchive"
                      onPress={() =>
                        void action.run(`unarchive-${doc.id}`, async () => {
                          documentActions.applyRemote(await documentsApi.unarchive(doc.id));
                          setArchived((list) => list.filter((entry) => entry.id !== doc.id));
                        }, 'Document désarchivé')
                      }
                    />
                  }
                />
              ))}
            </Section>
          )
        ) : items.length === 0 ? (
          <EmptyState icon="delete" title="Corbeille vide" text="Aucun document supprimé." />
        ) : (
          <Section title={`${items.length} document${items.length > 1 ? 's' : ''}`}>
            {items.map((doc, index) => (
              <SettingsRow
                key={doc.id}
                first={index === 0}
                icon={doc.mime_type.includes('pdf') ? 'picture_as_pdf' : 'image'}
                title={doc.title ?? doc.original_filename}
                subtitle={`${formatSize(doc.size_bytes)} • supprimé le ${formatDate(doc.deleted_at)}${doc.restorable_until ? ` • restaurable jusqu’au ${formatDate(doc.restorable_until)}` : ''}`}
                onPress={() => setSelected(doc)}
              />
            ))}
          </Section>
        )}
      </QueryView>

      <BottomSheet visible={!!selected} title={selected?.title ?? selected?.original_filename ?? ''} onClose={() => setSelected(null)}>
        <View style={{ gap: 8 }}>
          <SecondaryButton
            label="Restaurer"
            icon="restore_from_trash"
            onPress={() => {
              const doc = selected;
              setSelected(null);
              if (!doc) return;
              void action.run('restore', async () => {
                const dto = await documentsApi.restore(doc.id);
                documentActions.applyRemote(dto);
                drop(doc.id);
              }, 'Document restauré');
            }}
          />
          <SecondaryButton label="Annuler" onPress={() => setSelected(null)} />
        </View>
      </BottomSheet>
    </Page>
  );
}
