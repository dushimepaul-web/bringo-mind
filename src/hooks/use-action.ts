// Exécute une action ponctuelle (bouton) : état « en cours », message de réussite ou d'erreur.
// Les écrans l'utilisent pour appeler un service sans réécrire la gestion d'erreur à chaque fois.
import { useCallback, useState } from 'react';

import { userMessage } from '@/lib/api';

export type ActionMessage = { tone: 'success' | 'error'; text: string } | null;

export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<ActionMessage>(null);

  /**
   * Lance `task`. `key` identifie le bouton (pour n'en griser qu'un) ; `success` est affiché si tout va bien.
   * Renvoie le résultat, ou `undefined` en cas d'échec (le message d'erreur est déjà affiché).
   */
  const run = useCallback(async <T,>(key: string, task: () => Promise<T>, success?: string): Promise<T | undefined> => {
    setBusy(key);
    setMessage(null);
    try {
      const result = await task();
      if (success) setMessage({ tone: 'success', text: success });
      return result;
    } catch (error) {
      setMessage({ tone: 'error', text: userMessage(error) });
      return undefined;
    } finally {
      setBusy(null);
    }
  }, []);

  return { run, busy, message, setMessage };
}
