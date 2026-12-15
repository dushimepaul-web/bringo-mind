// API Assistant vocal (contrat 2.11.0, 10_assistant_vocal) : capacités, notes vocales, commandes vocales
// et synthèse vocale. Les enregistrements partent en multipart/form-data (champ `file`).
import { Platform } from 'react-native';

import { api } from '@/lib/api';

export type CapabilitiesDto = {
  enabled: boolean;
  notes: boolean;
  commands: boolean;
  speech: boolean;
  realtime: boolean;
  max_mb: number;
  max_seconds: number;
  min_confidence: number;
};

/** Note vocale transcrite et déposée dans la boîte de réception (`SourceItemOut`). */
export type VoiceNoteDto = {
  id: string;
  title: string | null;
  body_text: string | null;
  status: string;
  source_type: string;
  received_at: string;
  processing_error: string | null;
};

/** Résultat d'une commande vocale (`CommandOut`) : transcription puis message envoyé à Kora. */
export type VoiceCommandDto = {
  status: string;
  text: string;
  confidence: number | null;
  conversation_id?: string | null;
  message_id?: string | null;
  run_id?: string | null;
  help?: string | null;
};

export type SpeechDto = { text: string; language: string; characters: number };

/** Prépare le corps multipart à partir de l'URI locale de l'enregistrement. */
async function audioForm(uri: string, extra: Record<string, string> = {}): Promise<FormData> {
  const form = new FormData();
  const name = uri.split('/').pop() || 'enregistrement.m4a';
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, name.includes('.') ? name : `${name}.webm`);
  } else {
    // React Native : objet { uri, name, type } lu directement depuis le fichier.
    form.append('file', { uri, name, type: name.endsWith('.caf') ? 'audio/x-caf' : 'audio/m4a' } as unknown as Blob);
  }
  for (const [key, value] of Object.entries(extra)) form.append(key, value);
  return form;
}

export const voiceApi = {
  capabilities: () => api.get<CapabilitiesDto>('/voice/capabilities'),
  /** Note vocale : transcrite puis rangée dans la boîte de réception. */
  note: async (uri: string) => api.upload<VoiceNoteDto>('/voice/notes', await audioForm(uri)),
  /** Commande vocale : transcrite puis envoyée à Kora (dans la conversation donnée, sinon une nouvelle). */
  command: async (uri: string, conversationId?: string) =>
    api.upload<VoiceCommandDto>('/voice/commands', await audioForm(uri, conversationId ? { conversation_id: conversationId } : {})),
  /** Synthèse vocale (texte lu) d'un message de l'assistant. */
  speech: (messageId: string) => api.post<SpeechDto>('/voice/speech', { message_id: messageId }),
};
