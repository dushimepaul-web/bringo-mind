// Mobile - Corbeille des tâches | Module Tâches (API contrat 2.11.0)
// Consomme : GET /tasks/trash, POST /tasks/{id}/restore.
import { useCallback, useState } from 'react';

import { SecondaryButton } from '@/components/ui/kit';
import { Body, Page, Section, formatDateTime } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { EmptyState, QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';

import { categoryIcon, categoryLabel } from '../data';
import { tasksApi, type TaskDto } from '../services/tasks.service';
import { taskActions } from '../store';

type TrashTask = TaskDto & { deleted_at?: string | null };

export default function TaskTrashScreen() {
  const [items, setItems] = useState<TrashTask[]>([]);
  const action = useAction();

  const load = useCallback(async () => {
    setItems((await tasksApi.trash()) ?? []);
  }, []);
  const query = useQuery('tasks-trash', load);

  return (
    <Page title="Corbeille des tâches" fallback="/tasks" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <Body muted>Les tâches supprimées peuvent être restaurées. Le serveur les efface définitivement après un délai.</Body>
      <QueryView query={query}>
        {items.length === 0 ? (
          <EmptyState icon="delete" title="Corbeille vide" text="Aucune tâche supprimée." />
        ) : (
          <Section title={`${items.length} tâche${items.length > 1 ? 's' : ''}`}>
            {items.map((task, index) => (
              <SettingsRow
                key={task.id}
                first={index === 0}
                icon={categoryIcon(task.category)}
                title={task.title}
                subtitle={`${categoryLabel(task.category)}${task.deleted_at ? ` • supprimée le ${formatDateTime(task.deleted_at)}` : ''}`}
                right={
                  <SecondaryButton
                    label="Restaurer"
                    icon="restore_from_trash"
                    onPress={() =>
                      void action.run(`restore-${task.id}`, async () => {
                        taskActions.restored(await tasksApi.restore(task.id));
                        setItems((list) => list.filter((entry) => entry.id !== task.id));
                      }, 'Tâche restaurée')
                    }
                  />
                }
              />
            ))}
          </Section>
        )}
      </QueryView>
    </Page>
  );
}
