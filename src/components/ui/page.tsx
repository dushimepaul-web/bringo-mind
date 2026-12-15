// Gabarit commun des écrans secondaires branchés sur l'API : barre du haut, défilement,
// tirer pour actualiser, bandeau de message et pied fixe. Ne dépend d'aucun module métier.
import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { TopBar, useKitStyles } from '@/components/ui/kit';
import { DARK, LIGHT, useScopedColors, type AppColors } from '@/constants/app-colors';
import { FontFamily } from '@/constants/design';
import type { ActionMessage } from '@/hooks/use-action';

export function Page({
  title,
  fallback,
  right,
  close,
  children,
  footer,
  refreshing,
  onRefresh,
  message,
}: {
  title: string;
  fallback?: Href;
  right?: ReactNode;
  close?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  message?: ActionMessage;
}) {
  const kitStyles = useKitStyles();
  const { styles } = useLook();
  return (
    <SafeAreaView style={kitStyles.safe} edges={['top', 'bottom']}>
      <TopBar title={title} fallback={fallback} right={right} close={close} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[kitStyles.content, styles.content]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}>
          {message ? <Banner tone={message.tone} text={message.text} /> : null}
          {children}
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Bandeau de résultat (réussite en vert, erreur en rouge). */
export function Banner({ tone, text }: { tone: 'success' | 'error' | 'info'; text: string }) {
  const { c, styles } = useLook();
  const color = tone === 'error' ? c.error : tone === 'success' ? c.success : c.link;
  const icon = tone === 'error' ? 'error' : tone === 'success' ? 'check_circle' : 'info';
  return (
    <View style={[styles.banner, { borderColor: color }]} accessibilityRole="alert">
      <Icon name={icon} size={20} color={color} />
      <Text style={[styles.bannerText, { color }]}>{text}</Text>
    </View>
  );
}

/** Champ de saisie avec libellé, au style du kit. */
export function TextField({ label, hint, multiline, style, ...props }: TextInputProps & { label: string; hint?: string }) {
  const kitStyles = useKitStyles();
  const { c, styles } = useLook();
  return (
    <View style={styles.field}>
      <Text style={kitStyles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={c.muted}
        multiline={multiline}
        style={[kitStyles.input, multiline && styles.multiline, style]}
        {...props}
      />
      {hint ? <Text style={kitStyles.muted}>{hint}</Text> : null}
    </View>
  );
}

/** Titre de section suivi d'une carte. */
export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  const kitStyles = useKitStyles();
  const { styles } = useLook();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={kitStyles.label}>{title}</Text>
        {right}
      </View>
      <View style={[kitStyles.card, styles.card]}>{children}</View>
    </View>
  );
}

/** Ligne libellé / valeur dans une carte. */
export function InfoLine({ label, value }: { label: string; value: string }) {
  const { styles } = useLook();
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

/** Texte courant d'une carte. */
export function Body({ children, muted }: { children: ReactNode; muted?: boolean }) {
  const { styles } = useLook();
  return <Text style={[styles.body, muted && styles.bodyMuted]}>{children}</Text>;
}

/** Date et heure courtes en français (ex. « 24 nov. 2026, 15:20 »). */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

function makeStyles(c: AppColors) {
  return StyleSheet.create({
    flex: { flex: 1 },
    content: { paddingTop: 4, paddingBottom: 32, gap: 16 },
    footer: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      gap: 8,
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
      backgroundColor: c.page,
    },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 14,
      borderWidth: 1,
      backgroundColor: c.card,
    },
    bannerText: { flex: 1, fontFamily: FontFamily.bodyMedium, fontSize: 14, lineHeight: 20 },
    field: { gap: 6 },
    multiline: { minHeight: 110, textAlignVertical: 'top', paddingTop: 12 },
    section: { gap: 8 },
    sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    card: { gap: 12 },
    line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    lineLabel: { fontFamily: FontFamily.body, fontSize: 14, lineHeight: 20, color: c.muted },
    lineValue: { flexShrink: 1, textAlign: 'right', fontFamily: FontFamily.bodyMedium, fontSize: 14, lineHeight: 20, color: c.text },
    body: { fontFamily: FontFamily.body, fontSize: 15, lineHeight: 22, color: c.text },
    bodyMuted: { color: c.muted, fontSize: 14, lineHeight: 20 },
  });
}

const STYLES = { light: makeStyles(LIGHT), dark: makeStyles(DARK) };

function useLook() {
  const c = useScopedColors();
  return { c, styles: c.dark ? STYLES.dark : STYLES.light };
}
