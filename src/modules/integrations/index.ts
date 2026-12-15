import { createElement } from 'react';

import { IS_DEMO } from '@/lib/config';

import ConnectedAccountsDemo from './screens/ConnectedAccountsScreen';
import EmailViewerDemo from './screens/EmailViewerScreen';
import IntegrationsApiScreen from './screens/IntegrationsApiScreen';
import MailApiScreen from './screens/MailApiScreen';

/** Mode démo : écrans de démonstration ; mode API : écrans branchés sur le serveur. */
export function ConnectedAccountsScreen() {
  return createElement(IS_DEMO ? ConnectedAccountsDemo : IntegrationsApiScreen);
}

export function EmailViewerScreen() {
  return createElement(IS_DEMO ? EmailViewerDemo : MailApiScreen);
}

export { default as SyncConflictsScreen } from './screens/SyncConflictsScreen';
