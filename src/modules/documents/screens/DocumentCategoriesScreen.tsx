// Mobile - Gérer les catégories de documents | Module Documents (API contrat 2.11.0)
// Consomme : GET/POST /document-categories, PATCH /document-categories/{id}, DELETE /document-categories/{id}.
// Une catégorie supprimée ne supprime pas ses documents : ils passent « Non classé ».
import { useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Body, Page, Section, TextField } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { EmptyState, QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { IS_DEMO } from '@/lib/config';

import { CATEGORIES } from '../data';
import { familyOf, type DocumentCategoryDto } from '../services/documents.service';
import { categoryActions, syncDocuments, useDocumentsState } from '../store';

export default function DocumentCategoriesScreen() {
  const { categories, documents } = useDocumentsState();
  const query = useQuery('documents', syncDocuments);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<DocumentCategoryDto | null>(null);
  const [newName, setNewName] = useState('');
  const [removing, setRemoving] = useState<DocumentCategoryDto | null>(null);
  const action = useAction();

  const countOf = (id: string) => documents.filter((doc) => doc.categoryId === id).length;
  const exists = (value: string, except?: string) =>
    categories.some((entry) => entry.id !== except && entry.name.trim().toLowerCase() === value.trim().toLowerCase());

  if (IS_DEMO) {
    return (
      <Page title="Catégories" fallback="/documents">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API.</Body>
      </Page>
    );
  }

  return (
    <Page title="Catégories" fallback="/documents" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <Section title="Nouvelle catégorie">
        <TextField label="Nom" value={name} onChangeText={setName} placeholder="Ex. Voiture, École, Banque" maxLength={80} />
        {name.trim() && exists(name) ? <Body muted>Cette catégorie existe déjà.</Body> : null}
        <PrimaryButton
          label={action.busy === 'create' ? 'Création…' : 'Créer la catégorie'}
          icon="create_new_folder"
          disabled={!name.trim() || exists(name) || !!action.busy}
          onPress={() =>
            void action.run('create', async () => {
              await categoryActions.create(name);
              setName('');
            }, 'Catégorie créée')
          }
        />
      </Section>

      <QueryView query={query}>
        {categories.length === 0 ? (
          <EmptyState icon="folder" title="Aucune catégorie" text="Créez vos propres dossiers pour ranger vos documents." />
        ) : (
          <Section title={`${categories.length} catégorie${categories.length > 1 ? 's' : ''}`}>
            {categories.map((entry, index) => (
              <SettingsRow
                key={entry.id}
                first={index === 0}
                icon={CATEGORIES[familyOf(entry.name)].icon}
                title={entry.name}
                subtitle={`${countOf(entry.id)} document${countOf(entry.id) > 1 ? 's' : ''}`}
                onPress={() => {
                  setNewName(entry.name);
                  setEditing(entry);
                }}
              />
            ))}
          </Section>
        )}
      </QueryView>

      <BottomSheet visible={!!editing} title={editing?.name ?? ''} onClose={() => setEditing(null)}>
        {editing ? (
          <View style={{ gap: 10 }}>
            <TextField label="Nouveau nom" value={newName} onChangeText={setNewName} maxLength={80} />
            <PrimaryButton
              label="Renommer"
              icon="edit"
              disabled={!newName.trim() || newName.trim() === editing.name || exists(newName, editing.id)}
              onPress={() => {
                const target = editing;
                setEditing(null);
                void action.run('rename', () => categoryActions.rename(target.id, newName), 'Catégorie renommée');
              }}
            />
            <SecondaryButton
              label="Supprimer la catégorie"
              icon="delete"
              danger
              onPress={() => {
                setRemoving(editing);
                setEditing(null);
              }}
            />
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={!!removing}
        title={`Supprimer « ${removing?.name ?? ''} » ?`}
        subtitle={removing && countOf(removing.id) > 0 ? `Ses ${countOf(removing.id)} document(s) seront conservés, sans catégorie.` : 'Aucun document n’est rangé ici.'}
        onClose={() => setRemoving(null)}>
        <SecondaryButton
          label="Supprimer"
          danger
          onPress={() => {
            const target = removing;
            setRemoving(null);
            if (target) void action.run('remove', () => categoryActions.remove(target.id), 'Catégorie supprimée');
          }}
        />
        <SecondaryButton label="Annuler" onPress={() => setRemoving(null)} />
      </BottomSheet>
    </Page>
  );
}
