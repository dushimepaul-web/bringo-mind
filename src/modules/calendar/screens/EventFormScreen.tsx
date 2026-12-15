// S-15 - Création / édition d'événement | Module M07 Rendez-vous et calendrier | Phase S6
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Chip, PrimaryButton, TopBar, useKitStyles } from '@/components/ui/kit';
import { DatePickerSheet } from '@/components/ui/date-picker';
import { TimeWheelSheet } from '@/components/ui/wheel-picker';
import { DARK, LIGHT, useScopedColors, type AppColors } from '@/constants/app-colors';
import { FontFamily, Radius, Serene, Space } from '@/constants/design';
import {
  addDays,
  atTime,
  dayOffset,
  formatDay,
  formatLongDay,
  formatTime,
  today,
} from '@/lib/demo-dates';

import {
  WEEKDAY_SHORT,
  REMINDER_OPTIONS,
  conflictsFor,
  durationOf,
  formatDuration,
  freeSlots,
  timeZoneLabel,
} from '../data';
import { calendarApi, type SlotConflictDto } from '../services/calendar.service';
import { eventActions, useCalendarState, useEvent } from '../store';
import type { CalendarEvent, EventDraft } from '../types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Événement vide : demain 10h00, 1 h, rappel 1 h avant. */
function emptyDraft(day?: Date, start?: Date): EventDraft {
  const startAt = start ?? atTime(day ?? addDays(today(), 1), 10);
  return {
    title: '',
    start: startAt,
    end: new Date(startAt.getTime() + 60 * 60000),
    allDay: false,
    location: '',
    description: '',
    // Personnel par défaut : le partage avec le foyer est toujours un choix explicite.
    shared: false,
    members: [],
    reminder: 60,
  };
}

function draftOf(event: CalendarEvent): EventDraft {
  return {
    title: event.title,
    start: event.start,
    end: event.end,
    allDay: event.allDay,
    location: event.location,
    description: event.description,
    shared: event.shared,
    members: event.shared ? [] : event.members,
    reminder: event.reminder,
  };
}

