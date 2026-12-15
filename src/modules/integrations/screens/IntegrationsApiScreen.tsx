// Mobile - Connexions externes (mode API) | Module Intégrations (API contrat 2.11.0, 11_emails, 07_planification)
// Consomme : GET /mail/accounts, GET /mail/{provider}/authorize, POST /mail/accounts/{id}/sync, DELETE /mail/accounts/{id},
// GET /calendars/providers, GET /calendars/{provider}/authorize, GET /calendars, GET/PUT /calendars/{id}/sources,
// POST /calendars/{id}/sync, DELETE /calendars/{id}.
// Les fonctions sont soumises aux drapeaux `email.sync.enabled` et `calendar.external.enabled` (désactivés dans PLAA).
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Banner, Body, Page, Section, formatDateTime } from '@/components/ui/page';
import { SettingsRow, ToggleSwitch } from '@/components/ui/settings';
import { QueryView } from '@/components/ui/states';
import { useAction } from '@/hooks/use-action';
import { useQuery } from '@/hooks/use-query';
import { useFeatureFlag } from '@/lib/feature-flags';

import { calendarLinksApi, mailApi, type CalendarLinkDto, type MailAccountDto } from '../services/integrations.service';

type Source = { id: string; name: string; is_primary: boolean; selected: boolean };

const MAIL_NAME = { gmail: 'Gmail', outlook: 'Outlook' } as const;
const CAL_NAME: Record<string, string> = { google: 'Google Agenda', microsoft: 'Calendrier Microsoft' };

