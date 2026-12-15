// Mobile - Outils : conversion de devises et traduction | Module Localisation (API contrat 2.11.0, 15_localisation)
// Consomme : GET /localization/convert?amount&from&to et POST /localization/translate { text, target, source? }.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Chip, PrimaryButton, SecondaryButton } from '@/components/ui/kit';
import { Body, InfoLine, Page, Section, TextField, formatDate } from '@/components/ui/page';
import { useAction } from '@/hooks/use-action';
import { IS_DEMO } from '@/lib/config';

import { localizationApi, type ConversionDto, type TranslationDto } from '../services/localization.service';

const CURRENCIES = ['BIF', 'EUR', 'USD', 'GBP', 'RWF', 'KES', 'TZS', 'UGX', 'CDF', 'XAF', 'XOF', 'CAD', 'CHF'];
const LANGUAGES: { code: string; label: string }[] = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'Anglais' },
  { code: 'sw', label: 'Swahili' },
  { code: 'rn', label: 'Kirundi' },
  { code: 'rw', label: 'Kinyarwanda' },
  { code: 'es', label: 'Espagnol' },
  { code: 'de', label: 'Allemand' },
  { code: 'pt', label: 'Portugais' },
  { code: 'ar', label: 'Arabe' },
];

export default function LocalizationToolsScreen() {
  const [amount, setAmount] = useState('100');
  const [from, setFrom] = useState('EUR');
  const [to, setTo] = useState('BIF');
  const [conversion, setConversion] = useState<ConversionDto | null>(null);
  const [text, setText] = useState('');
  const [target, setTarget] = useState('en');
  const [translation, setTranslation] = useState<TranslationDto | null>(null);
  const action = useAction();

  const value = Number(amount.replace(',', '.'));
  const formatMoney = (n: number, currency: string) => {
    try {
      return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(n);
    } catch {
      return `${n.toFixed(2)} ${currency}`;
    }
  };

  if (IS_DEMO) {
    return (
      <Page title="Devises et traduction" fallback="/profile">
        <Body muted>Cet écran utilise le serveur : passez l’application en mode API.</Body>
      </Page>
    );
  }

  return (
    <Page title="Devises et traduction" fallback="/profile" message={action.message}>
      <Section title="Convertir un montant">
        <TextField label="Montant" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        <Body muted>De</Body>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {CURRENCIES.map((code) => (
            <Chip key={`f-${code}`} label={code} selected={from === code} onPress={() => setFrom(code)} />
          ))}
        </ScrollView>
        <Body muted>Vers</Body>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {CURRENCIES.map((code) => (
            <Chip key={`t-${code}`} label={code} selected={to === code} onPress={() => setTo(code)} />
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <PrimaryButton
            style={{ flex: 1 }}
            label={action.busy === 'convert' ? 'Calcul…' : 'Convertir'}
            icon="currency_exchange"
            disabled={!Number.isFinite(value) || value <= 0 || from === to || !!action.busy}
            onPress={() => void action.run('convert', async () => setConversion(await localizationApi.convert(value, from, to)))}
          />
          <SecondaryButton
            label="Inverser"
            icon="swap_horiz"
            onPress={() => {
              setFrom(to);
              setTo(from);
              setConversion(null);
            }}
          />
        </View>
        {conversion ? (
          <>
            <InfoLine label={formatMoney(conversion.amount, conversion.from)} value={formatMoney(conversion.converted, conversion.to)} />
            <InfoLine label="Taux" value={`1 ${conversion.from} = ${conversion.rate} ${conversion.to}`} />
            <InfoLine label="Date du taux" value={`${formatDate(conversion.rate_date)}${conversion.is_latest ? '' : ' (dernier connu)'}`} />
          </>
        ) : null}
      </Section>

      <Section title="Traduire un texte">
        <TextField label="Texte" value={text} onChangeText={setText} multiline placeholder="Collez le texte à traduire" />
        <Body muted>Vers</Body>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {LANGUAGES.map((lang) => (
            <Chip key={lang.code} label={lang.label} selected={target === lang.code} onPress={() => setTarget(lang.code)} />
          ))}
        </ScrollView>
        <PrimaryButton
          label={action.busy === 'translate' ? 'Traduction…' : 'Traduire'}
          icon="translate"
          disabled={!text.trim() || !!action.busy}
          onPress={() => void action.run('translate', async () => setTranslation(await localizationApi.translate(text.trim(), target)))}
        />
        {translation ? (
          <>
            <Body muted>{`Langue détectée : ${translation.detected_source}`}</Body>
            <Body>{translation.text}</Body>
          </>
        ) : null}
      </Section>
    </Page>
  );
}
