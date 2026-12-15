// État de l'assistant vocal : capacités renvoyées par GET /voice/capabilities,
// et lecture à voix haute d'un message (POST /voice/speech + synthèse vocale de l'appareil).
import * as Speech from 'expo-speech';
import { useSyncExternalStore } from 'react';

import { IS_DEMO } from '@/lib/config';

import { voiceApi, type CapabilitiesDto } from './services/voice.service';

type VoiceState = { capabilities: CapabilitiesDto | null; loaded: boolean };

let state: VoiceState = { capabilities: null, loaded: false };
const listeners = new Set<() => void>();

function emit(next: VoiceState) {
  state = next;
  for (const listener of listeners) listener();
}

export function useVoiceCapabilities(): VoiceState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

export async function syncVoiceCapabilities(): Promise<void> {
  if (IS_DEMO) return;
  try {
    const capabilities = await voiceApi.capabilities();
    emit({ capabilities, loaded: true });
  } catch {
    emit({ capabilities: null, loaded: true });
  }
}

/** API-VOX-004 : lit un message à voix haute. Le serveur renvoie le texte (la voix est celle de l'appareil). */
export async function speakMessage(messageId: string): Promise<string | null> {
  const result = await voiceApi.speech(messageId);
  const text = result?.text ?? null;
  if (text) Speech.speak(text, { language: result.language || undefined });
  return text;
}

/** Interrompt la lecture à voix haute. */
export function stopSpeaking(): void {
  Speech.stop();
}
