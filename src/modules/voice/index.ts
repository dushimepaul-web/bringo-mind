import { createElement } from 'react';

import { IS_DEMO } from '@/lib/config';

import VoiceCommandDemo from './screens/VoiceCommandScreen';
import VoiceRecorderApiScreen from './screens/VoiceRecorderApiScreen';

/** Mode démo : écran de démonstration ; mode API : enregistrement réel envoyé au serveur. */
export function VoiceCommandScreen() {
  return createElement(IS_DEMO ? VoiceCommandDemo : VoiceRecorderApiScreen);
}
