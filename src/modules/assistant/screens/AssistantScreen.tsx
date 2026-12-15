// S-27 - Assistant Kora | Module M13 Assistant | Phase S11
// Dans l'esprit de l'app Messages du téléphone : bulles, propositions compactes, un seul micro en bas.
// Kora aide sans décider à la place : chaque proposition ouvre le vrai formulaire, prérempli, à valider.
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { TURQUOISE } from '@/components/rings';
import { BottomSheet, Chip, SheetOption, UndoToast } from '@/components/ui/kit';
import { DARK, LIGHT, useAppColors, type AppColors } from '@/constants/app-colors';
import { FontFamily, Radius } from '@/constants/design';
import { downloadAuthenticated, userMessage } from '@/lib/api';
import { IS_DEMO } from '@/lib/config';
import { formatTime } from '@/lib/demo-dates';

import { QUICK_QUESTIONS, type ActionCard, type Attachment } from '../data';
import { assistantApi } from '../services/assistant.service';
import { newAssistantConversation, sendAssistantMessage, syncAssistant, useAssistant } from '../store';

/** Couleurs des propositions, en clair et en sombre. */
function toneOf(tone: ActionCard['tone'], dark: boolean): { bg: string; fg: string } {
  const light = {
    event: { bg: '#E4E3FB', fg: '#4338CA' },
    task: { bg: '#D3F5EE', fg: '#0B7A6E' },
    reminder: { bg: '#FCEFC4', fg: '#8A6100' },
    document: { bg: '#DDE9FB', fg: '#1D5ED0' },
  };
  const night = {
    event: { bg: '#262A55', fg: '#A5B4FC' },
    task: { bg: '#0F3B3B', fg: '#5EEAD4' },
    reminder: { bg: '#3D3216', fg: '#F5C84B' },
    document: { bg: '#1B3058', fg: '#8DBBFF' },
  };
  return (dark ? night : light)[tone];
}

