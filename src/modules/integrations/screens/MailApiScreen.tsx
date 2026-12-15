// Mobile - E-mails importés (mode API) | Module Intégrations (API contrat 2.11.0, 11_emails)
// Consomme : GET /mail/messages (recherche, archivés, pages), GET /mail/messages/{id}, POST /archive|/exclude { value },
// DELETE /mail/messages/{id}?confirm=true, POST /proposals/{i}/accept|reject, POST /mail/drafts (réponse à approuver).
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, Chip, PrimaryButton, SecondaryButton, Tag } from '@/components/ui/kit';
import { Banner, Body, Page, Section, TextField, formatDateTime } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { EmptyState, QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { useFeatureFlag } from '@/lib/feature-flags';

import { mailApi, type MailMessageDto } from '../services/integrations.service';

const PAGE_SIZE = 30;

function proposalTitle(proposal: Record<string, unknown>): string {
  return String(proposal.title ?? proposal.summary ?? proposal.type ?? 'Proposition');
}

export default function MailApiScreen() {
  const enabled = useFeatureFlag('email.sync.enabled');
  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<MailMessageDto[]>([]);
  const [open, setOpen] = useState<MailMessageDto | null>(null);
  const [reply, setReply] = useState<{ to: string; subject: string; body: string } | null>(null);
  const action = useAction();

  const load = useCallback(async () => {
    if (!enabled) return;
    const result = await mailApi.messages({ q: search.trim() || undefined, archived, page, page_size: PAGE_SIZE });
    setItems(result?.items ?? []);
    setTotal(result?.total ?? 0);
  }, [enabled, search, archived, page]);
  const query = useQuery(`mail-${search}-${archived}-${page}-${enabled}`, load);

  const replaceItem = (dto: MailMessageDto) => {
    setItems((list) => list.map((entry) => (entry.id === dto.id ? dto : entry)));
    setOpen(dto);
  };
  const removeItem = (id: string) => {
    setItems((list) => list.filter((entry) => entry.id !== id));
    setOpen(null);
  };

  if (!enabled) {
    return (
      <Page title="E-mails importés" fallback="/integrations">
        <Banner tone="info" text="La synchronisation des e-mails est désactivée par l’administrateur." />
      </Page>
    );
  }

  return (
    <Page title="E-mails importés" fallback="/integrations" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <TextField label="Rechercher" value={search} onChangeText={(value) => { setSearch(value); setPage(1); }} placeholder="Expéditeur, objet…" returnKeyType="search" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Boîte" selected={!archived} onPress={() => { setArchived(false); setPage(1); }} />
        <Chip label="Archivés" selected={archived} onPress={() => { setArchived(true); setPage(1); }} />
      </View>
      <QueryView query={query}>
        {items.length === 0 ? (
          <EmptyState icon="mail" title="Aucun e-mail" text="Les e-mails importés de vos messageries connectées apparaissent ici." />
        ) : (
          <Section title={`${total} e-mail${total > 1 ? 's' : ''}`}>
            {items.map((mail, index) => (
              <SettingsRow
                key={mail.id}
                first={index === 0}
                icon={mail.proposals.length ? 'auto_awesome' : 'mail'}
                title={mail.subject ?? '(sans objet)'}
                subtitle={`${mail.sender ?? 'Expéditeur inconnu'} • ${formatDateTime(mail.received_at)}${mail.proposals.length ? ` • ${mail.proposals.length} proposition(s)` : ''}`}
                onPress={() => void action.run(`open-${mail.id}`, async () => setOpen(await mailApi.message(mail.id)))}
              />
            ))}
          </Section>
        )}
        {total > PAGE_SIZE ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <SecondaryButton style={{ flex: 1 }} label="Précédents" disabled={page <= 1} onPress={() => setPage((p) => Math.max(1, p - 1))} />
            <SecondaryButton style={{ flex: 1 }} label="Suivants" disabled={page * PAGE_SIZE >= total} onPress={() => setPage((p) => (p * PAGE_SIZE >= total ? p : p + 1))} />
          </View>
        ) : null}
      </QueryView>

      <BottomSheet visible={!!open && !reply} title={open?.subject ?? '(sans objet)'} subtitle={open ? `${open.sender ?? ''} • ${formatDateTime(open.received_at)}` : undefined} onClose={() => setOpen(null)}>
        {open ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {open.importance ? <Tag label={`Importance : ${open.importance}`} /> : null}
              {open.excluded ? <Tag icon="block" label="Exclu de l’IA" tone="danger" /> : null}
            </View>
            <Body>{open.summary ?? open.snippet ?? ''}</Body>
            {open.proposals.map((proposal, index) => (
              <View key={index} style={{ gap: 6 }}>
                <SettingsRow first icon="auto_awesome" title={proposalTitle(proposal)} subtitle={[proposal.date, proposal.time].filter(Boolean).join(' ') || undefined} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <PrimaryButton
                    style={{ flex: 1 }}
                    label="Accepter"
                    icon="check"
                    onPress={() =>
                      void action.run(`acc-${index}`, async () => {
                        await mailApi.acceptProposal(open.id, index, {
                          title: typeof proposal.title === 'string' ? proposal.title : null,
                          date: typeof proposal.date === 'string' ? proposal.date : null,
                          time: typeof proposal.time === 'string' ? proposal.time : null,
                        });
                        replaceItem(await mailApi.message(open.id));
                      }, 'Proposition acceptée')
                    }
                  />
                  <SecondaryButton
                    style={{ flex: 1 }}
                    label="Refuser"
                    onPress={() => void action.run(`rej-${index}`, async () => { await mailApi.rejectProposal(open.id, index); replaceItem(await mailApi.message(open.id)); }, 'Proposition refusée')}
                  />
                </View>
              </View>
            ))}
            <SecondaryButton label="Répondre (brouillon à valider)" icon="reply" onPress={() => setReply({ to: open.sender ?? '', subject: open.subject ? `Re: ${open.subject}` : '', body: '' })} />
            <SecondaryButton
              label={open.archived_at ? 'Désarchiver' : 'Archiver'}
              icon="archive"
              onPress={() => void action.run('archive', async () => replaceItem(await mailApi.archive(open.id, !open.archived_at)))}
            />
            <SecondaryButton
              label={open.excluded ? 'Réautoriser l’analyse IA' : 'Exclure de l’analyse IA'}
              icon="block"
              onPress={() => void action.run('exclude', async () => replaceItem(await mailApi.exclude(open.id, !open.excluded)))}
            />
            <SecondaryButton label="Supprimer" icon="delete" danger onPress={() => void action.run('delete', async () => { await mailApi.removeMessage(open.id); removeItem(open.id); }, 'E-mail supprimé')} />
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet visible={!!reply} title="Réponse" subtitle="Le brouillon sera envoyé seulement après votre approbation." onClose={() => setReply(null)}>
        {reply && open ? (
          <View style={{ gap: 10 }}>
            <TextField label="À" value={reply.to} onChangeText={(to) => setReply({ ...reply, to })} autoCapitalize="none" keyboardType="email-address" />
            <TextField label="Objet" value={reply.subject} onChangeText={(subject) => setReply({ ...reply, subject })} />
            <TextField label="Message" value={reply.body} onChangeText={(body) => setReply({ ...reply, body })} multiline />
            <PrimaryButton
              label="Préparer le brouillon"
              icon="drafts"
              disabled={!reply.to.trim() || !reply.body.trim()}
              onPress={() =>
                void action.run('draft', async () => {
                  await mailApi.sendDraft(open.account_id, reply.to.trim(), reply.subject.trim(), reply.body.trim(), open.id);
                  setReply(null);
                  setOpen(null);
                  router.push('/assistant/actions');
                }, 'Brouillon prêt : approuvez-le pour l’envoyer')
              }
            />
          </View>
        ) : null}
      </BottomSheet>
    </Page>
  );
}