export default function EventFormScreen() {
  const { c, styles } = useLook();
  const kitStyles = useKitStyles();
  const pathname = usePathname();
  const params = useLocalSearchParams<{
    id?: string;
    start?: string;
    date?: string;
    title?: string;
    allDay?: string;
    description?: string;
  }>();
  const isEdit = pathname.includes('/edit');
  const existing = useEvent(isEdit ? params.id : undefined);
  const { events, household, workHours } = useCalendarState();
  const [guestText, setGuestText] = useState('');
  const insets = useSafeAreaInsets();

  const [draft, setDraft] = useState<EventDraft>(() => {
    if (existing) return draftOf(existing);
    const start = params.start ? new Date(params.start) : undefined;
    const day = params.date ? new Date(params.date) : undefined;
    // Un jour passé n'est pas proposé : on se cale sur demain.
    const base = emptyDraft(day && dayOffset(day) >= 0 ? day : undefined, start);
    // Événement créé depuis un document (ex. échéance d'une facture).
    if (params.title) {
      return {
        ...base,
        title: params.title,
        description: params.description ?? '',
        location: '',
        allDay: params.allDay === '1',
        end: params.allDay === '1' ? base.start : base.end,
      };
    }
    return base;
  });
  const [focused, setFocused] = useState<'title' | 'location' | 'description' | null>(null);
  const [titleTouched, setTitleTouched] = useState(false);
  // Sélecteur ouvert : date ou heure, du début ou de la fin (comme l'agenda du téléphone).
  const [picker, setPicker] = useState<'startDate' | 'startTime' | 'endDate' | 'endTime' | null>(null);

  const duration = durationOf(draft);
  const startHour = draft.start.getHours();
  const startMinute = draft.start.getMinutes();
  const endHour = draft.end.getHours();
  const endMinute = draft.end.getMinutes();
  const titleError = titleTouched && draft.title.trim().length === 0;
  // La fin doit suivre le début (même jour ou plus tard pour un événement sur la journée).
  const endError = draft.allDay
    ? dayOffset(draft.end) < dayOffset(draft.start)
    : draft.end.getTime() <= draft.start.getTime();
  const canSave = draft.title.trim().length > 0 && !endError;

  const slot = { start: draft.start, end: draft.end, allDay: draft.allDay, id: existing?.id };
  const localConflicts = conflictsFor(slot, events);
  // Vérification serveur (événements de tous les mois, agendas connectés et tâches à heure fixe), légèrement différée.
  const [serverConflicts, setServerConflicts] = useState<SlotConflictDto[]>([]);
  const slotKey = `${draft.start.toISOString()}|${draft.end.toISOString()}|${draft.allDay}`;
  useEffect(() => {
    if (draft.allDay || draft.end.getTime() <= draft.start.getTime()) return;
    let active = true;
    const timer = setTimeout(() => {
      calendarApi
        .checkSlot(draft.start, draft.end, existing?.id && !existing.id.startsWith('local-') ? existing.id : undefined)
        .then((items) => active && setServerConflicts(items ?? []))
        .catch(() => active && setServerConflicts([]));
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // slotKey résume le créneau ; l'identifiant de l'événement ne change pas pendant la saisie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotKey]);
  const conflicts: { title: string; start: Date; end: Date }[] = draft.allDay
    ? []
    : localConflicts.length > 0
      ? localConflicts
      : serverConflicts.map((item) => ({
          title: item.type === 'task' ? `Tâche : ${item.title}` : item.title,
          start: new Date(item.starts_at),
          end: new Date(item.ends_at),
        }));
  const suggestions = conflicts.length > 0 ? freeSlots(slot, events, 3, workHours) : [];


  const set = <K extends keyof EventDraft>(key: K, value: EventDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  /** Change le début en gardant la durée. */
  const setStart = (start: Date) =>
    setDraft((current) => ({ ...current, start, end: new Date(start.getTime() + durationOf(current) * 60000) }));

  const setEnd = (end: Date) => setDraft((current) => ({ ...current, end }));

  const toggleShare = (value: boolean) => setDraft((current) => ({ ...current, shared: value, members: [] }));

  const guestEmail = guestText.trim().toLowerCase();
  const guestError = guestEmail.length > 0 && !EMAIL.test(guestEmail);
  const addGuest = () => {
    if (!guestEmail || guestError || draft.members.includes(guestEmail)) return;
    set('members', [...draft.members, guestEmail]);
    setGuestText('');
  };

  const handleSave = () => {
    if (!canSave) {
      setTitleTouched(true);
      return;
    }
    const clean: EventDraft = {
      ...draft,
      title: draft.title.trim(),
      location: draft.location.trim(),
      description: draft.description.trim(),
      ...(draft.allDay
        ? { start: atTime(draft.start, 0), end: atTime(draft.end, 23, 59) }
        : {}),
    };
    const when = `${formatLongDay(clean.start)}${clean.allDay ? '' : ` à ${formatTime(clean.start)}`}`;
    if (isEdit && existing) {
      eventActions.save(existing.id, clean);
      eventActions.setFlash({ text: 'Événement mis à jour.' });
    } else {
      eventActions.create(clean);
      eventActions.setFlash({ text: `Événement ajouté : ${when}.` });
    }
    if (router.canGoBack()) router.back();
    else router.replace('/calendar');
  };

  return (
    <SafeAreaView style={kitStyles.safe} edges={['top']}>
      <TopBar close fallback="/calendar" title={isEdit ? 'Modifier l’événement' : 'Nouvel événement'} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[kitStyles.content, styles.content]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          {/* Titre */}
          <Text style={[kitStyles.label, styles.gap]}>
            Titre <Text style={styles.required}>*</Text>
          </Text>
          <TextInput
            style={[kitStyles.input, focused === 'title' && kitStyles.inputFocused, titleError && kitStyles.inputError]}
            value={draft.title}
            onChangeText={(value) => set('title', value)}
            onFocus={() => setFocused('title')}
            onBlur={() => {
              setFocused(null);
              setTitleTouched(true);
            }}
            placeholder="Ex. Rendez-vous chez le médecin"
            placeholderTextColor={c.muted}
            selectionColor={c.link}
            accessibilityLabel="Titre de l’événement"
            aria-invalid={titleError}
          />
          {titleError ? (
            <View style={styles.errorRow}>
              <Icon name="error" size={16} color={c.error} />
              <Text style={styles.errorText}>Donnez un titre à l’événement.</Text>
            </View>
          ) : null}

          {/* Quand : début à gauche, fin à droite, comme l'agenda du téléphone */}
          <Text style={[kitStyles.label, styles.spaced, styles.gap]}>Quand</Text>
          <View style={[kitStyles.card, styles.cardGap]}>
            <View style={styles.allDayRow}>
              <Icon name="wb_sunny" size={20} color={c.text} />
              <Text style={styles.allDayText}>Toute la journée</Text>
              <DemoSwitch value={draft.allDay} onValueChange={(value) => set('allDay', value)} label="Toute la journée" />
            </View>

            <View style={styles.range}>
              <WhenColumn
                label="Début"
                date={draft.start}
                showTime={!draft.allDay}
                onPressDate={() => setPicker('startDate')}
                onPressTime={() => setPicker('startTime')}
              />
              <View style={styles.rangeArrow}>
                <Icon name="arrow_forward" size={20} color={c.muted} />
              </View>
              <WhenColumn
                label="Fin"
                date={draft.end}
                showTime={!draft.allDay}
                error={endError}
                onPressDate={() => setPicker('endDate')}
                onPressTime={() => setPicker('endTime')}
              />
            </View>

            {endError ? (
              <View style={styles.errorRow} accessibilityLiveRegion="polite">
                <Icon name="error" size={16} color={c.error} />
                <Text style={styles.errorText}>La fin doit être après le début.</Text>
              </View>
            ) : null}

            <View style={styles.rangeFooter}>
              {!draft.allDay && !endError ? (
                <View style={styles.footerItem}>
                  <Icon name="timer" size={16} color={c.muted} />
                  <Text style={kitStyles.muted}>Durée : {formatDuration(duration)}</Text>
                </View>
              ) : null}
              <View style={styles.footerItem}>
                <Icon name="public" size={16} color={c.muted} />
                <Text style={kitStyles.muted}>{timeZoneLabel()}</Text>
              </View>
            </View>
          </View>

          {/* Conflits */}
          {!draft.allDay ? (
            conflicts.length > 0 ? (
              <View style={styles.conflict} accessibilityLiveRegion="polite">
                <View style={styles.conflictHead}>
                  <Icon name="warning" size={20} color="#b91c1c" />
                  <Text style={styles.conflictTitle}>
                    Conflit avec « {conflicts[0].title} » ({formatTime(conflicts[0].start)} – {formatTime(conflicts[0].end)})
                  </Text>
                </View>
                {suggestions.length > 0 ? (
                  <>
                    <Text style={styles.conflictText}>Créneaux libres le même jour :</Text>
                    <View style={styles.wrap}>
                      {suggestions.map((start) => (
                        <Pressable
                          key={start.toISOString()}
                          style={({ pressed }) => [styles.slot, pressed && styles.pressed]}
                          accessibilityRole="button"
                          accessibilityLabel={`Choisir ${formatTime(start)}`}
                          onPress={() => setStart(start)}>
                          <Icon name="event_available" size={16} color={c.link} />
                          <Text style={styles.slotText}>
                            {formatTime(start)} – {formatTime(new Date(start.getTime() + duration * 60000))}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </>
                ) : null}
                <Text style={styles.conflictHelp}>Vous pouvez aussi enregistrer malgré le chevauchement.</Text>
              </View>
            ) : (
              <View style={styles.free}>
                <Icon name="event_available" size={20} color={c.success} />
                <Text style={styles.freeText}>Aucun conflit sur ce créneau.</Text>
              </View>
            )
          ) : null}

          {/* Lieu */}
          <Text style={[kitStyles.label, styles.spaced, styles.gap]}>Lieu</Text>
          <View style={[styles.inputRow, focused === 'location' && kitStyles.inputFocused]}>
            <Icon name="location_on" size={20} color={focused === 'location' ? c.link : c.muted} />
            <TextInput
              style={styles.inputInline}
              value={draft.location}
              onChangeText={(value) => set('location', value)}
              onFocus={() => setFocused('location')}
              onBlur={() => setFocused(null)}
              placeholder="Adresse ou visioconférence"
              placeholderTextColor={c.muted}
              selectionColor={c.link}
              accessibilityLabel="Lieu"
            />
          </View>

          {/* Description */}
          <Text style={[kitStyles.label, styles.spaced, styles.gap]}>Description</Text>
          <TextInput
            style={[kitStyles.input, styles.textarea, focused === 'description' && kitStyles.inputFocused]}
            value={draft.description}
            onChangeText={(value) => set('description', value)}
            onFocus={() => setFocused('description')}
            onBlur={() => setFocused(null)}
            placeholder="Informations utiles…"
            placeholderTextColor={c.muted}
            selectionColor={c.link}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Description"
          />

          {/* Rappel */}
          <Text style={[kitStyles.label, styles.spaced, styles.gap]}>Rappel</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.typesScroll}
            contentContainerStyle={styles.types}>
            {REMINDER_OPTIONS.map((option) => (
              <Chip
                key={option.label}
                label={option.label}
                icon={option.minutes === null ? undefined : 'notifications_active'}
                selected={draft.reminder === option.minutes}
                onPress={() => set('reminder', option.minutes)}
              />
            ))}
          </ScrollView>

          {/* Partage — personnel par défaut ; proposé si l'utilisateur a un foyer (pas de conversion après coup) */}
          {household && (!isEdit || existing?.shared) ? (
            <View style={[kitStyles.card, styles.share]}>
              <View style={styles.shareRow}>
                <View style={[styles.shareIcon, draft.shared && styles.shareIconOn]}>
                  <Icon name={draft.shared ? 'group' : 'lock'} size={22} color={draft.shared ? c.link : c.text} />
                </View>
                <View style={styles.flexMin}>
                  <Text style={styles.shareTitle}>Événement du foyer</Text>
                  <Text style={kitStyles.muted}>
                    {draft.shared ? `Visible par les membres de ${household.name}, prévenus à chaque changement` : 'Événement personnel, visible par vous seul'}
                  </Text>
                </View>
                {isEdit ? null : <DemoSwitch value={draft.shared} onValueChange={toggleShare} label="Événement du foyer" />}
              </View>
              {draft.shared ? (
                <View style={styles.members}>
                  <Text style={styles.subLabel}>Membres</Text>
                  <View style={styles.wrap}>
                    {household.members.map((name) => (
                      <View key={name} style={styles.me}>
                        <View style={styles.avatar}>
                          <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
                        </View>
                        <Text style={styles.meText}>{name}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Invités par e-mail (événement personnel) */}
          {!draft.shared ? (
            <>
              <Text style={[kitStyles.label, styles.spaced, styles.gap]}>Invités</Text>
              <View style={styles.wrap}>
                {draft.members.map((email) => (
                  <Chip
                    key={email}
                    label={email}
                    icon="close"
                    selected
                    onPress={() => set('members', draft.members.filter((entry) => entry !== email))}
                  />
                ))}
              </View>
              <TextInput
                style={[kitStyles.input, styles.guestInput, guestError && kitStyles.inputError]}
                value={guestText}
                onChangeText={setGuestText}
                onSubmitEditing={addGuest}
                placeholder="Ajouter une adresse e-mail"
                placeholderTextColor={c.muted}
                selectionColor={c.link}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                submitBehavior="submit"
                accessibilityLabel="Adresse e-mail d’un invité"
              />
              {guestError ? <Text style={styles.guestError}>Adresse e-mail invalide.</Text> : null}
            </>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Space.md) }]}>
          <PrimaryButton
            label={
              conflicts.length > 0 && !draft.allDay
                ? 'Enregistrer quand même'
                : isEdit
                  ? 'Enregistrer les modifications'
                  : 'Ajouter au calendrier'
            }
            icon={isEdit ? 'check' : 'event_available'}
            disabled={!canSave}
            onPress={handleSave}
            style={styles.footerButton}
          />
        </View>
      </KeyboardAvoidingView>

      <DatePickerSheet
        visible={picker === 'startDate'}
        title="Date de début"
        value={draft.start}
        onSelect={(day) => setStart(atTime(day, startHour, startMinute))}
        onClose={() => setPicker(null)}
      />
      <DatePickerSheet
        visible={picker === 'endDate'}
        title="Date de fin"
        value={draft.end}
        minDate={draft.start}
        onSelect={(day) => setEnd(atTime(day, endHour, endMinute))}
        onClose={() => setPicker(null)}
      />
      <TimeWheelSheet
        visible={picker === 'startTime'}
        title="Heure de début"
        hours={startHour}
        minutes={startMinute}
        onConfirm={(hours, minutes) => setStart(atTime(draft.start, hours, minutes))}
        onClose={() => setPicker(null)}
      />
      <TimeWheelSheet
        visible={picker === 'endTime'}
        title="Heure de fin"
        hours={endHour}
        minutes={endMinute}
        onConfirm={(hours, minutes) => setEnd(atTime(draft.end, hours, minutes))}
        onClose={() => setPicker(null)}
      />
    </SafeAreaView>
  );
}

/** Une colonne Début ou Fin : la date (touchée → calendrier) et l'heure (touchée → roue). */
function WhenColumn({
  label,
  date,
  showTime,
  error,
  onPressDate,
  onPressTime,
}: {
  label: string;
  date: Date;
  showTime: boolean;
  error?: boolean;
  onPressDate: () => void;
  onPressTime: () => void;
}) {
  const { styles } = useLook();
  return (
    <View style={styles.when}>
      <Text style={styles.whenLabel}>{label}</Text>
      <Pressable
        style={({ pressed }) => [styles.whenDate, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`${label} : ${formatLongDay(date)}, changer la date`}
        onPress={onPressDate}>
        <Text style={[styles.whenDay, error && styles.whenError]} numberOfLines={1}>
          {WEEKDAY_SHORT[date.getDay()]}. {formatDay(date)}
        </Text>
        <Text style={styles.whenYear}>{date.getFullYear()}</Text>
      </Pressable>
      {showTime ? (
        <Pressable
          style={({ pressed }) => [styles.whenTime, error && styles.whenTimeError, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`${label} : ${formatTime(date)}, changer l’heure`}
          onPress={onPressTime}>
          <Text style={[styles.whenTimeText, error && styles.whenError]}>{formatTime(date)}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function DemoSwitch({
  value,
  onValueChange,
  label,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label: string;
}) {
  const { c } = useLook();
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: '#c3cfe0', true: c.link }}
      thumbColor={c.card}
      {...(Platform.OS === 'web' ? { activeThumbColor: c.card } : {})}
      ios_backgroundColor="#c3cfe0"
      accessibilityLabel={label}
    />
  );
}

function makeStyles(c: AppColors) {
  return StyleSheet.create({
    flex: {
      flex: 1,
    },
    flexMin: {
      flex: 1,
      minWidth: 0,
    },
    pressed: {
      opacity: 0.75,
    },
    content: {
      paddingTop: 8,
      paddingBottom: 32,
    },
    gap: {
      marginBottom: 10,
    },
    spaced: {
      marginTop: 22,
    },
    required: {
      color: c.error,
    },
    typesScroll: {
      marginHorizontal: -Space.gutter,
    },
    types: {
      gap: 8,
      paddingHorizontal: Space.gutter,
    },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 8,
    },
    errorText: {
      fontFamily: FontFamily.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: c.error,
    },
    cardGap: {
      gap: 14,
    },
    wrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    allDayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
    range: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 6,
    },
    rangeArrow: {
      paddingTop: 34,
    },
    when: {
      flex: 1,
      minWidth: 0,
      gap: 6,
    },
    whenLabel: {
      fontFamily: FontFamily.bodySemiBold,
      fontSize: 13,
      lineHeight: 18,
      letterSpacing: 0.4,
      textTransform: 'uppercase',
      color: c.muted,
    },
    whenDate: {
      paddingVertical: 6,
      paddingHorizontal: 10,
      marginHorizontal: -10,
      borderRadius: 12,
    },
    whenDay: {
      fontFamily: FontFamily.headingBold,
      fontSize: 18,
      lineHeight: 24,
      color: c.text,
    },
    whenYear: {
      fontFamily: FontFamily.body,
      fontSize: 13,
      lineHeight: 18,
      color: c.muted,
    },
    whenTime: {
      alignSelf: 'flex-start',
      height: 48,
      minWidth: 96,
      paddingHorizontal: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.soft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    whenTimeError: {
      borderColor: c.error,
      backgroundColor: '#fff5f5',
    },
    whenTimeText: {
      fontFamily: FontFamily.headingBold,
      fontSize: 22,
      lineHeight: 28,
      color: c.text,
      fontVariant: ['tabular-nums'],
    },
    whenError: {
      color: c.error,
      textDecorationLine: 'line-through',
    },
    rangeFooter: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 14,
      paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
    },
    footerItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    allDayText: {
      flex: 1,
      fontFamily: FontFamily.bodySemiBold,
      fontSize: 15,
      lineHeight: 20,
      color: c.text,
    },
    subLabel: {
      fontFamily: FontFamily.bodySemiBold,
      fontSize: 14,
      lineHeight: 19,
      color: c.muted,
    },
    conflict: {
      marginTop: 12,
      gap: 10,
      padding: 14,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: '#fecaca',
      backgroundColor: '#fff5f5',
    },
    conflictHead: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
    conflictTitle: {
      flex: 1,
      fontFamily: FontFamily.bodySemiBold,
      fontSize: 15,
      lineHeight: 21,
      color: '#991b1b',
    },
    conflictText: {
      fontFamily: FontFamily.body,
      fontSize: 14,
      lineHeight: 19,
      color: c.text,
    },
    conflictHelp: {
      fontFamily: FontFamily.body,
      fontSize: 13,
      lineHeight: 18,
      color: c.muted,
    },
    slot: {
      height: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      borderRadius: Radius.full,
      borderWidth: 1,
      borderColor: '#99f6e4',
      backgroundColor: '#f0fdfa',
    },
    slotText: {
      fontFamily: FontFamily.bodySemiBold,
      fontSize: 14,
      lineHeight: 19,
      color: c.link,
    },
    free: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: '#bbf7d0',
      backgroundColor: Serene.successContainer,
    },
    freeText: {
      flex: 1,
      fontFamily: FontFamily.bodyMedium,
      fontSize: 14,
      lineHeight: 20,
      color: c.success,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      height: 54,
      paddingHorizontal: 16,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.soft,
    },
    inputInline: {
      flex: 1,
      minWidth: 0,
      outlineWidth: 0,
      outlineStyle: 'solid',
      fontFamily: FontFamily.body,
      fontSize: 16,
      color: c.text,
      paddingVertical: 0,
    },
    textarea: {
      minHeight: 96,
    },
    share: {
      marginTop: 22,
    },
    shareRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    shareIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: c.soft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    shareIconOn: {
      backgroundColor: c.tintMint,
    },
    shareTitle: {
      fontFamily: FontFamily.bodySemiBold,
      fontSize: 16,
      lineHeight: 21,
      color: c.text,
    },
    guestInput: {
      marginTop: 8,
    },
    guestError: {
      marginTop: 6,
      fontFamily: FontFamily.body,
      fontSize: 13,
      color: c.error,
    },
    members: {
      marginTop: 14,
      paddingTop: 14,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
      gap: 10,
    },
    me: {
      height: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingLeft: 6,
      paddingRight: 14,
      borderRadius: Radius.full,
      backgroundColor: c.soft,
    },
    avatar: {
      width: 28,
      height: 28,
      borderRadius: Radius.full,
      backgroundColor: c.solid,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontFamily: FontFamily.bodyBold,
      fontSize: 13,
      lineHeight: 17,
      color: c.solidText,
    },
    meText: {
      fontFamily: FontFamily.bodySemiBold,
      fontSize: 14,
      lineHeight: 19,
      color: c.text,
    },
    footer: {
      paddingTop: 12,
      paddingHorizontal: Space.gutter,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
      backgroundColor: c.page,
      alignItems: 'center',
    },
    footerButton: {
      width: '100%',
      maxWidth: 528,
    },
  });
}

const STYLES = { light: makeStyles(LIGHT), dark: makeStyles(DARK) };

/** Couleurs et styles du mode actuel (sombre seulement dans un module converti). */
function useLook() {
  const c = useScopedColors();
  return { c, styles: c.dark ? STYLES.dark : STYLES.light };
}
