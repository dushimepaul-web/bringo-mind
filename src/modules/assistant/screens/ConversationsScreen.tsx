// Mobile - Mes conversations avec Kora | Module Assistant (API contrat 2.11.0, 09_assistant_intelligent)
// Consomme : GET /assistant/conversations?status=, PATCH (renommer), POST /archive, POST /unarchive,
// DELETE, GET /assistant/usage (quota), GET /assistant/history (journal des demandes).
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, Chip, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Body, InfoLine, Page, Section, TextField, formatDateTime } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { EmptyState, QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { IS_DEMO } from '@/lib/config';

import { assistantApi, type AssistantUsageDto, type ConversationDto, type HistoryDto } from '../services/assistant.service';
import { forgetAssistantConversation, openAssistantConversation } from '../store';

type Tab = 'active' | 'archived' | 'deleted' | 'history';

const RUN_STATUS: Record<HistoryDto['status'], string> = {
  queued: 'En attente',
  running: 'En cours',
  retrying: 'Nouvel essai',
  awaiting_clarification: 'Question posée',
  completed: 'Terminée',
  failed: 'Échec',
  expired: 'Expirée',
  cancelled: 'Annulée',
};

export default function ConversationsScreen() {
  const [tab, setTab] = useState<Tab>('active');
  const [conversations, setConversations] = useState<ConversationDto[]>([]);
  const [history, setHistory] = useState<HistoryDto[]>([]);
  const [usage, setUsage] = useState<AssistantUsageDto | null>(null);
  const [open, setOpen] = useState<ConversationDto | null>(null);
  const [name, setName] = useState('');
  const action = useAction();

  const load = useCallback(async () => {
    if (IS_DEMO) return;
    const usagePromise = assistantApi.usage().catch(() => null);
    if (tab === 'history') {
      setHistory((await assistantApi.history()).items);
    } else {
      setConversations(await assistantApi.list(tab));
    }
    setUsage(await usagePromise);
  }, [tab]);
  const query = useQuery(`assistant-conversations-${tab}`, load);

  const drop = (id: string) => setConversations((list) => list.filter((entry) => entry.id !== id));

  if (IS_DEMO) {
    return (
      <Page title="Mes conversations" fallback="/assistant">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API.</Body>
      </Page>
    );
  }

  return (
    <Page title="Mes conversations" fallback="/assistant" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      {usage ? (
        <Section title="Utilisation">
          <InfoLine label={`Messages (${usage.period})`} value={`${usage.used} / ${usage.limit}`} />
        </Section>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Actives" selected={tab === 'active'} onPress={() => setTab('active')} />
        <Chip label="Archivées" selected={tab === 'archived'} onPress={() => setTab('archived')} />
        <Chip label="Supprimées" selected={tab === 'deleted'} onPress={() => setTab('deleted')} />
        <Chip label="Journal" selected={tab === 'history'} onPress={() => setTab('history')} />
      </View>
      <QueryView query={query}>
        {tab === 'history' ? (
          history.length === 0 ? (
            <EmptyState icon="history" title="Journal vide" text="Les demandes traitées par Kora apparaîtront ici." />
          ) : (
            <Section title="Demandes traitées">
              {history.map((entry, index) => (
                <SettingsRow
                  key={entry.id}
                  first={index === 0}
                  icon={entry.status === 'failed' ? 'error' : 'auto_awesome'}
                  title={entry.intent ?? entry.result?.slice(0, 60) ?? 'Demande'}
                  subtitle={`${RUN_STATUS[entry.status] ?? entry.status} • ${formatDateTime(entry.created_at)}${entry.actions.length ? ` • ${entry.actions.length} action(s)` : ''}`}
                  onPress={
                    entry.conversation_id
                      ? () => void action.run('open', async () => { await openAssistantConversation(entry.conversation_id!); router.back(); })
                      : undefined
                  }
                />
              ))}
            </Section>
          )
        ) : conversations.length === 0 ? (
          <EmptyState
            icon="forum"
            title="Aucune conversation"
            text={tab === 'active' ? 'Posez une question à Kora pour commencer.' : tab === 'archived' ? 'Aucune conversation archivée.' : 'Aucune conversation supprimée.'}
          />
        ) : (
          <Section title={`${conversations.length} conversation${conversations.length > 1 ? 's' : ''}`}>
            {conversations.map((conversation, index) => (
              <SettingsRow
                key={conversation.id}
                first={index === 0}
                icon="chat"
                title={conversation.title || 'Sans titre'}
                subtitle={`Dernier message ${formatDateTime(conversation.last_message_at)}`}
                onPress={() => {
                  setName(conversation.title);
                  setOpen(conversation);
                }}
              />
            ))}
          </Section>
        )}
      </QueryView>

      <BottomSheet visible={!!open} title={open?.title || 'Conversation'} onClose={() => setOpen(null)}>
        {open ? (
          <View style={{ gap: 8 }}>
            {tab !== 'deleted' ? (
              <>
                <PrimaryButton
                  label="Reprendre la conversation"
                  icon="chat"
                  onPress={() => {
                    const id = open.id;
                    setOpen(null);
                    void action.run('open', async () => {
                      await openAssistantConversation(id);
                      router.back();
                    });
                  }}
                />
                <TextField label="Nouveau nom" value={name} onChangeText={setName} />
                <SecondaryButton
                  label="Renommer"
                  icon="edit"
                  onPress={() => {
                    const id = open.id;
                    setOpen(null);
                    void action.run('rename', async () => {
                      const dto = await assistantApi.rename(id, name.trim() || 'Conversation');
                      setConversations((list) => list.map((entry) => (entry.id === id ? { ...entry, ...dto } : entry)));
                    }, 'Conversation renommée');
                  }}
                />
                <SecondaryButton
                  label={tab === 'archived' ? 'Désarchiver' : 'Archiver'}
                  icon={tab === 'archived' ? 'unarchive' : 'archive'}
                  onPress={() => {
                    const id = open.id;
                    setOpen(null);
                    void action.run('archive', async () => {
                      if (tab === 'archived') await assistantApi.unarchive(id);
                      else {
                        await assistantApi.archive(id);
                        forgetAssistantConversation(id);
                      }
                      drop(id);
                    }, tab === 'archived' ? 'Conversation désarchivée' : 'Conversation archivée');
                  }}
                />
                <SecondaryButton
                  label="Supprimer"
                  icon="delete"
                  danger
                  onPress={() => {
                    const id = open.id;
                    setOpen(null);
                    void action.run('delete', async () => {
                      await assistantApi.remove(id);
                      forgetAssistantConversation(id);
                      drop(id);
                    }, 'Conversation supprimée');
                  }}
                />
              </>
            ) : (
              <PrimaryButton
                label="Restaurer"
                icon="restore"
                onPress={() => {
                  const id = open.id;
                  setOpen(null);
                  void action.run('restore', async () => {
                    await assistantApi.restore(id);
                    drop(id);
                  }, 'Conversation restaurée');
                }}
              />
            )}
          </View>
        ) : null}
      </BottomSheet>
    </Page>
  );
}