export default function IntegrationsApiScreen() {
  const mailEnabled = useFeatureFlag('email.sync.enabled');
  const calendarEnabled = useFeatureFlag('calendar.external.enabled');
  const [accounts, setAccounts] = useState<MailAccountDto[]>([]);
  const [links, setLinks] = useState<CalendarLinkDto[]>([]);
  const [providers, setProviders] = useState<{ google: boolean; microsoft: boolean }>({ google: false, microsoft: false });
  const [sourcesFor, setSourcesFor] = useState<CalendarLinkDto | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const action = useAction();

  const load = useCallback(async () => {
    const [mail, cal, prov] = await Promise.all([
      mailEnabled ? mailApi.accounts().catch(() => []) : Promise.resolve([]),
      calendarEnabled ? calendarLinksApi.list().catch(() => []) : Promise.resolve([]),
      calendarEnabled ? calendarLinksApi.providers().catch(() => ({ google: false, microsoft: false })) : Promise.resolve({ google: false, microsoft: false }),
    ]);
    setAccounts(mail ?? []);
    setLinks(cal ?? []);
    setProviders(prov ?? { google: false, microsoft: false });
  }, [mailEnabled, calendarEnabled]);
  const query = useQuery(`integrations-${mailEnabled}-${calendarEnabled}`, load);

  /** Ouvre la page d'autorisation du fournisseur, puis recharge au retour dans l'app. */
  const connect = (getUrl: () => Promise<{ url: string }>) =>
    void action.run('connect', async () => {
      const { url } = await getUrl();
      await WebBrowser.openBrowserAsync(url);
      await load();
    });

  const openSources = (link: CalendarLinkDto) =>
    void action.run(`sources-${link.id}`, async () => {
      setSources((await calendarLinksApi.sources(link.id)) ?? []);
      setSourcesFor(link);
    });

  return (
    <Page title="Connexions externes" fallback="/profile" message={action.message} refreshing={query.refreshing} onRefresh={query.reload}>
      <Body muted>Kora lit seulement ce que vous autorisez. Vous pouvez déconnecter un compte à tout moment.</Body>
      <QueryView query={query}>
        <Section title="Messageries">
          {!mailEnabled ? (
            <Banner tone="info" text="La synchronisation des e-mails est désactivée par l’administrateur." />
          ) : (
            <>
              {accounts.length === 0 ? <Body muted>Aucune messagerie connectée.</Body> : null}
              {accounts.map((account, index) => (
                <View key={account.id} style={{ gap: 8 }}>
                  <SettingsRow
                    first={index === 0}
                    icon="mail"
                    title={`${MAIL_NAME[account.provider]} • ${account.account_email ?? ''}`}
                    subtitle={`${account.status} • synchro ${formatDateTime(account.last_synced_at)}${account.can_send ? ' • envoi autorisé' : ''}`}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <SecondaryButton style={{ flex: 1 }} label="Synchroniser" icon="sync" onPress={() => void action.run(`sync-${account.id}`, async () => { await mailApi.sync(account.id); await load(); }, 'Synchronisation lancée')} />
                    <SecondaryButton style={{ flex: 1 }} label="Déconnecter" danger onPress={() => void action.run(`rm-${account.id}`, async () => { await mailApi.removeAccount(account.id); await load(); }, 'Messagerie déconnectée')} />
                  </View>
                </View>
              ))}
              <PrimaryButton label="Connecter Gmail" icon="add" disabled={!!action.busy} onPress={() => connect(() => mailApi.authorize('gmail'))} />
              <SecondaryButton label="Connecter Outlook" icon="add" onPress={() => connect(() => mailApi.authorize('outlook'))} />
              {accounts.length ? <SecondaryButton label="Voir les e-mails importés" icon="inbox" onPress={() => router.push('/integrations/email')} /> : null}
            </>
          )}
        </Section>

        <Section title="Calendriers">
          {!calendarEnabled ? (
            <Banner tone="info" text="La synchronisation des calendriers externes est désactivée par l’administrateur." />
          ) : (
            <>
              {links.length === 0 ? <Body muted>Aucun calendrier connecté.</Body> : null}
              {links.map((link, index) => (
                <View key={link.id} style={{ gap: 8 }}>
                  <SettingsRow
                    first={index === 0}
                    icon="event"
                    title={`${CAL_NAME[link.provider] ?? link.provider} • ${link.account_email ?? ''}`}
                    subtitle={`${link.status} • synchro ${formatDateTime(link.last_synced_at)}${link.last_error ? ` • ${link.last_error}` : ''}`}
                    onPress={() => openSources(link)}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <SecondaryButton style={{ flex: 1 }} label="Synchroniser" icon="sync" onPress={() => void action.run(`csync-${link.id}`, async () => { await calendarLinksApi.sync(link.id); await load(); }, 'Synchronisation lancée')} />
                    <SecondaryButton style={{ flex: 1 }} label="Déconnecter" danger onPress={() => void action.run(`crm-${link.id}`, async () => { await calendarLinksApi.remove(link.id); await load(); }, 'Calendrier déconnecté')} />
                  </View>
                </View>
              ))}
              {providers.google ? <PrimaryButton label="Connecter Google Agenda" icon="add" onPress={() => connect(() => calendarLinksApi.authorize('google'))} /> : null}
              {providers.microsoft ? <SecondaryButton label="Connecter Microsoft" icon="add" onPress={() => connect(() => calendarLinksApi.authorize('microsoft'))} /> : null}
              {!providers.google && !providers.microsoft ? <Body muted>Aucun fournisseur de calendrier n’est configuré sur le serveur.</Body> : null}
              <SecondaryButton label="Conflits de synchronisation" icon="sync_problem" onPress={() => router.push('/integrations/conflicts')} />
            </>
          )}
        </Section>
      </QueryView>

      <BottomSheet visible={!!sourcesFor} title="Calendriers à synchroniser" subtitle={sourcesFor?.account_email ?? undefined} onClose={() => setSourcesFor(null)}>
        {sources.length === 0 ? <Body muted>Aucun calendrier trouvé sur ce compte.</Body> : null}
        {sources.map((source, index) => (
          <SettingsRow
            key={source.id}
            first={index === 0}
            icon={source.is_primary ? 'star' : 'calendar_month'}
            title={source.name}
            right={
              <ToggleSwitch
                label={source.name}
                value={source.selected}
                onValueChange={(selected) => {
                  if (!sourcesFor) return;
                  setSources((list) => list.map((entry) => (entry.id === source.id ? { ...entry, selected } : entry)));
                  void action.run(`sel-${source.id}`, () => calendarLinksApi.select(sourcesFor.id, source.id, selected));
                }}
              />
            }
          />
        ))}
      </BottomSheet>
    </Page>
  );
}
