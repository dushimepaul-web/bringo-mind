// Mobile - Boîte de réception universelle | Module Documents (API contrat 2.11.0)
// Consomme : GET/POST /source-items, GET /source-items/{id}, POST /convert, POST /discard, DELETE,
// GET/PUT /inbox/settings (expéditeurs autorisés à écrire à l'adresse de transfert).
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
import { useSession } from '@/lib/session';

import { sourceItemsApi, type SourceItemDetailDto, type SourceItemDto } from '../services/source-items.service';

const STATUS: Record<string, string> = {
  captured: 'Reçu',
  processing: 'Analyse en cours',
  needs_review: 'À vérifier',
  converted: 'Transformé',
  failed: 'Échec',
  archived: 'Archivé',
  discarded: 'Écarté',
};

const SOURCE_ICON: Record<string, string> = {
  email: 'mail',
  voice: 'mic',
  document: 'description',
  image: 'image',
  link: 'link',
  calendar: 'event',
};

type Filter = 'todo' | 'all';

export default function InboxScreen() {
  const { user } = useSession();
  const [items, setItems] = useState<SourceItemDto[]>([]);
  const [filter, setFilter] = useState<Filter>('todo');
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [senders, setSenders] = useState('');
  const [alias, setAlias] = useState<string | null>(null);
  const [open, setOpen] = useState<SourceItemDetailDto | null>(null);
  const [convertTitle, setConvertTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const action = useAction();

  const load = useCallback(async () => {
    if (IS_DEMO) return;
    const [list, settings] = await Promise.all([sourceItemsApi.list(), sourceItemsApi.inboxSettings().catch(() => null)]);
    setItems(list);
    setSenders((settings?.allowed_senders ?? []).join('\n'));
    setAlias(settings?.address ?? null);
  }, []);
  const query = useQuery('inbox', load);

  const visible = filter === 'all' ? items : items.filter((item) => ['captured', 'processing', 'needs_review', 'failed'].includes(item.status));
  const upsert = (item: SourceItemDto) => setItems((list) => [item, ...list.filter((entry) => entry.id !== item.id)]);
  // Adresse complète renvoyée par le serveur (ex. u-xxxx@in.bringomind.com).
  const address = alias ?? (user?.inbox_alias ? `${user.inbox_alias}@in.bringomind.com` : null);

  const openItem = (item: SourceItemDto) =>
    void action.run(`open-${item.id}`, async () => {
      const detail = await sourceItemsApi.get(item.id);
      setConvertTitle(detail.title ?? '');
      setDueDate('');
      setOpen(detail);
    });

  const convert = (target: 'task' | 'document') => {
    const item = open;
    setOpen(null);
    if (!item) return;
    void action.run('convert', async () => {
      await sourceItemsApi.convert(item.id, target, convertTitle.trim() || undefined, /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null);
      upsert({ ...item, status: 'converted' });
    }, target === 'task' ? 'Tâche créée' : 'Document créé');
  };

  if (IS_DEMO) {
    return (
      <Page title="Boîte de réception" fallback="/documents">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API.</Body>
      </Page>
    );
  }

  return (
    <Page title="Boîte de réception" fallback="/documents" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <Section title="Capturer une idée">
        <TextField label="Titre (facultatif)" value={title} onChangeText={setTitle} placeholder="Ex. Renouveler l’assurance" />
        <TextField label="Texte" value={text} onChangeText={setText} multiline placeholder="Collez un message, une note, une adresse…" />
        <PrimaryButton
          label={action.busy === 'create' ? 'Envoi…' : 'Ajouter à la boîte'}
          icon="add"
          disabled={!text.trim() || !!action.busy}
          onPress={() =>
            void action.run('create', async () => {
              upsert(await sourceItemsApi.create(text.trim(), title.trim() || undefined));
              setText('');
              setTitle('');
            }, 'Ajouté : Kora va l’analyser')
          }
        />
      </Section>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="À traiter" selected={filter === 'todo'} onPress={() => setFilter('todo')} />
        <Chip label="Tout" selected={filter === 'all'} onPress={() => setFilter('all')} />
      </View>

      <QueryView query={query}>
        {visible.length === 0 ? (
          <EmptyState icon="inbox" title="Rien à trier" text="Les éléments capturés, transférés par e-mail ou dictés apparaissent ici." />
        ) : (
          <Section title={`${visible.length} élément${visible.length > 1 ? 's' : ''}`}>
            {visible.map((item, index) => (
              <SettingsRow
                key={item.id}
                first={index === 0}
                icon={SOURCE_ICON[item.source_type] ?? 'notes'}
                title={item.title ?? item.body_text?.slice(0, 60) ?? 'Sans titre'}
                subtitle={`${STATUS[item.status] ?? item.status} • ${formatDateTime(item.received_at)}`}
                onPress={() => openItem(item)}
              />
            ))}
          </Section>
        )}
      </QueryView>

      <Section title="Transfert par e-mail">
        <InfoLine label="Votre adresse" value={address ?? 'Non attribuée'} />
        <Body muted>Transférez un e-mail à cette adresse : il arrive ici, pièces jointes comprises.</Body>
        <Body muted>Seuls ces expéditeurs peuvent déposer des éléments (une adresse ou un domaine @exemple.com par ligne, 50 au plus).</Body>
        <TextField label="Expéditeurs autorisés" value={senders} onChangeText={setSenders} multiline autoCapitalize="none" keyboardType="email-address" placeholder={'moi@exemple.com\n@monentreprise.com'} />
        <SecondaryButton
          label="Enregistrer les expéditeurs"
          icon="save"
          onPress={() =>
            void action.run('senders', async () => {
              const list = senders.split(/[\n,;]+/).map((entry) => entry.trim()).filter(Boolean);
              const saved = await sourceItemsApi.saveInboxSettings(list);
              if (saved?.allowed_senders) setSenders(saved.allowed_senders.join('\n'));
            }, 'Expéditeurs enregistrés')
          }
        />
      </Section>

      <BottomSheet visible={!!open} title={open?.title ?? 'Élément reçu'} subtitle={open ? `${STATUS[open.status] ?? open.status} • ${formatDateTime(open.received_at)}` : undefined} onClose={() => setOpen(null)}>
        {open ? (
          <View style={{ gap: 10 }}>
            {open.body_text ? <Body>{open.body_text.slice(0, 600)}</Body> : null}
            {open.processing_error ? <Body muted>Erreur : {open.processing_error}</Body> : null}
            {open.documents?.length ? <Body muted>{`Pièces jointes : ${open.documents.map((doc) => doc.original_filename).join(', ')}`}</Body> : null}
            <SecondaryButton
              label="Voir les extractions"
              icon="auto_awesome"
              onPress={() => {
                setOpen(null);
                router.push({ pathname: '/documents/extractions', params: { source_item_id: open.id } });
              }}
            />
            {open.status !== 'converted' && open.status !== 'discarded' ? (
              <>
                <TextField label="Titre" value={convertTitle} onChangeText={setConvertTitle} />
                <TextField label="Échéance de la tâche (AAAA-MM-JJ, facultatif)" value={dueDate} onChangeText={setDueDate} autoCapitalize="none" />
                <PrimaryButton label="Créer une tâche" icon="task_alt" onPress={() => convert('task')} />
                <SecondaryButton label="Ranger comme document" icon="description" onPress={() => convert('document')} />
                <SecondaryButton
                  label="Écarter"
                  icon="block"
                  onPress={() => {
                    const item = open;
                    setOpen(null);
                    void action.run('discard', async () => upsert(await sourceItemsApi.discard(item.id)), 'Élément écarté');
                  }}
                />
              </>
            ) : null}
            <SecondaryButton
              label="Archiver"
              icon="archive"
              onPress={() => {
                const item = open;
                setOpen(null);
                void action.run('remove', async () => {
                  await sourceItemsApi.remove(item.id);
                  setItems((list) => list.filter((entry) => entry.id !== item.id));
                }, 'Élément archivé');
              }}
            />
          </View>
        ) : null}
      </BottomSheet>
    </Page>
  );
}
