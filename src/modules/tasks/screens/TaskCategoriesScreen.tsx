// Mobile - Catégories de tâches | Module Tâches (API contrat 2.11.0)
// Consomme : GET/POST /categories, PATCH /categories/{custom_id}, DELETE /categories/{custom_id}.
// Les catégories proposées par l'application sont fixes (PATCH refusé, 422) ; seules les catégories personnelles se modifient.
// Renommer met à jour les tâches rangées dedans ; supprimer les laisse sans catégorie (vérifié en direct).
import { useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Body, Page, Section, TextField } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';

import { syncTasks, taskCategoryActions, useTaskContext, useTasks } from '../store';
import type { CategoryOption } from '../types';

export default function TaskCategoriesScreen() {
  const { categories } = useTaskContext();
  const tasks = useTasks();
  const query = useQuery('tasks', syncTasks);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<CategoryOption | null>(null);
  const [newName, setNewName] = useState('');
  const [removing, setRemoving] = useState<CategoryOption | null>(null);
  const action = useAction();

  const fixed = categories.filter((entry) => !entry.custom);
  const custom = categories.filter((entry) => entry.custom);
  const countOf = (code: string) => tasks.filter((task) => task.category === code).length;
  const exists = (value: string, except?: string) =>
    categories.some((entry) => entry.code !== except && entry.label.trim().toLowerCase() === value.trim().toLowerCase());

  return (
    <Page title="Catégories de tâches" fallback="/tasks" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <Section title="Nouvelle catégorie">
        <TextField label="Nom" value={name} onChangeText={setName} placeholder="Ex. Jardin, Sport, Association" maxLength={60} />
        {name.trim() && exists(name) ? <Body muted>Cette catégorie existe déjà.</Body> : null}
        <PrimaryButton
          label={action.busy === 'create' ? 'Création…' : 'Créer la catégorie'}
          icon="new_label"
          disabled={!name.trim() || exists(name) || !!action.busy}
          onPress={() =>
            void action.run('create', async () => {
              await taskCategoryActions.create(name);
              setName('');
            }, 'Catégorie créée')
          }
        />
      </Section>

      <QueryView query={query}>
        <Section title={`Mes catégories (${custom.length})`}>
          {custom.length === 0 ? <Body muted>Aucune catégorie personnelle pour l’instant.</Body> : null}
          {custom.map((entry, index) => (
            <SettingsRow
              key={entry.code}
              first={index === 0}
              icon={entry.icon}
              title={entry.label}
              subtitle={`${countOf(entry.code)} tâche${countOf(entry.code) > 1 ? 's' : ''}`}
              onPress={() => {
                setNewName(entry.label);
                setEditing(entry);
              }}
            />
          ))}
        </Section>

        <Section title="Catégories proposées">
          {fixed.map((entry, index) => (
            <SettingsRow key={entry.code} first={index === 0} icon={entry.icon} title={entry.label} subtitle={`${countOf(entry.code)} tâche(s)`} />
          ))}
        </Section>
      </QueryView>

      <BottomSheet visible={!!editing} title={editing?.label ?? ''} onClose={() => setEditing(null)}>
        {editing ? (
          <View style={{ gap: 10 }}>
            <TextField label="Nouveau nom" value={newName} onChangeText={setNewName} maxLength={60} />
            <PrimaryButton
              label="Renommer"
              icon="edit"
              disabled={!newName.trim() || newName.trim() === editing.label || exists(newName, editing.code) || !editing.customId}
              onPress={() => {
                const target = editing;
                setEditing(null);
                if (target.customId) void action.run('rename', () => taskCategoryActions.rename(target.customId!, newName), 'Catégorie renommée');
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
        title={`Supprimer « ${removing?.label ?? ''} » ?`}
        subtitle={removing && countOf(removing.code) > 0 ? `Ses ${countOf(removing.code)} tâche(s) sont conservées et passent « Sans catégorie ».` : 'Aucune tâche n’est rangée ici.'}
        onClose={() => setRemoving(null)}>
        <SecondaryButton
          label="Supprimer"
          danger
          onPress={() => {
            const target = removing;
            setRemoving(null);
            if (target?.customId) void action.run('remove', () => taskCategoryActions.remove(target.customId!), 'Catégorie supprimée');
          }}
        />
        <SecondaryButton label="Annuler" onPress={() => setRemoving(null)} />
      </BottomSheet>
    </Page>
  );
}
