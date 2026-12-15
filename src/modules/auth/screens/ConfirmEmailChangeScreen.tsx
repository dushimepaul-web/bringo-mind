// Mobile - Confirmer la nouvelle adresse e-mail | Module Auth (API contrat 2.11.0)
// Consomme : POST /auth/confirm-email-change { token } (lien `{frontend_url}/confirm-email?token=` reçu par e-mail).
// Le lien s'ouvre dans l'app (paramètre `token`) ou se colle à la main.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useAppColors } from '@/constants/app-colors';
import { Space } from '@/constants/design';
import { displayMessage, isApiError } from '@/lib/api';
import { IS_DEMO } from '@/lib/config';
import { sessionStore, useSession } from '@/lib/session';

import { AuthCard, AuthIconTile, AuthScreen, AuthTitle, FormError, PrimaryButton, useFormStyles } from '../components/auth-ui';
import { confirmEmailChange, tokenFromLink } from '../services/auth.service';

export default function ConfirmEmailChangeScreen() {
  const c = useAppColors();
  const formStyles = useFormStyles();
  const params = useLocalSearchParams<{ token?: string }>();
  const { status } = useSession();
  const [link, setLink] = useState(params.token ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const confirm = async (input: string) => {
    const token = tokenFromLink(input);
    if (token.length < 10 || loading) return;
    if (IS_DEMO) {
      setEmail('nouvelle.adresse@exemple.com');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const user = await confirmEmailChange(token);
      // Session ouverte : on met à jour l'adresse affichée dans l'app.
      if (status === 'authenticated' && user) await sessionStore.setUser(user);
      setEmail(user?.email ?? '');
    } catch (reason) {
      setError(
        isApiError(reason) && (reason.status === 400 || reason.status === 410)
          ? 'Ce lien n’est plus valable (déjà utilisé ou expiré). Refaites la demande depuis votre profil.'
          : displayMessage(reason),
      );
    } finally {
      setLoading(false);
    }
  };

  // Lien ouvert dans l'app : confirmation immédiate.
  useEffect(() => {
    const token = params.token;
    if (!token) return;
    const timer = setTimeout(() => void confirm(token), 0);
    return () => clearTimeout(timer);
    // Une seule fois, au premier affichage avec ce jeton.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.token]);

  if (email !== null) {
    return (
      <AuthScreen centered>
        <View style={styles.success}>
          <AuthIconTile name="mark_email_read" size={88} />
          <AuthTitle centered lead="Adresse" accent="modifiée" subtitle={email ? `Votre adresse est désormais ${email}.` : 'Votre nouvelle adresse est confirmée.'} />
        </View>
        <PrimaryButton
          label={status === 'authenticated' ? 'Revenir à mon profil' : 'Se connecter'}
          onPress={() => router.replace(status === 'authenticated' ? '/profile' : '/login')}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen back>
      <AuthTitle lead="Confirmer la" accent="nouvelle adresse" subtitle="Ouvrez le lien reçu sur votre nouvelle adresse, ou collez-le ici." />
      <AuthCard>
        <Text style={formStyles.fieldLabel}>Lien reçu par e-mail</Text>
        <View style={formStyles.inputRow}>
          <Icon name="link" size={20} color={c.muted} />
          <TextInput
            style={formStyles.inputInline}
            placeholder="Collez ici le lien de l’e-mail"
            placeholderTextColor={c.muted}
            selectionColor={c.link}
            value={link}
            onChangeText={setLink}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => void confirm(link)}
            accessibilityLabel="Lien de confirmation"
          />
        </View>
        <PrimaryButton
          label="Confirmer"
          icon="check"
          loadingLabel="Vérification…"
          disabled={tokenFromLink(link).length < 10}
          loading={loading}
          onPress={() => void confirm(link)}
        />
        <FormError message={error} />
      </AuthCard>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  success: { alignItems: 'center', marginBottom: Space.sm },
});