export default function AssistantScreen() {
  const { c, styles } = useLook();
  const { messages, busy } = useAssistant();
  const [scope, setScope] = useState<'personal' | 'household'>('personal');
  const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, setPending] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    if (!IS_DEMO) void syncAssistant();
  }, []);

  const ask = (text: string) => {
    const clean = text.trim();
    if (!clean || busy) return;
    const ids = pending.map((entry) => entry.id);
    setDraft('');
    setPending([]);
    void sendAssistantMessage(clean, ids.length ? ids : undefined);
  };

  const attach = async () => {
    if (IS_DEMO) {
      setToast('Démo : choisir un document à montrer à Kora');
      return;
    }
    setUploading(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const attachment = await assistantApi.uploadAttachment({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType ?? (asset.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
      });
      setPending((list) => [...list, { id: attachment.id, name: attachment.file_name, mimeType: attachment.mime_type }]);
      setToast(`Pièce jointe prête : ${attachment.file_name}`);
    } catch (error) {
      setToast(userMessage(error));
    } finally {
      setUploading(false);
    }
  };

  const downloadAttachment = (attachment: Attachment) => {
    setToast('Téléchargement…');
    void downloadAuthenticated(assistantApi.attachmentDownloadPath(attachment.id), attachment.name)
      .then((where) => setToast(`Enregistré : ${where.split('/').pop()}`))
      .catch((error: unknown) => setToast(userMessage(error)));
  };

  const removeAttachment = (attachment: Attachment) => {
    void assistantApi.removeAttachment(attachment.id).catch(() => undefined);
    setToast('Pièce jointe supprimée');
  };

  const hasDraft = draft.trim().length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />

      {/* En-tête : Kora, et ce qu'elle peut voir */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Icon name="auto_awesome" size={22} color={TURQUOISE} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.headerTitle}>Kora</Text>
          <Text style={styles.headerSubtitle}>Kora propose, vous décidez</Text>
        </View>
        <Pressable style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Options de la conversation" onPress={() => setMenu(true)}>
          <Icon name="more_vert" size={24} color={c.text} />
        </Pressable>
      </View>

      <View style={styles.scopeBlock}>
        <View style={styles.segments} accessibilityRole="tablist">
          {(['personal', 'household'] as const).map((key) => {
            const on = scope === key;
            return (
              <Pressable key={key} style={[styles.segment, on && styles.segmentOn]} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setScope(key)}>
                <Icon name={key === 'personal' ? 'lock' : 'group'} size={16} color={on ? c.text : c.muted} />
                <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{key === 'personal' ? 'Personnel' : 'Foyer'}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.scopeHint}>{scope === 'personal' ? 'Kora voit seulement vos éléments.' : 'Kora voit aussi ce qui est partagé avec le foyer.'}</Text>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.content}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {messages.map((message) =>
            message.from === 'me' ? (
              <View key={message.id} style={styles.meWrap}>
                <View style={styles.meBubble}>
                  <Text style={styles.meText}>{message.text}</Text>
                </View>
                {message.attachments?.map((attachment) => (
                  <AttachmentRow
                    key={attachment.id}
                    attachment={attachment}
                    onDownload={() => downloadAttachment(attachment)}
                    onDelete={() => removeAttachment(attachment)}
                  />
                ))}
                <Text style={styles.time}>{formatTime(message.at)}</Text>
              </View>
            ) : (
              <View key={message.id} style={styles.koraWrap}>
                <View style={styles.koraRow}>
                  <View style={styles.koraDot}>
                    <Icon name="auto_awesome" size={14} color={TURQUOISE} />
                  </View>
                  <View style={styles.koraColumn}>
                    <View style={styles.koraBubble}>
                      <Text style={styles.koraText}>{message.text}</Text>
                    </View>
                    {message.cards?.map((card) => (
                      <Card key={card.id} card={card} />
                    ))}
                    {message.attachments?.map((attachment) => (
                      <AttachmentRow
                        key={attachment.id}
                        attachment={attachment}
                        onDownload={() => downloadAttachment(attachment)}
                        onDelete={() => removeAttachment(attachment)}
                      />
                    ))}
                    <View style={styles.timeRow}>
                      <Text style={styles.time}>Kora · {formatTime(message.at)}</Text>
                      {!IS_DEMO ? (
                        <Pressable
                          hitSlop={8}
                          onPress={() => router.push({ pathname: '/voice', params: { speech: message.id } })}
                          accessibilityRole="button"
                          accessibilityLabel="Lire à voix haute">
                          <Icon name="volume_up" size={16} color={c.muted} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
              </View>
            ),
          )}
          {busy ? (
            <View style={styles.koraRow}>
              <View style={styles.koraDot}>
                <Icon name="auto_awesome" size={14} color={TURQUOISE} />
              </View>
              <View style={[styles.koraBubble, styles.typingBubble]}>
                <View style={styles.typingDot} />
                <View style={[styles.typingDot, styles.typingDot2]} />
                <View style={[styles.typingDot, styles.typingDot3]} />
              </View>
            </View>
          ) : null}
        </ScrollView>

        {/* Suggestions + saisie, comme Messages */}
        <View style={styles.composer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick} keyboardShouldPersistTaps="handled">
            {QUICK_QUESTIONS.map((question) => (
              <Chip key={question.label} label={question.label} icon={question.icon} onPress={() => ask(question.label)} />
            ))}
          </ScrollView>
          {pending.length ? (
            <View style={styles.pendingRow}>
              {pending.map((entry) => (
                <Pressable
                  key={entry.id}
                  style={styles.pendingChip}
                  accessibilityRole="button"
                  accessibilityLabel={`Retirer ${entry.name}`}
                  onPress={() => setPending((list) => list.filter((item) => item.id !== entry.id))}>
                  <Icon name="attachment" size={14} color={c.link} />
                  <Text style={styles.pendingText} numberOfLines={1}>
                    {entry.name}
                  </Text>
                  <Icon name="close" size={14} color={c.muted} />
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={styles.inputRow}>
            <Pressable
              style={({ pressed }) => [styles.attach, (pressed || uploading) && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Joindre un document"
              disabled={uploading}
              onPress={() => void attach()}>
              <Icon name="add" size={26} color={c.text} />
            </Pressable>
            <View style={styles.input}>
              <TextInput
                style={styles.inputText}
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={() => ask(draft)}
                returnKeyType="send"
                placeholder="Écrire à Kora…"
                placeholderTextColor={c.muted}
                selectionColor={c.link}
                accessibilityLabel="Message pour Kora"
              />
            </View>
            <Pressable
              style={({ pressed }) => [styles.send, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={hasDraft ? 'Envoyer' : 'Parler à Kora'}
              onPress={() => (hasDraft ? ask(draft) : router.push('/voice'))}>
              <Icon name={hasDraft ? 'arrow_upward' : 'mic'} size={22} color={c.solidText} filled={!hasDraft} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <BottomSheet visible={menu} title="Conversation" onClose={() => setMenu(false)}>
        <SheetOption
          icon="add_comment"
          label="Nouvelle conversation"
          onPress={() => {
            setMenu(false);
            newAssistantConversation();
          }}
        />
        <SheetOption icon="forum" label="Mes conversations" hint="Reprendre, renommer, archiver" onPress={() => { setMenu(false); router.push('/assistant/conversations'); }} />
        <SheetOption icon="fact_check" label="Actions à valider" hint="Propositions de Kora en attente" onPress={() => { setMenu(false); router.push('/assistant/actions'); }} />
      </BottomSheet>

      {toast ? <UndoToast key={toast} text={toast} onHide={() => setToast(null)} bottom={150} /> : null}
    </SafeAreaView>
  );
}

/** Proposition compacte : ce que Kora propose, et un petit bouton qui ouvre le vrai écran. */
function Card({ card }: { card: ActionCard }) {
  const { c, styles } = useLook();
  const tone = toneOf(card.tone, c.dark);
  return (
    <Pressable style={({ pressed }) => [styles.card, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`${card.action} : ${card.title}`} onPress={() => router.push(card.href)}>
      <View style={[styles.cardIcon, { backgroundColor: tone.bg }]}>
        <Icon name={card.icon} size={20} color={tone.fg} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.cardLabel, { color: tone.fg }]} numberOfLines={1}>
          {card.label}
        </Text>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {card.title}
        </Text>
        <Text style={styles.cardDetail} numberOfLines={1}>
          {card.detail}
        </Text>
      </View>
      <View style={styles.cardAction}>
        <Text style={styles.cardActionText}>{card.action.replace(/ (l’|la |le )?(événement|rappel|tâche|document)$/i, '')}</Text>
      </View>
    </Pressable>
  );
}

/** Pièce jointe d'un message : nom, télécharger, supprimer. */
function AttachmentRow({ attachment, onDownload, onDelete }: { attachment: Attachment; onDownload: () => void; onDelete: () => void }) {
  const { c, styles } = useLook();
  return (
    <View style={styles.attachmentRow}>
      <Icon name="attachment" size={16} color={c.muted} />
      <Text style={styles.attachmentName} numberOfLines={1}>
        {attachment.name}
      </Text>
      <Pressable hitSlop={8} onPress={onDownload} accessibilityRole="button" accessibilityLabel={`Télécharger ${attachment.name}`}>
        <Icon name="download" size={18} color={c.link} />
      </Pressable>
      <Pressable hitSlop={8} onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Supprimer ${attachment.name}`}>
        <Icon name="delete" size={18} color={c.error} />
      </Pressable>
    </View>
  );
}

function makeStyles(c: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.page },
    flex: { flex: 1, minWidth: 0 },
    pressed: { opacity: 0.75 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: c.divider,
    },
    avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#0C1A37', alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontFamily: FontFamily.headingBold, fontSize: 18, lineHeight: 23, color: c.text },
    headerSubtitle: { fontFamily: FontFamily.body, fontSize: 13, lineHeight: 17, color: c.muted },
    iconButton: { width: 44, height: 44, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
    scopeBlock: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, gap: 6, borderBottomWidth: 1, borderBottomColor: c.border },
    segments: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: c.dark ? '#13213D' : '#E8EEF3' },
    segment: { flex: 1, minHeight: 38, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    segmentOn: { backgroundColor: c.dark ? '#22365C' : '#FFFFFF' },
    segmentText: { fontFamily: FontFamily.bodyMedium, fontSize: 14, lineHeight: 19, color: c.muted },
    segmentTextOn: { fontFamily: FontFamily.bodySemiBold, color: c.text },
    scopeHint: { fontFamily: FontFamily.body, fontSize: 13, lineHeight: 17, color: c.muted, textAlign: 'center' },
    content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 14 },
    time: { fontFamily: FontFamily.body, fontSize: 13, lineHeight: 17, color: c.muted, marginTop: 4 },
    timeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    attachmentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.border,
    },
    attachmentName: {
      flex: 1,
      minWidth: 0,
      fontFamily: FontFamily.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: c.text,
    },
    pendingRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 12,
    },
    pendingChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 14,
      backgroundColor: c.soft,
    },
    pendingText: {
      maxWidth: 160,
      fontFamily: FontFamily.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: c.text,
    },
    meWrap: { alignItems: 'flex-end' },
    meBubble: { maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderBottomRightRadius: 6, backgroundColor: c.solid },
    meText: { fontFamily: FontFamily.body, fontSize: 15, lineHeight: 21, color: c.solidText },
    koraWrap: {},
    koraRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    koraDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#0C1A37', alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
    koraColumn: { flex: 1, gap: 8, alignItems: 'flex-start' },
    koraBubble: { maxWidth: '92%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: c.card, borderWidth: 1, borderColor: c.border },
    koraText: { fontFamily: FontFamily.body, fontSize: 15, lineHeight: 21, color: c.text },
    typingBubble: { flexDirection: 'row', gap: 5, paddingVertical: 14, marginBottom: 22 },
    typingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.muted, opacity: 0.9 },
    typingDot2: { opacity: 0.6 },
    typingDot3: { opacity: 0.35 },
    card: {
      alignSelf: 'stretch',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.card,
    },
    cardIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    cardLabel: { fontFamily: FontFamily.bodySemiBold, fontSize: 13, lineHeight: 17 },
    cardTitle: { fontFamily: FontFamily.bodySemiBold, fontSize: 15, lineHeight: 20, color: c.text },
    cardDetail: { fontFamily: FontFamily.body, fontSize: 13, lineHeight: 17, color: c.muted },
    cardAction: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.full, backgroundColor: c.solid },
    cardActionText: { fontFamily: FontFamily.bodySemiBold, fontSize: 13, lineHeight: 17, color: c.solidText },
    composer: { gap: 8, paddingTop: 8, paddingBottom: 10, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.page },
    quick: { gap: 8, paddingHorizontal: 16 },
    inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
    attach: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, borderWidth: 1, borderColor: c.border },
    input: { flex: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
    inputText: { paddingVertical: 10, fontFamily: FontFamily.body, fontSize: 16, lineHeight: 22, color: c.text, outlineWidth: 0, outlineStyle: 'solid' },
    send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.solid },
  });
}

const STYLES = { light: makeStyles(LIGHT), dark: makeStyles(DARK) };

function useLook() {
  const c = useAppColors();
  return { c, styles: c.dark ? STYLES.dark : STYLES.light };
}
