// Mobile - Assistant vocal (mode API) | Module Voix (API contrat 2.11.0, 10_assistant_vocal)
// Consomme : GET /voice/capabilities, POST /voice/notes (multipart), POST /voice/commands (multipart).
// Enregistrement : expo-audio (SDK 58). Installation : `npx expo install expo-audio` + plugin dans app.json.
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Chip, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Banner, Body, InfoLine, Page, Section } from '@/components/ui/page';
import { useAction } from '@/hooks/use-action';

import { voiceApi, type VoiceCommandDto, type VoiceNoteDto } from '../services/voice.service';
import { speakMessage, stopSpeaking, syncVoiceCapabilities, useVoiceCapabilities } from '../store';

type Mode = 'command' | 'note';

export default function VoiceRecorderApiScreen() {
  const caps = useVoiceCapabilities();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recording = useAudioRecorderState(recorder);
  const [mode, setMode] = useState<Mode>('command');
  const [permission, setPermission] = useState<boolean | null>(null);
  const [command, setCommand] = useState<VoiceCommandDto | null>(null);
  const [note, setNote] = useState<VoiceNoteDto | null>(null);
  const [spoken, setSpoken] = useState<string | null>(null);
  const { speech: speechMessageId } = useLocalSearchParams<{ speech?: string }>();
  const action = useAction();

  useEffect(() => {
    void syncVoiceCapabilities();
    void (async () => {
      const { granted } = await AudioModule.requestRecordingPermissionsAsync();
      setPermission(granted);
      if (granted) await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    })();
  }, []);

  // Lecture à voix haute d'un message de Kora (ouvert depuis l'assistant avec ?speech=<message_id>).
  useEffect(() => {
    if (!speechMessageId) return;
    let active = true;
    speakMessage(speechMessageId)
      .then((text) => active && setSpoken(text))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [speechMessageId]);

  const capabilities = caps.capabilities;
  const maxSeconds = capabilities?.max_seconds ?? 60;
  const seconds = Math.floor((recording.durationMillis ?? 0) / 1000);

  // Arrêt automatique à la durée maximale acceptée par le serveur.
  useEffect(() => {
    if (recording.isRecording && seconds >= maxSeconds) void stopAndSend();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, maxSeconds, recording.isRecording]);

  const start = async () => {
    setCommand(null);
    setNote(null);
    action.setMessage(null);
    await recorder.prepareToRecordAsync();
    recorder.record();
  };

  async function stopAndSend() {
    await recorder.stop();
    const uri = recorder.uri;
    if (!uri) {
      action.setMessage({ tone: 'error', text: 'Enregistrement introuvable, réessayez.' });
      return;
    }
    if (mode === 'note') {
      await action.run('send', async () => setNote(await voiceApi.note(uri)), 'Note enregistrée dans la boîte de réception');
    } else {
      await action.run('send', async () => setCommand(await voiceApi.command(uri)));
    }
  }

  if (caps.loaded && (!capabilities || !capabilities.enabled)) {
    return (
      <Page title="Assistant vocal" fallback="/dashboard">
        <Banner tone="info" text="L’assistant vocal est désactivé par l’administrateur." />
      </Page>
    );
  }

  const modeAllowed = mode === 'note' ? capabilities?.notes !== false : capabilities?.commands !== false;

  return (
    <Page title="Assistant vocal" fallback="/dashboard" message={action.message}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Parler à Kora" icon="record_voice_over" selected={mode === 'command'} onPress={() => setMode('command')} />
        <Chip label="Note vocale" icon="mic" selected={mode === 'note'} onPress={() => setMode('note')} />
      </View>
      <Body muted>
        {mode === 'command'
          ? 'Dites ce que vous voulez faire : « Rappelle-moi de payer le loyer vendredi ». Kora propose, vous validez.'
          : 'Dictez une idée : elle est transcrite et rangée dans votre boîte de réception.'}
      </Body>

      {permission === false ? <Banner tone="error" text="Le micro est refusé. Autorisez-le dans les réglages du téléphone." /> : null}
      {!modeAllowed ? <Banner tone="info" text="Ce mode n’est pas activé sur le serveur." /> : null}

      {spoken ? (
        <Section title="Lecture à voix haute">
          <Body>{spoken}</Body>
          <SecondaryButton label="Arrêter la lecture" icon="stop" onPress={() => stopSpeaking()} />
        </Section>
      ) : null}

      <Section title={recording.isRecording ? 'Enregistrement…' : 'Prêt'}>
        <InfoLine label="Durée" value={`${seconds} s / ${maxSeconds} s`} />
        {recording.isRecording ? (
          <PrimaryButton label="Arrêter et envoyer" icon="stop" onPress={() => void stopAndSend()} />
        ) : (
          <PrimaryButton
            label={action.busy === 'send' ? 'Transcription…' : 'Commencer à parler'}
            icon="mic"
            disabled={!permission || !modeAllowed || !!action.busy}
            onPress={() => void start()}
          />
        )}
      </Section>

      {command ? (
        <Section title="Kora a compris">
          <Body>{`« ${command.text} »`}</Body>
          {command.confidence != null ? <InfoLine label="Confiance" value={`${Math.round(command.confidence * 100)} %`} /> : null}
          {command.help ? <Body muted>{command.help}</Body> : null}
          {command.conversation_id ? (
            <SecondaryButton label="Voir la réponse de Kora" icon="chat" onPress={() => router.push('/assistant')} />
          ) : null}
        </Section>
      ) : null}

      {note ? (
        <Section title="Note enregistrée">
          <Body>{note.body_text ?? note.title ?? 'Transcription en cours…'}</Body>
          <SecondaryButton label="Ouvrir la boîte de réception" icon="inbox" onPress={() => router.push('/documents/inbox')} />
        </Section>
      ) : null}
    </Page>
  );
}
