// Mobile - Historique des envois de notifications | Module Notifications (API contrat 2.11.0)
// Consomme : GET /notifications/deliveries (canal, fournisseur, statut, erreur).
import { useCallback, useState } from 'react';

import { Body, Page, Section, formatDateTime } from '@/components/ui/page';
import { SettingsRow } from '@/components/ui/settings';
import { EmptyState, QueryView } from '@/components/ui/states';
import { useQuery } from '@/hooks/use-query';

import { notificationsApi, type DeliveryDto } from '../services/notifications.service';

const CHANNEL: Record<DeliveryDto['channel'], { label: string; icon: string }> = {
  in_app: { label: 'Dans l’application', icon: 'notifications' },
  email: { label: 'E-mail', icon: 'mail' },
  web_push: { label: 'Push', icon: 'phone_iphone' },
};

const STATUS: Record<string, string> = {
  pending: 'En attente',
  queued: 'En file',
  sent: 'Envoyé',
  accepted: 'Accepté',
  delivered: 'Distribué',
  failed: 'Échec',
  skipped: 'Ignoré',
  deferred: 'Décalé (silence)',
};

export default function DeliveriesScreen() {
  const [items, setItems] = useState<DeliveryDto[]>([]);
  const load = useCallback(async () => {
    setItems((await notificationsApi.deliveries()).items);
  }, []);
  const query = useQuery('notification-deliveries', load);
  const failed = items.filter((entry) => entry.status === 'failed').length;

  return (
    <Page title="Historique des envois" fallback="/notifications/settings" refreshing={query.refreshing} onRefresh={query.reload}>
      <Body muted>Chaque notification part sur un ou plusieurs canaux. En cas d’échec, le motif du fournisseur est indiqué.</Body>
      <QueryView query={query}>
        {items.length === 0 ? (
          <EmptyState icon="outbox" title="Aucun envoi" text="Les notifications envoyées apparaîtront ici." />
        ) : (
          <Section title={`${items.length} envoi${items.length > 1 ? 's' : ''}${failed ? ` • ${failed} en échec` : ''}`}>
            {items.map((entry, index) => {
              const channel = CHANNEL[entry.channel] ?? { label: entry.channel, icon: 'send' };
              return (
                <SettingsRow
                  key={entry.id}
                  first={index === 0}
                  icon={entry.status === 'failed' ? 'error' : channel.icon}
                  title={`${channel.label} • ${STATUS[entry.status] ?? entry.status}`}
                  subtitle={[
                    formatDateTime(entry.attempted_at ?? entry.scheduled_for),
                    entry.attempt_number > 1 ? `essai n° ${entry.attempt_number}` : null,
                    entry.error_message,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                />
              );
            })}
          </Section>
        )}
      </QueryView>
    </Page>
  );
}
